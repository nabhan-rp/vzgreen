import { useEffect, useState, type MouseEvent } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  BarChart3,
  Compass,
  IdCard,
  Leaf,
  MessageSquare,
  Scale,
  ShieldAlert,
  Trees,
  Users,
} from 'lucide-react';
import {
  ACTION_REFORESTATION_IMAGE,
  CONSERVATION_SPECIES,
  HERO_CANOPY_IMAGE,
} from '../data/greenData';
import { UI_COPY, type Language } from '../data/i18n';
import {
  fetchCommunityOverview,
  fetchGreenActions,
  fetchSummaryStats,
  type CommunityOverviewPayload,
  type GreenActionItem,
  type SummaryStats,
} from '../lib/api';

interface HomeViewProps {
  lang: Language;
  actorKey: string;
  onNavigate: (to: string) => void;
}

const DEFAULT_SUMMARY: SummaryStats = {
  carbonLogsCount: 142,
  avgDailyCarbonKg: 5.8,
  activeActionsCount: 4,
  totalVolunteers: 326,
  totalPledges: 198,
  reportsReceived: 19,
};

export function HomeView({ lang, actorKey, onNavigate }: HomeViewProps) {
  const t = UI_COPY[lang].home;
  const [summary, setSummary] = useState<SummaryStats>(DEFAULT_SUMMARY);
  const [actions, setActions] = useState<GreenActionItem[]>([]);
  const [communityOverview, setCommunityOverview] = useState<CommunityOverviewPayload | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);

  useEffect(() => {
    let active = true;
    fetchSummaryStats()
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch(() => undefined);

    fetchGreenActions(actorKey)
      .then((data) => {
        if (active) setActions(data.actions.slice(0, 2));
      })
      .catch(() => undefined);

    fetchCommunityOverview()
      .then((data) => {
        if (active) setCommunityOverview(data);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [actorKey]);

  const handleRouteClick = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const pillarIcons = [BarChart3, Trees, Users, ShieldAlert];
  const featuredSpecies = CONSERVATION_SPECIES.slice(0, 2);

  return (
    <div className="space-y-12 sm:space-y-16 pb-14">
      {/* Hero Section: 2-column stretch split + full-width 4-column impact metrics strip */}
      <section className="border-b border-slate-200 dark:border-[#232732] bg-white dark:bg-[#101319]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between gap-6">
              <div>
                <p className="text-xs sm:text-sm font-medium text-emerald-700 dark:text-emerald-400">
                  {t.eyebrow}
                </p>
                <h1
                  className="mt-3 font-display font-bold tracking-tight text-slate-900 dark:text-white text-balance"
                  style={{ fontSize: 'clamp(1.85rem, 3.8vw, 3.15rem)', lineHeight: 1.12 }}
                >
                  {t.title}
                </h1>
                <p className="mt-4 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                  {t.subtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href="/carbon"
                  onClick={(e) => handleRouteClick(e, '/carbon')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{t.primaryCta}</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href="/report"
                  onClick={(e) => handleRouteClick(e, '/report')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#151922] border border-slate-200 dark:border-[#262C3B] hover:border-emerald-600/60 dark:hover:border-emerald-500/60 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{t.secondaryCta}</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-5 relative rounded-xl overflow-hidden border border-slate-200 dark:border-[#232732] min-h-[240px] lg:min-h-[300px] bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-900">
              {!heroImgError ? (
                <img
                  src={HERO_CANOPY_IMAGE}
                  alt={
                    lang === 'id'
                      ? 'Kanopi hutan hujan tropis Nusantara dan aliran sungai hijau di pagi hari'
                      : 'Indonesian tropical rainforest canopy and emerald river valley at dawn'
                  }
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-emerald-100">
                  <Leaf className="w-10 h-10 opacity-80" />
                  <span className="mt-2 font-display text-sm font-semibold">VZ Green Canopy</span>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/80 via-black/45 to-transparent text-white">
                <p className="text-xs font-mono text-emerald-300">green.vz.gay</p>
                <p className="text-xs sm:text-sm text-white/95 mt-0.5">
                  {lang === 'id'
                    ? 'Hutan hujan, pesisir mangrove, dan satwa Nusantara — dilindungi bersama.'
                    : 'Tropical rainforests, mangroves, and wildlife — protected together.'}
                </p>
              </div>
            </div>
          </div>

          {/* Full-width 4-column impact metrics row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-6 border-t border-slate-200/80 dark:border-[#232732]">
            <div className="p-4 rounded-xl bg-[#FAFAFA] dark:bg-[#13161C] border border-slate-200/80 dark:border-[#232732]">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.metrics.carbonLogs}</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {summary.carbonLogsCount.toLocaleString()}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#FAFAFA] dark:bg-[#13161C] border border-slate-200/80 dark:border-[#232732]">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.metrics.avgCarbon}</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {summary.avgDailyCarbonKg.toFixed(1)}{' '}
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                  kg CO2e
                </span>
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#FAFAFA] dark:bg-[#13161C] border border-slate-200/80 dark:border-[#232732]">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.metrics.volunteers}</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {summary.totalVolunteers.toLocaleString()}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#FAFAFA] dark:bg-[#13161C] border border-slate-200/80 dark:border-[#232732]">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.metrics.pledges}</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {summary.totalPledges.toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-14">
        {/* 4 Pillars Gateway */}
        <section>
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
              {t.pillarsTitle}
            </h2>
            <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-300">
              {t.pillarsSubtitle}
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {t.pillars.map((pillar, idx) => {
              const IconComp = pillarIcons[idx] || Leaf;
              return (
                <a
                  key={pillar.path}
                  href={pillar.path}
                  onClick={(e) => handleRouteClick(e, pillar.path)}
                  className="group p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] hover:border-emerald-600/60 dark:hover:border-emerald-500/60 transition-colors duration-150 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                        <IconComp className="w-4 h-4" />
                      </div>
                      <span className="font-mono text-xs text-slate-400 dark:text-slate-500">
                        {pillar.routeTag}
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-base font-semibold text-slate-900 dark:text-white">
                      {pillar.title}
                    </h3>
                    <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {pillar.desc}
                    </p>
                  </div>
                  <div className="mt-5 pt-3.5 border-t border-slate-100 dark:border-[#1E232D] flex items-center justify-between text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <span>{t.openModule}</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </a>
              );
            })}
          </div>
        </section>

        {/* Spotlight: Featured Conservation & Community Actions */}
        <section>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-5 border-b border-slate-200 dark:border-[#232732]">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {t.spotlightTitle}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {t.spotlightSubtitle}
              </p>
            </div>
            <div className="flex items-center gap-5 text-xs sm:text-sm font-medium">
              <a
                href="/conservation"
                onClick={(e) => handleRouteClick(e, '/conservation')}
                className="text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
              >
                {t.viewAllConservation}
              </a>
              <a
                href="/actions"
                onClick={(e) => handleRouteClick(e, '/actions')}
                className="text-slate-700 dark:text-slate-200 hover:underline whitespace-nowrap"
              >
                {t.viewAllActions}
              </a>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-5">
            {featuredSpecies.map((sp) => (
              <a
                key={sp.id}
                href="/conservation"
                onClick={(e) => handleRouteClick(e, '/conservation')}
                className="group rounded-xl overflow-hidden bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] hover:border-emerald-600/60 dark:hover:border-emerald-500/60 transition-colors flex flex-col"
              >
                <div className="aspect-4/3 bg-slate-100 dark:bg-[#1A1F29] overflow-hidden">
                  {sp.image && (
                    <img
                      src={sp.image}
                      alt={sp.name[lang]}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                    />
                  )}
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <span className="italic">{sp.scientificName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-medium text-amber-700 dark:text-amber-400">
                        {sp.status}
                      </span>
                    </div>
                    <h3 className="mt-1.5 font-display text-base font-semibold text-slate-900 dark:text-white">
                      {sp.name[lang]}
                    </h3>
                    <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {sp.summary[lang]}
                    </p>
                  </div>
                  <p className="mt-4 pt-3 border-t border-slate-100 dark:border-[#1E232D] text-xs text-slate-500 dark:text-slate-400">
                    {sp.region[lang]}
                  </p>
                </div>
              </a>
            ))}

            {/* Community Action Feature Card */}
            <a
              href="/actions"
              onClick={(e) => handleRouteClick(e, '/actions')}
              className="group rounded-xl overflow-hidden bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] hover:border-emerald-600/60 dark:hover:border-emerald-500/60 transition-colors flex flex-col"
            >
              <div className="aspect-4/3 bg-slate-100 dark:bg-[#1A1F29] overflow-hidden">
                <img
                  src={ACTION_REFORESTATION_IMAGE}
                  alt={
                    lang === 'id'
                      ? 'Relawan komunitas menanam bibit pohon asli'
                      : 'Community volunteers planting native saplings'
                  }
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <span>{lang === 'id' ? 'Aksi Komunitas' : 'Community Drive'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {summary.activeActionsCount} {lang === 'id' ? 'aktif' : 'active'}
                    </span>
                  </div>
                  <h3 className="mt-1.5 font-display text-base font-semibold text-slate-900 dark:text-white">
                    {actions[0]
                      ? lang === 'id'
                        ? actions[0].titleId
                        : actions[0].titleEn
                      : lang === 'id'
                        ? 'Bergabung dengan Relawan Penghijauan'
                        : 'Join Field Reforestation Volunteers'}
                  </h3>
                  <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {actions[0]
                      ? lang === 'id'
                        ? actions[0].descriptionId
                        : actions[0].descriptionEn
                      : lang === 'id'
                        ? 'Ikuti penanaman mangrove, restorasi koridor satwa, dan audit nol-sampah bersama komunitas.'
                        : 'Join mangrove planting, wildlife corridor restoration, and zero-waste audits.'}
                  </p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#1E232D] flex items-center justify-between text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <span>{t.viewAllActions}</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </div>
            </a>
          </div>
        </section>

        {/* Community Portal Spotlight Section */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-5 border-b border-slate-200 dark:border-[#232732]">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                {lang === 'id'
                  ? 'PORTAL KOMUNITAS · /COMMUNITY'
                  : 'COMMUNITY PORTAL · /COMMUNITY'}
              </p>
              <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {lang === 'id'
                  ? 'Jurnal Lapangan, Paspor Hijau & Lounge Relawan'
                  : 'Field Journal, Eco-Passport & Volunteer Lounge'}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {lang === 'id'
                  ? 'Terbuka bagi tamu (--guest + Turnstile) maupun pengguna Auth0 SSO bebas captcha.'
                  : 'Open to guests (--guest + Turnstile) and captcha-free for verified Auth0 SSO accounts.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm font-medium">
              <a
                href="/community"
                onClick={(e) => handleRouteClick(e, '/community')}
                className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
              >
                <span>{lang === 'id' ? 'Masuk Portal Komunitas' : 'Open Community Portal'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Recent Field Moments */}
            <div className="lg:col-span-7 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {lang === 'id' ? 'Momen Lapangan Terbaru' : 'Latest Field Moments'}
                </h3>
                {communityOverview && (
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {communityOverview.stats.postsCount} {lang === 'id' ? 'kiriman' : 'posts'} ·{' '}
                    {communityOverview.stats.pinsCount} {lang === 'id' ? 'pin peta' : 'map pins'}
                  </span>
                )}
              </div>

              {communityOverview && communityOverview.recentPosts.length > 0 ? (
                <div className="divide-y divide-slate-100 dark:divide-[#1E232D]">
                  {communityOverview.recentPosts.slice(0, 3).map((post) => (
                    <a
                      key={post.id}
                      href="/community"
                      onClick={(e) => handleRouteClick(e, '/community')}
                      className="block py-3 first:pt-0 last:pb-0 group"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-400">
                          {post.authorName}
                        </span>
                        {post.authorType === 'sso' ? (
                          <BadgeCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <span className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
                            --guest
                          </span>
                        )}
                        {post.locationLabel && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-500 dark:text-slate-400 truncate">
                              {post.locationLabel}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                        {post.body}
                      </p>
                    </a>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'id'
                    ? 'Jelajahi dokumentasi alam, foto terkompresi R2, dan diskusi warga hijau di /community.'
                    : 'Explore field moments, R2 photo dispatches, and community threads at /community.'}
                </p>
              )}

              <div className="pt-3 border-t border-slate-100 dark:border-[#1E232D] flex flex-wrap items-center gap-3 text-xs">
                <a
                  href="/community?tab=passport"
                  onClick={(e) => handleRouteClick(e, '/community?tab=passport')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors"
                >
                  <IdCard className="w-3.5 h-3.5" />
                  <span>{lang === 'id' ? 'Buat Paspor Hijau PNG' : 'Create Eco-Passport PNG'}</span>
                </a>
                <a
                  href="/community?tab=chat"
                  onClick={(e) => handleRouteClick(e, '/community?tab=chat')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#252B38] text-slate-700 dark:text-slate-200 font-medium hover:border-emerald-500 transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{lang === 'id' ? 'Lounge Relawan' : 'Volunteer Lounge'}</span>
                </a>
                <a
                  href="/community?tab=map"
                  onClick={(e) => handleRouteClick(e, '/community?tab=map')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#252B38] text-slate-700 dark:text-slate-200 font-medium hover:border-emerald-500 transition-colors"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>{lang === 'id' ? 'Peta Aksi Nusantara' : 'Action Map'}</span>
                </a>
              </div>
            </div>

            {/* Top Eco-Passport Holders */}
            <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {lang === 'id' ? 'Pemegang Paspor Hijau Aktif' : 'Active Eco-Passport Holders'}
                  </h3>
                  {communityOverview && (
                    <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {communityOverview.stats.profilesCount} {lang === 'id' ? 'paspor' : 'passports'}
                    </span>
                  )}
                </div>

                {communityOverview && communityOverview.topMembers.length > 0 ? (
                  <div className="divide-y divide-slate-100 dark:divide-[#1E232D]">
                    {communityOverview.topMembers.slice(0, 4).map((member) => (
                      <a
                        key={member.handle}
                        href={`/u/${member.handle}`}
                        onClick={(e) => handleRouteClick(e, `/u/${member.handle}`)}
                        className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 group"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs sm:text-sm">
                            <span className="font-semibold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-400 truncate">
                              {member.displayName}
                            </span>
                            {member.actorType === 'sso' ? (
                              <BadgeCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            ) : (
                              <span className="font-mono text-[10px] text-amber-700 dark:text-amber-400 shrink-0">
                                --guest
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            @{member.handle} · {member.roleBadge} · {member.region}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                          <span>{member.ecoPoints}</span>
                          <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100" />
                        </div>
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'id'
                      ? 'Terbitkan kartu identitas relawan PNG dan halaman Link-in-Bio publik di /u/handle.'
                      : 'Publish your downloadable volunteer PNG card and public Link-in-Bio at /u/handle.'}
                  </p>
                )}
              </div>

              <a
                href="/community?tab=challenges"
                onClick={(e) => handleRouteClick(e, '/community?tab=challenges')}
                className="pt-3 border-t border-slate-100 dark:border-[#1E232D] flex items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                <span>
                  {lang === 'id'
                    ? 'Ikuti Tantangan Mingguan & Papan Peringkat'
                    : 'Join Weekly Challenges & Leaderboard'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </section>

        {/* Expanded .gay All-Beings Protection Charter Callout */}
        <section className="p-6 sm:p-8 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <Scale className="w-4 h-4 shrink-0" />
              <span>vz.gay/legal · green.vz.gay/charter</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {t.charterTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.charterDesc}
            </p>
          </div>
          <a
            href="/charter"
            onClick={(e) => handleRouteClick(e, '/charter')}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <span>{t.charterCta}</span>
            <ArrowRight className="w-4 h-4" />
          </a>
        </section>
      </div>
    </div>
  );
}
