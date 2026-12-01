import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BadgeCheck,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { ECO_ROLE_OPTIONS } from '../../data/communityData';
import type { Language } from '../../data/i18n';
import type { GreenIdentity } from '../../hooks/useGreenIdentity';
import {
  resetCommunityProfileShareToken,
  saveCommunityProfile,
  type CommunityBioLink,
  type CommunityProfileRecord,
  type PassportVisibility,
} from '../../lib/api';
import { TurnstileWidget } from '../TurnstileWidget';

interface EcoPassportStudioProps {
  lang: Language;
  identity: GreenIdentity;
  myProfile: CommunityProfileRecord | null;
  getAccessToken: () => Promise<string>;
  onSaved: (profile: CommunityProfileRecord) => void;
  onNavigate: (to: string) => void;
  onOpenSsoModal: () => void;
}

type CardTheme = 'emerald_obsidian' | 'archival_paper';

export function renderEcoPassportCanvas(
  canvas: HTMLCanvasElement,
  data: {
    displayName: string;
    handle: string;
    passportCode: string;
    actorType: 'sso' | 'guest';
    roleBadge: string;
    region: string;
    bio: string;
    ecoPoints: number;
    visibility?: PassportVisibility;
    theme: CardTheme;
  }
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = 1200;
  const H = 720;
  canvas.width = W;
  canvas.height = H;

  const isDark = data.theme === 'emerald_obsidian';
  const visibility = data.visibility || 'private';

  // Background fill
  const bg = ctx.createLinearGradient(0, 0, W, H);
  if (isDark) {
    bg.addColorStop(0, '#0B0F14');
    bg.addColorStop(0.55, '#0F1B18');
    bg.addColorStop(1, '#09241B');
  } else {
    bg.addColorStop(0, '#FAF8F3');
    bg.addColorStop(0.6, '#F2F7F4');
    bg.addColorStop(1, '#E6F4EC');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle topographic contour rings on right side
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(16, 185, 129, 0.12)' : 'rgba(5, 150, 105, 0.11)';
  ctx.lineWidth = 1.5;
  for (let r = 80; r <= 440; r += 55) {
    ctx.beginPath();
    ctx.ellipse(980, 360, r * 1.15, r * 0.72, -0.22, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Outer editorial hairline frame
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.25)' : 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, W - 72, H - 72);

  // Top header divider
  ctx.strokeStyle = isDark ? 'rgba(16, 185, 129, 0.3)' : 'rgba(5, 150, 105, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(72, 134);
  ctx.lineTo(W - 72, 134);
  ctx.stroke();

  // Top left institutional kicker
  ctx.fillStyle = isDark ? '#34D399' : '#047857';
  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.fillText('PASPOR HIJAU · VZ GREEN ECOLOGICAL PASS', 72, 92);

  ctx.fillStyle = isDark ? '#94A3B8' : '#475569';
  ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('green.vz.gay · Ekosistem Perlindungan Seluruh Makhluk Hidup', 72, 118);

  // Top right registration code
  ctx.textAlign = 'right';
  ctx.fillStyle = isDark ? '#E2E8F0' : '#0F172A';
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillText(data.passportCode || 'VZG-ECO-NEW', W - 72, 96);

  ctx.fillStyle = isDark ? '#94A3B8' : '#64748B';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText(
    data.actorType === 'sso' ? 'TERVERIFIKASI AUTH0 SSO' : '--GUEST · PENGGUNA TAMU',
    W - 72,
    120
  );
  ctx.textAlign = 'left';

  // Left Initials Emblem Box
  const emblemX = 72;
  const emblemY = 178;
  ctx.fillStyle = isDark ? 'rgba(16, 185, 129, 0.14)' : 'rgba(5, 150, 105, 0.12)';
  ctx.fillRect(emblemX, emblemY, 156, 156);
  ctx.strokeStyle = isDark ? 'rgba(52, 211, 153, 0.45)' : 'rgba(5, 150, 105, 0.4)';
  ctx.lineWidth = 2;
  ctx.strokeRect(emblemX, emblemY, 156, 156);

  const initials =
    (data.displayName || 'VZ')
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'VZ';

  ctx.fillStyle = isDark ? '#6EE7B7' : '#065F46';
  ctx.font = '700 62px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, emblemX + 78, emblemY + 80);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Main Identity Details
  const infoX = 266;
  ctx.fillStyle = isDark ? '#FFFFFF' : '#0F172A';
  ctx.font = '700 46px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText((data.displayName || 'Relawan VZ Green').slice(0, 28), infoX, 224);

  const handleLine =
    data.actorType === 'sso'
      ? `@${data.handle || 'relawan'}  ·  Auth0 SSO (accounts.vz.gay)`
      : `@${data.handle || 'tamu'}  ·  --guest · Pengguna Tamu`;
  ctx.fillStyle = isDark ? '#34D399' : '#047857';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText(handleLine, infoX, 266);

  ctx.fillStyle = isDark ? '#CBD5E1' : '#334155';
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    `${data.roleBadge || 'Relawan Lapangan'}  ·  ${data.region || 'Indonesia'}`,
    infoX,
    310
  );

  // Bio text wrap (max 2 lines)
  const bioText =
    data.bio.trim() ||
    'Berperan aktif menjaga hutan, pesisir, satwa liar, dan gaya hidup rendah karbon di Nusantara.';
  ctx.fillStyle = isDark ? '#94A3B8' : '#475569';
  ctx.font = '400 22px "Plus Jakarta Sans", system-ui, sans-serif';

  const words = bioText.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > 760) {
      lines.push(line);
      line = w;
      if (lines.length === 2) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < 2) lines.push(line);
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, 72, 410 + idx * 34);
  });

  // Bottom Metadata Grid
  const gridY = 514;
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(72, gridY);
  ctx.lineTo(W - 72, gridY);
  ctx.stroke();

  const linkColumnValue =
    visibility === 'public'
      ? `green.vz.gay/u/${data.handle || 'anda'}`
      : visibility === 'unlisted'
        ? 'UNLISTED · TAUTAN RAHASIA'
        : 'PRIVAT · HANYA PEMILIK';

  const cols = [
    { label: 'POIN EKOLOGI', value: `${data.ecoPoints} PTS` },
    {
      label: visibility === 'public' ? 'PROFIL LINK-IN-BIO' : 'VISIBILITAS PASPOR',
      value: linkColumnValue,
    },
    {
      label: 'STATUS KEPESERTAAN',
      value: data.actorType === 'sso' ? 'WARGA SSO' : 'TAMU (--GUEST)',
    },
  ];

  cols.forEach((col, i) => {
    const cx = 72 + i * 360;
    ctx.fillStyle = '#64748B';
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillText(col.label, cx, gridY + 42);

    ctx.fillStyle = isDark ? '#F8FAFC' : '#0F172A';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText(col.value.slice(0, 26), cx, gridY + 78);
  });

  // Footer line
  ctx.fillStyle = '#64748B';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText(
    'DITERBITKAN OLEH VZ GREEN · PT GALERI LANGKAH BAHAGIA YUWANA (GALBAY) · 2026',
    72,
    H - 60
  );
}

export function EcoPassportStudio({
  lang,
  identity,
  myProfile,
  getAccessToken,
  onSaved,
  onNavigate,
  onOpenSsoModal,
}: EcoPassportStudioProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const defaultHandle =
    myProfile?.handle ||
    (identity.mode === 'sso'
      ? identity.ssoUsername.toLowerCase().replace(/[^a-z0-9._-]/g, '')
      : (identity.guestAlias || 'relawan.tamu').toLowerCase().replace(/[^a-z0-9._-]/g, '.'));

  const [handle, setHandle] = useState(defaultHandle);
  const [displayName, setDisplayName] = useState(myProfile?.displayName || identity.displayName);
  const [roleBadge, setRoleBadge] = useState(myProfile?.roleBadge || 'Relawan Lapangan');
  const [region, setRegion] = useState(myProfile?.region || 'Indonesia');
  const [bio, setBio] = useState(myProfile?.bio || '');
  const [visibility, setVisibility] = useState<PassportVisibility>(
    myProfile?.visibility || 'private'
  );
  const [links, setLinks] = useState<CommunityBioLink[]>(
    myProfile?.links?.length
      ? myProfile.links
      : [{ label: 'Portal VZ Green', url: 'https://green.vz.gay' }]
  );
  const [cardTheme, setCardTheme] = useState<CardTheme>('emerald_obsidian');

  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileNonce, setTurnstileNonce] = useState(0);
  const [saving, setSaving] = useState(false);
  const [resettingToken, setResettingToken] = useState(false);
  const [confirmResetToken, setConfirmResetToken] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (!myProfile) return;
    setHandle(myProfile.handle);
    setDisplayName(myProfile.displayName);
    setRoleBadge(myProfile.roleBadge);
    setRegion(myProfile.region);
    setBio(myProfile.bio);
    setVisibility(myProfile.visibility || 'private');
    setLinks(
      myProfile.links.length
        ? myProfile.links
        : [{ label: 'Portal VZ Green', url: 'https://green.vz.gay' }]
    );
  }, [myProfile]);

  const passportCode = myProfile?.passportCode || 'VZG-ECO-PREVIEW';
  const ecoPoints = myProfile?.ecoPoints ?? 25;

  useEffect(() => {
    if (!canvasRef.current) return;
    renderEcoPassportCanvas(canvasRef.current, {
      displayName: displayName.trim() || identity.displayName,
      handle: handle.trim().toLowerCase().replace(/^@/, '') || 'relawan',
      passportCode,
      actorType: identity.mode,
      roleBadge,
      region,
      bio,
      ecoPoints,
      visibility,
      theme: cardTheme,
    });
  }, [
    bio,
    cardTheme,
    displayName,
    ecoPoints,
    handle,
    identity.displayName,
    identity.mode,
    passportCode,
    region,
    roleBadge,
    visibility,
  ]);

  const handleDownloadPng = () => {
    if (!canvasRef.current) return;
    const link = document.createElement('a');
    const safeName = (handle || 'paspor-hijau').replace(/[^a-z0-9._-]/gi, '-');
    link.download = `paspor-hijau-${safeName}.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
  };

  const handleAddLinkRow = () => {
    if (links.length >= 5) return;
    setLinks((prev) => [...prev, { label: '', url: 'https://' }]);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (identity.mode !== 'sso' && !turnstileToken) {
      setFeedback({
        type: 'err',
        text:
          lang === 'id'
            ? 'Pengguna tamu wajib menyelesaikan Cloudflare Turnstile sebelum menyimpan Paspor Hijau.'
            : 'Guest users must complete Cloudflare Turnstile verification before saving.',
      });
      return;
    }

    setSaving(true);
    try {
      const accessToken = identity.mode === 'sso' ? await getAccessToken() : undefined;
      const cleanLinks = links
        .map((l) => ({ label: l.label.trim(), url: l.url.trim() }))
        .filter((l) => l.label && l.url.startsWith('https://'));

      const saved = await saveCommunityProfile(
        {
          actorKey: identity.actorKey,
          authorName: displayName.trim() || identity.displayName,
          handle: handle.trim().toLowerCase().replace(/^@/, ''),
          displayName: displayName.trim() || identity.displayName,
          roleBadge,
          region: region.trim() || 'Indonesia',
          bio: bio.trim(),
          links: cleanLinks,
          visibility,
          turnstileToken: identity.mode !== 'sso' ? turnstileToken : undefined,
        },
        accessToken
      );

      onSaved(saved);
      const visLabel =
        saved.visibility === 'public'
          ? lang === 'id'
            ? 'Publik'
            : 'Public'
          : saved.visibility === 'unlisted'
            ? lang === 'id'
              ? 'Unlisted (Tautan Rahasia)'
              : 'Unlisted (Secret Link)'
            : lang === 'id'
              ? 'Privat (Hanya Saya)'
              : 'Private (Only Me)';

      setFeedback({
        type: 'ok',
        text:
          lang === 'id'
            ? `Paspor Hijau @${saved.handle} berhasil disimpan dengan visibilitas ${visLabel}.`
            : `Eco-Passport @${saved.handle} saved with ${visLabel} visibility.`,
      });
      if (identity.mode !== 'sso') {
        setTurnstileToken('');
        setTurnstileNonce((n) => n + 1);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan Paspor Hijau.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetShareToken = async () => {
    if (!myProfile) return;
    setResettingToken(true);
    setFeedback(null);
    try {
      const accessToken = identity.mode === 'sso' ? await getAccessToken() : undefined;
      const res = await resetCommunityProfileShareToken(identity.actorKey, accessToken);
      onSaved({
        ...myProfile,
        shareToken: res.shareToken,
        visibility: res.visibility,
      });
      setConfirmResetToken(false);
      setFeedback({
        type: 'ok',
        text:
          lang === 'id'
            ? 'Tautan rahasia Unlisted berhasil direset. Tautan lama kini tidak lagi berlaku.'
            : 'Unlisted secret link rotated. Previous link is now revoked.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mereset tautan rahasia.',
      });
    } finally {
      setResettingToken(false);
    }
  };

  const savedVisibility: PassportVisibility = myProfile?.visibility || 'private';
  const savedProfilePath = myProfile
    ? savedVisibility === 'unlisted' && myProfile.shareToken
      ? `/u/${myProfile.handle}?k=${encodeURIComponent(myProfile.shareToken)}`
      : `/u/${myProfile.handle}`
    : '';
  const savedFullUrl =
    typeof window !== 'undefined' && savedProfilePath
      ? `${window.location.origin}${savedProfilePath}`
      : '';

  const handleCopyProfileUrl = async () => {
    if (!savedFullUrl || savedVisibility === 'private') return;
    try {
      await navigator.clipboard.writeText(savedFullUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const visibilityOptions: {
    id: PassportVisibility;
    icon: typeof Lock;
    title: string;
    desc: string;
    badge?: string;
  }[] = [
    {
      id: 'private',
      icon: Lock,
      title: lang === 'id' ? '1. Privat (Hanya Saya)' : '1. Private (Only Me)',
      badge: lang === 'id' ? 'Default' : 'Default',
      desc:
        lang === 'id'
          ? 'Terkunci penuh. Tidak tampil di Direktori, Beranda, Papan Peringkat, maupun tautan publik. Hanya Anda yang dapat melihat & unduh PNG.'
          : 'Fully private. Hidden from Directory, Home, Leaderboard, and public links. Only you can preview and download PNG.',
    },
    {
      id: 'unlisted',
      icon: Link2,
      title: lang === 'id' ? '2. Unlisted (Via Tautan Rahasia)' : '2. Unlisted (Secret Link)',
      desc:
        lang === 'id'
          ? 'Tidak tampil di Direktori, Beranda, Papan Peringkat, atau mesin pencari. Dapat dibuka siapa saja yang memegang tautan acak (?k=...) dan bisa direset kapan saja.'
          : 'Hidden from Directory, Home, Leaderboard, and search engines. Accessible only via a resettable random link (?k=...).',
    },
    {
      id: 'public',
      icon: Globe,
      title: lang === 'id' ? '3. Publik' : '3. Public',
      desc:
        lang === 'id'
          ? 'Tampil di Direktori Relawan, Sorotan Beranda, Papan Peringkat Poin, dan dapat diakses langsung melalui tautan /u/handle.'
          : 'Visible in Volunteer Directory, Home Spotlight, Leaderboard, and accessible directly at /u/handle.',
    },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Live Deterministic Canvas Preview + Visibility Share Panel */}
      <div className="lg:col-span-7 space-y-4">
        <div className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                02 / PASPOR HIJAU STUDIO · 1200×720 PNG
              </p>
              <h2 className="mt-0.5 font-display text-lg font-bold text-slate-900 dark:text-white">
                {lang === 'id' ? 'Pratinjau Kartu Identitas Ekologi' : 'Live Eco-Passport Card Preview'}
              </h2>
            </div>

            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-[#191D26] border border-slate-200 dark:border-[#262B38] text-xs">
              <button
                type="button"
                onClick={() => setCardTheme('emerald_obsidian')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  cardTheme === 'emerald_obsidian'
                    ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {lang === 'id' ? 'Obsidian Gelap' : 'Obsidian Dark'}
              </button>
              <button
                type="button"
                onClick={() => setCardTheme('archival_paper')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  cardTheme === 'archival_paper'
                    ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {lang === 'id' ? 'Kertas Arsip' : 'Archival Paper'}
              </button>
            </div>
          </div>

          <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-[#252B37] bg-slate-950">
            <canvas ref={canvasRef} className="w-full h-auto block" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{lang === 'id' ? 'Unduh Paspor PNG' : 'Download Passport PNG'}</span>
            </button>

            {myProfile && savedVisibility === 'public' && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyProfileUrl}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#2A303E] hover:border-emerald-600/60 rounded-lg cursor-pointer"
                >
                  {copiedUrl ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedUrl
                      ? lang === 'id'
                        ? 'Tautan Tersalin'
                        : 'Copied'
                      : `/u/${myProfile.handle}`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(`/u/${myProfile.handle}`)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 border border-emerald-600/30 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 rounded-lg cursor-pointer"
                >
                  <span>{lang === 'id' ? 'Buka Link-in-Bio' : 'Open Link-in-Bio'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {myProfile && savedVisibility === 'private' && (
              <button
                type="button"
                onClick={() => onNavigate(`/u/${myProfile.handle}`)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#2A303E] hover:border-emerald-600/60 rounded-lg cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                <span>{lang === 'id' ? 'Pratinjau Pemilik' : 'Owner Preview'}</span>
              </button>
            )}
          </div>

          {/* Saved Visibility Status & Secret Link Panel */}
          {myProfile && (
            <div className="pt-3 border-t border-slate-100 dark:border-[#1E232D] space-y-2.5">
              {savedVisibility === 'private' && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D1016] border border-slate-200 dark:border-[#242A38] flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                  <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {lang === 'id'
                        ? 'Status Tersimpan: Privat (Hanya Saya)'
                        : 'Saved Status: Private (Only Me)'}
                    </p>
                    <p>
                      {lang === 'id'
                        ? 'Paspor Anda disembunyikan dari Direktori Relawan, Beranda, Papan Peringkat, dan tidak dapat diakses orang lain melalui tautan. Ubah visibilitas ke Unlisted atau Publik jika ingin berbagi.'
                        : 'Hidden from Directory, Home, Leaderboard, and blocked for other visitors. Switch to Unlisted or Public to share.'}
                    </p>
                  </div>
                </div>
              )}

              {savedVisibility === 'unlisted' && (
                <div className="p-3.5 rounded-lg bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/30 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'id'
                          ? 'Status Tersimpan: Unlisted (Tautan Rahasia)'
                          : 'Saved Status: Unlisted (Secret Link)'}
                      </span>
                    </p>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-amber-700 dark:text-amber-400">
                      NOINDEX · HIDDEN FROM DIRECTORY
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={savedFullUrl}
                      aria-label="Unlisted secret passport link"
                      className="flex-1 px-2.5 py-1.5 text-xs font-mono rounded-lg bg-white dark:bg-[#0B0D11] border border-amber-300/70 dark:border-amber-500/30 text-slate-800 dark:text-slate-200"
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleCopyProfileUrl}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                      >
                        {copiedUrl ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {copiedUrl
                            ? lang === 'id'
                              ? 'Tersalin'
                              : 'Copied'
                            : lang === 'id'
                              ? 'Salin Tautan'
                              : 'Copy Link'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate(savedProfilePath)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#2A303E] rounded-lg hover:border-emerald-600 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{lang === 'id' ? 'Buka' : 'Open'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-amber-900/80 dark:text-amber-200/80">
                    <span>
                      {lang === 'id'
                        ? 'Tautan tersebar tanpa izin? Reset untuk membuat token acak baru.'
                        : 'Link shared unintentionally? Reset to generate a new secret token.'}
                    </span>

                    {!confirmResetToken ? (
                      <button
                        type="button"
                        onClick={() => setConfirmResetToken(true)}
                        className="inline-flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{lang === 'id' ? 'Reset Tautan Rahasia' : 'Reset Secret Link'}</span>
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-2">
                        <span className="font-medium text-rose-700 dark:text-rose-400">
                          {lang === 'id' ? 'Tautan lama akan hangus.' : 'Old link will stop working.'}
                        </span>
                        <button
                          type="button"
                          disabled={resettingToken}
                          onClick={handleResetShareToken}
                          className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {resettingToken
                            ? lang === 'id'
                              ? 'Mereset...'
                              : 'Resetting...'
                            : lang === 'id'
                              ? 'Konfirmasi Reset'
                              : 'Confirm Reset'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResetToken(false)}
                          className="text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                        >
                          {lang === 'id' ? 'Batal' : 'Cancel'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {savedVisibility === 'public' && (
                <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/25 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                  <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <p>
                    {lang === 'id'
                      ? `Status Tersimpan: Publik. Paspor @${myProfile.handle} tampil di Direktori Relawan, Beranda, dan Papan Peringkat.`
                      : `Saved Status: Public. Passport @${myProfile.handle} is listed in Volunteer Directory, Home, and Leaderboard.`}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: Editor Form + 3-Tier Visibility + Link-in-Bio Builder */}
      <form
        onSubmit={handleSave}
        className="lg:col-span-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 space-y-4"
      >
        <div className="pb-3 border-b border-slate-200 dark:border-[#232732]">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {lang === 'id' ? 'Atur Paspor Hijau & Visibilitas' : 'Configure Eco-Passport & Visibility'}
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {identity.mode === 'sso' ? (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                <BadgeCheck className="w-3.5 h-3.5" />
                <span>
                  {lang === 'id'
                    ? 'Akun Auth0 SSO terverifikasi · Simpan bebas captcha.'
                    : 'Verified Auth0 SSO · Save without captcha.'}
                </span>
              </span>
            ) : (
              <span>
                {lang === 'id'
                  ? 'Mode Tamu aktif (--guest · Pengguna Tamu). Selesaikan Turnstile di bawah untuk menyimpan paspor.'
                  : 'Guest mode active (--guest · Guest User). Complete Turnstile below to save your passport.'}
              </span>
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="pp-handle"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {lang === 'id' ? 'Handle URL (/u/...)' : 'Profile Handle (/u/...)'}
            </label>
            <input
              id="pp-handle"
              type="text"
              required
              minLength={4}
              maxLength={30}
              value={handle}
              onChange={(e) =>
                setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))
              }
              placeholder="penjaga.hutan"
              className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
            />
          </div>
          <div>
            <label
              htmlFor="pp-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {lang === 'id' ? 'Nama Tampilan / Panggilan' : 'Display Name / Alias'}
            </label>
            <input
              id="pp-name"
              type="text"
              required
              maxLength={48}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="pp-role"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {lang === 'id' ? 'Peran / Fokus Ekologi' : 'Ecological Specialty'}
            </label>
            <select
              id="pp-role"
              value={roleBadge}
              onChange={(e) => setRoleBadge(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
            >
              {ECO_ROLE_OPTIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label[lang]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="pp-region"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {lang === 'id' ? 'Wilayah / Domisili' : 'Region / City'}
            </label>
            <input
              id="pp-region"
              type="text"
              maxLength={80}
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              placeholder="Bandung, Jawa Barat"
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="pp-bio"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
          >
            {lang === 'id' ? 'Bio Singkat Relawan' : 'Short Ecological Bio'}
          </label>
          <textarea
            id="pp-bio"
            rows={2}
            maxLength={260}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder={
              lang === 'id'
                ? 'Ceritakan fokus pelestarian alam, proyek komunitas, atau kebiasaan rendah karbon Anda...'
                : 'Share your conservation focus, local community work, or low-carbon habits...'
            }
            className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
          />
        </div>

        {/* 3-Tier YouTube-Style Visibility Selector */}
        <fieldset className="space-y-2 pt-2 border-t border-slate-100 dark:border-[#1E232D]">
          <legend className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
            {lang === 'id' ? 'Visibilitas Paspor Hijau' : 'Eco-Passport Visibility'}
          </legend>
          <div className="space-y-2">
            {visibilityOptions.map((opt) => {
              const Icon = opt.icon;
              const selected = visibility === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setVisibility(opt.id)}
                  aria-pressed={selected}
                  className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer flex items-start gap-2.5 ${
                    selected
                      ? 'bg-emerald-50/80 dark:bg-emerald-500/10 border-emerald-600 dark:border-emerald-500'
                      : 'bg-[#FAFAFA] dark:bg-[#0D1016] border-slate-200 dark:border-[#242A38] hover:border-slate-300 dark:hover:border-[#343C4F]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      selected
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold ${
                          selected
                            ? 'text-emerald-900 dark:text-emerald-200'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {opt.title}
                      </span>
                      {opt.badge && (
                        <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {opt.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                      {opt.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Link-in-Bio HTTPS Links */}
        <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-[#1E232D]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {lang === 'id'
                ? 'Tautan Link-in-Bio (HTTPS saja, maks. 5)'
                : 'Link-in-Bio URLs (HTTPS only, max 5)'}
            </span>
            {links.length < 5 && (
              <button
                type="button"
                onClick={handleAddLinkRow}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'id' ? 'Tambah Tautan' : 'Add Link'}</span>
              </button>
            )}
          </div>
          <div className="space-y-2">
            {links.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  maxLength={48}
                  value={item.label}
                  onChange={(e) =>
                    setLinks((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row))
                    )
                  }
                  placeholder={lang === 'id' ? 'Label' : 'Label'}
                  className="col-span-4 px-2.5 py-1.5 text-xs rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                />
                <input
                  type="url"
                  value={item.url}
                  onChange={(e) =>
                    setLinks((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, url: e.target.value } : row))
                    )
                  }
                  placeholder="https://..."
                  className="col-span-7 px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                />
                <button
                  type="button"
                  onClick={() => setLinks((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Remove link"
                  className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Turnstile Gate for Guest Only */}
        {identity.mode !== 'sso' ? (
          <div className="pt-2 border-t border-slate-200 dark:border-[#232732] space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>{lang === 'id' ? 'Verifikasi Tamu (--guest)' : 'Guest Verification (--guest)'}</span>
              <button
                type="button"
                onClick={onOpenSsoModal}
                className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {lang === 'id' ? 'Masuk SSO agar bebas captcha' : 'Sign in SSO to skip captcha'}
              </button>
            </div>
            <TurnstileWidget
              lang={lang}
              action="community_profile"
              resetSignal={turnstileNonce}
              onTokenChange={setTurnstileToken}
            />
          </div>
        ) : (
          <div className="p-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/25 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              {lang === 'id'
                ? 'Identitas Auth0 SSO terverifikasi — simpan Paspor Hijau bebas captcha.'
                : 'Auth0 SSO verified — save your Eco-Passport without captcha.'}
            </span>
          </div>
        )}

        {feedback && (
          <p
            className={`text-xs ${
              feedback.type === 'ok'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {feedback.text}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>
            {saving
              ? lang === 'id'
                ? 'Menyimpan Paspor...'
                : 'Saving Passport...'
              : visibility === 'public'
                ? lang === 'id'
                  ? 'Simpan & Publikasikan Paspor'
                  : 'Save & Publish Passport'
                : visibility === 'unlisted'
                  ? lang === 'id'
                    ? 'Simpan Paspor (Unlisted)'
                    : 'Save Passport (Unlisted)'
                  : lang === 'id'
                    ? 'Simpan Paspor (Privat)'
                    : 'Save Passport (Private)'}
          </span>
        </button>
      </form>
    </div>
  );
}
