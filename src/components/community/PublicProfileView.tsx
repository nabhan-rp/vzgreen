import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  Check,
  Copy,
  Download,
  Globe,
  Link2,
  Loader2,
  Lock,
  MapPin,
  Settings2,
} from 'lucide-react';
import type { Language } from '../../data/i18n';
import type { GreenIdentity } from '../../hooks/useGreenIdentity';
import {
  fetchCommunityProfileByHandle,
  type CommunityMapPin,
  type CommunityPostRecord,
  type CommunityProfileRecord,
  type PassportVisibility,
} from '../../lib/api';
import { renderEcoPassportCanvas } from './EcoPassportStudio';

interface PublicProfileViewProps {
  handle: string;
  shareKey?: string;
  lang: Language;
  identity: GreenIdentity;
  getAccessToken: () => Promise<string>;
  onBackToCommunity: () => void;
  onOpenPassportStudio?: () => void;
}

export function PublicProfileView({
  handle,
  shareKey,
  lang,
  identity,
  getAccessToken,
  onBackToCommunity,
  onOpenPassportStudio,
}: PublicProfileViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [lockedVisibility, setLockedVisibility] = useState<PassportVisibility | undefined>(
    undefined
  );
  const [accessMode, setAccessMode] = useState<'public' | 'owner' | 'unlisted'>('public');
  const [profile, setProfile] = useState<CommunityProfileRecord | null>(null);
  const [posts, setPosts] = useState<CommunityPostRecord[]>([]);
  const [pins, setPins] = useState<CommunityMapPin[]>([]);
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setLocked(false);
    setLockedVisibility(undefined);

    (async () => {
      try {
        const accessToken =
          identity.mode === 'sso' ? await getAccessToken().catch(() => '') : '';
        const res = await fetchCommunityProfileByHandle(handle, {
          shareKey,
          actorKey: identity.actorKey,
          accessToken: accessToken || undefined,
        });
        if (!active) return;
        if (!res.ok) {
          setProfile(null);
          setLocked(res.locked);
          setLockedVisibility(res.visibility);
          setError(res.error);
          return;
        }
        setProfile(res.profile);
        setAccessMode(res.accessMode);
        setPosts(res.posts);
        setPins(res.pins);
      } catch (err) {
        if (!active) return;
        setProfile(null);
        setError(err instanceof Error ? err.message : 'Profil tidak ditemukan');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [getAccessToken, handle, identity.actorKey, identity.mode, shareKey]);

  // Inject <meta name="robots" content="noindex, nofollow"> whenever profile is private/unlisted/locked
  useEffect(() => {
    const shouldNoIndex = locked || (profile !== null && profile.visibility !== 'public');
    if (!shouldNoIndex) return;

    const existing = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    const prevContent = existing?.getAttribute('content') || null;
    const meta = existing || document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    if (!existing) document.head.appendChild(meta);

    return () => {
      if (existing && prevContent !== null) {
        existing.setAttribute('content', prevContent);
      } else if (!existing && meta.parentNode) {
        meta.parentNode.removeChild(meta);
      }
    };
  }, [locked, profile]);

  useEffect(() => {
    if (!profile || !canvasRef.current) return;
    renderEcoPassportCanvas(canvasRef.current, {
      displayName: profile.displayName,
      handle: profile.handle,
      passportCode: profile.passportCode,
      actorType: profile.actorType,
      roleBadge: profile.roleBadge,
      region: profile.region,
      bio: profile.bio,
      ecoPoints: profile.ecoPoints,
      visibility: profile.visibility || 'public',
      theme: 'emerald_obsidian',
    });
  }, [profile]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleDownload = () => {
    if (!canvasRef.current || !profile) return;
    const a = document.createElement('a');
    a.download = `paspor-hijau-${profile.handle}.png`;
    a.href = canvasRef.current.toDataURL('image/png');
    a.click();
  };

  if (loading) {
    return (
      <div className="max-w-[920px] mx-auto px-4 sm:px-6 py-14 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
        <span>{lang === 'id' ? 'Memuat Paspor Hijau...' : 'Loading Eco-Passport...'}</span>
      </div>
    );
  }

  if (locked || error || !profile) {
    const isUnlistedLock = locked && lockedVisibility === 'unlisted';
    const isPrivateLock = locked && lockedVisibility !== 'unlisted';

    return (
      <div className="max-w-[720px] mx-auto px-4 sm:px-6 py-14 space-y-4">
        <button
          type="button"
          onClick={onBackToCommunity}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{lang === 'id' ? 'Kembali ke Portal Komunitas' : 'Back to Community Portal'}</span>
        </button>

        <div className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-8 text-center space-y-3">
          <div className="w-11 h-11 mx-auto rounded-full bg-slate-100 dark:bg-[#1C212C] flex items-center justify-center text-slate-600 dark:text-slate-300">
            {isUnlistedLock ? <Link2 className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <p className="font-mono text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isUnlistedLock
              ? lang === 'id'
                ? 'PASPOR UNLISTED · TAUTAN RAHASIA DIPERLUKAN'
                : 'UNLISTED PASSPORT · SECRET LINK REQUIRED'
              : isPrivateLock
                ? lang === 'id'
                  ? 'PASPOR PRIVAT · HANYA PEMILIK'
                  : 'PRIVATE PASSPORT · OWNER ONLY'
                : 'PASPOR HIJAU'}
          </p>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            @{handle}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
            {isUnlistedLock
              ? lang === 'id'
                ? 'Paspor ini berstatus Unlisted. Anda memerlukan tautan rahasia lengkap (?k=...) yang masih aktif dari pemilik untuk membukanya.'
                : 'This passport is set to Unlisted. You need the active secret link (?k=...) shared by the owner to view it.'
              : isPrivateLock
                ? lang === 'id'
                  ? 'Pemilik mengatur Paspor Hijau ini sebagai Privat (Hanya Saya), sehingga tidak dapat dilihat oleh pengunjung lain.'
                  : 'The owner set this Eco-Passport to Private (Only Me), so it is not accessible to other visitors.'
                : error ||
                  (lang === 'id'
                    ? 'Profil Paspor Hijau belum terdaftar.'
                    : 'This Eco-Passport handle is not registered yet.')}
          </p>
        </div>
      </div>
    );
  }

  const effectiveVisibility: PassportVisibility = profile.visibility || 'public';

  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-[#232732]">
        <button
          type="button"
          onClick={onBackToCommunity}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{lang === 'id' ? 'Portal Komunitas VZ Green' : 'VZ Green Community Portal'}</span>
        </button>
        <div className="flex items-center gap-2">
          {effectiveVisibility !== 'private' && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#2A303E] rounded-lg text-slate-700 dark:text-slate-200 hover:border-emerald-600/60 cursor-pointer"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>
                {copied
                  ? lang === 'id'
                    ? 'Tersalin'
                    : 'Copied'
                  : effectiveVisibility === 'unlisted'
                    ? lang === 'id'
                      ? 'Salin Tautan Rahasia'
                      : 'Copy Secret Link'
                    : lang === 'id'
                      ? 'Salin Tautan'
                      : 'Copy Link'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>PNG</span>
          </button>
        </div>
      </div>

      {/* Visibility Status Notice for Owner / Unlisted Visitor */}
      {effectiveVisibility !== 'public' && (
        <div className="rounded-xl px-4 py-3 bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/30 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2">
            {effectiveVisibility === 'private' ? (
              <Lock className="w-4 h-4 shrink-0" />
            ) : (
              <Link2 className="w-4 h-4 shrink-0" />
            )}
            <span>
              {accessMode === 'owner'
                ? effectiveVisibility === 'private'
                  ? lang === 'id'
                    ? 'Pratinjau Pemilik · Paspor ini berstatus Privat (Hanya Saya) dan disembunyikan dari publik.'
                    : 'Owner Preview · This passport is Private (Only Me) and hidden from everyone else.'
                  : lang === 'id'
                    ? 'Pratinjau Pemilik · Paspor ini berstatus Unlisted (hanya dapat dibuka melalui tautan rahasia ?k=...).'
                    : 'Owner Preview · This passport is Unlisted (accessible only via the secret ?k=... link).'
                : lang === 'id'
                  ? 'Paspor Unlisted · Anda mengakses melalui tautan rahasia (tidak tampil di Direktori atau mesin pencari).'
                  : 'Unlisted Passport · Opened via secret link (excluded from Directory and search engines).'}
            </span>
          </div>
          {accessMode === 'owner' && onOpenPassportStudio && (
            <button
              type="button"
              onClick={onOpenPassportStudio}
              className="inline-flex items-center gap-1 font-semibold text-emerald-800 dark:text-emerald-300 hover:underline cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{lang === 'id' ? 'Atur Visibilitas' : 'Manage Visibility'}</span>
            </button>
          )}
        </div>
      )}

      {/* Header Identity & Rendered Passport */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-xl overflow-hidden border border-slate-200 dark:border-[#232732] bg-slate-950">
          <canvas ref={canvasRef} className="w-full h-auto block" />
        </div>

        <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 space-y-4">
          <div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                @{profile.handle}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                ·
              </span>
              {profile.actorType === 'sso' ? (
                <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  <span>{lang === 'id' ? 'Terverifikasi SSO' : 'SSO Verified'}</span>
                </span>
              ) : (
                <span className="font-mono text-slate-500 dark:text-slate-400">
                  --guest · {lang === 'id' ? 'Pengguna Tamu' : 'Guest User'}
                </span>
              )}
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                ·
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {effectiveVisibility === 'private' ? (
                  <Lock className="w-3 h-3" />
                ) : effectiveVisibility === 'unlisted' ? (
                  <Link2 className="w-3 h-3" />
                ) : (
                  <Globe className="w-3 h-3" />
                )}
                <span>
                  {effectiveVisibility === 'private'
                    ? lang === 'id'
                      ? 'Privat'
                      : 'Private'
                    : effectiveVisibility === 'unlisted'
                      ? 'Unlisted'
                      : lang === 'id'
                        ? 'Publik'
                        : 'Public'}
                </span>
              </span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
              {profile.displayName}
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {profile.roleBadge} · {profile.region}
            </p>
          </div>

          {profile.bio && (
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {profile.bio}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-[#1E232D]">
            <div>
              <p className="font-mono text-[11px] text-slate-400 dark:text-slate-500">NO. PASPOR</p>
              <p className="font-mono text-xs font-bold text-slate-900 dark:text-white mt-0.5">
                {profile.passportCode}
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                POIN EKOLOGI
              </p>
              <p className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                {profile.ecoPoints} pts
              </p>
            </div>
          </div>

          {profile.links.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-[#1E232D] space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Link-in-Bio
              </p>
              <div className="space-y-2">
                {profile.links.map((lk, i) => (
                  <a
                    key={i}
                    href={lk.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200 dark:border-[#232732] hover:border-emerald-600/60 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 transition-colors"
                  >
                    <span className="truncate">{lk.label}</span>
                    <ArrowUpRight className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recent Field Moments & Pins by This Member */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {lang === 'id' ? 'Catatan Jurnal Lapangan' : 'Field Journal Entries'} ({posts.length})
          </h2>
          {posts.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Belum ada catatan lapangan dipublikasikan.'
                : 'No field notes published yet.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#1E232D]">
              {posts.map((p) => (
                <div key={p.id} className="py-3 space-y-1">
                  <p className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                    {p.createdAt.slice(0, 10)} {p.locationLabel ? `· ${p.locationLabel}` : ''}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {p.body}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {lang === 'id' ? 'Pin Aksi Nusantara' : 'Archipelago Action Pins'} ({pins.length})
          </h2>
          {pins.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Belum ada pin aksi ditambahkan.'
                : 'No action pins added yet.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#1E232D]">
              {pins.map((pin) => (
                <div key={pin.id} className="py-3 space-y-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {pin.title}
                  </p>
                  <p className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{pin.province}</span>
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {pin.summary}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
