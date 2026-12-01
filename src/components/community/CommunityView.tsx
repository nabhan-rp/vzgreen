import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BadgeCheck,
  Check,
  Edit3,
  Globe,
  Link2,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { Language } from '../../data/i18n';
import type { GreenIdentity } from '../../hooks/useGreenIdentity';
import type { ParsedRoute } from '../../hooks/usePathRouter';
import {
  fetchCommunityOverview,
  fetchCommunityProfiles,
  type CommunityOverviewPayload,
  type CommunityProfileRecord,
} from '../../lib/api';
import { ArchipelagoMapDirectory } from './ArchipelagoMapDirectory';
import { CommunityChallengesPanel } from './CommunityChallengesPanel';
import { CommunityChatLounge } from './CommunityChatLounge';
import { CommunityTimeline } from './CommunityTimeline';
import { EcoPassportStudio } from './EcoPassportStudio';
import { PublicProfileView } from './PublicProfileView';

type CommunityTab = 'timeline' | 'passport' | 'chat' | 'map' | 'challenges';

interface CommunityViewProps {
  lang: Language;
  route: ParsedRoute;
  identity: GreenIdentity;
  getAccessToken: () => Promise<string>;
  saveGuestAlias: (alias: string) => string;
  onNavigate: (to: string) => void;
  onOpenSsoModal: () => void;
}

const VALID_TABS: CommunityTab[] = ['timeline', 'passport', 'chat', 'map', 'challenges'];

function resolveInitialTab(tabParam?: string): CommunityTab {
  if (tabParam && VALID_TABS.includes(tabParam as CommunityTab)) {
    return tabParam as CommunityTab;
  }
  return 'timeline';
}

export function CommunityView({
  lang,
  route,
  identity,
  getAccessToken,
  saveGuestAlias,
  onNavigate,
  onOpenSsoModal,
}: CommunityViewProps) {
  const [activeTab, setActiveTab] = useState<CommunityTab>(() =>
    resolveInitialTab(route.communityTab)
  );
  const [overview, setOverview] = useState<CommunityOverviewPayload | null>(null);
  const [profiles, setProfiles] = useState<CommunityProfileRecord[]>([]);
  const [myProfile, setMyProfile] = useState<CommunityProfileRecord | null>(null);

  // Inline Guest alias editor state
  const [editingAlias, setEditingAlias] = useState(false);
  const [aliasInput, setAliasInput] = useState(identity.guestAlias || '');
  const [aliasSavedFlash, setAliasSavedFlash] = useState(false);

  useEffect(() => {
    setAliasInput(identity.guestAlias || '');
  }, [identity.guestAlias]);

  useEffect(() => {
    if (route.communityTab) {
      setActiveTab(resolveInitialTab(route.communityTab));
    }
  }, [route.communityTab]);

  const refreshCommunityMeta = useCallback(async () => {
    try {
      const accessToken =
        identity.mode === 'sso' ? await getAccessToken().catch(() => '') : '';
      const [ov, profRes] = await Promise.all([
        fetchCommunityOverview(),
        fetchCommunityProfiles(identity.actorKey, accessToken || undefined),
      ]);
      setOverview(ov);
      setProfiles(profRes.profiles);
      setMyProfile(profRes.myProfile);
    } catch {
      // Ignore transient refresh errors
    }
  }, [getAccessToken, identity.actorKey, identity.mode]);

  useEffect(() => {
    if (!route.profileHandle) {
      void refreshCommunityMeta();
    }
  }, [refreshCommunityMeta, route.profileHandle]);

  // If viewing a Link-in-Bio passport (/u/<handle>, /u/<handle>?k=..., or /community?u=<handle>)
  if (route.profileHandle) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        <PublicProfileView
          handle={route.profileHandle}
          shareKey={route.profileShareKey}
          lang={lang}
          identity={identity}
          getAccessToken={getAccessToken}
          onBackToCommunity={() => onNavigate('/community')}
          onOpenPassportStudio={() => onNavigate('/community?tab=passport')}
        />
      </div>
    );
  }

  const handleTabSwitch = (nextTab: CommunityTab) => {
    setActiveTab(nextTab);
    const targetPath = nextTab === 'timeline' ? '/community' : `/community?tab=${nextTab}`;
    if (`${window.location.pathname}${window.location.search}` !== targetPath) {
      window.history.replaceState({}, '', targetPath);
    }
  };

  const handleSaveAlias = (e: FormEvent) => {
    e.preventDefault();
    saveGuestAlias(aliasInput);
    setEditingAlias(false);
    setAliasSavedFlash(true);
    window.setTimeout(() => setAliasSavedFlash(false), 2000);
  };

  const tabs: { id: CommunityTab; num: string; label: string }[] = [
    {
      id: 'timeline',
      num: '01',
      label: lang === 'id' ? 'Linimasa Momen' : 'Field Feed',
    },
    {
      id: 'passport',
      num: '02',
      label: lang === 'id' ? 'Paspor & Bio' : 'Passport & Bio',
    },
    {
      id: 'chat',
      num: '03',
      label: lang === 'id' ? 'Ruang Obrolan' : 'Chat Lounge',
    },
    {
      id: 'map',
      num: '04',
      label: lang === 'id' ? 'Peta & Direktori' : 'Map & Directory',
    },
    {
      id: 'challenges',
      num: '05',
      label: lang === 'id' ? 'Tantangan & Poin' : 'Challenges',
    },
  ];

  const myHandle = myProfile?.visibility === 'public' ? myProfile.handle : '';
  const myProfileNavPath = myProfile
    ? myProfile.visibility === 'unlisted' && myProfile.shareToken
      ? `/u/${myProfile.handle}?k=${encodeURIComponent(myProfile.shareToken)}`
      : `/u/${myProfile.handle}`
    : '';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
      {/* Editorial Field-Journal Header */}
      <header className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <p className="font-mono text-xs uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              {lang === 'id'
                ? 'PORTAL KOMUNITAS · JURNAL LAPANGAN VZ GREEN'
                : 'COMMUNITY PORTAL · VZ GREEN FIELD JOURNAL'}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
              {lang === 'id'
                ? 'Ruang Relawan, Paspor Hijau & Sebaran Aksi'
                : 'Volunteer Lounge, Eco-Passport & Field Action Hub'}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {lang === 'id'
                ? 'Bagikan dokumentasi alam terkompresi, terbitkan kartu Paspor Hijau & Link-in-Bio, diskusikan konservasi lintas kanal, dan petakan aksi nyata di seluruh Indonesia.'
                : 'Share field moments, publish your downloadable Eco-Passport & Link-in-Bio, coordinate in volunteer channels, and map conservation initiatives across the archipelago.'}
            </p>
          </div>

          {/* Live Compact Metrics Strip */}
          {overview && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-xs text-slate-600 dark:text-slate-300 border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-[#232732] pt-3 sm:pt-0 sm:pl-5">
              <div>
                <span className="text-lg font-bold tabular-nums text-slate-900 dark:text-white block">
                  {overview.stats.profilesCount}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'id' ? 'Paspor Aktif' : 'Passports'}
                </span>
              </div>
              <div>
                <span className="text-lg font-bold tabular-nums text-slate-900 dark:text-white block">
                  {overview.stats.postsCount}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'id' ? 'Momen Alam' : 'Moments'}
                </span>
              </div>
              <div>
                <span className="text-lg font-bold tabular-nums text-slate-900 dark:text-white block">
                  {overview.stats.pinsCount}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'id' ? 'Titik Peta' : 'Map Pins'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Inline Identity Mode Strip (Guest alias + --guest badge vs Auth0 SSO captcha-free) */}
        <div className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
          {identity.mode === 'sso' ? (
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
              <BadgeCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="font-semibold text-slate-900 dark:text-white">
                {identity.displayName}
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400">
                @{identity.ssoUsername} · Akun VZ SSO
              </span>
              <span className="text-slate-400">·</span>
              <span className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                {lang === 'id'
                  ? 'Posting, obrolan & klaim bebas captcha'
                  : 'Captcha-free posting, chat & check-ins'}
              </span>
            </div>
          ) : (
            <div className="flex-1 flex flex-wrap items-center gap-2.5 text-xs">
              <span className="font-semibold text-slate-900 dark:text-white">
                {identity.guestAlias.trim() || (lang === 'id' ? 'Tamu Hijau' : 'Green Guest')}
              </span>
              <span className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
                --guest · {lang === 'id' ? 'Pengguna Tamu' : 'Guest User'}
              </span>
              <span className="text-slate-400 hidden sm:inline">·</span>
              <span className="text-slate-500 dark:text-slate-400">
                {lang === 'id'
                  ? 'Mode tamu terbuka dengan nama panggilan kustom (wajib Turnstile saat kirim).'
                  : 'Open guest mode with custom local nickname (Turnstile required on submit).'}
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {identity.mode === 'guest' && !editingAlias && (
              <>
                <button
                  type="button"
                  onClick={() => setEditingAlias(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#252B38] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500 cursor-pointer"
                >
                  {aliasSavedFlash ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Edit3 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {aliasSavedFlash
                      ? lang === 'id'
                        ? 'Nama Tersimpan'
                        : 'Saved'
                      : lang === 'id'
                        ? 'Ubah Nama Tamu'
                        : 'Set Guest Nickname'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSsoModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 text-white text-xs font-semibold cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{lang === 'id' ? 'Masuk SSO (Bebas Captcha)' : 'SSO Login (No Captcha)'}</span>
                </button>
              </>
            )}

            {identity.mode === 'guest' && editingAlias && (
              <form onSubmit={handleSaveAlias} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={36}
                  value={aliasInput}
                  onChange={(e) => setAliasInput(e.target.value)}
                  placeholder={lang === 'id' ? 'Nama panggilan lokal...' : 'Custom nickname...'}
                  className="px-2.5 py-1.5 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200 dark:border-[#252B38] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600 w-44"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                >
                  {lang === 'id' ? 'Simpan' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingAlias(false)}
                  className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                >
                  {lang === 'id' ? 'Batal' : 'Cancel'}
                </button>
              </form>
            )}

            {myProfile && myProfileNavPath && (
              <button
                type="button"
                onClick={() => onNavigate(myProfileNavPath)}
                className="inline-flex items-center gap-1 font-mono text-xs text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {myProfile.visibility === 'public' ? (
                  <Globe className="w-3 h-3" />
                ) : myProfile.visibility === 'unlisted' ? (
                  <Link2 className="w-3 h-3" />
                ) : (
                  <Lock className="w-3 h-3" />
                )}
                <span>/u/{myProfile.handle}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hairline Numbered Section Tabs */}
      <nav
        className="flex items-center gap-5 sm:gap-7 overflow-x-auto border-b border-slate-200 dark:border-[#232732]"
        aria-label="Community sections"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabSwitch(tab.id)}
              className={`pb-3 text-sm font-medium whitespace-nowrap transition-colors border-b-2 -mb-px cursor-pointer flex items-center gap-1.5 ${
                isActive
                  ? 'border-emerald-600 dark:border-emerald-400 text-emerald-700 dark:text-emerald-400 font-semibold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span className="font-mono text-[11px] opacity-65">{tab.num}</span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active Tab Body */}
      <div>
        {activeTab === 'timeline' && (
          <CommunityTimeline
            lang={lang}
            identity={identity}
            myHandle={myHandle}
            getAccessToken={getAccessToken}
            onNavigate={onNavigate}
            onOpenSsoModal={onOpenSsoModal}
            onMutated={() => void refreshCommunityMeta()}
          />
        )}

        {activeTab === 'passport' && (
          <EcoPassportStudio
            lang={lang}
            identity={identity}
            myProfile={myProfile}
            getAccessToken={getAccessToken}
            onSaved={(saved) => {
              setMyProfile(saved);
              void refreshCommunityMeta();
            }}
            onNavigate={onNavigate}
            onOpenSsoModal={onOpenSsoModal}
          />
        )}

        {activeTab === 'chat' && (
          <CommunityChatLounge
            lang={lang}
            identity={identity}
            myHandle={myHandle}
            getAccessToken={getAccessToken}
            onNavigate={onNavigate}
            onOpenSsoModal={onOpenSsoModal}
            onMutated={() => void refreshCommunityMeta()}
          />
        )}

        {activeTab === 'map' && (
          <ArchipelagoMapDirectory
            lang={lang}
            identity={identity}
            myHandle={myHandle}
            profiles={profiles}
            getAccessToken={getAccessToken}
            onNavigate={onNavigate}
            onOpenSsoModal={onOpenSsoModal}
            onMutated={() => void refreshCommunityMeta()}
          />
        )}

        {activeTab === 'challenges' && (
          <CommunityChallengesPanel
            lang={lang}
            identity={identity}
            myHandle={myHandle}
            getAccessToken={getAccessToken}
            onNavigate={onNavigate}
            onOpenSsoModal={onOpenSsoModal}
            onMutated={() => void refreshCommunityMeta()}
          />
        )}
      </div>
    </div>
  );
}
