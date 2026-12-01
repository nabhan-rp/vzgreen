import { useMemo, useState } from 'react';
import { CalendarDays, TrendingDown, TrendingUp } from 'lucide-react';
import { CARBON_FACTORS } from '../../data/greenData';
import type { Language } from '../../data/i18n';
import type { CarbonLogEntry } from '../../lib/api';

type RangeKey = '7d' | '14d' | '30d' | '90d' | 'lifetime';
type CategoryKey = 'transport' | 'energy' | 'food' | 'waste';

interface CarbonHistoryChartProps {
  logs: CarbonLogEntry[];
  lang: Language;
}

interface DaySlot {
  date: string;
  entryCount: number;
  totalKg: number | null;
  transportKg: number | null;
  energyKg: number | null;
  foodKg: number | null;
  wasteKg: number | null;
  note: string;
}

const RANGE_OPTIONS: { id: RangeKey; days: number | null; labelId: string; labelEn: string }[] = [
  { id: '7d', days: 7, labelId: '7h', labelEn: '7d' },
  { id: '14d', days: 14, labelId: '14h', labelEn: '14d' },
  { id: '30d', days: 30, labelId: '30h', labelEn: '30d' },
  { id: '90d', days: 90, labelId: '90h', labelEn: '90d' },
  { id: 'lifetime', days: null, labelId: 'Lifetime', labelEn: 'Lifetime' },
];

const CATEGORY_META: {
  id: CategoryKey;
  color: string;
  labelId: string;
  labelEn: string;
}[] = [
  { id: 'transport', color: '#0EA5E9', labelId: 'Transportasi', labelEn: 'Transport' },
  { id: 'energy', color: '#F59E0B', labelId: 'Energi', labelEn: 'Energy' },
  { id: 'food', color: '#8B5CF6', labelId: 'Pola Makan', labelEn: 'Diet' },
  { id: 'waste', color: '#F43F5E', labelId: 'Sampah', labelEn: 'Waste' },
];

function parseYmdUtc(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map((n) => Number(n));
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function formatYmdUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysUtc(date: Date, deltaDays: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + deltaDays);
  return next;
}

function buildDisjointSegments(
  slots: DaySlot[],
  getValue: (slot: DaySlot) => number | null,
  xForIndex: (idx: number) => number,
  yForValue: (val: number) => number
): { pathD: string; isolatedPoints: { idx: number; x: number; y: number; value: number }[] } {
  const segments: string[] = [];
  const isolatedPoints: { idx: number; x: number; y: number; value: number }[] = [];
  let run: { idx: number; x: number; y: number; value: number }[] = [];

  const flushRun = () => {
    if (run.length === 1) {
      isolatedPoints.push(run[0]);
    } else if (run.length > 1) {
      const cmds = run
        .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
        .join(' ');
      segments.push(cmds);
    }
    run = [];
  };

  slots.forEach((slot, idx) => {
    const val = getValue(slot);
    if (val === null) {
      flushRun();
    } else {
      run.push({ idx, x: xForIndex(idx), y: yForValue(val), value: val });
    }
  });
  flushRun();

  return { pathD: segments.join(' '), isolatedPoints };
}

export function CarbonHistoryChart({ logs, lang }: CarbonHistoryChartProps) {
  const [range, setRange] = useState<RangeKey>('7d');
  const [activeCategories, setActiveCategories] = useState<Record<CategoryKey, boolean>>({
    transport: false,
    energy: false,
    food: true,
    waste: false,
  });
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const toggleCategory = (cat: CategoryKey) => {
    setActiveCategories((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  // Group logs by YYYY-MM-DD (average if multiple entries logged on the same date)
  const { dailyMap, sortedDates } = useMemo(() => {
    const map = new Map<
      string,
      {
        count: number;
        total: number;
        transport: number;
        energy: number;
        food: number;
        waste: number;
        notes: string[];
      }
    >();

    for (const row of logs) {
      const d = (row.logDate || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
      const cur = map.get(d) || {
        count: 0,
        total: 0,
        transport: 0,
        energy: 0,
        food: 0,
        waste: 0,
        notes: [],
      };
      cur.count += 1;
      cur.total += Number(row.totalKg) || 0;
      cur.transport += Number(row.transportKg) || 0;
      cur.energy += Number(row.energyKg) || 0;
      cur.food += Number(row.foodKg) || 0;
      cur.waste += Number(row.wasteKg) || 0;
      if (row.note && row.note.trim()) cur.notes.push(row.note.trim());
      map.set(d, cur);
    }

    const dates = Array.from(map.keys()).sort();
    return { dailyMap: map, sortedDates: dates };
  }, [logs]);

  const distinctLoggedDays = sortedDates.length;

  // Build continuous calendar date spine (with null gaps for skipped dates)
  const slots = useMemo<DaySlot[]>(() => {
    if (distinctLoggedDays === 0) return [];
    const todayYmd = new Date().toISOString().slice(0, 10);
    const earliestYmd = sortedDates[0];
    const latestLogYmd = sortedDates[sortedDates.length - 1];
    const anchorEndYmd = latestLogYmd > todayYmd ? latestLogYmd : todayYmd;

    let startDate: Date;
    let endDate: Date;

    if (range === 'lifetime') {
      startDate = parseYmdUtc(earliestYmd);
      endDate = parseYmdUtc(latestLogYmd);
      // Give at least 7 calendar days of breathing room if user only has 1-2 dates
      const spanDays = Math.round((endDate.getTime() - startDate.getTime()) / 86400000) + 1;
      if (spanDays < 7) {
        startDate = addDaysUtc(endDate, -6);
      }
      // Cap lifetime visual span to 365 days max to keep SVG fast & legible
      if (spanDays > 365) {
        startDate = addDaysUtc(endDate, -364);
      }
    } else {
      const days = RANGE_OPTIONS.find((r) => r.id === range)?.days ?? 7;
      endDate = parseYmdUtc(anchorEndYmd);
      startDate = addDaysUtc(endDate, -(days - 1));
    }

    const out: DaySlot[] = [];
    let cursor = new Date(startDate.getTime());
    while (cursor.getTime() <= endDate.getTime()) {
      const ymd = formatYmdUtc(cursor);
      const agg = dailyMap.get(ymd);
      if (agg) {
        out.push({
          date: ymd,
          entryCount: agg.count,
          totalKg: Math.round((agg.total / agg.count) * 100) / 100,
          transportKg: Math.round((agg.transport / agg.count) * 100) / 100,
          energyKg: Math.round((agg.energy / agg.count) * 100) / 100,
          foodKg: Math.round((agg.food / agg.count) * 100) / 100,
          wasteKg: Math.round((agg.waste / agg.count) * 100) / 100,
          note: agg.notes[0] || '',
        });
      } else {
        out.push({
          date: ymd,
          entryCount: 0,
          totalKg: null,
          transportKg: null,
          energyKg: null,
          foodKg: null,
          wasteKg: null,
          note: '',
        });
      }
      cursor = addDaysUtc(cursor, 1);
    }
    return out;
  }, [dailyMap, distinctLoggedDays, range, sortedDates]);

  // Automatic window KPI summary
  const summary = useMemo(() => {
    const recorded = slots.filter((s) => s.totalKg !== null);
    const skippedCount = slots.length - recorded.length;
    const avgKg =
      recorded.length > 0
        ? recorded.reduce((acc, s) => acc + (s.totalKg || 0), 0) / recorded.length
        : 0;
    const targetHitCount = recorded.filter(
      (s) => (s.totalKg || 0) <= CARBON_FACTORS.dailySustainableTargetKg
    ).length;

    let trendDeltaPct: number | null = null;
    if (recorded.length >= 2) {
      const mid = Math.floor(recorded.length / 2);
      const firstHalf = recorded.slice(0, mid);
      const secondHalf = recorded.slice(mid);
      const firstAvg =
        firstHalf.reduce((acc, s) => acc + (s.totalKg || 0), 0) / Math.max(1, firstHalf.length);
      const secondAvg =
        secondHalf.reduce((acc, s) => acc + (s.totalKg || 0), 0) / Math.max(1, secondHalf.length);
      if (firstAvg > 0) {
        trendDeltaPct = Math.round(((secondAvg - firstAvg) / firstAvg) * 100);
      }
    }

    return {
      totalDays: slots.length,
      recordedCount: recorded.length,
      skippedCount,
      avgKg: Math.round(avgKg * 100) / 100,
      targetHitCount,
      targetHitPct: recorded.length > 0 ? Math.round((targetHitCount / recorded.length) * 100) : 0,
      trendDeltaPct,
    };
  }, [slots]);

  // SVG layout math
  const W = 820;
  const H = 250;
  const padL = 44;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const yMax = useMemo(() => {
    let highest = CARBON_FACTORS.dailySustainableTargetKg * 1.5; // at least ~9.75 kg
    for (const s of slots) {
      if (s.totalKg !== null && s.totalKg > highest) highest = s.totalKg;
    }
    return Math.ceil(highest / 2) * 2;
  }, [slots]);

  const xForIndex = (idx: number) => {
    if (slots.length <= 1) return padL + plotW / 2;
    return padL + (idx / (slots.length - 1)) * plotW;
  };
  const yForValue = (val: number) => padT + plotH - (Math.max(0, val) / yMax) * plotH;

  const totalSeries = useMemo(
    () => buildDisjointSegments(slots, (s) => s.totalKg, xForIndex, yForValue),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slots, yMax]
  );

  const categorySeries = useMemo(() => {
    return CATEGORY_META.filter((c) => activeCategories[c.id]).map((c) => {
      const getter = (s: DaySlot) =>
        c.id === 'transport'
          ? s.transportKg
          : c.id === 'energy'
            ? s.energyKg
            : c.id === 'food'
              ? s.foodKg
              : s.wasteKg;
      return {
        ...c,
        ...buildDisjointSegments(slots, getter, xForIndex, yForValue),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategories, slots, yMax]);

  // Determine which index to inspect (hovered/clicked, or latest recorded date by default)
  const activeSlot = useMemo(() => {
    if (slots.length === 0) return null;
    if (selectedIndex !== null && slots[selectedIndex]) return slots[selectedIndex];
    for (let i = slots.length - 1; i >= 0; i -= 1) {
      if (slots[i].totalKg !== null) return slots[i];
    }
    return slots[slots.length - 1];
  }, [selectedIndex, slots]);

  // X-axis tick indices (max ~6 clean labels)
  const xTickIndices = useMemo(() => {
    if (slots.length === 0) return [];
    if (slots.length <= 7) return slots.map((_, i) => i);
    const desired = 6;
    const step = (slots.length - 1) / (desired - 1);
    const set = new Set<number>();
    for (let k = 0; k < desired; k += 1) {
      set.add(Math.round(k * step));
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [slots]);

  const yTicks = [0, Math.round(yMax * 0.33), Math.round(yMax * 0.66), yMax];
  const targetY = yForValue(CARBON_FACTORS.dailySustainableTargetKg);
  const currentRangeDays = RANGE_OPTIONS.find((r) => r.id === range)?.days ?? null;
  const isRangePartial = currentRangeDays !== null && distinctLoggedDays < currentRangeDays;

  return (
    <section className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 sm:p-6 space-y-5">
      {/* Header + 5-Range Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-[#232732]">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            {lang === 'id' ? 'ANALITIK RIWAYAT OTOMATIS' : 'AUTOMATIC HISTORY ANALYTICS'}
          </p>
          <h2 className="mt-0.5 font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            {lang === 'id'
              ? 'Grafik Perkembangan Jejak Karbon Harian'
              : 'Daily Carbon Footprint Trend'}
          </h2>
        </div>

        {/* Always show all 5 range buttons with progress markers if data < target days */}
        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#191D26] border border-slate-200 dark:border-[#262B38]"
          role="tablist"
          aria-label="Chart date range"
        >
          {RANGE_OPTIONS.map((opt) => {
            const active = range === opt.id;
            const reached = opt.days === null || distinctLoggedDays >= opt.days;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setRange(opt.id);
                  setSelectedIndex(null);
                }}
                className={`px-2.5 py-1.5 rounded-md text-xs font-mono transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white font-semibold shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{lang === 'id' ? opt.labelId : opt.labelEn}</span>
                {opt.days !== null && !reached && (
                  <span
                    className={`text-[10px] tabular-nums ${
                      active
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                    title={
                      lang === 'id'
                        ? `Baru tercatat ${distinctLoggedDays} dari ${opt.days} hari`
                        : `${distinctLoggedDays} of ${opt.days} days logged`
                    }
                  >
                    ({distinctLoggedDays}/{opt.days})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {distinctLoggedDays === 0 ? (
        <div className="py-10 text-center space-y-1.5">
          <CalendarDays className="w-6 h-6 mx-auto text-slate-400" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            {lang === 'id'
              ? 'Belum ada data catatan untuk ditampilkan di grafik.'
              : 'No saved logs yet to plot on the trend chart.'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'id'
              ? 'Simpan catatan jejak karbon pertama Anda di atas. Tanggal yang terlewat otomatis dibiarkan kosong di grafik.'
              : 'Save your first daily carbon entry above. Unlogged dates will automatically remain blank on the timeline.'}
          </p>
        </div>
      ) : (
        <>
          {/* Partial Range Progress Notice */}
          {isRangePartial && currentRangeDays !== null && (
            <p className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-[#0D1016] border border-slate-200 dark:border-[#232732] rounded-lg px-3 py-2">
              {lang === 'id'
                ? `Rentang ${currentRangeDays} hari aktif — baru tercatat ${distinctLoggedDays} hari unik. Tanggal yang belum/tidak dicatat otomatis dikosongkan (loncat) tanpa diisi nol palsu.`
                : `${currentRangeDays}-day window active — ${distinctLoggedDays} distinct days logged so far. Unlogged dates remain blank (skipped) rather than plotting false zeroes.`}
            </p>
          )}

          {/* Auto KPI Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3 rounded-lg bg-[#FAFAFA] dark:bg-[#0E1218] border border-slate-200 dark:border-[#232732]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'id' ? 'Rata-rata (Hari Tercatat)' : 'Avg (Logged Days)'}
              </p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {summary.avgKg.toFixed(2)}{' '}
                <span className="text-[11px] font-normal text-slate-500">kg</span>
              </p>
            </div>

            <div className="p-3 rounded-lg bg-[#FAFAFA] dark:bg-[#0E1218] border border-slate-200 dark:border-[#232732]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'id' ? 'Cakupan Tanggal' : 'Date Coverage'}
              </p>
              <p className="mt-0.5 font-mono text-sm sm:text-base font-bold tabular-nums text-slate-900 dark:text-white">
                {summary.recordedCount}{' '}
                <span className="text-xs font-normal text-slate-500">
                  {lang === 'id' ? 'tercatat' : 'logged'}
                </span>
                <span className="text-slate-400 mx-1">·</span>
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  {summary.skippedCount} {lang === 'id' ? 'kosong' : 'skipped'}
                </span>
              </p>
            </div>

            <div className="p-3 rounded-lg bg-[#FAFAFA] dark:bg-[#0E1218] border border-slate-200 dark:border-[#232732]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'id' ? 'Sesuai Target (≤ 6,5 kg)' : 'Within Target (≤ 6.5 kg)'}
              </p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {summary.targetHitCount}/{summary.recordedCount}{' '}
                <span className="text-xs font-normal text-slate-500">
                  ({summary.targetHitPct}%)
                </span>
              </p>
            </div>

            <div className="p-3 rounded-lg bg-[#FAFAFA] dark:bg-[#0E1218] border border-slate-200 dark:border-[#232732]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'id' ? 'Tren Periode' : 'Period Trend'}
              </p>
              {summary.trendDeltaPct === null ? (
                <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'id' ? 'Butuh ≥ 2 hari tercatat' : 'Needs ≥ 2 logged days'}
                </p>
              ) : (
                <p
                  className={`mt-0.5 font-mono text-lg font-bold tabular-nums inline-flex items-center gap-1 ${
                    summary.trendDeltaPct <= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {summary.trendDeltaPct <= 0 ? (
                    <TrendingDown className="w-4 h-4" />
                  ) : (
                    <TrendingUp className="w-4 h-4" />
                  )}
                  <span>
                    {summary.trendDeltaPct > 0 ? `+${summary.trendDeltaPct}%` : `${summary.trendDeltaPct}%`}
                  </span>
                </p>
              )}
            </div>
          </div>

          {/* Series Legend & 4-Category Overlay Toggles */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-600/30 font-medium text-emerald-800 dark:text-emerald-300">
                <span className="w-2.5 h-0.5 bg-emerald-600 dark:bg-emerald-400 inline-block" />
                <span>Total CO₂e</span>
              </span>

              {CATEGORY_META.map((cat) => {
                const enabled = activeCategories[cat.id];
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    aria-pressed={enabled}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                      enabled
                        ? 'bg-white dark:bg-[#1B202C] border-slate-400 dark:border-slate-500 text-slate-900 dark:text-white font-medium'
                        : 'bg-transparent border-slate-200 dark:border-[#242A38] text-slate-500 dark:text-slate-400 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full inline-block"
                      style={{ backgroundColor: cat.color, opacity: enabled ? 1 : 0.35 }}
                    />
                    <span>{lang === 'id' ? cat.labelId : cat.labelEn}</span>
                  </button>
                );
              })}
            </div>

            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
              <span className="w-4 border-t border-dashed border-emerald-600 dark:border-emerald-400 inline-block" />
              <span>{lang === 'id' ? 'Target 6,5 kg/hr' : 'Target 6.5 kg/d'}</span>
            </span>
          </div>

          {/* Responsive Gap-Aware SVG Line Chart */}
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full min-w-[520px] h-auto select-none"
              role="img"
              aria-label={
                lang === 'id'
                  ? 'Grafik garis jejak karbon harian dengan jeda otomatis pada tanggal kosong'
                  : 'Daily carbon footprint line chart with automatic gaps on unlogged dates'
              }
            >
              {/* Horizontal gridlines + Y labels */}
              {yTicks.map((tick) => {
                const y = yForValue(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={W - padR}
                      y2={y}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-slate-800"
                      strokeWidth={1}
                    />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-400 dark:fill-slate-500 font-mono text-[10px]"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {/* 6.5 kg Sustainable Target Reference Line */}
              <line
                x1={padL}
                y1={targetY}
                x2={W - padR}
                y2={targetY}
                stroke="#10B981"
                strokeWidth={1.5}
                strokeDasharray="5 4"
                opacity={0.85}
              />
              <text
                x={W - padR - 4}
                y={targetY - 5}
                textAnchor="end"
                className="fill-emerald-700 dark:fill-emerald-400 font-mono text-[10px] font-semibold"
              >
                6.5 kg
              </text>

              {/* Baseline gap ticks for skipped (unlogged) dates */}
              {slots.map((slot, idx) => {
                if (slot.totalKg !== null) return null;
                const x = xForIndex(idx);
                return (
                  <line
                    key={`gap-${slot.date}`}
                    x1={x}
                    y1={padT + plotH - 4}
                    x2={x}
                    y2={padT + plotH}
                    stroke="currentColor"
                    className="text-slate-300 dark:text-slate-700"
                    strokeWidth={1.5}
                  />
                );
              })}

              {/* Optional 4 Category Curves (also gap-aware) */}
              {categorySeries.map((cat) => (
                <g key={cat.id}>
                  {cat.pathD && (
                    <path
                      d={cat.pathD}
                      fill="none"
                      stroke={cat.color}
                      strokeWidth={1.75}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity={0.82}
                    />
                  )}
                  {cat.isolatedPoints.map((pt) => (
                    <circle
                      key={`${cat.id}-${pt.idx}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={3}
                      fill={cat.color}
                    />
                  ))}
                </g>
              ))}

              {/* Main Total CO2e Curve (disjoint segments across skipped dates) */}
              {totalSeries.pathD && (
                <path
                  d={totalSeries.pathD}
                  fill="none"
                  stroke="#059669"
                  strokeWidth={2.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Data point markers for all logged dates */}
              {slots.map((slot, idx) => {
                if (slot.totalKg === null) return null;
                const x = xForIndex(idx);
                const y = yForValue(slot.totalKg);
                const isSelected = activeSlot?.date === slot.date;
                const dotFill =
                  slot.totalKg <= CARBON_FACTORS.dailySustainableTargetKg
                    ? '#059669'
                    : slot.totalKg <= 10.5
                      ? '#F59E0B'
                      : '#E11D48';

                return (
                  <g key={`pt-${slot.date}`}>
                    {isSelected && (
                      <line
                        x1={x}
                        y1={padT}
                        x2={x}
                        y2={padT + plotH}
                        stroke="currentColor"
                        className="text-emerald-500/35"
                        strokeWidth={1.5}
                        strokeDasharray="3 3"
                      />
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r={isSelected ? 5.5 : slots.length > 45 ? 2.5 : 4}
                      fill={dotFill}
                      stroke="#FFFFFF"
                      strokeWidth={1.5}
                    />
                  </g>
                );
              })}

              {/* Highlight vertical guide if user hovers/clicks a skipped date */}
              {activeSlot && activeSlot.totalKg === null && (
                <line
                  x1={xForIndex(slots.findIndex((s) => s.date === activeSlot.date))}
                  y1={padT}
                  x2={xForIndex(slots.findIndex((s) => s.date === activeSlot.date))}
                  y2={padT + plotH}
                  stroke="currentColor"
                  className="text-slate-400/50"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                />
              )}

              {/* Invisible interactive hit columns across all calendar slots */}
              {slots.map((slot, idx) => {
                const x = xForIndex(idx);
                const colWidth = slots.length > 1 ? plotW / (slots.length - 1) : plotW;
                return (
                  <rect
                    key={`hit-${slot.date}`}
                    x={Math.max(padL, x - colWidth / 2)}
                    y={padT}
                    width={Math.max(6, colWidth)}
                    height={plotH}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => setSelectedIndex(idx)}
                  />
                );
              })}

              {/* X-axis Date Labels */}
              {xTickIndices.map((idx) => {
                const slot = slots[idx];
                if (!slot) return null;
                return (
                  <text
                    key={`xl-${slot.date}`}
                    x={xForIndex(idx)}
                    y={H - 10}
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]"
                  >
                    {slot.date.slice(5)}
                  </text>
                );
              })}
            </svg>
          </div>

          {/* Interactive Date Inspector Bar */}
          {activeSlot && (
            <div className="rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200 dark:border-[#232732] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {activeSlot.date}
                  </span>
                  {activeSlot.totalKg === null ? (
                    <span className="text-slate-500 dark:text-slate-400">
                      —{' '}
                      {lang === 'id'
                        ? 'Tidak ada catatan pada tanggal ini (dilewati / kosong)'
                        : 'No carbon log recorded on this date (skipped)'}
                    </span>
                  ) : (
                    <>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {activeSlot.totalKg.toFixed(2)} kg CO₂e
                      </span>
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          activeSlot.totalKg <= CARBON_FACTORS.dailySustainableTargetKg
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        (
                        {activeSlot.totalKg <= CARBON_FACTORS.dailySustainableTargetKg
                          ? `${(CARBON_FACTORS.dailySustainableTargetKg - activeSlot.totalKg).toFixed(2)} kg ${
                              lang === 'id' ? 'di bawah target' : 'under target'
                            }`
                          : `+${(activeSlot.totalKg - CARBON_FACTORS.dailySustainableTargetKg).toFixed(2)} kg ${
                              lang === 'id' ? 'di atas target' : 'over target'
                            }`}
                        )
                      </span>
                      {activeSlot.entryCount > 1 && (
                        <span className="font-mono text-[10px] text-slate-400">
                          · {lang === 'id' ? `rata-rata ${activeSlot.entryCount} entri` : `avg of ${activeSlot.entryCount} logs`}
                        </span>
                      )}
                    </>
                  )}
                </div>
                {activeSlot.note && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'id' ? 'Catatan:' : 'Note:'} {activeSlot.note}
                  </p>
                )}
              </div>

              {activeSlot.totalKg !== null && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                  <span>
                    <strong className="text-sky-600 dark:text-sky-400">T</strong>{' '}
                    {activeSlot.transportKg?.toFixed(2)}
                  </span>
                  <span>
                    <strong className="text-amber-600 dark:text-amber-400">E</strong>{' '}
                    {activeSlot.energyKg?.toFixed(2)}
                  </span>
                  <span>
                    <strong className="text-violet-600 dark:text-violet-400">P</strong>{' '}
                    {activeSlot.foodKg?.toFixed(2)}
                  </span>
                  <span>
                    <strong className="text-rose-600 dark:text-rose-400">S</strong>{' '}
                    {activeSlot.wasteKg?.toFixed(2)}
                  </span>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
