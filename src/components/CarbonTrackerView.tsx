import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Flame,
  Loader2,
  RotateCcw,
  Save,
  Target,
  Trash2,
} from 'lucide-react';
import { CARBON_FACTORS } from '../data/greenData';
import { UI_COPY, type Language } from '../data/i18n';
import type { GreenIdentity } from '../hooks/useGreenIdentity';
import {
  createCarbonLog,
  deleteCarbonLog,
  fetchCarbonLogs,
  type CarbonLogEntry,
} from '../lib/api';
import { RealTimeCarbonWidget } from './RealTimeCarbonWidget';

interface CarbonTrackerViewProps {
  lang: Language;
  identity: GreenIdentity;
  onOpenSsoModal: () => void;
}

type DietChoice = 'plant' | 'flexitarian' | 'high_meat';

export function CarbonTrackerView({
  lang,
  identity,
  onOpenSsoModal,
}: CarbonTrackerViewProps) {
  const t = UI_COPY[lang].carbon;

  const [logDate, setLogDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [motorcycleKm, setMotorcycleKm] = useState(12);
  const [carKm, setCarKm] = useState(0);
  const [transitKm, setTransitKm] = useState(6);
  const [evKm, setEvKm] = useState(0);
  const [electricityKwh, setElectricityKwh] = useState(3.5);
  const [acHours, setAcHours] = useState(2);
  const [diet, setDiet] = useState<DietChoice>('flexitarian');
  const [plasticItems, setPlasticItems] = useState(2);
  const [composted, setComposted] = useState(true);
  const [note, setNote] = useState('');

  const [logs, setLogs] = useState<CarbonLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Regional electricity factor override from Real-Time Carbon Monitor
  const [electricityFactor, setElectricityFactor] = useState<number>(
    CARBON_FACTORS.electricityPerKwh
  );
  const [activeGridName, setActiveGridName] = useState<string | null>(null);

  // Monthly Carbon Budget (stored in localStorage, default 195 kg CO2e/month = 6.5 kg * 30 days)
  const [monthlyBudgetKg, setMonthlyBudgetKg] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('vz_green_monthly_budget_kg');
      const num = Number(raw);
      if (Number.isFinite(num) && num >= 30 && num <= 1500) return num;
    } catch {
      // Ignore storage error
    }
    return 195;
  });
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudgetKg));

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchCarbonLogs(identity.actorKey)
      .then((rows) => {
        if (active) setLogs(rows);
      })
      .catch(() => {
        if (active) setLogs([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [identity.actorKey]);

  const breakdown = useMemo(() => {
    const transportKg =
      motorcycleKm * CARBON_FACTORS.motorcyclePerKm +
      carKm * CARBON_FACTORS.carPerKm +
      transitKm * CARBON_FACTORS.transitPerKm +
      evKm * CARBON_FACTORS.evPerKm;

    const energyKg =
      electricityKwh * electricityFactor +
      acHours * CARBON_FACTORS.acPerHour;

    const foodKg = CARBON_FACTORS.diet[diet];

    const wasteRaw =
      plasticItems * CARBON_FACTORS.plasticItem -
      (composted ? CARBON_FACTORS.compostCredit : 0);
    const wasteKg = Math.max(0, wasteRaw);

    const totalKg = transportKg + energyKg + foodKg + wasteKg;
    return {
      transportKg: Math.round(transportKg * 100) / 100,
      energyKg: Math.round(energyKg * 100) / 100,
      foodKg: Math.round(foodKg * 100) / 100,
      wasteKg: Math.round(wasteKg * 100) / 100,
      totalKg: Math.round(totalKg * 100) / 100,
    };
  }, [
    acHours,
    carKm,
    composted,
    diet,
    electricityFactor,
    electricityKwh,
    evKm,
    motorcycleKm,
    plasticItems,
    transitKm,
  ]);

  const statusMeta = useMemo(() => {
    if (breakdown.totalKg <= CARBON_FACTORS.dailySustainableTargetKg) {
      return {
        label: t.statusLow,
        colorClass: 'text-emerald-700 dark:text-emerald-400',
        barClass: 'bg-emerald-600 dark:bg-emerald-500',
      };
    }
    if (breakdown.totalKg <= 10.5) {
      return {
        label: t.statusModerate,
        colorClass: 'text-amber-700 dark:text-amber-400',
        barClass: 'bg-amber-500',
      };
    }
    return {
      label: t.statusHigh,
      colorClass: 'text-rose-700 dark:text-rose-400',
      barClass: 'bg-rose-600',
    };
  }, [breakdown.totalKg, t.statusHigh, t.statusLow, t.statusModerate]);

  const recommendations = useMemo(() => {
    const items: string[] = [];
    if (carKm > 5 || motorcycleKm > 15) {
      items.push(
        lang === 'id'
          ? 'Alihkan 50% perjalanan rutin ke transportasi umum/sepeda untuk memangkas ~1,4–2,8 kg CO2e/hari.'
          : 'Shift half of routine commutes to public transit or cycling to cut ~1.4–2.8 kg CO2e/day.'
      );
    }
    if (acHours > 4 || electricityKwh > 5) {
      items.push(
        lang === 'id'
          ? 'Atur suhu AC ke 25–26°C dan matikan perangkat siaga untuk menghemat ~1,2 kg CO2e/hari.'
          : 'Set AC to 25–26°C and switch off idle standby loads to save ~1.2 kg CO2e/day.'
      );
    }
    if (diet === 'high_meat') {
      items.push(
        lang === 'id'
          ? 'Ganti 1–2 porsi daging merah dengan protein nabati lokal (tempe, tahu, kacang) untuk mengurangi hingga 2,8 kg CO2e/hari.'
          : 'Swap red-meat meals for plant-based proteins to save up to 2.8 kg CO2e/day.'
      );
    }
    if (plasticItems > 2 || !composted) {
      items.push(
        lang === 'id'
          ? 'Bawa botol minum & kantong guna ulang serta pilah sampah organik untuk mengurangi emisi metana TPA.'
          : 'Carry reusable containers and separate organic waste to curb landfill methane emissions.'
      );
    }
    if (items.length === 0) {
      items.push(
        lang === 'id'
          ? 'Jejak karbon Anda hari ini sangat efisien! Pertahankan kebiasaan rendah emisi dan bagikan ke komunitas.'
          : 'Your footprint today is well below benchmark! Keep up these low-carbon habits.'
      );
    }
    return items;
  }, [acHours, carKm, composted, diet, electricityKwh, lang, motorcycleKm, plasticItems]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const saved = await createCarbonLog({
        actorKey: identity.actorKey,
        actorType: identity.mode,
        displayName: identity.displayName,
        logDate,
        transportKg: breakdown.transportKg,
        energyKg: breakdown.energyKg,
        foodKg: breakdown.foodKg,
        wasteKg: breakdown.wasteKg,
        note: note.trim(),
      });
      setLogs((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)]);
      setNote('');
      setFeedback(t.savedNotice);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save entry');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteCarbonLog(id, identity.actorKey);
      setLogs((prev) => prev.filter((item) => item.id !== id));
    } catch {
      // Ignore transient error
    }
  };

  const handleReset = () => {
    setMotorcycleKm(0);
    setCarKm(0);
    setTransitKm(0);
    setEvKm(0);
    setElectricityKwh(2);
    setAcHours(0);
    setDiet('plant');
    setPlasticItems(0);
    setComposted(true);
    setNote('');
    setFeedback(null);
  };

  const handleExportCsv = () => {
    if (logs.length === 0) return;
    const header = 'date,transport_kg,energy_kg,food_kg,waste_kg,total_kg,note';
    const rows = logs.map((row) => {
      const safeNote = `"${(row.note || '').replace(/"/g, '""')}"`;
      return `${row.logDate},${row.transportKg},${row.energyKg},${row.foodKg},${row.wasteKg},${row.totalKg},${safeNote}`;
    });
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vz-green-carbon-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const trendLogs = useMemo(() => logs.slice(0, 7).reverse(), [logs]);
  const maxTrend = Math.max(
    CARBON_FACTORS.dailySustainableTargetKg * 1.4,
    ...trendLogs.map((l) => l.totalKg)
  );

  // Monthly Carbon Budget & Consecutive-Day Streak
  const monthlyStats = useMemo(() => {
    const currentMonthPrefix = new Date().toISOString().slice(0, 7); // YYYY-MM
    const monthLogs = logs.filter((l) => l.logDate.startsWith(currentMonthPrefix));
    const monthTotalKg = monthLogs.reduce((acc, item) => acc + item.totalKg, 0);
    const monthAvgKg = monthLogs.length > 0 ? monthTotalKg / monthLogs.length : 0;

    // Consecutive-day logging streak ending today or yesterday
    const uniqueDates = new Set(logs.map((l) => l.logDate));
    const today = new Date();
    const toYmd = (d: Date) => d.toISOString().slice(0, 10);
    let streak = 0;
    const cursor = new Date(today);
    if (!uniqueDates.has(toYmd(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (uniqueDates.has(toYmd(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    return {
      monthTotalKg: Math.round(monthTotalKg * 10) / 10,
      monthAvgKg: Math.round(monthAvgKg * 10) / 10,
      monthCount: monthLogs.length,
      streak,
      budgetPct: Math.min(100, Math.round((monthTotalKg / Math.max(1, monthlyBudgetKg)) * 100)),
      remainingKg: Math.round((monthlyBudgetKg - monthTotalKg) * 10) / 10,
    };
  }, [logs, monthlyBudgetKg]);

  const handleSaveBudget = () => {
    const num = Math.round(Number(budgetDraft));
    if (Number.isFinite(num) && num >= 30 && num <= 1500) {
      setMonthlyBudgetKg(num);
      try {
        localStorage.setItem('vz_green_monthly_budget_kg', String(num));
      } catch {
        // Ignore storage errors
      }
    }
    setEditingBudget(false);
  };

  const categoryRows = [
    { key: 'transport', label: t.categories.transport, value: breakdown.transportKg },
    { key: 'energy', label: t.categories.energy, value: breakdown.energyKg },
    { key: 'food', label: t.categories.food, value: breakdown.foodKg },
    { key: 'waste', label: t.categories.waste, value: breakdown.wasteKg },
  ];

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-[#232732]">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            {t.title}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenSsoModal}
          className="text-left md:text-right text-xs text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors cursor-pointer max-w-xs"
        >
          {identity.mode === 'sso' ? t.ssoSyncHint : t.guestSyncHint}
        </button>
      </div>

      {/* Widget 1: Real-Time Carbon & Air Quality Monitor (5-Level Location + On-Demand Geolocation) */}
      <RealTimeCarbonWidget
        lang={lang}
        activeElectricityFactor={electricityFactor}
        activeGridName={activeGridName}
        onApplyGridFactor={(kgPerKwh, gridName) => {
          setElectricityFactor(kgPerKwh);
          setActiveGridName(gridName);
        }}
      />

      {/* Monthly Carbon Budget & Daily Logging Streak Strip */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-4 p-4 sm:p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{lang === 'id' ? 'Streak Catatan Harian' : 'Daily Logging Streak'}</span>
            </p>
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                {monthlyStats.streak}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'id' ? 'hari berturut-turut' : 'consecutive days'}
              </span>
            </div>
          </div>
          <div className="text-right font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <p>{monthlyStats.monthCount} {lang === 'id' ? 'log bln ini' : 'logs this mo'}</p>
            <p className="text-slate-700 dark:text-slate-200 font-semibold">
              {monthlyStats.monthAvgKg.toFixed(1)} kg/{lang === 'id' ? 'hr' : 'd'}
            </p>
          </div>
        </div>

        <div className="md:col-span-8 p-4 sm:p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                {lang === 'id' ? 'Anggaran Karbon Bulan Ini' : 'Current Month Carbon Budget'}
              </span>
            </p>
            {editingBudget ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={30}
                  max={1500}
                  value={budgetDraft}
                  onChange={(e) => setBudgetDraft(e.target.value)}
                  className="w-20 px-2 py-1 text-xs font-mono rounded-md bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white"
                />
                <span className="text-xs text-slate-500">kg</span>
                <button
                  type="button"
                  onClick={handleSaveBudget}
                  className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 rounded-md cursor-pointer"
                >
                  {lang === 'id' ? 'Simpan' : 'Save'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setBudgetDraft(String(monthlyBudgetKg));
                  setEditingBudget(true);
                }}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {lang === 'id' ? `Target: ${monthlyBudgetKg} kg (Ubah)` : `Target: ${monthlyBudgetKg} kg (Edit)`}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono text-xs tabular-nums">
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              {monthlyStats.monthTotalKg.toFixed(1)} / {monthlyBudgetKg} kg CO₂e ({monthlyStats.budgetPct}%)
            </span>
            <span
              className={
                monthlyStats.remainingKg >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400 font-semibold'
              }
            >
              {monthlyStats.remainingKg >= 0
                ? lang === 'id'
                  ? `Sisa ruang ${monthlyStats.remainingKg.toFixed(1)} kg`
                  : `${monthlyStats.remainingKg.toFixed(1)} kg remaining`
                : lang === 'id'
                  ? `Melebihi ${Math.abs(monthlyStats.remainingKg).toFixed(1)} kg`
                  : `Over by ${Math.abs(monthlyStats.remainingKg).toFixed(1)} kg`}
            </span>
          </div>

          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-[#1C212C] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                monthlyStats.budgetPct >= 100
                  ? 'bg-rose-600'
                  : monthlyStats.budgetPct >= 80
                    ? 'bg-amber-500'
                    : 'bg-emerald-600 dark:bg-emerald-500'
              }`}
              style={{ width: `${monthlyStats.budgetPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Widget 2: Main Manual Calculator Grid (Preserved Intact) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-[#232732]">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {t.calculatorTitle}
            </h2>
            <div className="flex items-center gap-2">
              <label htmlFor="carbon-date" className="text-xs text-slate-500 dark:text-slate-400">
                {t.dateLabel}
              </label>
              <input
                id="carbon-date"
                type="date"
                value={logDate}
                onChange={(e) => setLogDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* 1. Transport */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              01. {t.transportLabel}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300 mb-1">
                  <label htmlFor="km-moto">{t.motorcycleLabel}</label>
                  <span className="font-mono tabular-nums font-medium">{motorcycleKm} km</span>
                </div>
                <input
                  id="km-moto"
                  type="range"
                  min={0}
                  max={120}
                  step={1}
                  value={motorcycleKm}
                  onChange={(e) => setMotorcycleKm(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300 mb-1">
                  <label htmlFor="km-car">{t.carLabel}</label>
                  <span className="font-mono tabular-nums font-medium">{carKm} km</span>
                </div>
                <input
                  id="km-car"
                  type="range"
                  min={0}
                  max={120}
                  step={1}
                  value={carKm}
                  onChange={(e) => setCarKm(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300 mb-1">
                  <label htmlFor="km-transit">{t.transitLabel}</label>
                  <span className="font-mono tabular-nums font-medium">{transitKm} km</span>
                </div>
                <input
                  id="km-transit"
                  type="range"
                  min={0}
                  max={120}
                  step={1}
                  value={transitKm}
                  onChange={(e) => setTransitKm(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300 mb-1">
                  <label htmlFor="km-ev">{t.evLabel}</label>
                  <span className="font-mono tabular-nums font-medium">{evKm} km</span>
                </div>
                <input
                  id="km-ev"
                  type="range"
                  min={0}
                  max={120}
                  step={1}
                  value={evKm}
                  onChange={(e) => setEvKm(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>
            </div>
          </div>

          {/* 2. Household Energy */}
          <div className="pt-4 border-t border-slate-100 dark:border-[#1E232D] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                02. {t.energyLabel}
              </h3>
              {activeGridName && (
                <div className="flex items-center gap-2 text-[11px] text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                  <span>
                    {electricityFactor.toFixed(2)} kg/kWh ({activeGridName})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setElectricityFactor(CARBON_FACTORS.electricityPerKwh);
                      setActiveGridName(null);
                    }}
                    className="underline text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    {lang === 'id' ? 'Reset' : 'Reset'}
                  </button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300 mb-1">
                  <label htmlFor="kwh-home">{t.electricityLabel}</label>
                  <span className="font-mono tabular-nums font-medium">
                    {electricityKwh.toFixed(1)} kWh
                  </span>
                </div>
                <input
                  id="kwh-home"
                  type="range"
                  min={0}
                  max={25}
                  step={0.5}
                  value={electricityKwh}
                  onChange={(e) => setElectricityKwh(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300 mb-1">
                  <label htmlFor="ac-hours">{t.acHoursLabel}</label>
                  <span className="font-mono tabular-nums font-medium">{acHours} h</span>
                </div>
                <input
                  id="ac-hours"
                  type="range"
                  min={0}
                  max={24}
                  step={1}
                  value={acHours}
                  onChange={(e) => setAcHours(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>
            </div>
          </div>

          {/* 3. Diet */}
          <div className="pt-4 border-t border-slate-100 dark:border-[#1E232D] space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              03. {t.dietLabel}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['plant', 'flexitarian', 'high_meat'] as const).map((choice) => {
                const active = diet === choice;
                return (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => setDiet(choice)}
                    aria-pressed={active}
                    className={`px-3 py-2.5 text-xs font-medium rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-600 dark:border-emerald-500 text-emerald-800 dark:text-emerald-300'
                        : 'bg-[#FAFAFA] dark:bg-[#0D1016] border-slate-200 dark:border-[#242A38] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-[#343C4F]'
                    }`}
                  >
                    {t.dietOptions[choice]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Waste & Note */}
          <div className="pt-4 border-t border-slate-100 dark:border-[#1E232D] space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              04. {t.wasteLabel}
            </h3>
            <div>
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300 mb-1">
                <label htmlFor="plastic-items">{t.plasticItemsLabel}</label>
                <span className="font-mono tabular-nums font-medium">{plasticItems}</span>
              </div>
              <input
                id="plastic-items"
                type="range"
                min={0}
                max={20}
                step={1}
                value={plasticItems}
                onChange={(e) => setPlasticItems(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={composted}
                onChange={(e) => setComposted(e.target.checked)}
                className="w-4 h-4 rounded accent-emerald-600"
              />
              <span>{t.compostLabel}</span>
            </label>

            <div>
              <label
                htmlFor="carbon-note"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
              >
                {t.noteLabel}
              </label>
              <input
                id="carbon-note"
                type="text"
                maxLength={180}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t.notePlaceholder}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          {feedback && (
            <div className="flex items-center gap-2 text-xs sm:text-sm text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}
          {errorMsg && (
            <div className="flex items-center gap-2 text-xs sm:text-sm text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{saving ? t.saving : t.saveButton}</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#2A303E] hover:bg-slate-100 dark:hover:bg-[#1A1F29] rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.resetButton}</span>
            </button>
          </div>
        </form>

        {/* Right: Live Summary, Breakdown & Recommendations */}
        <div className="lg:col-span-5 space-y-5">
          <div className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-5">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.dailyTarget}</p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-4xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {breakdown.totalKg.toFixed(2)}
                </span>
                <span className="font-mono text-sm text-slate-500 dark:text-slate-400">
                  kg CO2e / {lang === 'id' ? 'hari' : 'day'}
                </span>
              </div>
              <p className={`mt-1.5 text-xs sm:text-sm font-semibold ${statusMeta.colorClass}`}>
                {statusMeta.label}
              </p>

              {/* Progress against 14 kg scale with 6.5 kg marker */}
              <div className="mt-4 space-y-1.5">
                <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-[#1C212C] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${statusMeta.barClass}`}
                    style={{ width: `${Math.min(100, (breakdown.totalKg / 14) * 100)}%` }}
                  />
                </div>
                <div className="flex justify-between font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                  <span>0 kg</span>
                  <span>6.5 kg ({lang === 'id' ? 'target' : 'target'})</span>
                  <span>14+ kg</span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-[#1E232D] space-y-3">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t.breakdownTitle}
              </h3>
              {categoryRows.map((item) => {
                const pct =
                  breakdown.totalKg > 0
                    ? Math.round((item.value / breakdown.totalKg) * 100)
                    : 0;
                return (
                  <div key={item.key} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-700 dark:text-slate-200">{item.label}</span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {item.value.toFixed(2)} kg · {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#1C212C] overflow-hidden">
                      <div
                        className="h-full bg-emerald-600/85 dark:bg-emerald-500/85 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-[#1E232D] space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t.recommendationsTitle}
              </h3>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed list-disc pl-4">
                {recommendations.map((rec, i) => (
                  <li key={i}>{rec}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* 7-Entry Trend Chart */}
          <div className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {t.trendTitle}
            </h3>
            {trendLogs.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t.emptyHistory}</p>
            ) : (
              <div className="mt-4 h-36 flex items-end gap-2.5 pt-2">
                {trendLogs.map((entry) => {
                  const pct = Math.max(8, Math.min(100, (entry.totalKg / maxTrend) * 100));
                  const barColor =
                    entry.totalKg <= CARBON_FACTORS.dailySustainableTargetKg
                      ? 'bg-emerald-600 dark:bg-emerald-500'
                      : entry.totalKg <= 10.5
                        ? 'bg-amber-500'
                        : 'bg-rose-600';
                  return (
                    <div
                      key={entry.id}
                      className="flex-1 flex flex-col items-center gap-1.5 min-w-0"
                    >
                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {entry.totalKg.toFixed(1)}
                      </span>
                      <div className="w-full h-24 bg-slate-100 dark:bg-[#1A1F29] rounded-md flex items-end overflow-hidden">
                        <div
                          className={`w-full rounded-t-md transition-all duration-200 ${barColor}`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-full">
                        {entry.logDate.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* History Data Table */}
      <section className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-[#232732] flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
            {t.historyTitle}
          </h2>
          <button
            type="button"
            disabled={logs.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#2A303E] hover:border-emerald-600/60 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.exportCsv}</span>
          </button>
        </div>

        {loading ? (
          <div className="p-6 space-y-2.5">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-10 rounded-lg bg-slate-100 dark:bg-[#1A1F29] animate-pulse"
              />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {t.emptyHistory}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#232732] text-slate-500 dark:text-slate-400 bg-[#FAFAFA] dark:bg-[#101319]">
                  <th className="py-3 px-4 font-medium">{t.dateLabel}</th>
                  <th className="py-3 px-4 font-medium text-right">{t.categories.transport}</th>
                  <th className="py-3 px-4 font-medium text-right">{t.categories.energy}</th>
                  <th className="py-3 px-4 font-medium text-right">{t.categories.food}</th>
                  <th className="py-3 px-4 font-medium text-right">{t.categories.waste}</th>
                  <th className="py-3 px-4 font-medium text-right">Total (kg CO2e)</th>
                  <th className="py-3 px-4 font-medium">{t.noteLabel}</th>
                  <th className="py-3 px-4 font-medium text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E232D]">
                {logs.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-[#171B24] transition-colors"
                  >
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                      {row.logDate}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-600 dark:text-slate-300">
                      {row.transportKg.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-600 dark:text-slate-300">
                      {row.energyKg.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-600 dark:text-slate-300">
                      {row.foodKg.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-600 dark:text-slate-300">
                      {row.wasteKg.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right font-semibold text-emerald-700 dark:text-emerald-400">
                      {row.totalKg.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-[220px] truncate">
                      {row.note || '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(row.id)}
                        aria-label={t.deleteLog}
                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-md transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
