// Shared Real-Time Carbon Monitor, Air Quality & Hierarchical Region Resolver
// Zero Node-only imports: runs identically on Cloudflare Workers and Node 22+ dev bridge.
// Strict host allowlist for all upstream requests (anti-SSRF).

export interface RegionOption {
  code: string;
  name: string;
}

export interface ResolvedLocation {
  lat: number;
  lon: number;
  country: string;
  countryCode: string;
  province: string;
  regency: string;
  district: string;
  village: string;
  displayLabel: string;
}

export interface GridIntensityEstimate {
  gridName: string;
  gco2PerKwh: number;
  kgCo2PerKwh: number;
  sourceNote: string;
}

export interface CarbonMonitorHourlyPoint {
  time: string;
  co2Ppm: number | null;
  pm25: number | null;
  usAqi: number | null;
}

export interface RealTimeCarbonMonitorPayload {
  fetchedAt: string;
  location: ResolvedLocation;
  airQuality: {
    co2Ppm: number | null;
    coUgM3: number | null;
    pm25: number | null;
    pm10: number | null;
    no2: number | null;
    ozone: number | null;
    usAqi: number | null;
    europeanAqi: number | null;
    aqiCategory: 'good' | 'moderate' | 'unhealthy_sensitive' | 'unhealthy' | 'very_unhealthy' | 'hazardous';
  };
  weather: {
    temperatureC: number | null;
    humidityPct: number | null;
    windSpeedKmh: number | null;
    weatherCode: number | null;
  };
  gridIntensity: GridIntensityEstimate;
  hourly24h: CarbonMonitorHourlyPoint[];
  sources: string[];
}

const REGION_CODE_REGEX = /^[0-9.]{2,15}$/;
const USER_AGENT = 'VZGreen-CarbonMonitor/1.0 (+https://green.vz.gay)';

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 5500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchIndonesiaRegions(
  level: 'provinces' | 'regencies' | 'districts' | 'villages',
  parentCode?: string
): Promise<RegionOption[]> {
  let cleanParent = '';
  if (level !== 'provinces') {
    cleanParent = (parentCode || '').trim();
    if (!REGION_CODE_REGEX.test(cleanParent)) {
      return [];
    }
  }

  // Primary: wilayah.id (Kemendagri static CDN)
  const wilayahUrl =
    level === 'provinces'
      ? 'https://wilayah.id/api/provinces.json'
      : `https://wilayah.id/api/${level}/${encodeURIComponent(cleanParent)}.json`;

  const primary = await fetchJsonWithTimeout<{ data?: { code?: string; name?: string }[] }>(
    wilayahUrl,
    4500
  );
  if (primary && Array.isArray(primary.data) && primary.data.length > 0) {
    return primary.data
      .filter((item) => typeof item.code === 'string' && typeof item.name === 'string')
      .map((item) => ({
        code: String(item.code).trim(),
        name: String(item.name).trim(),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }

  // Fallback: emsifa/api-wilayah-indonesia (no dots in codes)
  const emsifaParent = cleanParent.replace(/\./g, '');
  const emsifaUrl =
    level === 'provinces'
      ? 'https://www.emsifa.com/api-wilayah-indonesia/api/provinces.json'
      : `https://www.emsifa.com/api-wilayah-indonesia/api/${level}/${encodeURIComponent(emsifaParent)}.json`;

  const fallback = await fetchJsonWithTimeout<{ id?: string; name?: string }[]>(emsifaUrl, 4500);
  if (Array.isArray(fallback) && fallback.length > 0) {
    return fallback
      .filter((item) => typeof item.id === 'string' && typeof item.name === 'string')
      .map((item) => ({
        code: String(item.id).trim(),
        name: String(item.name).trim(),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }

  return [];
}

export async function geocodeStructuredLocation(input: {
  country: string;
  countryCode?: string;
  province?: string;
  regency?: string;
  district?: string;
  village?: string;
}): Promise<ResolvedLocation | null> {
  const country = input.country.trim().slice(0, 80) || 'Indonesia';
  const province = (input.province || '').trim().slice(0, 80);
  const regency = (input.regency || '').trim().slice(0, 80);
  const district = (input.district || '').trim().slice(0, 80);
  const village = (input.village || '').trim().slice(0, 80);

  // Build ordered fallback queries from most granular (village) up to province/country
  const candidates: string[] = [];
  const fullParts = [village, district, regency, province, country].filter(Boolean);
  if (fullParts.length > 0) candidates.push(fullParts.join(', '));
  const midParts = [district, regency, province, country].filter(Boolean);
  if (midParts.length > 0 && midParts.join(', ') !== candidates[0]) {
    candidates.push(midParts.join(', '));
  }
  const cityParts = [regency, province, country].filter(Boolean);
  if (cityParts.length > 0 && !candidates.includes(cityParts.join(', '))) {
    candidates.push(cityParts.join(', '));
  }
  const provParts = [province, country].filter(Boolean);
  if (provParts.length > 0 && !candidates.includes(provParts.join(', '))) {
    candidates.push(provParts.join(', '));
  }

  for (const queryStr of candidates) {
    const nominatimUrl =
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&q=${encodeURIComponent(queryStr)}` +
      (input.countryCode && /^[a-zA-Z]{2}$/.test(input.countryCode)
        ? `&countrycodes=${encodeURIComponent(input.countryCode.toLowerCase())}`
        : '');

    const nomResults = await fetchJsonWithTimeout<
      {
        lat?: string;
        lon?: string;
        display_name?: string;
        address?: Record<string, string>;
      }[]
    >(nominatimUrl, 4500);

    if (Array.isArray(nomResults) && nomResults[0]?.lat && nomResults[0]?.lon) {
      const hit = nomResults[0];
      const lat = Number(hit.lat);
      const lon = Number(hit.lon);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        const addr = hit.address || {};
        const cc = (addr.country_code || input.countryCode || 'id').toUpperCase();
        const labelParts = [village, district, regency, province, country].filter(Boolean);
        return {
          lat: Math.round(lat * 10000) / 10000,
          lon: Math.round(lon * 10000) / 10000,
          country: addr.country || country,
          countryCode: cc,
          province: province || addr.state || addr.region || '',
          regency: regency || addr.city || addr.county || addr.regency || '',
          district: district || addr.suburb || addr.municipality || addr.city_district || '',
          village: village || addr.village || addr.neighbourhood || '',
          displayLabel: labelParts.length > 0 ? labelParts.join(', ') : hit.display_name || queryStr,
        };
      }
    }
  }

  // Fallback to Open-Meteo Geocoding API (fast, reliable for cities/provinces)
  const fallbackName = regency || district || province || country;
  if (fallbackName) {
    const omUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(fallbackName)}&count=3&language=id&format=json`;
    const om = await fetchJsonWithTimeout<{
      results?: {
        latitude: number;
        longitude: number;
        name: string;
        country?: string;
        country_code?: string;
        admin1?: string;
        admin2?: string;
      }[];
    }>(omUrl, 4500);

    const match =
      om?.results?.find((r) =>
        input.countryCode
          ? r.country_code?.toUpperCase() === input.countryCode.toUpperCase()
          : true
      ) || om?.results?.[0];

    if (match) {
      const labelParts = [village, district, regency || match.name, province || match.admin1 || '', match.country || country].filter(Boolean);
      return {
        lat: Math.round(match.latitude * 10000) / 10000,
        lon: Math.round(match.longitude * 10000) / 10000,
        country: match.country || country,
        countryCode: (match.country_code || input.countryCode || 'ID').toUpperCase(),
        province: province || match.admin1 || '',
        regency: regency || match.name || '',
        district,
        village,
        displayLabel: labelParts.join(', '),
      };
    }
  }

  return null;
}

export async function reverseGeocodeCoords(lat: number, lon: number): Promise<ResolvedLocation> {
  // Round to 3 decimal places (~110 m) for privacy-preserving lookup
  const safeLat = Math.round(lat * 1000) / 1000;
  const safeLon = Math.round(lon * 1000) / 1000;

  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${safeLat}&lon=${safeLon}&zoom=14&addressdetails=1&accept-language=id`;
  const data = await fetchJsonWithTimeout<{
    display_name?: string;
    address?: Record<string, string>;
  }>(url, 4500);

  const addr = data?.address || {};
  const country = addr.country || 'Indonesia';
  const countryCode = (addr.country_code || 'ID').toUpperCase();
  const province = addr.state || addr.province || addr.region || '';
  const regency = addr.city || addr.county || addr.regency || addr.town || '';
  const district = addr.city_district || addr.suburb || addr.municipality || addr.district || '';
  const village = addr.village || addr.hamlet || addr.neighbourhood || '';

  const parts = [village, district, regency, province, country].filter(Boolean);
  return {
    lat: safeLat,
    lon: safeLon,
    country,
    countryCode,
    province,
    regency,
    district,
    village,
    displayLabel:
      parts.length > 0 ? parts.join(', ') : `${safeLat.toFixed(2)}°, ${safeLon.toFixed(2)}°`,
  };
}

export function estimateRegionalGridIntensity(
  countryCode: string,
  province: string,
  countryName: string
): GridIntensityEstimate {
  const cc = (countryCode || 'ID').toUpperCase();
  const prov = (province || '').toLowerCase();

  if (cc === 'ID') {
    if (
      prov.includes('jakarta') ||
      prov.includes('jawa') ||
      prov.includes('banten') ||
      prov.includes('yogyakarta') ||
      prov.includes('bali')
    ) {
      return {
        gridName: 'Grid PLN Jawa–Madura–Bali (JAMALI)',
        gco2PerKwh: 780,
        kgCo2PerKwh: 0.78,
        sourceNote: 'Estimasi faktor emisi sistem ketenagalistrikan JAMALI (ESDM/PLN)',
      };
    }
    if (
      prov.includes('aceh') ||
      prov.includes('sumatera') ||
      prov.includes('sumatra') ||
      prov.includes('riau') ||
      prov.includes('jambi') ||
      prov.includes('bengkulu') ||
      prov.includes('lampung') ||
      prov.includes('bangka')
    ) {
      return {
        gridName: 'Grid PLN Interkoneksi Sumatera',
        gco2PerKwh: 710,
        kgCo2PerKwh: 0.71,
        sourceNote: 'Estimasi faktor emisi sistem interkoneksi Sumatera (ESDM/PLN)',
      };
    }
    if (prov.includes('kalimantan')) {
      return {
        gridName: 'Grid PLN Interkoneksi Kalimantan',
        gco2PerKwh: 820,
        kgCo2PerKwh: 0.82,
        sourceNote: 'Estimasi faktor emisi sistem Kalimantan (ESDM/PLN)',
      };
    }
    if (prov.includes('sulawesi') || prov.includes('gorontalo')) {
      return {
        gridName: 'Grid PLN Sulawesi (Porsi Hidro & Panas Bumi Tinggi)',
        gco2PerKwh: 590,
        kgCo2PerKwh: 0.59,
        sourceNote: 'Estimasi faktor emisi sistem Sulawesi (ESDM/PLN)',
      };
    }
    if (prov.includes('nusa tenggara')) {
      return {
        gridName: 'Grid PLN Nusa Tenggara',
        gco2PerKwh: 740,
        kgCo2PerKwh: 0.74,
        sourceNote: 'Estimasi faktor emisi sistem Nusa Tenggara (ESDM/PLN)',
      };
    }
    if (prov.includes('maluku') || prov.includes('papua')) {
      return {
        gridName: 'Grid PLN Maluku & Papua',
        gco2PerKwh: 680,
        kgCo2PerKwh: 0.68,
        sourceNote: 'Estimasi faktor emisi sistem Maluku–Papua (ESDM/PLN)',
      };
    }
    return {
      gridName: 'Rata-rata Nasional Grid PLN Indonesia',
      gco2PerKwh: 760,
      kgCo2PerKwh: 0.76,
      sourceNote: 'Estimasi rata-rata faktor emisi ketenagalistrikan Indonesia',
    };
  }

  const globalMap: Record<string, { name: string; g: number }> = {
    SG: { name: 'Singapore National Grid (Gas-dominant)', g: 408 },
    MY: { name: 'Malaysia Peninsular / Borneo Grid', g: 585 },
    TH: { name: 'Thailand EGAT Grid', g: 470 },
    VN: { name: 'Vietnam National Power Grid', g: 515 },
    PH: { name: 'Philippines National Grid', g: 620 },
    AU: { name: 'Australia NEM / WEM Average', g: 530 },
    NZ: { name: 'New Zealand Renewable-Heavy Grid', g: 115 },
    JP: { name: 'Japan National Grid', g: 455 },
    KR: { name: 'South Korea KEPCO Grid', g: 415 },
    US: { name: 'United States Average Grid', g: 375 },
    CA: { name: 'Canada Hydro-Rich Grid', g: 125 },
    GB: { name: 'United Kingdom National Grid', g: 185 },
    DE: { name: 'Germany Power Grid', g: 345 },
    FR: { name: 'France Low-Carbon Grid', g: 58 },
    NL: { name: 'Netherlands Power Grid', g: 265 },
    NO: { name: 'Norway Hydro Grid', g: 24 },
    SE: { name: 'Sweden Low-Carbon Grid', g: 38 },
    IN: { name: 'India National Grid', g: 685 },
    CN: { name: 'China National Grid', g: 560 },
    BR: { name: 'Brazil Hydro-Dominant Grid', g: 95 },
  };

  const match = globalMap[cc];
  if (match) {
    return {
      gridName: match.name,
      gco2PerKwh: match.g,
      kgCo2PerKwh: Math.round((match.g / 1000) * 1000) / 1000,
      sourceNote: 'Estimasi faktor intensitas karbon jaringan listrik regional (Ember/IEA)',
    };
  }

  return {
    gridName: `${countryName || cc} Regional Grid Estimate`,
    gco2PerKwh: 475,
    kgCo2PerKwh: 0.475,
    sourceNote: 'Estimasi rata-rata intensitas karbon listrik global (IEA)',
  };
}

function classifyUsAqi(
  aqi: number | null
): RealTimeCarbonMonitorPayload['airQuality']['aqiCategory'] {
  if (aqi === null || aqi <= 50) return 'good';
  if (aqi <= 100) return 'moderate';
  if (aqi <= 150) return 'unhealthy_sensitive';
  if (aqi <= 200) return 'unhealthy';
  if (aqi <= 300) return 'very_unhealthy';
  return 'hazardous';
}

function toFiniteNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : null;
}

export async function fetchRealTimeCarbonMonitor(
  location: ResolvedLocation
): Promise<RealTimeCarbonMonitorPayload> {
  const lat = location.lat;
  const lon = location.lon;

  const aqUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
    '&current=carbon_dioxide,carbon_monoxide,pm2_5,pm10,nitrogen_dioxide,ozone,european_aqi,us_aqi' +
    '&hourly=carbon_dioxide,pm2_5,us_aqi&forecast_days=1&timezone=auto';

  const wxUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    '&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&timezone=auto';

  const [aq, wx] = await Promise.all([
    fetchJsonWithTimeout<{
      current?: Record<string, unknown>;
      hourly?: {
        time?: string[];
        carbon_dioxide?: (number | null)[];
        pm2_5?: (number | null)[];
        us_aqi?: (number | null)[];
      };
    }>(aqUrl, 6000),
    fetchJsonWithTimeout<{
      current?: Record<string, unknown>;
    }>(wxUrl, 5000),
  ]);

  const curAq = aq?.current || {};
  const curWx = wx?.current || {};

  const hourlyTimes = Array.isArray(aq?.hourly?.time) ? aq.hourly.time : [];
  const hourly24h: CarbonMonitorHourlyPoint[] = hourlyTimes.slice(0, 24).map((time, idx) => ({
    time,
    co2Ppm: toFiniteNumber(aq?.hourly?.carbon_dioxide?.[idx]),
    pm25: toFiniteNumber(aq?.hourly?.pm2_5?.[idx]),
    usAqi: toFiniteNumber(aq?.hourly?.us_aqi?.[idx]),
  }));

  const usAqi = toFiniteNumber(curAq.us_aqi);
  const directCo2 = toFiniteNumber(curAq.carbon_dioxide);
  const hourlyFallbackCo2 =
    hourly24h.find((pt) => pt.co2Ppm !== null && pt.co2Ppm > 0)?.co2Ppm ?? null;
  const co2Ppm = directCo2 !== null && directCo2 > 0 ? directCo2 : hourlyFallbackCo2;

  return {
    fetchedAt: new Date().toISOString(),
    location,
    airQuality: {
      co2Ppm,
      coUgM3: toFiniteNumber(curAq.carbon_monoxide),
      pm25: toFiniteNumber(curAq.pm2_5),
      pm10: toFiniteNumber(curAq.pm10),
      no2: toFiniteNumber(curAq.nitrogen_dioxide),
      ozone: toFiniteNumber(curAq.ozone),
      usAqi,
      europeanAqi: toFiniteNumber(curAq.european_aqi),
      aqiCategory: classifyUsAqi(usAqi),
    },
    weather: {
      temperatureC: toFiniteNumber(curWx.temperature_2m),
      humidityPct: toFiniteNumber(curWx.relative_humidity_2m),
      windSpeedKmh: toFiniteNumber(curWx.wind_speed_10m),
      weatherCode: toFiniteNumber(curWx.weather_code),
    },
    gridIntensity: estimateRegionalGridIntensity(
      location.countryCode,
      location.province,
      location.country
    ),
    hourly24h,
    sources: ['Open-Meteo Air Quality (CAMS)', 'Open-Meteo Weather', 'ESDM/PLN & IEA Grid Factors'],
  };
}
