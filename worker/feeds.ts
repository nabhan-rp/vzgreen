export type FeedScope = 'national_gov' | 'national_conservation' | 'international';

export interface OfficialFeedItem {
  id: string;
  sourceId: string;
  sourceName: string;
  scope: FeedScope;
  title: string;
  summary: string;
  url: string;
  publishedAt: string;
  category: string;
}

export interface OfficialFeedSourceStatus {
  id: string;
  name: string;
  scope: FeedScope;
  portalUrl: string;
  status: 'live' | 'unavailable';
  count: number;
}

export interface OfficialFeedsResponse {
  fetchedAt: string;
  items: OfficialFeedItem[];
  sources: OfficialFeedSourceStatus[];
}

interface FeedSourceDef {
  id: string;
  name: string;
  scope: FeedScope;
  portalUrl: string;
  endpoint: string;
  kind: 'rss' | 'bmkg_json' | 'reliefweb_json';
  category: string;
  limit: number;
}

// Daftar sumber HTTPS resmi yang dikunci di sisi server (anti-SSRF; tidak pernah menerima URL dari klien)
const OFFICIAL_FEED_SOURCES: FeedSourceDef[] = [
  {
    id: 'ksdae-bksda',
    name: 'KSDAE / BBKSDA (Kementerian Kehutanan RI)',
    scope: 'national_gov',
    portalUrl: 'https://ksdae.kehutanan.go.id',
    endpoint: 'https://bbksdasulsel.ksdae.kehutanan.go.id/en/rss/latest-posts',
    kind: 'rss',
    category: 'Konservasi & BKSDA',
    limit: 5,
  },
  {
    id: 'bmkg-tews',
    name: 'BMKG Indonesia (Info Gempa & Pesisir)',
    scope: 'national_gov',
    portalUrl: 'https://www.bmkg.go.id',
    endpoint: 'https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json',
    kind: 'bmkg_json',
    category: 'Peringatan BMKG',
    limit: 4,
  },
  {
    id: 'bnpb-basarnas-idn',
    name: 'BNPB / Basarnas · Pemantauan Bencana Indonesia (ReliefWeb)',
    scope: 'national_gov',
    portalUrl: 'https://www.bnpb.go.id',
    endpoint:
      'https://api.reliefweb.int/v1/reports?appname=vzgreen&filter[field]=country.iso3&filter[value]=IDN&limit=5&preset=latest',
    kind: 'reliefweb_json',
    category: 'Kebencanaan & SAR',
    limit: 5,
  },
  {
    id: 'mongabay-id',
    name: 'Mongabay Indonesia',
    scope: 'national_conservation',
    portalUrl: 'https://www.mongabay.co.id',
    endpoint: 'https://www.mongabay.co.id/feed/',
    kind: 'rss',
    category: 'Konservasi Nusantara',
    limit: 6,
  },
  {
    id: 'mongabay-global-idn',
    name: 'Mongabay Global · Indonesia Desk',
    scope: 'international',
    portalUrl: 'https://news.mongabay.com',
    endpoint: 'https://news.mongabay.com/feed/?post_type=post&location=indonesia',
    kind: 'rss',
    category: 'Global Conservation',
    limit: 5,
  },
  {
    id: 'unep-global',
    name: 'UN Environment Programme (UNEP)',
    scope: 'international',
    portalUrl: 'https://www.unep.org',
    endpoint: 'https://www.unep.org/news-and-stories/rss.xml',
    kind: 'rss',
    category: 'UN Environment',
    limit: 5,
  },
];

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&#8216;|&#8217;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#8211;|&#8212;/g, '–')
    .replace(/&#(\d+);/g, (_m, code) => {
      const num = Number(code);
      return Number.isFinite(num) && num >= 32 && num <= 126 ? String.fromCharCode(num) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeSafeExternalUrl(raw: string, fallback: string): string {
  const cleaned = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
  if (!cleaned) return fallback;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function normalizeIsoDate(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return new Date().toISOString();
  const parsed = Date.parse(cleaned);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString();
  }
  return new Date().toISOString();
}

function extractXmlTag(block: string, tagName: string): string {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(re);
  return match ? match[1] : '';
}

function parseRssOrAtom(xml: string, source: FeedSourceDef): OfficialFeedItem[] {
  const items: OfficialFeedItem[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  const entryMatches = itemMatches.length > 0 ? itemMatches : xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];

  for (let i = 0; i < Math.min(entryMatches.length, source.limit); i++) {
    const block = entryMatches[i];
    const title = decodeHtmlEntities(extractXmlTag(block, 'title')).slice(0, 180);
    if (!title) continue;

    let rawLink = extractXmlTag(block, 'link');
    if (!rawLink) {
      const atomLinkMatch = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*>/i);
      rawLink = atomLinkMatch ? atomLinkMatch[1] : '';
    }
    const url = sanitizeSafeExternalUrl(rawLink, source.portalUrl);

    const rawDesc =
      extractXmlTag(block, 'description') ||
      extractXmlTag(block, 'summary') ||
      extractXmlTag(block, 'content:encoded') ||
      '';
    const summary = decodeHtmlEntities(rawDesc).slice(0, 240);

    const rawDate =
      extractXmlTag(block, 'pubDate') ||
      extractXmlTag(block, 'published') ||
      extractXmlTag(block, 'updated') ||
      extractXmlTag(block, 'dc:date') ||
      '';

    items.push({
      id: `${source.id}-${i}-${title.slice(0, 24).replace(/[^a-zA-Z0-9]/g, '')}`,
      sourceId: source.id,
      sourceName: source.name,
      scope: source.scope,
      title,
      summary:
        summary ||
        `Publikasi terbaru dari ${source.name}. Buka tautan resmi untuk membaca laporan lengkap.`,
      url,
      publishedAt: normalizeIsoDate(rawDate),
      category: source.category,
    });
  }

  return items;
}

function parseBmkgJson(data: unknown, source: FeedSourceDef): OfficialFeedItem[] {
  const root = data as {
    Infogempa?: {
      gempa?: Array<{
        Tanggal?: string;
        Jam?: string;
        DateTime?: string;
        Magnitude?: string;
        Kedalaman?: string;
        Wilayah?: string;
        Potensi?: string;
        Lintang?: string;
        Bujur?: string;
      }>;
    };
  };
  const list = root?.Infogempa?.gempa;
  if (!Array.isArray(list)) return [];

  return list.slice(0, source.limit).map((g, idx) => {
    const mag = g.Magnitude || '?';
    const wilayah = g.Wilayah || 'Wilayah Indonesia';
    const kedalaman = g.Kedalaman || '-';
    const potensi = g.Potensi || 'Pemantauan BMKG';
    const waktu = [g.Tanggal, g.Jam].filter(Boolean).join(' ');
    return {
      id: `${source.id}-${idx}-${g.DateTime || idx}`,
      sourceId: source.id,
      sourceName: source.name,
      scope: source.scope,
      title: `Info Gempa BMKG M ${mag} · ${wilayah}`,
      summary: `Kedalaman ${kedalaman} (${g.Lintang || ''}, ${g.Bujur || ''}). ${potensi}. Waktu: ${waktu}.`,
      url: 'https://www.bmkg.go.id/gempabumi-dirasakan.html',
      publishedAt: normalizeIsoDate(g.DateTime || ''),
      category: source.category,
    };
  });
}

function parseReliefWebJson(data: unknown, source: FeedSourceDef): OfficialFeedItem[] {
  const root = data as {
    data?: Array<{
      id?: string | number;
      fields?: {
        title?: string;
        url?: string;
        date?: { created?: string; original?: string };
        source?: Array<{ shortname?: string; name?: string }>;
      };
    }>;
  };
  const list = root?.data;
  if (!Array.isArray(list)) return [];

  return list.slice(0, source.limit).map((row, idx) => {
    const title = decodeHtmlEntities(row.fields?.title || 'Pembaruan Kebencanaan Indonesia').slice(
      0,
      180
    );
    const orgNames = (row.fields?.source || [])
      .map((s) => s.shortname || s.name)
      .filter(Boolean)
      .slice(0, 2)
      .join(', ');
    return {
      id: `${source.id}-${row.id ?? idx}`,
      sourceId: source.id,
      sourceName: orgNames ? `${orgNames} · ReliefWeb IDN` : source.name,
      scope: source.scope,
      title,
      summary: orgNames
        ? `Laporan kebencanaan & respons darurat Indonesia dari ${orgNames} (BNPB/Basarnas/mitra kemanusiaan).`
        : 'Pembaruan situasi kebencanaan, lingkungan, dan operasi darurat wilayah Indonesia.',
      url: sanitizeSafeExternalUrl(row.fields?.url || '', source.portalUrl),
      publishedAt: normalizeIsoDate(row.fields?.date?.created || row.fields?.date?.original || ''),
      category: source.category,
    };
  });
}

async function fetchSingleSource(
  source: FeedSourceDef
): Promise<{ status: OfficialFeedSourceStatus; items: OfficialFeedItem[] }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    let res: Response;
    try {
      res = await fetch(source.endpoint, {
        method: 'GET',
        headers: {
          Accept:
            source.kind === 'rss'
              ? 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.1'
              : 'application/json',
          'User-Agent': 'VZGreen-FeedAggregator/1.0 (+https://green.vz.gay/feeds)',
        },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    let items: OfficialFeedItem[] = [];
    if (source.kind === 'rss') {
      const xml = await res.text();
      items = parseRssOrAtom(xml, source);
    } else if (source.kind === 'bmkg_json') {
      const json = await res.json();
      items = parseBmkgJson(json, source);
    } else if (source.kind === 'reliefweb_json') {
      const json = await res.json();
      items = parseReliefWebJson(json, source);
    }

    return {
      status: {
        id: source.id,
        name: source.name,
        scope: source.scope,
        portalUrl: source.portalUrl,
        status: items.length > 0 ? 'live' : 'unavailable',
        count: items.length,
      },
      items,
    };
  } catch {
    return {
      status: {
        id: source.id,
        name: source.name,
        scope: source.scope,
        portalUrl: source.portalUrl,
        status: 'unavailable',
        count: 0,
      },
      items: [],
    };
  }
}

export async function aggregateOfficialFeeds(): Promise<OfficialFeedsResponse> {
  const results = await Promise.all(OFFICIAL_FEED_SOURCES.map((src) => fetchSingleSource(src)));
  const sources = results.map((r) => r.status);
  const items = results
    .flatMap((r) => r.items)
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, 36);

  return {
    fetchedAt: new Date().toISOString(),
    items,
    sources,
  };
}
