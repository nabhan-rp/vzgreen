import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  CloudSun,
  Crosshair,
  Loader2,
  MapPin,
  RefreshCw,
  SlidersHorizontal,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import type { Language } from '../data/i18n';
import {
  fetchCarbonMonitor,
  fetchIndonesiaRegions,
  type RealTimeCarbonMonitorData,
  type RegionOption,
} from '../lib/api';

interface RealTimeCarbonWidgetProps {
  lang: Language;
  activeElectricityFactor: number;
  activeGridName: string | null;
  onApplyGridFactor: (kgPerKwh: number, gridName: string) => void;
}

interface SavedLocationPreference {
  mode: 'structured' | 'coords';
  country: string;
  countryCode: string;
  province: string;
  regency: string;
  district: string;
  village: string;
  lat?: number;
  lon?: number;
}

const LOCATION_STORAGE_KEY = 'vz_green_carbon_location_v1';

const COUNTRY_OPTIONS: { code: string; name: string }[] = [
  { code: 'ID', name: 'Indonesia' },
  { code: 'SG', name: 'Singapore' },
  { code: 'MY', name: 'Malaysia' },
  { code: 'TH', name: 'Thailand' },
  { code: 'VN', name: 'Vietnam' },
  { code: 'PH', name: 'Philippines' },
  { code: 'AU', name: 'Australia' },
  { code: 'NZ', name: 'New Zealand' },
  { code: 'JP', name: 'Japan' },
  { code: 'KR', name: 'South Korea' },
  { code: 'IN', name: 'India' },
  { code: 'CN', name: 'China' },
  { code: 'US', name: 'United States' },
  { code: 'CA', name: 'Canada' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'NO', name: 'Norway' },
  { code: 'SE', name: 'Sweden' },
  { code: 'BR', name: 'Brazil' },
];

const DEFAULT_LOCATION: SavedLocationPreference = {
  mode: 'structured',
  country: 'Indonesia',
  countryCode: 'ID',
  province: 'DKI Jakarta',
  regency: 'Jakarta Pusat',
  district: 'Gambir',
  village: '',
};

function readSavedLocation(): SavedLocationPreference {
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!raw) return DEFAULT_LOCATION;
    const parsed = JSON.parse(raw) as Partial<SavedLocationPreference>;
    if (parsed.mode === 'coords' && typeof parsed.lat === 'number' && typeof parsed.lon === 'number') {
      return {
        mode: 'coords',
        country: parsed.country || 'Indonesia',
        countryCode: parsed.countryCode || 'ID',
        province: parsed.province || '',
        regency: parsed.regency || '',
        district: parsed.district || '',
        village: parsed.village || '',
        lat: parsed.lat,
        lon: parsed.lon,
      };
    }
    if (parsed.country) {
      return {
        mode: 'structured',
        country: parsed.country,
        countryCode: parsed.countryCode || 'ID',
        province: parsed.province || '',
        regency: parsed.regency || '',
        district: parsed.district || '',
        village: parsed.village || '',
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_LOCATION;
}

function saveLocationPreference(pref: SavedLocationPreference): void {
  try {
    localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(pref));
  } catch {
    // Ignore quota errors
  }
}

export function RealTimeCarbonWidget({
  lang,
  activeElectricityFactor,
  activeGridName,
  onApplyGridFactor,
}: RealTimeCarbonWidgetProps) {
  const [savedPref, setSavedPref] = useState<SavedLocationPreference>(() => readSavedLocation());
  const [monitor, setMonitor] = useState<RealTimeCarbonMonitorData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chartMetric, setChartMetric] = useState<'co2' | 'aqi'>('co2');

  // Location Picker Modal State
  const [pickerOpen, setPickerOpen] = useState(false);
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const [countryCode, setCountryCode] = useState(savedPref.countryCode || 'ID');
  const [countryName, setCountryName] = useState(savedPref.country || 'Indonesia');
  const [provinceCode, setProvinceCode] = useState('');
  const [provinceName, setProvinceName] = useState(savedPref.province || '');
  const [regencyCode, setRegencyCode] = useState('');
  const [regencyName, setRegencyName] = useState(savedPref.regency || '');
  const [districtCode, setDistrictCode] = useState('');
  const [districtName, setDistrictName] = useState(savedPref.district || '');
  const [villageName, setVillageName] = useState(savedPref.village || '');

  // Cascading Indonesian Regions State
  const [provinces, setProvinces] = useState<RegionOption[]>([]);
  const [regencies, setRegencies] = useState<RegionOption[]>([]);
  const [districts, setDistricts] = useState<RegionOption[]>([]);
  const [villages, setVillages] = useState<RegionOption[]>([]);
  const [loadingLevel, setLoadingLevel] = useState<string | null>(null);

  const loadMonitorData = useCallback(
    async (pref: SavedLocationPreference, forceRefresh = false) => {
      setError(null);
      if (forceRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const result =
          pref.mode === 'coords' && typeof pref.lat === 'number' && typeof pref.lon === 'number'
            ? await fetchCarbonMonitor({
                lat: pref.lat,
                lon: pref.lon,
                refresh: forceRefresh,
              })
            : await fetchCarbonMonitor({
                country: pref.country,
                countryCode: pref.countryCode,
                province: pref.province,
                regency: pref.regency,
                district: pref.district,
                village: pref.village,
                refresh: forceRefresh,
              });
        setMonitor(result);
        const hasCo2Series = result.hourly24h.some((pt) => pt.co2Ppm !== null && pt.co2Ppm > 0);
        if (!hasCo2Series) {
          setChartMetric('aqi');
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : lang === 'id'
              ? 'Gagal memuat data pemantau karbon real-time.'
              : 'Unable to load real-time carbon monitor.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [lang]
  );

  // Initial load strictly uses default or saved preference (NEVER invokes navigator.geolocation)
  useEffect(() => {
    void loadMonitorData(savedPref, false);
  }, [loadMonitorData, savedPref]);

  // Load Indonesian provinces only when modal opens and Indonesia is selected
  useEffect(() => {
    if (!pickerOpen || countryCode !== 'ID' || provinces.length > 0) return;
    let active = true;
    setLoadingLevel('provinces');
    fetchIndonesiaRegions('provinces')
      .then((list) => {
        if (active) setProvinces(list);
      })
      .finally(() => {
        if (active) setLoadingLevel(null);
      });
    return () => {
      active = false;
    };
  }, [countryCode, pickerOpen, provinces.length]);

  useEffect(() => {
    if (!pickerOpen || countryCode !== 'ID' || !provinceCode) {
      setRegencies([]);
      return;
    }
    let active = true;
    setLoadingLevel('regencies');
    fetchIndonesiaRegions('regencies', provinceCode)
      .then((list) => {
        if (active) setRegencies(list);
      })
      .finally(() => {
        if (active) setLoadingLevel(null);
      });
    return () => {
      active = false;
    };
  }, [countryCode, pickerOpen, provinceCode]);

  useEffect(() => {
    if (!pickerOpen || countryCode !== 'ID' || !regencyCode) {
      setDistricts([]);
      return;
    }
    let active = true;
    setLoadingLevel('districts');
    fetchIndonesiaRegions('districts', regencyCode)
      .then((list) => {
        if (active) setDistricts(list);
      })
      .finally(() => {
        if (active) setLoadingLevel(null);
      });
    return () => {
      active = false;
    };
  }, [countryCode, pickerOpen, regencyCode]);

  useEffect(() => {
    if (!pickerOpen || countryCode !== 'ID' || !districtCode) {
      setVillages([]);
      return;
    }
    let active = true;
    setLoadingLevel('villages');
    fetchIndonesiaRegions('villages', districtCode)
      .then((list) => {
        if (active) setVillages(list);
      })
      .finally(() => {
        if (active) setLoadingLevel(null);
      });
    return () => {
      active = false;
    };
  }, [countryCode, districtCode, pickerOpen]);

  const openPicker = () => {
    setGeoError(null);
    const activeLoc = monitor?.location;
    const cc = activeLoc?.countryCode || savedPref.countryCode || 'ID';
    setCountryCode(cc);
    const foundCountry = COUNTRY_OPTIONS.find((c) => c.code === cc);
    setCountryName(foundCountry?.name || activeLoc?.country || savedPref.country || 'Indonesia');
    setProvinceCode('');
    setRegencyCode('');
    setDistrictCode('');
    setProvinceName(activeLoc?.province || savedPref.province || '');
    setRegencyName(activeLoc?.regency || savedPref.regency || '');
    setDistrictName(activeLoc?.district || savedPref.district || '');
    setVillageName(activeLoc?.village || savedPref.village || '');
    setPickerOpen(true);
  };

  // STRICT ON-DEMAND GEOLOCATION: ONLY runs when user explicitly clicks this button.
  // Uses enableHighAccuracy: false so Android 12+ Approximate/Coarse location works cleanly.
  const handleUseMyLocation = () => {
    setGeoError(null);
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGeoError(
        lang === 'id'
          ? 'Browser Anda tidak mendukung fitur geolokasi. Silakan pilih lokasi secara manual di bawah.'
          : 'Your browser does not support geolocation. Please choose your location manually below.'
      );
      return;
    }

    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGeoBusy(false);
        const lat = Math.round(position.coords.latitude * 1000) / 1000;
        const lon = Math.round(position.coords.longitude * 1000) / 1000;
        const nextPref: SavedLocationPreference = {
          mode: 'coords',
          country: '',
          countryCode: '',
          province: '',
          regency: '',
          district: '',
          village: '',
          lat,
          lon,
        };
        saveLocationPreference(nextPref);
        setSavedPref(nextPref);
        setPickerOpen(false);
      },
      (geoErr) => {
        setGeoBusy(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setGeoError(
            lang === 'id'
              ? 'Izin lokasi ditolak. Tidak masalah — Anda tetap dapat memilih lokasi manual lewat kolom negara hingga desa di bawah.'
              : 'Location permission was declined. You can select your location manually using the fields below.'
          );
        } else if (geoErr.code === geoErr.TIMEOUT) {
          setGeoError(
            lang === 'id'
              ? 'Permintaan lokasi habis waktu. Coba lagi atau pilih lokasi manual di bawah.'
              : 'Location request timed out. Try again or pick a location manually below.'
          );
        } else {
          setGeoError(
            lang === 'id'
              ? 'Lokasi perangkat tidak tersedia saat ini. Silakan pilih lokasi manual.'
              : 'Device location is currently unavailable. Please choose manually.'
          );
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 300000,
      }
    );
  };

  const handleApplyStructuredLocation = (e: FormEvent) => {
    e.preventDefault();
    const selectedCountry =
      COUNTRY_OPTIONS.find((c) => c.code === countryCode)?.name || countryName || 'Indonesia';
    const nextPref: SavedLocationPreference = {
      mode: 'structured',
      country: selectedCountry,
      countryCode: countryCode || 'ID',
      province: provinceName.trim(),
      regency: regencyName.trim(),
      district: districtName.trim(),
      village: villageName.trim(),
    };
    saveLocationPreference(nextPref);
    setSavedPref(nextPref);
    setPickerOpen(false);
  };

  const aqiMeta = useMemo(() => {
    const cat = monitor?.airQuality.aqiCategory || 'good';
    const labels: Record<
      RealTimeCarbonMonitorData['airQuality']['aqiCategory'],
      { id: string; en: string; cls: string }
    > = {
      good: { id: 'Baik', en: 'Good', cls: 'text-emerald-700 dark:text-emerald-400' },
      moderate: { id: 'Sedang', en: 'Moderate', cls: 'text-amber-700 dark:text-amber-400' },
      unhealthy_sensitive: {
        id: 'Kurang Sehat (Sensitif)',
        en: 'Unhealthy for Sensitive',
        cls: 'text-orange-700 dark:text-orange-400',
      },
      unhealthy: { id: 'Tidak Sehat', en: 'Unhealthy', cls: 'text-rose-700 dark:text-rose-400' },
      very_unhealthy: {
        id: 'Sangat Tidak Sehat',
        en: 'Very Unhealthy',
        cls: 'text-rose-800 dark:text-rose-300',
      },
      hazardous: { id: 'Berbahaya', en: 'Hazardous', cls: 'text-rose-900 dark:text-rose-200' },
    };
    return labels[cat];
  }, [monitor?.airQuality.aqiCategory]);

  const hourlyBars = useMemo(() => {
    if (!monitor?.hourly24h?.length) return [];
    // Sample every 2 hours for 12 crisp bars
    return monitor.hourly24h.filter((_, idx) => idx % 2 === 0).slice(0, 12);
  }, [monitor?.hourly24h]);

  const barScale = useMemo(() => {
    const values = hourlyBars
      .map((pt) => (chartMetric === 'co2' ? pt.co2Ppm : pt.usAqi))
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    if (values.length === 0) return { min: 0, max: 100 };
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    if (chartMetric === 'co2') {
      const floor = Math.max(350, Math.floor(rawMin - 12));
      const ceil = Math.max(floor + 30, Math.ceil(rawMax + 10));
      return { min: floor, max: ceil };
    }
    return { min: 0, max: Math.max(60, Math.ceil(rawMax * 1.15)) };
  }, [chartMetric, hourlyBars]);

  const gridAlreadyApplied =
    monitor &&
    activeGridName === monitor.gridIntensity.gridName &&
    Math.abs(activeElectricityFactor - monitor.gridIntensity.kgCo2PerKwh) < 0.001;

  return (
    <section className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 sm:p-6 space-y-5">
      {/* Top Location & Weather Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#232732]">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              {lang === 'id' ? 'Pemantau Karbon & Udara Real-Time' : 'Real-Time Carbon & Air Monitor'}
            </span>
            <span aria-hidden="true">·</span>
            <span>Open-Meteo CAMS</span>
            {monitor && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[11px]">
                  {monitor.location.lat.toFixed(2)}°, {monitor.location.lon.toFixed(2)}°
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
              {monitor
                ? monitor.location.displayLabel
                : lang === 'id'
                  ? 'Memuat data wilayah...'
                  : 'Loading regional data...'}
            </h2>
          </div>

          {monitor && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {monitor.weather.temperatureC !== null && (
                <span className="inline-flex items-center gap-1">
                  <CloudSun className="w-3.5 h-3.5 text-slate-400" />
                  {monitor.weather.temperatureC.toFixed(1)}°C
                </span>
              )}
              {monitor.weather.humidityPct !== null && (
                <span>RH {Math.round(monitor.weather.humidityPct)}%</span>
              )}
              {monitor.weather.windSpeedKmh !== null && (
                <span className="inline-flex items-center gap-1">
                  <Wind className="w-3.5 h-3.5 text-slate-400" />
                  {monitor.weather.windSpeedKmh.toFixed(1)} km/h
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openPicker}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{lang === 'id' ? 'Pilih Lokasi / Lokasi Saya' : 'Change / My Location'}</span>
          </button>
          <button
            type="button"
            disabled={refreshing || loading}
            onClick={() => void loadMonitorData(savedPref, true)}
            aria-label={lang === 'id' ? 'Muat ulang pemantau' : 'Refresh monitor'}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#2A303E] hover:border-emerald-600/60 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{lang === 'id' ? 'Perbarui' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={openPicker}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            {lang === 'id' ? 'Ubah Lokasi' : 'Change Location'}
          </button>
        </div>
      )}

      {/* 4 Key Metrics Grid */}
      {loading && !monitor ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-28 rounded-lg bg-slate-100 dark:bg-[#1A1F29] animate-pulse"
            />
          ))}
        </div>
      ) : monitor ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* CO2 ppm */}
            <div className="p-4 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#232732] space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'id' ? 'CO₂ Atmosfer Lokal' : 'Local Atmospheric CO₂'}
              </p>
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {monitor.airQuality.co2Ppm !== null ? Math.round(monitor.airQuality.co2Ppm) : '—'}
                </span>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">ppm</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                CO:{' '}
                {monitor.airQuality.coUgM3 !== null
                  ? `${Math.round(monitor.airQuality.coUgM3)} µg/m³`
                  : '—'}
              </p>
            </div>

            {/* US AQI */}
            <div className="p-4 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#232732] space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'id' ? 'Indeks Kualitas Udara (US AQI)' : 'Air Quality Index (US AQI)'}
              </p>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {monitor.airQuality.usAqi !== null ? Math.round(monitor.airQuality.usAqi) : '—'}
                </span>
                <span className={`text-xs font-semibold ${aqiMeta.cls}`}>
                  {aqiMeta[lang]}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                EU AQI:{' '}
                {monitor.airQuality.europeanAqi !== null
                  ? Math.round(monitor.airQuality.europeanAqi)
                  : '—'}
              </p>
            </div>

            {/* PM2.5 / PM10 / NO2 */}
            <div className="p-4 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#232732] space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'id' ? 'Partikulat Halus PM2.5' : 'Fine Particulate PM2.5'}
              </p>
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {monitor.airQuality.pm25 !== null ? monitor.airQuality.pm25.toFixed(1) : '—'}
                </span>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">µg/m³</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                PM10: {monitor.airQuality.pm10 !== null ? monitor.airQuality.pm10.toFixed(1) : '—'} ·
                NO₂: {monitor.airQuality.no2 !== null ? monitor.airQuality.no2.toFixed(1) : '—'}
              </p>
            </div>

            {/* Regional Electricity Grid Carbon Intensity */}
            <div className="p-4 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#232732] flex flex-col justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{lang === 'id' ? 'Intensitas Listrik Wilayah' : 'Regional Grid Intensity'}</span>
                </p>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {monitor.gridIntensity.gco2PerKwh}
                  </span>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    gCO₂e/kWh
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate" title={monitor.gridIntensity.gridName}>
                  {monitor.gridIntensity.gridName}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onApplyGridFactor(
                    monitor.gridIntensity.kgCo2PerKwh,
                    monitor.gridIntensity.gridName
                  )
                }
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                  gridAlreadyApplied
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                    : 'bg-slate-900 hover:bg-slate-800 dark:bg-emerald-500/20 dark:hover:bg-emerald-500/30 text-white dark:text-emerald-300'
                }`}
              >
                {gridAlreadyApplied && <Check className="w-3 h-3" />}
                <span>
                  {gridAlreadyApplied
                    ? lang === 'id'
                      ? 'Aktif di Kalkulator Manual'
                      : 'Applied to Calculator'
                    : lang === 'id'
                      ? 'Terapkan ke Kalkulator'
                      : 'Apply to Calculator'}
                </span>
              </button>
            </div>
          </div>

          {/* 24-Hour Mini Trend Bar Strip */}
          {hourlyBars.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-[#1E232D] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {lang === 'id' ? 'Profil 24 Jam Terakhir (Per 2 Jam)' : '24-Hour Local Profile (2h steps)'}
                </p>
                <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-[#191D26] border border-slate-200/80 dark:border-[#262B38] text-[11px]">
                  <button
                    type="button"
                    onClick={() => setChartMetric('co2')}
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                      chartMetric === 'co2'
                        ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    CO₂ (ppm)
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMetric('aqi')}
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                      chartMetric === 'aqi'
                        ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    US AQI
                  </button>
                </div>
              </div>

              <div className="h-24 flex items-end gap-1.5 sm:gap-2">
                {hourlyBars.map((pt) => {
                  const val = chartMetric === 'co2' ? pt.co2Ppm : pt.usAqi;
                  const pct =
                    val !== null
                      ? Math.max(
                          12,
                          Math.min(100, ((val - barScale.min) / (barScale.max - barScale.min)) * 100)
                        )
                      : 12;
                  const hourLabel = pt.time.slice(11, 16);
                  const barTone =
                    chartMetric === 'aqi' && val !== null && val > 100
                      ? 'bg-rose-500/85'
                      : chartMetric === 'aqi' && val !== null && val > 50
                        ? 'bg-amber-500/85'
                        : 'bg-emerald-600/85 dark:bg-emerald-500/85';
                  return (
                    <div
                      key={pt.time}
                      className="flex-1 flex flex-col items-center gap-1 min-w-0"
                      title={`${hourLabel} · ${val !== null ? Math.round(val) : '—'} ${
                        chartMetric === 'co2' ? 'ppm' : 'AQI'
                      }`}
                    >
                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums hidden sm:inline">
                        {val !== null ? Math.round(val) : '—'}
                      </span>
                      <div className="w-full h-14 bg-slate-100 dark:bg-[#1A1F29] rounded-sm flex items-end overflow-hidden">
                        <div className={`w-full rounded-t-sm ${barTone}`} style={{ height: `${pct}%` }} />
                      </div>
                      <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                        {hourLabel.slice(0, 2)}h
                      </span>
                    </div>
                  );
                })}
              </div>

              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                {lang === 'id'
                  ? 'Izin lokasi perangkat tidak pernah diminta otomatis saat menjelajah green.vz.gay — hanya saat Anda menekan tombol "Gunakan Lokasi Saya" di modal lokasi.'
                  : 'Device location is never requested automatically while browsing green.vz.gay—only when you explicitly click "Use My Current Location".'}
              </p>
            </div>
          )}
        </>
      ) : null}

      {/* Weather-Widget-Style 5-Level Location Picker Modal */}
      {pickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'id' ? 'Pilih Lokasi Pemantau Karbon' : 'Select Carbon Monitor Location'}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] shadow-2xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200 dark:border-[#232732]">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {lang === 'id' ? 'Pilih Lokasi Pemantau Karbon' : 'Select Monitor Location'}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {lang === 'id'
                    ? 'Pilih wilayah secara terstruktur (Negara hingga Desa) atau gunakan lokasi perkiraan perangkat Anda.'
                    : 'Choose a structured region (Country down to Village) or use your device approximate location.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label={lang === 'id' ? 'Tutup' : 'Close'}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Explicit On-Demand Geolocation Trigger (Android 12+ Approximate/Coarse Friendly) */}
            <div className="p-4 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200 dark:border-[#232732] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  {lang === 'id' ? 'Mode Lokasi Saya Sekarang' : 'My Current Location Mode'}
                </span>
                <button
                  type="button"
                  disabled={geoBusy}
                  onClick={handleUseMyLocation}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  {geoBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Crosshair className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {geoBusy
                      ? lang === 'id'
                        ? 'Meminta Izin Lokasi...'
                        : 'Requesting Location...'
                      : lang === 'id'
                        ? 'Gunakan Lokasi Saya'
                        : 'Use My Location'}
                  </span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {lang === 'id'
                  ? 'Mendukung opsi "Lokasi Perkiraan" di Android 12+ (akurasi rendah / hemat privasi). Koordinat dibulatkan ~110 m dan hanya dipakai untuk membaca data Open-Meteo.'
                  : 'Supports Android 12+ "Approximate Location" (privacy-friendly coarse mode). Coordinates are rounded to ~110 m solely to query Open-Meteo.'}
              </p>
              {geoError && (
                <p className="text-xs text-rose-600 dark:text-rose-400 leading-relaxed">
                  {geoError}
                </p>
              )}
            </div>

            {/* 5-Level Structured Location Form */}
            <form onSubmit={handleApplyStructuredLocation} className="space-y-3.5">
              {/* 1. Negara */}
              <div>
                <label
                  htmlFor="loc-country"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  1. {lang === 'id' ? 'Negara' : 'Country'}
                </label>
                <select
                  id="loc-country"
                  value={countryCode}
                  onChange={(e) => {
                    const nextCode = e.target.value;
                    const found = COUNTRY_OPTIONS.find((c) => c.code === nextCode);
                    setCountryCode(nextCode);
                    setCountryName(found?.name || nextCode);
                    setProvinceCode('');
                    setProvinceName('');
                    setRegencyCode('');
                    setRegencyName('');
                    setDistrictCode('');
                    setDistrictName('');
                    setVillageName('');
                  }}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                >
                  {COUNTRY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Negara Bagian / Provinsi */}
              <div>
                <label
                  htmlFor="loc-province"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  2. {lang === 'id' ? 'Negara Bagian / Provinsi' : 'State / Province'}
                  {loadingLevel === 'provinces' && (
                    <span className="ml-2 text-[11px] text-emerald-600 dark:text-emerald-400">
                      ({lang === 'id' ? 'memuat...' : 'loading...'})
                    </span>
                  )}
                </label>
                {countryCode === 'ID' && provinces.length > 0 ? (
                  <select
                    id="loc-province"
                    value={provinceCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      const found = provinces.find((p) => p.code === code);
                      setProvinceCode(code);
                      setProvinceName(found?.name || '');
                      setRegencyCode('');
                      setRegencyName('');
                      setDistrictCode('');
                      setDistrictName('');
                      setVillageName('');
                    }}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                  >
                    <option value="">
                      {provinceName
                        ? `${provinceName} (${lang === 'id' ? 'pilih untuk ubah' : 'pick to change'})`
                        : lang === 'id'
                          ? '— Pilih Provinsi —'
                          : '— Select Province —'}
                    </option>
                    {provinces.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="loc-province"
                    type="text"
                    value={provinceName}
                    onChange={(e) => setProvinceName(e.target.value)}
                    placeholder={
                      countryCode === 'ID'
                        ? 'Contoh: Jawa Barat / DKI Jakarta'
                        : 'Example: California / Selangor / Tokyo'
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                  />
                )}
              </div>

              {/* 3. Kabupaten / Kota */}
              <div>
                <label
                  htmlFor="loc-regency"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  3. {lang === 'id' ? 'Kabupaten / Kota' : 'City / Regency'}
                  {loadingLevel === 'regencies' && (
                    <span className="ml-2 text-[11px] text-emerald-600 dark:text-emerald-400">
                      ({lang === 'id' ? 'memuat...' : 'loading...'})
                    </span>
                  )}
                </label>
                {countryCode === 'ID' && regencies.length > 0 ? (
                  <select
                    id="loc-regency"
                    value={regencyCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      const found = regencies.find((r) => r.code === code);
                      setRegencyCode(code);
                      setRegencyName(found?.name || '');
                      setDistrictCode('');
                      setDistrictName('');
                      setVillageName('');
                    }}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                  >
                    <option value="">
                      {lang === 'id' ? '— Pilih Kabupaten / Kota —' : '— Select City / Regency —'}
                    </option>
                    {regencies.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="loc-regency"
                    type="text"
                    value={regencyName}
                    onChange={(e) => setRegencyName(e.target.value)}
                    placeholder={
                      countryCode === 'ID'
                        ? 'Contoh: Kota Bandung / Kab. Bogor'
                        : 'Example: San Francisco / Kuala Lumpur'
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                  />
                )}
              </div>

              {/* 4. Kecamatan */}
              <div>
                <label
                  htmlFor="loc-district"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  4. {lang === 'id' ? 'Kecamatan' : 'District / Sub-district'}
                  {loadingLevel === 'districts' && (
                    <span className="ml-2 text-[11px] text-emerald-600 dark:text-emerald-400">
                      ({lang === 'id' ? 'memuat...' : 'loading...'})
                    </span>
                  )}
                </label>
                {countryCode === 'ID' && districts.length > 0 ? (
                  <select
                    id="loc-district"
                    value={districtCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      const found = districts.find((d) => d.code === code);
                      setDistrictCode(code);
                      setDistrictName(found?.name || '');
                      setVillageName('');
                    }}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                  >
                    <option value="">
                      {lang === 'id' ? '— Pilih Kecamatan —' : '— Select District —'}
                    </option>
                    {districts.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="loc-district"
                    type="text"
                    value={districtName}
                    onChange={(e) => setDistrictName(e.target.value)}
                    placeholder={
                      countryCode === 'ID'
                        ? 'Contoh: Coblong / Gambir'
                        : 'Example: Downtown / District'
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                  />
                )}
              </div>

              {/* 5. Desa / Kelurahan (Opsional) */}
              <div>
                <label
                  htmlFor="loc-village"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  5.{' '}
                  {lang === 'id'
                    ? 'Desa / Kelurahan (Opsional)'
                    : 'Village / Neighborhood (Optional)'}
                  {loadingLevel === 'villages' && (
                    <span className="ml-2 text-[11px] text-emerald-600 dark:text-emerald-400">
                      ({lang === 'id' ? 'memuat...' : 'loading...'})
                    </span>
                  )}
                </label>
                {countryCode === 'ID' && villages.length > 0 ? (
                  <select
                    id="loc-village"
                    value={villageName}
                    onChange={(e) => setVillageName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                  >
                    <option value="">
                      {lang === 'id'
                        ? '— Lewati / Seluruh Kecamatan —'
                        : '— Skip / Entire District —'}
                    </option>
                    {villages.map((v) => (
                      <option key={v.code} value={v.name}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="loc-village"
                    type="text"
                    value={villageName}
                    onChange={(e) => setVillageName(e.target.value)}
                    placeholder={lang === 'id' ? 'Opsional: nama desa / kelurahan' : 'Optional'}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                  />
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#2A303E] rounded-lg cursor-pointer"
                >
                  {lang === 'id' ? 'Batal' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg cursor-pointer"
                >
                  {lang === 'id' ? 'Terapkan Lokasi' : 'Apply Location'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
