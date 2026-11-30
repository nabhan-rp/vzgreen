import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  HeartHandshake,
  Leaf,
  Search,
  Trees,
  X,
} from 'lucide-react';
import {
  CONSERVATION_SPECIES,
  type ConservationStatus,
  type SpeciesProfile,
} from '../data/greenData';
import { UI_COPY, type Language } from '../data/i18n';
import type { GreenIdentity } from '../hooks/useGreenIdentity';
import { fetchConservationPledges, submitConservationPledge } from '../lib/api';

interface ConservationViewProps {
  lang: Language;
  identity: GreenIdentity;
}

type FilterOption = 'all' | ConservationStatus;

export function ConservationView({ lang, identity }: ConservationViewProps) {
  const t = UI_COPY[lang].conservation;
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterOption>('all');
  const [selectedSpecies, setSelectedSpecies] = useState<SpeciesProfile | null>(null);
  const [pledgeCounts, setPledgeCounts] = useState<Record<string, number>>({});
  const [myPledges, setMyPledges] = useState<string[]>([]);
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchConservationPledges(identity.actorKey)
      .then((data) => {
        if (!active) return;
        setPledgeCounts(data.counts || {});
        setMyPledges(data.myPledges || []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [identity.actorKey]);

  const filteredSpecies = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CONSERVATION_SPECIES.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        item.name[lang],
        item.scientificName,
        item.region[lang],
        item.summary[lang],
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [lang, query, statusFilter]);

  const handlePledge = async (speciesId: string) => {
    if (myPledges.includes(speciesId) || submittingId) return;
    setSubmittingId(speciesId);
    try {
      const res = await submitConservationPledge({
        speciesId,
        actorKey: identity.actorKey,
        supporterName: identity.displayName,
      });
      setMyPledges((prev) => (prev.includes(speciesId) ? prev : [...prev, speciesId]));
      if (!res.alreadyPledged) {
        setPledgeCounts((prev) => ({
          ...prev,
          [speciesId]: (prev[speciesId] || 0) + 1,
        }));
      }
    } catch {
      // Keep UI responsive
    } finally {
      setSubmittingId(null);
    }
  };

  const getStatusTextClass = (status: ConservationStatus) => {
    if (status === 'CR') return 'text-rose-700 dark:text-rose-400';
    if (status === 'EN') return 'text-amber-700 dark:text-amber-400';
    if (status === 'VU') return 'text-amber-600 dark:text-amber-300';
    return 'text-emerald-700 dark:text-emerald-400';
  };

  const getVisualGradient = (tone: SpeciesProfile['accentTone']) => {
    if (tone === 'rose') return 'from-rose-950 via-slate-900 to-emerald-950';
    if (tone === 'amber') return 'from-amber-950 via-stone-900 to-emerald-950';
    if (tone === 'teal') return 'from-teal-950 via-slate-900 to-emerald-950';
    return 'from-emerald-950 via-slate-900 to-teal-950';
  };

  const filterButtons: { id: FilterOption; label: string }[] = [
    { id: 'all', label: t.filters.all },
    { id: 'CR', label: t.filters.CR },
    { id: 'EN', label: t.filters.EN },
    { id: 'KEY_HABITAT', label: t.filters.KEY_HABITAT },
  ];

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-8">
      <div className="max-w-3xl">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
          {t.title}
        </h1>
        <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          {t.subtitle}
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-[#232732]">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#151922] border border-slate-200/80 dark:border-[#232732]">
          {filterButtons.map((btn) => {
            const active = statusFilter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setStatusFilter(btn.id)}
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

      {/* Species Grid */}
      {filteredSpecies.length === 0 ? (
        <div className="p-10 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] text-center text-sm text-slate-500 dark:text-slate-400">
          {t.emptySearch}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredSpecies.map((sp) => {
            const totalPledges = sp.basePledges + (pledgeCounts[sp.id] || 0);
            const isPledged = myPledges.includes(sp.id);

            return (
              <article
                key={sp.id}
                className="rounded-xl overflow-hidden bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex flex-col justify-between"
              >
                <div>
                  {sp.image ? (
                    <div className="aspect-4/3 bg-slate-100 dark:bg-[#1A1F29] overflow-hidden">
                      <img
                        src={sp.image}
                        alt={sp.name[lang]}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div
                      className={`aspect-4/3 bg-gradient-to-br ${getVisualGradient(sp.accentTone)} p-5 flex flex-col justify-between text-white`}
                    >
                      <div className="flex items-center justify-between text-xs text-white/75 font-mono">
                        <span>{sp.status}</span>
                        <Trees className="w-4 h-4 text-emerald-300" />
                      </div>
                      <div>
                        <p className="text-xs italic text-emerald-200/90">{sp.scientificName}</p>
                        <p className="mt-1 font-display text-lg font-bold leading-snug">
                          {sp.name[lang]}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="p-5">
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                      <span className="italic">{sp.scientificName}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${getStatusTextClass(sp.status)}`}>
                        {t.filters[sp.status]}
                      </span>
                    </div>

                    <h2 className="mt-1.5 font-display text-lg font-semibold text-slate-900 dark:text-white">
                      {sp.name[lang]}
                    </h2>
                    <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {sp.summary[lang]}
                    </p>
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                      <span>{sp.region[lang]}</span>
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-[#1E232D] space-y-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {totalPledges.toLocaleString()} {t.pledgesLabel}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handlePledge(sp.id)}
                      disabled={isPledged || submittingId === sp.id}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        isPledged
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                          : 'bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 text-white dark:text-slate-950'
                      }`}
                    >
                      {isPledged ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <HeartHandshake className="w-3.5 h-3.5" />
                      )}
                      <span>{isPledged ? t.pledgedButton : t.pledgeButton}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedSpecies(sp)}
                      className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#2A303E] hover:border-emerald-600/60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {t.detailButton}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Species Field Guide Detail Modal */}
      {selectedSpecies && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedSpecies.name[lang]}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setSelectedSpecies(null)}
        >
          <div
            className="w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] shadow-2xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#232732]">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  <span className="italic">{selectedSpecies.scientificName}</span> ·{' '}
                  <span className={`font-semibold ${getStatusTextClass(selectedSpecies.status)}`}>
                    {t.filters[selectedSpecies.status]}
                  </span>
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
                  {selectedSpecies.name[lang]}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSpecies(null)}
                aria-label={t.closeModal}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {selectedSpecies.summary[lang]}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
              <div className="p-4 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#232732]">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t.habitatLabel}
                </p>
                <p className="mt-1 font-medium text-slate-900 dark:text-white">
                  {selectedSpecies.region[lang]}
                </p>
              </div>
              <div className="p-4 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#232732]">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t.populationLabel}
                </p>
                <p className="mt-1 font-medium text-slate-900 dark:text-white">
                  {selectedSpecies.population[lang]}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t.threatsLabel}
              </h3>
              <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
                {selectedSpecies.threats[lang].map((threat, idx) => (
                  <li key={idx}>{threat}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <Leaf className="w-3.5 h-3.5" />
                <span>{t.howToHelpLabel}</span>
              </h3>
              <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
                {selectedSpecies.protectionSteps[lang].map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ul>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-[#232732] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => handlePledge(selectedSpecies.id)}
                disabled={myPledges.includes(selectedSpecies.id)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                <HeartHandshake className="w-4 h-4" />
                <span>
                  {myPledges.includes(selectedSpecies.id) ? t.pledgedButton : t.pledgeButton}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedSpecies(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:underline cursor-pointer"
              >
                {t.closeModal}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
