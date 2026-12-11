import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Loader2,
  MapPin,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { ACTION_REFORESTATION_IMAGE } from '../data/greenData';
import { UI_COPY, type Language } from '../data/i18n';
import type { GreenIdentity } from '../hooks/useGreenIdentity';
import {
  createGreenAction,
  fetchGreenActions,
  joinGreenAction,
  type GreenActionItem,
} from '../lib/api';
import { TurnstileWidget } from './TurnstileWidget';

interface ActionsViewProps {
  lang: Language;
  identity: GreenIdentity;
  getAccessToken: () => Promise<string>;
}

type ActionFilter = 'all' | GreenActionItem['category'];

export function ActionsView({ lang, identity, getAccessToken }: ActionsViewProps) {
  const t = UI_COPY[lang].actions;
  const [actions, setActions] = useState<GreenActionItem[]>([]);
  const [joinedIds, setJoinedIds] = useState<string[]>([]);
  const [filter, setFilter] = useState<ActionFilter>('all');
  const [loading, setLoading] = useState(true);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [showProposeModal, setShowProposeModal] = useState(false);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Propose Action Form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<GreenActionItem['category']>('reforestation');
  const [region, setRegion] = useState('');
  const [eventDate, setEventDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [organizer, setOrganizer] = useState(
    identity.mode === 'sso' ? `@${identity.ssoUsername}` : identity.guestAlias
  );
  const [targetVolunteers, setTargetVolunteers] = useState(50);
  const [description, setDescription] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!organizer) {
      const suggested =
        identity.mode === 'sso' ? `@${identity.ssoUsername}` : identity.guestAlias;
      if (suggested) setOrganizer(suggested);
    }
  }, [identity.guestAlias, identity.mode, identity.ssoUsername, organizer]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const load = async () => {
      try {
        const token = identity.mode === 'sso' ? await getAccessToken().catch(() => '') : undefined;
        const res = await fetchGreenActions(identity.actorKey, token || undefined);
        if (!active) return;
        setActions(res.actions);
        setJoinedIds(res.joinedIds);
      } catch {
        // Keep current list on transient failure
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [getAccessToken, identity.actorKey, identity.mode]);

  const filteredActions = useMemo(() => {
    if (filter === 'all') return actions;
    return actions.filter((item) => item.category === filter);
  }, [actions, filter]);

  const handleJoin = async (actionId: string) => {
    if (joinedIds.includes(actionId) || joiningId) return;
    setJoiningId(actionId);
    try {
      const token = identity.mode === 'sso' ? await getAccessToken().catch(() => '') : undefined;
      const res = await joinGreenAction(
        actionId,
        identity.actorKey,
        identity.displayName,
        token || undefined
      );
      setJoinedIds((prev) => (prev.includes(actionId) ? prev : [...prev, actionId]));
      setActions((prev) =>
        prev.map((a) =>
          a.id === actionId ? { ...a, currentVolunteers: res.currentVolunteers } : a
        )
      );
    } catch {
      // Ignore transient error
    } finally {
      setJoiningId(null);
    }
  };

  const handleProposeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!turnstileToken) {
      setFormError(
        lang === 'id'
          ? 'Harap selesaikan verifikasi keamanan terlebih dahulu.'
          : 'Please complete the security verification first.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const token = identity.mode === 'sso' ? await getAccessToken().catch(() => '') : undefined;
      const created = await createGreenAction(
        {
          title,
          category,
          region,
          eventDate,
          organizer,
          targetVolunteers,
          description,
          actorKey: identity.actorKey,
          turnstileToken,
        },
        token || undefined
      );
      setActions((prev) => [created, ...prev]);
      setJoinedIds((prev) => [...prev, created.id]);
      setTitle('');
      setRegion('');
      setDescription('');
      setTurnstileReset((n) => n + 1);
      setShowProposeModal(false);
      setBannerSuccess(t.createdSuccess);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to publish action');
    } finally {
      setSubmitting(false);
    }
  };

  const filterButtons: { id: ActionFilter; label: string }[] = [
    { id: 'all', label: t.filters.all },
    { id: 'reforestation', label: t.filters.reforestation },
    { id: 'marine', label: t.filters.marine },
    { id: 'zero_waste', label: t.filters.zero_waste },
    { id: 'wildlife', label: t.filters.wildlife },
  ];

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-8">
      {/* Header + Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch pb-8 border-b border-slate-200 dark:border-[#232732]">
        <div className="lg:col-span-7 flex flex-col justify-between gap-5">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
              {t.title}
            </h1>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setShowProposeModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{t.proposeButton}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-200 dark:border-[#232732] min-h-[190px] bg-slate-100 dark:bg-[#171B24]">
          <img
            src={ACTION_REFORESTATION_IMAGE}
            alt={
              lang === 'id'
                ? 'Relawan komunitas VZ Green menanam bibit pohon asli'
                : 'VZ Green community volunteers planting native saplings'
            }
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      {bannerSuccess && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-between gap-3 text-sm text-emerald-800 dark:text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{bannerSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerSuccess(null)}
            className="p-1 hover:opacity-75 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#151922] border border-slate-200/80 dark:border-[#232732] w-fit">
        {filterButtons.map((btn) => {
          const active = filter === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {btn.label}
            </button>
          );
        })}
      </div>

      {/* Actions Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-56 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] animate-pulse"
            />
          ))}
        </div>
      ) : filteredActions.length === 0 ? (
        <div className="p-10 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] text-center text-sm text-slate-500 dark:text-slate-400">
          {t.emptyFilter}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredActions.map((action) => {
            const isJoined = joinedIds.includes(action.id);
            const pct = Math.min(
              100,
              Math.round((action.currentVolunteers / Math.max(1, action.targetVolunteers)) * 100)
            );
            const actionTitle = lang === 'id' ? action.titleId : action.titleEn;
            const actionDesc = lang === 'id' ? action.descriptionId : action.descriptionEn;

            return (
              <article
                key={action.id}
                className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-emerald-700 dark:text-emerald-400">
                      {t.filters[action.category]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{action.organizer}</span>
                  </div>

                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white leading-snug">
                    {actionTitle}
                  </h2>

                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {actionDesc}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400 pt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>{action.region}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span>{action.eventDate}</span>
                    </span>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-[#1E232D] space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200 font-medium">
                        {action.currentVolunteers} / {action.targetVolunteers} {t.volunteersLabel}
                      </span>
                      <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {pct}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-[#1C212C] overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full transition-all duration-200"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleJoin(action.id)}
                    disabled={isJoined || joiningId === action.id}
                    className={`w-full py-2.5 px-4 inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                      isJoined
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                        : 'bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 text-white dark:text-slate-950'
                    }`}
                  >
                    {joiningId === action.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : isJoined ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <Users className="w-4 h-4" />
                    )}
                    <span>
                      {joiningId === action.id
                        ? t.joining
                        : isJoined
                          ? t.joinedButton
                          : t.joinButton}
                    </span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Propose New Action Modal */}
      {showProposeModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.formTitle}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setShowProposeModal(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] shadow-2xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#232732]">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {t.formTitle}
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.formSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowProposeModal(false)}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleProposeSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.fieldTitle}
                </label>
                <input
                  type="text"
                  required
                  minLength={6}
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.fieldCategory}
                  </label>
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as GreenActionItem['category'])
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                  >
                    <option value="reforestation">{t.filters.reforestation}</option>
                    <option value="marine">{t.filters.marine}</option>
                    <option value="zero_waste">{t.filters.zero_waste}</option>
                    <option value="wildlife">{t.filters.wildlife}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.fieldDate}
                  </label>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.fieldRegion}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={90}
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.fieldTarget}
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={5000}
                    required
                    value={targetVolunteers}
                    onChange={(e) => setTargetVolunteers(Number(e.target.value))}
                    className="w-full px-3.5 py-2 text-sm font-mono rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.fieldOrganizer}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={organizer}
                  onChange={(e) => setOrganizer(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.fieldDesc}
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={15}
                  maxLength={600}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                />
              </div>

              <TurnstileWidget
                lang={lang}
                action="propose_green_action"
                resetSignal={turnstileReset}
                onTokenChange={setTurnstileToken}
              />

              {formError && (
                <div className="flex items-center gap-2 text-xs text-rose-600 dark:text-rose-400">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowProposeModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{submitting ? t.submitting : t.submitAction}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
