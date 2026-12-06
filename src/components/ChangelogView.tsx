import { useMemo, useState, type MouseEvent } from 'react';
import { ArrowUpRight, RotateCcw } from 'lucide-react';
import {
  CHANGELOG_CATEGORY_LABELS,
  CHANGELOG_CHANNEL_META,
  CHANGELOG_RELEASES,
  CURRENT_APP_VERSION,
  formatChangelogDate,
  STABLE_ROADMAP_ITEMS,
  type ChangelogCategory,
  type ChangelogChannel,
} from '../data/changelogData';
import type { Language } from '../data/i18n';

interface ChangelogViewProps {
  lang: Language;
  onNavigate: (to: string) => void;
}

type ChannelFilter = 'all' | ChangelogChannel;
type CategoryFilter = 'all' | ChangelogCategory;

const CHANNEL_FILTERS: ChannelFilter[] = ['all', 'beta', 'alpha', 'dev'];
const CATEGORY_FILTERS: CategoryFilter[] = [
  'all',
  'feature',
  'improvement',
  'security',
  'infrastructure',
];
const STAGE_ORDER: ChangelogChannel[] = ['dev', 'alpha', 'beta', 'stable'];

export function ChangelogView({ lang, onNavigate }: ChangelogViewProps) {
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');

  const totalChanges = useMemo(
    () => CHANGELOG_RELEASES.reduce((acc, rel) => acc + rel.highlights.length, 0),
    []
  );

  const filteredReleases = useMemo(() => {
    return CHANGELOG_RELEASES.filter((release) => {
      if (channelFilter !== 'all' && release.channel !== channelFilter) return false;
      if (categoryFilter === 'all') return true;
      return release.highlights.some((item) => item.category === categoryFilter);
    }).map((release) => ({
      ...release,
      highlights:
        categoryFilter === 'all'
          ? release.highlights
          : release.highlights.filter((item) => item.category === categoryFilter),
    }));
  }, [channelFilter, categoryFilter]);

  const hasActiveFilter = channelFilter !== 'all' || categoryFilter !== 'all';

  const handleInternalClick = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-14">
      {/* Editorial Header */}
      <header className="pb-8 border-b border-slate-200 dark:border-[#232732]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-400">
          <span>{lang === 'id' ? 'ARSIP RILIS · SEMVER' : 'RELEASE ARCHIVE · SEMVER'}</span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
            /
          </span>
          <span className="tabular-nums font-semibold">{CURRENT_APP_VERSION}</span>
        </div>

        <h1 className="mt-3 font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12] max-w-3xl">
          {lang === 'id' ? 'Rekam Jejak Pengembangan' : 'Development Changelog'}
        </h1>

        <p className="mt-4 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
          {lang === 'id'
            ? 'Catatan kronologis seluruh pembaruan VZ Green (green.vz.gay) sejak inisiasi awal di jalur dev, ekspansi modul alpha, hingga penyempurnaan beta menuju rilis stabil v1.0.0.'
            : 'Chronological record of every VZ Green (green.vz.gay) milestone from initial dev scaffolding through alpha module expansion and public beta refinement toward v1.0.0-stable.'}
        </p>

        {/* Unboxed tabular summary strip */}
        <dl className="mt-7 pt-6 border-t border-slate-200/80 dark:border-[#1E222D] grid grid-cols-2 sm:grid-cols-4 gap-6">
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id' ? 'Versi Aktif' : 'Current Version'}
            </dt>
            <dd className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {CURRENT_APP_VERSION}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id' ? 'Total Rilis Tercatat' : 'Recorded Releases'}
            </dt>
            <dd className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
              {CHANGELOG_RELEASES.length}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id' ? 'Butir Perubahan' : 'Logged Changes'}
            </dt>
            <dd className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
              {totalChanges}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id' ? 'Target Berikutnya' : 'Next Milestone'}
            </dt>
            <dd className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
              v1.0.0-stable
            </dd>
          </div>
        </dl>
      </header>

      {/* SemVer Channel Legend */}
      <section
        aria-label={lang === 'id' ? 'Tahapan SemVer' : 'SemVer Release Stages'}
        className="py-7 border-b border-slate-200 dark:border-[#232732]"
      >
        <h2 className="text-xs font-mono uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 mb-4">
          {lang === 'id' ? 'Skema Kanal Versi (SemVer)' : 'Version Channel Scheme (SemVer)'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {STAGE_ORDER.map((stage) => {
            const meta = CHANGELOG_CHANNEL_META[stage];
            const isCurrentStage = stage === 'beta';
            return (
              <div
                key={stage}
                className="pt-3 border-t border-slate-200 dark:border-[#232732] space-y-1.5"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className={`font-mono text-sm font-semibold uppercase ${meta.accentClass}`}>
                    {meta.label[lang]}
                  </span>
                  {isCurrentStage && (
                    <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                      {lang === 'id' ? 'Aktif saat ini' : 'Active now'}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {meta.description[lang]}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Filters */}
      <section
        aria-label={lang === 'id' ? 'Penyaring Rilis' : 'Release Filters'}
        className="py-6 border-b border-slate-200 dark:border-[#232732] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {lang === 'id' ? 'Kanal:' : 'Channel:'}
          </span>
          <div
            role="group"
            aria-label={lang === 'id' ? 'Filter kanal rilis' : 'Filter by release channel'}
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#141821] border border-slate-200/80 dark:border-[#232732]"
          >
            {CHANNEL_FILTERS.map((ch) => {
              const active = channelFilter === ch;
              const label =
                ch === 'all'
                  ? lang === 'id'
                    ? 'Semua'
                    : 'All'
                  : CHANGELOG_CHANNEL_META[ch].label[lang];
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannelFilter(ch)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {lang === 'id' ? 'Kategori:' : 'Category:'}
          </span>
          <div
            role="group"
            aria-label={lang === 'id' ? 'Filter kategori perubahan' : 'Filter by change category'}
            className="flex flex-wrap items-center gap-1.5"
          >
            {CATEGORY_FILTERS.map((cat) => {
              const active = categoryFilter === cat;
              const label =
                cat === 'all'
                  ? lang === 'id'
                    ? 'Semua'
                    : 'All'
                  : CHANGELOG_CATEGORY_LABELS[cat][lang];
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  aria-pressed={active}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                      : 'border-slate-200 dark:border-[#262C3A] bg-white dark:bg-[#12161F] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setChannelFilter('all');
                setCategoryFilter('all');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{lang === 'id' ? 'Reset' : 'Reset'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Chronological Release Entries */}
      <section aria-label={lang === 'id' ? 'Daftar Rilis' : 'Release History'} className="divide-y divide-slate-200 dark:divide-[#232732]">
        {filteredReleases.length === 0 ? (
          <div className="py-14 text-center space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {lang === 'id'
                ? 'Tidak ada rilis yang cocok dengan kombinasi filter kanal dan kategori saat ini.'
                : 'No releases match the selected channel and category combination.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setChannelFilter('all');
                setCategoryFilter('all');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#2B3140] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#171C26] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{lang === 'id' ? 'Tampilkan semua rilis' : 'Show all releases'}</span>
            </button>
          </div>
        ) : (
          filteredReleases.map((release) => {
            const channelMeta = CHANGELOG_CHANNEL_META[release.channel];
            const isLatest = release.version === CURRENT_APP_VERSION;
            return (
              <article
                key={release.version}
                id={release.version}
                className="py-9 sm:py-11 grid grid-cols-1 md:grid-cols-[210px_minmax(0,1fr)] gap-5 md:gap-10"
              >
                {/* Left Metadata Rail (unboxed, typographic, zero-pill) */}
                <div className="space-y-1.5">
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="font-mono text-lg sm:text-xl font-bold tabular-nums tracking-tight text-slate-900 dark:text-white">
                      {release.version}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    <time dateTime={release.date}>{formatChangelogDate(release.date, lang)}</time>
                    <span aria-hidden="true">·</span>
                    <span className={`uppercase font-semibold ${channelMeta.accentClass}`}>
                      {channelMeta.label[lang]}
                    </span>
                  </div>
                  {isLatest && (
                    <p className="pt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      {lang === 'id' ? 'Rilis aktif saat ini' : 'Current live release'}
                    </p>
                  )}
                </div>

                {/* Right Editorial Content Column */}
                <div className="max-w-2xl space-y-5">
                  <div className="space-y-2">
                    <h3 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
                      {release.title[lang]}
                    </h3>
                    <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {release.summary[lang]}
                    </p>
                  </div>

                  <ul className="space-y-3 pt-1">
                    {release.highlights.map((item, idx) => (
                      <li
                        key={`${release.version}-${idx}`}
                        className="grid grid-cols-1 sm:grid-cols-[140px_minmax(0,1fr)] gap-1 sm:gap-4 text-sm leading-relaxed"
                      >
                        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400 sm:pt-0.5">
                          {CHANGELOG_CATEGORY_LABELS[item.category][lang]}
                        </span>
                        <span className="text-slate-700 dark:text-slate-200">
                          {item.text[lang]}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })
        )}
      </section>

      {/* Quiet Roadmap Toward v1.0.0-stable */}
      <section
        aria-label={lang === 'id' ? 'Peta Jalan v1.0.0-stable' : 'Roadmap to v1.0.0-stable'}
        className="mt-4 pt-10 border-t border-slate-200 dark:border-[#232732]"
      >
        <div className="grid grid-cols-1 md:grid-cols-[210px_minmax(0,1fr)] gap-5 md:gap-10">
          <div className="space-y-1">
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-sky-700 dark:text-sky-400 font-semibold">
              v1.0.0-stable
            </p>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {lang === 'id' ? 'Menuju Rilis Stabil' : 'Path to Stable'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id' ? 'Dalam pengerjaan bertahap' : 'In active preparation'}
            </p>
          </div>

          <div className="max-w-2xl space-y-6">
            <ul className="divide-y divide-slate-200/80 dark:divide-[#1F2430] border-t border-b border-slate-200/80 dark:border-[#1F2430]">
              {STABLE_ROADMAP_ITEMS.map((item) => (
                <li key={item.id} className="py-4 space-y-1">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {item.title[lang]}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.detail[lang]}
                  </p>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm">
              <a
                href="/charter"
                onClick={(e) => handleInternalClick(e, '/charter')}
                className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline underline-offset-4"
              >
                {lang === 'id' ? 'Baca Piagam Ekologi' : 'Read Ecological Charter'}
              </a>
              <a
                href="/llms.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <span>/llms.txt</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
              <a
                href="/llms-full.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <span>/llms-full.txt</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
              <a
                href="/llvm.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <span>/llvm.txt</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
              <a
                href="/llvm-full.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <span>/llvm-full.txt</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
              <a
                href="/sitemap.xml"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <span>/sitemap.xml</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
