import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  Globe2,
  PhoneCall,
  RefreshCw,
  Rss,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { OFFICIAL_CONSERVATION_PORTALS, type OfficialPortalItem } from '../data/greenData';
import { UI_COPY, type Language } from '../data/i18n';
import { fetchOfficialFeeds, type OfficialFeedItem, type OfficialFeedsPayload } from '../lib/api';

interface FeedsViewProps {
  lang: Language;
  onNavigate: (to: string) => void;
}

type ScopeFilter = 'all' | 'national_gov' | 'national_conservation' | 'international';

function formatPublishedDate(iso: string, lang: Language): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso.slice(0, 10);
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin >= 0 && diffMin < 60) {
    return lang === 'id' ? `${Math.max(1, diffMin)} mnt lalu` : `${Math.max(1, diffMin)}m ago`;
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr >= 1 && diffHr < 24) {
    return lang === 'id' ? `${diffHr} jam lalu` : `${diffHr}h ago`;
  }
  return new Date(ts).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function FeedsView({ lang, onNavigate }: FeedsViewProps) {
  const t = UI_COPY[lang].feeds;
  const [payload, setPayload] = useState<OfficialFeedsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scope, setScope] = useState<ScopeFilter>('all');
  const [query, setQuery] = useState('');

  const loadFeeds = async (forceRefresh = false) => {
    if (forceRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await fetchOfficialFeeds(forceRefresh);
      setPayload(data);
    } catch {
      setError(t.loadError);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadFeeds(false);
  }, []);

  const filteredItems = useMemo(() => {
    if (!payload) return [];
    const q = query.trim().toLowerCase();
    return payload.items.filter((item: OfficialFeedItem) => {
      if (scope !== 'all' && item.scope !== scope) return false;
      if (!q) return true;
      const hay = `${item.title} ${item.summary} ${item.sourceName} ${item.category}`.toLowerCase();
      return hay.includes(q);
    });
  }, [payload, query, scope]);

  const filteredPortals = useMemo(() => {
    return OFFICIAL_CONSERVATION_PORTALS.filter((portal: OfficialPortalItem) =>
      scope === 'all' ? true : portal.scope === scope
    );
  }, [scope]);

  const scopeLabels: Record<ScopeFilter, string> = {
    all: t.scopes.all,
    national_gov: t.scopes.national_gov,
    national_conservation: t.scopes.national_conservation,
    international: t.scopes.international,
  };

  const getScopeAccent = (itemScope: OfficialFeedItem['scope']) => {
    if (itemScope === 'national_gov') return 'text-rose-700 dark:text-rose-400';
    if (itemScope === 'national_conservation') return 'text-emerald-700 dark:text-emerald-400';
    return 'text-sky-700 dark:text-sky-400';
  };

  const leadItem = filteredItems[0] ?? null;
  const restItems = filteredItems.slice(1);

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-8">
      {/* Header & Refresh Bar */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-3xl">
          <div className="flex items-center gap-2 text-xs font-mono text-emerald-700 dark:text-emerald-400">
            <Rss className="w-3.5 h-3.5" />
            <span>{t.eyebrow}</span>
          </div>
          <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            {t.title}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {payload?.fetchedAt && (
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {t.updatedLabel} {formatPublishedDate(payload.fetchedAt, lang)}
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadFeeds(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#13161C] border border-slate-300 dark:border-[#2A303E] hover:border-emerald-600 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? t.refreshing : t.refreshButton}</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-[#232732]">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#151922] border border-slate-200/80 dark:border-[#232732]">
          {(['all', 'national_gov', 'national_conservation', 'international'] as ScopeFilter[]).map(
            (key) => {
              const active = scope === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setScope(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {scopeLabels[key]}
                </button>
              );
            }
          )}
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-white dark:bg-[#13161C] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
          />
        </div>
      </div>

      {/* Source Health Strip */}
      {payload && payload.sources.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-700 dark:text-slate-300">{t.sourcesLabel}:</span>
          {payload.sources.map((src) => (
            <a
              key={src.id}
              href={src.portalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <span
                className={
                  src.status === 'live'
                    ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                    : 'text-slate-400 dark:text-slate-500'
                }
              >
                {src.name}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                ({src.count})
              </span>
            </a>
          ))}
        </div>
      )}

      {/* Main 12-Column Layout: Live Feed + Official Portals Directory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left 8 Columns: Real-Time Aggregated Headlines */}
        <div className="lg:col-span-8 space-y-5">
          {loading ? (
            <div className="space-y-4">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-3"
                >
                  <div className="h-3.5 w-48 rounded bg-slate-200/70 dark:bg-[#1C212D] animate-pulse" />
                  <div className="h-5 w-4/5 rounded bg-slate-200/80 dark:bg-[#222836] animate-pulse" />
                  <div className="h-4 w-full rounded bg-slate-200/60 dark:bg-[#191E28] animate-pulse" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-3">
              <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.fallbackHint}</p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-8 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] text-center space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {t.emptyState}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.fallbackHint}</p>
            </div>
          ) : (
            <>
              {/* Featured Lead Headline */}
              {leadItem && (
                <article className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] hover:border-emerald-600/60 transition-colors space-y-3">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span className={`font-semibold ${getScopeAccent(leadItem.scope)}`}>
                      {leadItem.sourceName}
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">{leadItem.category}</span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <span className="font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                      {formatPublishedDate(leadItem.publishedAt, lang)}
                    </span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
                    <a
                      href={leadItem.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
                    >
                      {leadItem.title}
                    </a>
                  </h2>
                  {leadItem.summary && (
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-[68ch]">
                      {leadItem.summary}
                    </p>
                  )}
                  <div className="pt-1">
                    <a
                      href={leadItem.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      <span>{t.readSource}</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </a>
                  </div>
                </article>
              )}

              {/* Editorial Chronological List */}
              <div className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] divide-y divide-slate-200/80 dark:divide-[#232732]">
                {restItems.map((item) => (
                  <article
                    key={item.id}
                    className="p-5 hover:bg-slate-50/70 dark:hover:bg-[#171B24]/70 transition-colors space-y-2"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className={`font-semibold ${getScopeAccent(item.scope)}`}>
                        {item.sourceName}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                        ·
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">{item.category}</span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                        ·
                      </span>
                      <span className="font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                        {formatPublishedDate(item.publishedAt, lang)}
                      </span>
                    </div>

                    <h3 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-snug">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors inline-flex items-baseline gap-1.5"
                      >
                        <span>{item.title}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 shrink-0 text-slate-400 inline" />
                      </a>
                    </h3>

                    {item.summary && (
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-[70ch]">
                        {item.summary}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Right 4 Columns: Official Portals & Emergency Contacts Directory */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
            <div className="pb-3 border-b border-slate-200 dark:border-[#232732]">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {t.directoryTitle}
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {t.directorySubtitle}
              </p>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-[#1E232D]">
              {filteredPortals.map((portal) => (
                <div key={portal.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={portal.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white hover:text-emerald-700 dark:hover:text-emerald-400 inline-flex items-center gap-1 transition-colors"
                    >
                      <span>{portal.name}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    </a>
                    {portal.hotline && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-rose-700 dark:text-rose-400 whitespace-nowrap shrink-0">
                        <PhoneCall className="w-3 h-3" />
                        <span>{portal.hotline}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {portal.role[lang]}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Direct Ecology Report CTA */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-3">
            <div className="flex items-center gap-2 text-slate-900 dark:text-white">
              <ShieldAlert className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <h3 className="font-display text-sm sm:text-base font-semibold">
                {t.reportBoxTitle}
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.reportBoxDesc}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/report')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 rounded-lg transition-colors cursor-pointer"
            >
              <span>{t.reportBoxCta}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="px-4 py-3 rounded-xl bg-slate-100/80 dark:bg-[#13161C] border border-slate-200/80 dark:border-[#232732] flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400">
            <Globe2 className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
            <p className="leading-relaxed">{t.cacheNotice}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
