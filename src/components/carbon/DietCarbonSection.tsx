import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Lock,
  Minus,
  Plus,
  SlidersHorizontal,
  Unlock,
  UtensilsCrossed,
} from 'lucide-react';
import {
  ALL_MANUAL_MEALS,
  applyMealSlotChange,
  calculateDietBreakdown,
  calculateMealKg,
  DAILY_FOOD_TARGET_KG,
  DIET_INGREDIENTS,
  DIET_PRESET_GRAMS,
  DIET_PRESET_MEALS,
  EMPTY_DIET_GRAMS,
  MEAL_MANUAL_OPTION_ID,
  MEAL_PRESET_OPTIONS,
  MEAL_SLOTS,
  type DietGrams,
  type DietIngredientId,
  type DietMode,
  type DietPresetId,
  type MealSlotId,
} from '../../data/dietData';
import type { Language } from '../../data/i18n';

interface DietCarbonSectionProps {
  lang: Language;
  title: string;
  presetLabels: Record<DietPresetId, string>;
  mode: DietMode;
  activePreset: DietPresetId;
  grams: DietGrams;
  meals: Record<MealSlotId, string>;
  onSelectPreset: (preset: DietPresetId) => void;
  onEnableManual: () => void;
  onChangeGrams: (next: DietGrams) => void;
  onChangeMeals: (nextMeals: Record<MealSlotId, string>, nextGrams: DietGrams) => void;
}

export function DietCarbonSection({
  lang,
  title,
  presetLabels,
  mode,
  activePreset,
  grams,
  meals,
  onSelectPreset,
  onEnableManual,
  onChangeGrams,
  onChangeMeals,
}: DietCarbonSectionProps) {
  const [showMealBreakdown, setShowMealBreakdown] = useState(false);

  const isLocked = mode === 'preset';
  const breakdown = calculateDietBreakdown(grams);

  const pctBadgeColor =
    breakdown.dailyBudgetPct <= 100
      ? 'text-emerald-700 dark:text-emerald-400'
      : breakdown.dailyBudgetPct <= 165
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-rose-700 dark:text-rose-400';

  const handleGramChange = (id: DietIngredientId, nextValue: number) => {
    if (isLocked) return;
    const meta = DIET_INGREDIENTS.find((item) => item.id === id);
    const max = meta?.maxGrams ?? 1500;
    const clamped = Math.max(0, Math.min(max, Math.round(nextValue)));
    onChangeGrams({ ...grams, [id]: clamped });
  };

  const handleMealSelect = (slot: MealSlotId, mealId: string) => {
    if (isLocked) return;
    const { nextMeals, nextGrams } = applyMealSlotChange(grams, meals, slot, mealId);
    onChangeMeals(nextMeals, nextGrams);
  };

  const handleSetAllManualZero = () => {
    if (isLocked) return;
    onChangeMeals({ ...ALL_MANUAL_MEALS }, { ...EMPTY_DIET_GRAMS });
  };

  const hasAnyManualMeal = MEAL_SLOTS.some((s) => meals[s.id] === MEAL_MANUAL_OPTION_ID);

  return (
    <div className="pt-4 border-t border-slate-100 dark:border-[#1E232D] space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">03. {title}</h3>
        <span className="font-mono text-xs tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
          {breakdown.totalKg.toFixed(2)} kg CO₂e
        </span>
      </div>

      {/* 3 Quick Presets + 1 Manual Entry Toggle */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {(['plant', 'flexitarian', 'high_meat'] as const).map((choice) => {
          const active = mode === 'preset' && activePreset === choice;
          return (
            <button
              key={choice}
              type="button"
              onClick={() => onSelectPreset(choice)}
              aria-pressed={active}
              className={`px-3 py-2.5 text-xs font-medium rounded-lg border text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-600 dark:border-emerald-500 text-emerald-900 dark:text-emerald-200'
                  : 'bg-[#FAFAFA] dark:bg-[#0D1016] border-slate-200 dark:border-[#242A38] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-[#343C4F]'
              }`}
            >
              <span className="block leading-snug">{presetLabels[choice]}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onEnableManual}
          aria-pressed={mode === 'manual'}
          className={`px-3 py-2.5 text-xs font-semibold rounded-lg border text-left transition-colors cursor-pointer flex items-center gap-2 ${
            mode === 'manual'
              ? 'bg-slate-900 dark:bg-emerald-500 border-slate-900 dark:border-emerald-500 text-white dark:text-slate-950'
              : 'bg-white dark:bg-[#13161C] border-dashed border-slate-300 dark:border-[#323A4D] text-slate-800 dark:text-slate-200 hover:border-emerald-600 dark:hover:border-emerald-400'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
          <span className="leading-snug">
            {lang === 'id' ? 'Masukkan Manual' : 'Manual Entry'}
          </span>
        </button>
      </div>

      {/* Mode Status & Unlock Helper Banner */}
      {isLocked ? (
        <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0E1218] border border-slate-200 dark:border-[#242A38] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-start sm:items-center gap-2 text-slate-600 dark:text-slate-300">
            <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              {lang === 'id'
                ? 'Rincian pola makan terisi otomatis & terkunci sesuai preset. Ingin kustomisasi detail pola makan? Klik ubah menjadi pencatatan manual.'
                : 'Diet breakdown is auto-filled and locked by preset. Want to customize details? Switch to manual entry.'}
            </span>
          </div>
          <button
            type="button"
            onClick={onEnableManual}
            className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
          >
            {lang === 'id' ? 'Ubah ke Manual' : 'Switch to Manual'}
          </button>
        </div>
      ) : (
        <div className="px-3.5 py-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/25 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-start sm:items-center gap-2 text-emerald-900 dark:text-emerald-200">
            <Unlock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              {lang === 'id'
                ? 'Mode Pencatatan Manual aktif. Atur gramasi langsung pada Label Emisi atau pilih menu Nusantara per waktu makan.'
                : 'Manual entry unlocked. Adjust ingredient grams on the Emissions Label or select Nusantara meals below.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectPreset(activePreset)}
            className="font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
          >
            {lang === 'id' ? 'Kunci Kembali ke Preset' : 'Lock Back to Preset'}
          </button>
        </div>
      )}

      {/* Optional Collapsible Meal-by-Meal Nusantara Selector */}
      <div className="rounded-lg border border-slate-200 dark:border-[#242A38] bg-[#FAFAFA] dark:bg-[#0D1016] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowMealBreakdown((prev) => !prev)}
          aria-expanded={showMealBreakdown}
          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-[#141822] transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <UtensilsCrossed className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>
              {lang === 'id'
                ? 'Rincian Opsional per Waktu Makan (Sarapan · Siang · Malam · Camilan)'
                : 'Optional Meal-by-Meal Nusantara Presets (Breakfast · Lunch · Dinner · Snack)'}
            </span>
          </span>
          {showMealBreakdown ? (
            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {showMealBreakdown && (
          <div className="p-3.5 border-t border-slate-200 dark:border-[#232732] space-y-3 bg-white dark:bg-[#11151C]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {MEAL_SLOTS.map((slot) => {
                const options = MEAL_PRESET_OPTIONS[slot.id];
                const currentId = meals[slot.id] || DIET_PRESET_MEALS[activePreset][slot.id];
                const selectedOpt = options.find((o) => o.id === currentId) || options[0];
                const isManualSlot = Boolean(selectedOpt.isManual);
                const mealKg = calculateMealKg(selectedOpt.grams);

                return (
                  <div key={slot.id} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <label
                        htmlFor={`meal-${slot.id}`}
                        className="font-semibold text-slate-700 dark:text-slate-300"
                      >
                        {slot.label[lang]}
                      </label>
                      {isManualSlot ? (
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          {lang === 'id' ? 'Manual (tabel bawah)' : 'Manual (table below)'}
                        </span>
                      ) : (
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          ~{mealKg.toFixed(2)} kg
                        </span>
                      )}
                    </div>
                    <select
                      id={`meal-${slot.id}`}
                      disabled={isLocked}
                      value={currentId}
                      onChange={(e) => handleMealSelect(slot.id, e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {options.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label[lang]}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              <p className="flex-1 min-w-[220px]">
                {isLocked
                  ? lang === 'id'
                    ? 'Menu waktu makan di atas merupakan ilustrasi preset aktif. Klik "Masukkan Manual" untuk mengubah pilihan menu atau mengatur gramasi sendiri.'
                    : 'Meal selections reflect the active preset. Click "Manual Entry" to customize meals or edit grams manually.'
                  : hasAnyManualMeal
                    ? lang === 'id'
                      ? 'Slot bertanda "Masukkan manual" tidak menimpa gramasi Anda — silakan isi langsung gramasi bahan pangan pada Kartu Label Emisi Pangan di bawah.'
                      : 'Slots set to "Manual entry" will not overwrite your custom entries — edit ingredient grams directly in the Emissions Label below.'
                    : lang === 'id'
                      ? 'Memilih menu otomatis memperbarui gramasi di bawah, atau pilih "Masukkan manual" pada dropdown jika ingin mengisi gramasi sendiri di tabel bawah.'
                      : 'Selecting a meal updates grams below, or choose "Manual entry" in any dropdown to enter custom grams in the table below.'}
              </p>
              {!isLocked && (
                <button
                  type="button"
                  onClick={handleSetAllManualZero}
                  className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
                >
                  {lang === 'id'
                    ? 'Set semua ke Manual (mulai dari 0 g)'
                    : 'Set all to Manual (start at 0 g)'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Nutrition Facts Style Food Emissions Label */}
      <div
        className={`rounded-lg border-2 border-slate-900/80 dark:border-slate-300/35 bg-[#FDFDFB] dark:bg-[#0C1016] p-4 transition-opacity ${
          isLocked ? 'opacity-95' : ''
        }`}
      >
        {/* Label Header */}
        <div className="pb-2 border-b-[5px] border-slate-900 dark:border-slate-200/80 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="font-display text-base sm:text-lg font-extrabold tracking-tight text-slate-950 dark:text-white leading-none">
              {lang === 'id' ? 'Informasi Nilai Emisi Pangan' : 'Food Carbon Emissions Facts'}
            </p>
            <p className="mt-1 font-mono text-[11px] text-slate-600 dark:text-slate-400">
              {lang === 'id'
                ? 'Takaran saji: 1 Hari Aktivitas · Porsi Pangan Nusantara'
                : 'Serving size: 1 Full Day · Nusantara Dietary Portions'}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded border ${
              isLocked
                ? 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-900'
                : 'border-emerald-600/40 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10'
            }`}
          >
            {isLocked ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
            <span>{isLocked ? (lang === 'id' ? 'Terkunci · Preset' : 'Locked · Preset') : 'Manual'}</span>
          </span>
        </div>

        {/* Total Summary Row */}
        <div className="py-2.5 border-b-[3px] border-slate-900 dark:border-slate-200/70 flex items-baseline justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              {lang === 'id' ? 'Total Jejak Karbon Pangan' : 'Total Dietary Footprint'}
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-slate-950 dark:text-white leading-tight">
              {breakdown.totalKg.toFixed(2)}{' '}
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                kg CO₂e
              </span>
            </p>
          </div>
          <div className="text-right">
            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {lang === 'id' ? '% Batas Harian*' : '% Daily Budget*'}
            </p>
            <p className={`font-mono text-xl font-extrabold tabular-nums ${pctBadgeColor}`}>
              {breakdown.dailyBudgetPct}%
            </p>
          </div>
        </div>

        {/* Column Header */}
        <div className="py-1.5 border-b border-slate-300 dark:border-slate-700 grid grid-cols-12 gap-2 font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <span className="col-span-5 sm:col-span-5">
            {lang === 'id' ? 'Kelompok Bahan' : 'Food Group'}
          </span>
          <span className="col-span-4 sm:col-span-4 text-center">
            {lang === 'id' ? 'Gramasi (g)' : 'Grams (g)'}
          </span>
          <span className="col-span-3 sm:col-span-3 text-right">kg CO₂e · %</span>
        </div>

        {/* 8 Ingredient Rows */}
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {DIET_INGREDIENTS.map((ing) => {
            const row = breakdown.rows.find((r) => r.id === ing.id);
            const valGrams = row?.grams ?? 0;
            const rowKg = row?.kgCo2e ?? 0;
            const rowPct = row?.budgetPct ?? 0;

            return (
              <div
                key={ing.id}
                className="py-2 grid grid-cols-12 gap-2 items-center text-xs"
              >
                <div className="col-span-5 sm:col-span-5 min-w-0">
                  <label
                    htmlFor={`diet-gram-${ing.id}`}
                    className="block font-semibold text-slate-900 dark:text-slate-100 leading-tight truncate"
                    title={ing.label[lang]}
                  >
                    {ing.label[lang]}
                  </label>
                  <p
                    className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5"
                    title={ing.examples[lang]}
                  >
                    {ing.kgCo2ePerKg.toFixed(1)} kg/kg · {ing.examples[lang]}
                  </p>
                </div>

                {/* Gram Stepper / Numeric Input */}
                <div className="col-span-4 sm:col-span-4 flex items-center justify-center gap-1">
                  <button
                    type="button"
                    disabled={isLocked || valGrams <= 0}
                    onClick={() => handleGramChange(ing.id, valGrams - ing.stepGrams)}
                    aria-label={`Decrease ${ing.label[lang]}`}
                    className="w-6 h-6 rounded border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-emerald-600 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer shrink-0"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <input
                    id={`diet-gram-${ing.id}`}
                    type="number"
                    min={0}
                    max={ing.maxGrams}
                    step={5}
                    disabled={isLocked}
                    value={valGrams}
                    onChange={(e) => handleGramChange(ing.id, Number(e.target.value))}
                    className="w-14 sm:w-16 px-1.5 py-1 text-center font-mono text-xs tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D11] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600 disabled:bg-slate-100 dark:disabled:bg-[#141822] disabled:text-slate-500 dark:disabled:text-slate-400 disabled:cursor-not-allowed"
                  />
                  <button
                    type="button"
                    disabled={isLocked || valGrams >= ing.maxGrams}
                    onClick={() => handleGramChange(ing.id, valGrams + ing.stepGrams)}
                    aria-label={`Increase ${ing.label[lang]}`}
                    className="w-6 h-6 rounded border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-emerald-600 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                {/* Per-Row Emission & Daily % */}
                <div className="col-span-3 sm:col-span-3 text-right font-mono tabular-nums">
                  <span
                    className={`font-semibold ${
                      rowKg >= 1.5
                        ? 'text-rose-700 dark:text-rose-400'
                        : rowKg > 0
                          ? 'text-slate-900 dark:text-slate-100'
                          : 'text-slate-400 dark:text-slate-600'
                    }`}
                  >
                    {rowKg.toFixed(2)}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 ml-1">
                    ({rowPct}%)
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Nutrition Facts Footnote */}
        <div className="mt-2 pt-2 border-t-[3px] border-slate-900 dark:border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
          <span>
            {lang === 'id'
              ? `* % Batas Harian dihitung dari acuan pola makan berkelanjutan ${DAILY_FOOD_TARGET_KG.toFixed(1)} kg CO₂e/hari (Poore & Nemecek).`
              : `* % Daily Budget based on a ${DAILY_FOOD_TARGET_KG.toFixed(1)} kg CO₂e/day sustainable food benchmark (Poore & Nemecek).`}
          </span>
          {!isLocked && (
            <button
              type="button"
              onClick={() => onChangeGrams({ ...DIET_PRESET_GRAMS[activePreset] })}
              className="font-mono underline text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer"
            >
              {lang === 'id' ? 'Muat ulang gramasi preset' : 'Reload preset grams'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
