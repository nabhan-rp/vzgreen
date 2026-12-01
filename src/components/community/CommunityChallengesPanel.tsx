import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  Award,
  BadgeCheck,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { getCurrentIsoWeekKey, WEEKLY_ECO_CHALLENGES } from '../../data/communityData';
import type { Language } from '../../data/i18n';
import type { GreenIdentity } from '../../hooks/useGreenIdentity';
import {
  claimCommunityChallenge,
  fetchCommunityChallenges,
  type CommunityChallengeClaimRecord,
  type CommunityLeaderboardEntry,
} from '../../lib/api';
import { TurnstileWidget } from '../TurnstileWidget';

interface CommunityChallengesPanelProps {
  lang: Language;
  identity: GreenIdentity;
  myHandle: string;
  getAccessToken: () => Promise<string>;
  onNavigate: (to: string) => void;
  onOpenSsoModal: () => void;
  onMutated: () => void;
}

export function CommunityChallengesPanel({
  lang,
  identity,
  myHandle,
  getAccessToken,
  onNavigate,
  onOpenSsoModal,
  onMutated,
}: CommunityChallengesPanelProps) {
  const [loading, setLoading] = useState(true);
  const [weekKey, setWeekKey] = useState(() => getCurrentIsoWeekKey());
  const [myClaimedIds, setMyClaimedIds] = useState<string[]>([]);
  const [countsByChallenge, setCountsByChallenge] = useState<Record<string, number>>({});
  const [recentClaims, setRecentClaims] = useState<CommunityChallengeClaimRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<CommunityLeaderboardEntry[]>([]);

  // Active claim drawer
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(null);
  const [claimNote, setClaimNote] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await fetchCommunityChallenges(identity.actorKey);
      if (data.weekKey) setWeekKey(data.weekKey);
      setMyClaimedIds(data.myClaimedIds);
      setCountsByChallenge(data.countsByChallenge);
      setRecentClaims(data.recentClaims);
      setLeaderboard(data.leaderboard);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity.actorKey]);

  const handleOpenClaim = (challengeId: string) => {
    setErrorMsg(null);
    setClaimNote('');
    setActiveChallengeId((prev) => (prev === challengeId ? null : challengeId));
    if (identity.mode === 'guest') {
      setTurnstileToken('');
      setTurnstileReset((v) => v + 1);
    }
  };

  const handleSubmitClaim = async (e: FormEvent, challengeId: string) => {
    e.preventDefault();
    setErrorMsg(null);

    if (claimNote.trim().length < 6) {
      setErrorMsg(
        lang === 'id'
          ? 'Tuliskan catatan bukti aksi singkat (minimal 6 karakter).'
          : 'Write a brief proof note of your action (at least 6 characters).'
      );
      return;
    }
    if (identity.mode === 'guest' && !turnstileToken) {
      setErrorMsg(
        lang === 'id'
          ? 'Tamu wajib menyelesaikan Cloudflare Turnstile sebelum klaim poin tantangan.'
          : 'Guests must complete Cloudflare Turnstile before claiming challenge points.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const token = identity.mode === 'sso' ? await getAccessToken() : undefined;
      const authorName =
        identity.mode === 'sso'
          ? identity.displayName
          : identity.guestAlias.trim() || 'Tamu Hijau';
      const created = await claimCommunityChallenge(
        {
          challengeId,
          actorKey: identity.actorKey,
          authorName,
          authorHandle: myHandle || undefined,
          note: claimNote.trim(),
          turnstileToken: identity.mode === 'guest' ? turnstileToken : undefined,
        },
        token
      );

      setMyClaimedIds((prev) => (prev.includes(challengeId) ? prev : [...prev, challengeId]));
      setCountsByChallenge((prev) => ({
        ...prev,
        [challengeId]: (prev[challengeId] || 0) + 1,
      }));
      setRecentClaims((prev) => [created, ...prev].slice(0, 20));
      setActiveChallengeId(null);
      setClaimNote('');
      if (identity.mode === 'guest') {
        setTurnstileToken('');
        setTurnstileReset((v) => v + 1);
      }
      onMutated();
      void loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'id'
            ? 'Gagal mengklaim tantangan.'
            : 'Failed to claim challenge.'
      );
      if (identity.mode === 'guest') {
        setTurnstileToken('');
        setTurnstileReset((v) => v + 1);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-10 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>
          {lang === 'id'
            ? 'Memuat tantangan mingguan & papan peringkat...'
            : 'Loading weekly challenges & leaderboard...'}
        </span>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 7 cols: Weekly Challenges & Recent Check-ins */}
      <div className="lg:col-span-7 space-y-6">
        <section className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-[#232732] flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {lang === 'id' ? 'Tantangan Hijau Mingguan' : 'Weekly Green Challenges'}
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'id'
                  ? 'Selesaikan aksi nyata minggu ini, catat bukti ringkas, dan kumpulkan poin ke Paspor Hijau.'
                  : 'Complete practical actions this week, log a brief note, and earn Eco-Passport points.'}
              </p>
            </div>
            <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400">
              {weekKey}
            </span>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-[#232732]">
            {WEEKLY_ECO_CHALLENGES.map((chl) => {
              const claimed = myClaimedIds.includes(chl.id);
              const claimCount = countsByChallenge[chl.id] || 0;
              const isOpen = activeChallengeId === chl.id;

              return (
                <div key={chl.id} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 max-w-xl">
                      <div className="flex items-center gap-2 font-mono text-xs">
                        <span className="text-slate-400">{chl.code}</span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          +{chl.points} pts
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                          {claimCount} {lang === 'id' ? 'klaim minggu ini' : 'claims this week'}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {chl.title[lang]}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {chl.summary[lang]}
                      </p>
                    </div>

                    {claimed ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{lang === 'id' ? 'Tercatat Minggu Ini' : 'Claimed This Week'}</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenClaim(chl.id)}
                        className="px-3.5 py-2 rounded-lg border border-emerald-600/50 dark:border-emerald-500/40 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 transition-colors cursor-pointer shrink-0"
                      >
                        {isOpen
                          ? lang === 'id'
                            ? 'Batal'
                            : 'Cancel'
                          : lang === 'id'
                            ? 'Catat Aksi'
                            : 'Check In'}
                      </button>
                    )}
                  </div>

                  {isOpen && !claimed && (
                    <form
                      onSubmit={(e) => void handleSubmitClaim(e, chl.id)}
                      className="mt-3 p-4 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200 dark:border-[#232732] space-y-3"
                    >
                      <label className="block text-xs text-slate-600 dark:text-slate-300">
                        {chl.verificationHint[lang]}
                      </label>
                      <textarea
                        rows={2}
                        required
                        maxLength={280}
                        value={claimNote}
                        onChange={(e) => setClaimNote(e.target.value)}
                        placeholder={
                          lang === 'id'
                            ? 'Tuliskan ringkasan singkat aksi nyata Anda...'
                            : 'Write a concise summary of your real-world action...'
                        }
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#252B38] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                      />

                      {identity.mode === 'sso' ? (
                        <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>
                            {lang === 'id'
                              ? 'Akun VZ SSO · Langsung klaim tanpa captcha.'
                              : 'VZ SSO account · Claim directly without captcha.'}
                          </span>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span>
                              {identity.guestAlias.trim() || 'Tamu Hijau'}{' '}
                              <span className="font-mono text-amber-700 dark:text-amber-400">
                                --guest · {lang === 'id' ? 'Pengguna Tamu' : 'Guest'}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={onOpenSsoModal}
                              className="text-emerald-700 dark:text-emerald-400 hover:underline font-medium cursor-pointer"
                            >
                              {lang === 'id' ? 'Masuk SSO (bebas captcha)' : 'Sign in SSO (no captcha)'}
                            </button>
                          </div>
                          <TurnstileWidget
                            lang={lang}
                            action="community_challenge"
                            resetSignal={turnstileReset}
                            onTokenChange={setTurnstileToken}
                          />
                        </div>
                      )}

                      {errorMsg && (
                        <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                          {errorMsg}
                        </p>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={submitting || (identity.mode === 'guest' && !turnstileToken)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white dark:text-slate-950 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>
                            {lang === 'id'
                              ? `Klaim +${chl.points} Poin`
                              : `Claim +${chl.points} Points`}
                          </span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Recent Check-in Journal */}
        <section className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {lang === 'id' ? 'Catatan Check-in Terbaru Minggu Ini' : 'Recent Weekly Check-ins'}
          </h3>
          {recentClaims.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Belum ada check-in minggu ini. Jadilah yang pertama!'
                : 'No check-ins yet this week. Be the first!'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#1E232D]">
              {recentClaims.map((item) => {
                const chlMeta = WEEKLY_ECO_CHALLENGES.find((c) => c.id === item.challengeId);
                return (
                  <div key={item.id} className="py-3 space-y-1 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {item.authorName}
                        </span>
                        {item.actorType === 'sso' ? (
                          <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400">
                            <BadgeCheck className="w-3.5 h-3.5" />
                            <span>Akun VZ</span>
                          </span>
                        ) : (
                          <span className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
                            --guest · {lang === 'id' ? 'Pengguna Tamu' : 'Guest'}
                          </span>
                        )}
                      </div>
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        +{item.points} pts
                      </span>
                    </div>
                    {chlMeta && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {chlMeta.title[lang]}
                      </p>
                    )}
                    <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                      {item.note}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Right 5 cols: Community Eco-Points Leaderboard */}
      <aside className="lg:col-span-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#232732]">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {lang === 'id' ? 'Papan Peringkat Poin Hijau' : 'Eco-Points Leaderboard'}
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'id'
              ? 'Akumulasi poin dari momen lapangan, pin peta aksi, obrolan aktif, dan tantangan mingguan.'
              : 'Cumulative points from field moments, action pins, channel activity, and weekly challenges.'}
          </p>
        </div>

        {leaderboard.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
            {lang === 'id'
              ? 'Buat Paspor Hijau untuk masuk ke papan peringkat komunitas.'
              : 'Create an Eco-Passport to appear on the community leaderboard.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-[#1E232D]">
            {leaderboard.map((entry) => (
              <div
                key={entry.handle}
                className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-[#171B23] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`font-mono text-sm font-bold tabular-nums w-6 text-center shrink-0 ${
                      entry.rank <= 3
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {String(entry.rank).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/u/${entry.handle}`)}
                        className="font-semibold text-sm text-slate-900 dark:text-white hover:text-emerald-700 dark:hover:text-emerald-400 truncate cursor-pointer text-left"
                      >
                        {entry.displayName}
                      </button>
                      {entry.actorType === 'sso' ? (
                        <BadgeCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <span className="font-mono text-[10px] text-amber-700 dark:text-amber-400 shrink-0">
                          --guest
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {entry.roleBadge} · {entry.region}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {entry.ecoPoints}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/u/${entry.handle}`)}
                    className="text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                    title={lang === 'id' ? 'Lihat Paspor Publik' : 'View Public Passport'}
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}
