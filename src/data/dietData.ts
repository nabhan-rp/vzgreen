import type { Language } from './i18n';

export type DietPresetId = 'plant' | 'flexitarian' | 'high_meat';
export type DietMode = 'preset' | 'manual';

export type DietIngredientId =
  | 'red_meat'
  | 'poultry'
  | 'fish'
  | 'egg_dairy'
  | 'plant_protein'
  | 'rice_grains'
  | 'veg_fruit'
  | 'drinks_snacks';

export type DietGrams = Record<DietIngredientId, number>;

export type MealSlotId = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface DietIngredientMeta {
  id: DietIngredientId;
  kgCo2ePerKg: number;
  label: Record<Language, string>;
  examples: Record<Language, string>;
  stepGrams: number;
  maxGrams: number;
}

export interface MealPresetOption {
  id: string;
  slot: MealSlotId;
  label: Record<Language, string>;
  grams: Partial<DietGrams>;
  isManual?: boolean;
}

export const MEAL_MANUAL_OPTION_ID = 'manual';

/**
 * Sustainable daily food carbon budget benchmark (kg CO2e/day),
 * derived as the dietary portion of the 6.5 kg CO2e/day sustainable living target.
 */
export const DAILY_FOOD_TARGET_KG = 3.0;

export const DIET_INGREDIENTS: DietIngredientMeta[] = [
  {
    id: 'red_meat',
    kgCo2ePerKg: 27.0,
    label: { id: 'Daging Merah (Sapi / Kambing)', en: 'Red Meat (Beef / Lamb)' },
    examples: { id: 'Rendang, sate kambing, bakso sapi, steak', en: 'Beef rendang, lamb satay, beef meatballs' },
    stepGrams: 25,
    maxGrams: 1000,
  },
  {
    id: 'poultry',
    kgCo2ePerKg: 6.9,
    label: { id: 'Unggas (Ayam / Bebek)', en: 'Poultry (Chicken / Duck)' },
    examples: { id: 'Ayam goreng, soto ayam, ayam bakar, opor', en: 'Fried/grilled chicken, chicken soup' },
    stepGrams: 25,
    maxGrams: 1000,
  },
  {
    id: 'fish',
    kgCo2ePerKg: 5.4,
    label: { id: 'Ikan & Hasil Laut', en: 'Fish & Seafood' },
    examples: { id: 'Ikan kembung, lele, tongkol, udang', en: 'Mackerel, catfish, tuna, shrimp' },
    stepGrams: 25,
    maxGrams: 1000,
  },
  {
    id: 'egg_dairy',
    kgCo2ePerKg: 5.0,
    label: { id: 'Telur & Produk Susu', en: 'Eggs & Dairy' },
    examples: { id: 'Telur dadar/rebus, susu sapi, keju, yogurt', en: 'Eggs, cow milk, cheese, yogurt' },
    stepGrams: 25,
    maxGrams: 1000,
  },
  {
    id: 'plant_protein',
    kgCo2ePerKg: 1.6,
    label: { id: 'Tempe, Tahu & Kacang', en: 'Tempeh, Tofu & Legumes' },
    examples: { id: 'Tempe orek, tahu bacem, bumbu kacang, edamame', en: 'Tempeh, tofu, peanuts, lentils' },
    stepGrams: 25,
    maxGrams: 1000,
  },
  {
    id: 'rice_grains',
    kgCo2ePerKg: 2.7,
    label: { id: 'Nasi, Mie & Karbohidrat', en: 'Rice, Noodles & Grains' },
    examples: { id: 'Nasi putih/merah, lontong, roti, mie', en: 'White/brown rice, noodles, bread' },
    stepGrams: 50,
    maxGrams: 1500,
  },
  {
    id: 'veg_fruit',
    kgCo2ePerKg: 0.7,
    label: { id: 'Sayur & Buah Lokal', en: 'Local Vegetables & Fruits' },
    examples: { id: 'Sayur asem, kangkung, lalapan, pisang, pepaya', en: 'Greens, salads, banana, papaya' },
    stepGrams: 50,
    maxGrams: 1500,
  },
  {
    id: 'drinks_snacks',
    kgCo2ePerKg: 2.2,
    label: { id: 'Kopi, Teh & Camilan', en: 'Coffee, Tea & Snacks' },
    examples: { id: 'Es kopi susu, teh manis, gorengan, kue', en: 'Iced coffee, sweet tea, fritters, snacks' },
    stepGrams: 25,
    maxGrams: 1000,
  },
];

export const EMPTY_DIET_GRAMS: DietGrams = {
  red_meat: 0,
  poultry: 0,
  fish: 0,
  egg_dairy: 0,
  plant_protein: 0,
  rice_grains: 0,
  veg_fruit: 0,
  drinks_snacks: 0,
};

/**
 * Exact preset gram profiles calibrated to match the classic VZ Green presets:
 * - plant: ~1.80 kg CO2e
 * - flexitarian: ~3.40 kg CO2e
 * - high_meat: ~6.20 kg CO2e
 */
export const DIET_PRESET_GRAMS: Record<DietPresetId, DietGrams> = {
  plant: {
    red_meat: 0,
    poultry: 0,
    fish: 0,
    egg_dairy: 0,
    plant_protein: 250,
    rice_grains: 350,
    veg_fruit: 350,
    drinks_snacks: 95,
  },
  flexitarian: {
    red_meat: 0,
    poultry: 120,
    fish: 100,
    egg_dairy: 100,
    plant_protein: 100,
    rice_grains: 350,
    veg_fruit: 250,
    drinks_snacks: 115,
  },
  high_meat: {
    red_meat: 140,
    poultry: 60,
    fish: 0,
    egg_dairy: 120,
    plant_protein: 50,
    rice_grains: 350,
    veg_fruit: 150,
    drinks_snacks: 125,
  },
};

export const MEAL_SLOTS: { id: MealSlotId; label: Record<Language, string> }[] = [
  { id: 'breakfast', label: { id: 'Sarapan', en: 'Breakfast' } },
  { id: 'lunch', label: { id: 'Makan Siang', en: 'Lunch' } },
  { id: 'dinner', label: { id: 'Makan Malam', en: 'Dinner' } },
  { id: 'snack', label: { id: 'Camilan & Minuman', en: 'Snacks & Drinks' } },
];

export const MEAL_PRESET_OPTIONS: Record<MealSlotId, MealPresetOption[]> = {
  breakfast: [
    {
      id: 'bf_skip',
      slot: 'breakfast',
      label: { id: 'Tidak sarapan / Puasa (0 kg)', en: 'Skipped / Fasting (0 kg)' },
      grams: {},
    },
    {
      id: 'bf_plant_uduk',
      slot: 'breakfast',
      label: {
        id: 'Nasi Uduk / Lontong Sayur + Tempe Orek',
        en: 'Coconut Rice + Tempeh Orek & Greens',
      },
      grams: { rice_grains: 120, plant_protein: 80, veg_fruit: 80, drinks_snacks: 25 },
    },
    {
      id: 'bf_oat_fruit',
      slot: 'breakfast',
      label: {
        id: 'Oatmeal / Roti Gandum + Buah Lokal',
        en: 'Oatmeal / Wholemeal Toast + Local Fruit',
      },
      grams: { rice_grains: 80, plant_protein: 40, veg_fruit: 120, drinks_snacks: 25 },
    },
    {
      id: 'bf_bubur_ayam',
      slot: 'breakfast',
      label: {
        id: 'Bubur Ayam + Telur Rebus',
        en: 'Chicken Congee + Boiled Egg',
      },
      grams: { rice_grains: 120, poultry: 45, egg_dairy: 60, veg_fruit: 30, drinks_snacks: 25 },
    },
    {
      id: 'bf_nasi_goreng_sapi',
      slot: 'breakfast',
      label: {
        id: 'Nasi Goreng Sapi / Kornet + Telur',
        en: 'Beef Fried Rice + Egg',
      },
      grams: { rice_grains: 130, red_meat: 45, egg_dairy: 60, veg_fruit: 30, drinks_snacks: 30 },
    },
    {
      id: MEAL_MANUAL_OPTION_ID,
      slot: 'breakfast',
      label: {
        id: 'Masukkan manual (atur gramasi di tabel bawah)',
        en: 'Manual entry (edit grams in table below)',
      },
      grams: {},
      isManual: true,
    },
  ],
  lunch: [
    {
      id: 'ln_skip',
      slot: 'lunch',
      label: { id: 'Tidak makan siang (0 kg)', en: 'Skipped lunch (0 kg)' },
      grams: {},
    },
    {
      id: 'ln_gado_gado',
      slot: 'lunch',
      label: {
        id: 'Gado-gado / Pecel Sayur + Tahu Tempe + Nasi',
        en: 'Gado-gado / Pecel + Tofu Tempeh + Rice',
      },
      grams: { rice_grains: 120, plant_protein: 100, veg_fruit: 150, drinks_snacks: 20 },
    },
    {
      id: 'ln_warteg_ayam',
      slot: 'lunch',
      label: {
        id: 'Nasi Warteg + Ayam Goreng + Tumis Sayur + Tempe',
        en: 'Rice + Fried Chicken + Stir-fry Veg + Tempeh',
      },
      grams: { rice_grains: 130, poultry: 75, plant_protein: 60, veg_fruit: 110, drinks_snacks: 20 },
    },
    {
      id: 'ln_ikan_bakar',
      slot: 'lunch',
      label: {
        id: 'Nasi + Ikan Bakar / Pepes Ikan + Lalapan',
        en: 'Rice + Grilled/Steamed Fish + Fresh Greens',
      },
      grams: { rice_grains: 130, fish: 100, plant_protein: 40, veg_fruit: 110, drinks_snacks: 20 },
    },
    {
      id: 'ln_padang_rendang',
      slot: 'lunch',
      label: {
        id: 'Nasi Padang Rendang Sapi + Daun Singkong',
        en: 'Padang Beef Rendang Rice + Cassava Leaves',
      },
      grams: { rice_grains: 130, red_meat: 95, egg_dairy: 30, veg_fruit: 70, drinks_snacks: 25 },
    },
    {
      id: MEAL_MANUAL_OPTION_ID,
      slot: 'lunch',
      label: {
        id: 'Masukkan manual (atur gramasi di tabel bawah)',
        en: 'Manual entry (edit grams in table below)',
      },
      grams: {},
      isManual: true,
    },
  ],
  dinner: [
    {
      id: 'dn_skip',
      slot: 'dinner',
      label: { id: 'Tidak makan malam (0 kg)', en: 'Skipped dinner (0 kg)' },
      grams: {},
    },
    {
      id: 'dn_sayur_asem',
      slot: 'dinner',
      label: {
        id: 'Nasi + Sayur Asem / Capcay + Tahu Tempe Bacem',
        en: 'Rice + Vegetable Soup + Braised Tofu & Tempeh',
      },
      grams: { rice_grains: 110, plant_protein: 70, veg_fruit: 120 },
    },
    {
      id: 'dn_ikan_sayur',
      slot: 'dinner',
      label: {
        id: 'Nasi + Ikan Kembung / Lele + Sayur Bening',
        en: 'Rice + Mackerel / Catfish + Clear Veg Soup',
      },
      grams: { rice_grains: 100, fish: 100, plant_protein: 40, veg_fruit: 110 },
    },
    {
      id: 'dn_soto_ayam',
      slot: 'dinner',
      label: {
        id: 'Soto Ayam / Ayam Bakar + Nasi + Telur',
        en: 'Chicken Soto / Grilled Chicken + Rice + Egg',
      },
      grams: { rice_grains: 110, poultry: 70, egg_dairy: 40, veg_fruit: 70 },
    },
    {
      id: 'dn_sate_bakso',
      slot: 'dinner',
      label: {
        id: 'Sate Kambing / Bakso Sapi + Lontong/Mie',
        en: 'Lamb Satay / Beef Meatball Soup + Rice Cake',
      },
      grams: { rice_grains: 90, poultry: 60, red_meat: 0, plant_protein: 50, veg_fruit: 50, egg_dairy: 30 },
    },
    {
      id: 'dn_steak_sapi',
      slot: 'dinner',
      label: {
        id: 'Steak Sapi / Rawon / Gulai Sapi + Nasi',
        en: 'Beef Steak / Rawon / Beef Curry + Rice',
      },
      grams: { rice_grains: 100, red_meat: 110, egg_dairy: 40, veg_fruit: 60 },
    },
    {
      id: MEAL_MANUAL_OPTION_ID,
      slot: 'dinner',
      label: {
        id: 'Masukkan manual (atur gramasi di tabel bawah)',
        en: 'Manual entry (edit grams in table below)',
      },
      grams: {},
      isManual: true,
    },
  ],
  snack: [
    {
      id: 'sn_none',
      slot: 'snack',
      label: { id: 'Air putih saja (0 kg)', en: 'Plain water only (0 kg)' },
      grams: {},
    },
    {
      id: 'sn_fruit_tea',
      slot: 'snack',
      label: {
        id: 'Buah Potong / Kacang Rebus + Teh Tawar',
        en: 'Sliced Fruit / Boiled Peanuts + Plain Tea',
      },
      grams: { veg_fruit: 90, drinks_snacks: 50 },
    },
    {
      id: 'sn_kopi_susu',
      slot: 'snack',
      label: {
        id: 'Es Kopi Susu + Gorengan / Roti',
        en: 'Iced Milk Coffee + Fritters / Pastry',
      },
      grams: { egg_dairy: 40, drinks_snacks: 70 },
    },
    {
      id: 'sn_boba_snack',
      slot: 'snack',
      label: {
        id: 'Minuman Susu / Boba + Camilan Kemasan',
        en: 'Milk Tea / Boba + Packaged Snacks',
      },
      grams: { egg_dairy: 80, drinks_snacks: 95 },
    },
    {
      id: MEAL_MANUAL_OPTION_ID,
      slot: 'snack',
      label: {
        id: 'Masukkan manual (atur gramasi di tabel bawah)',
        en: 'Manual entry (edit grams in table below)',
      },
      grams: {},
      isManual: true,
    },
  ],
};

export const DIET_PRESET_MEALS: Record<DietPresetId, Record<MealSlotId, string>> = {
  plant: {
    breakfast: 'bf_plant_uduk',
    lunch: 'ln_gado_gado',
    dinner: 'dn_sayur_asem',
    snack: 'sn_fruit_tea',
  },
  flexitarian: {
    breakfast: 'bf_bubur_ayam',
    lunch: 'ln_warteg_ayam',
    dinner: 'dn_ikan_sayur',
    snack: 'sn_kopi_susu',
  },
  high_meat: {
    breakfast: 'bf_nasi_goreng_sapi',
    lunch: 'ln_padang_rendang',
    dinner: 'dn_sate_bakso',
    snack: 'sn_kopi_susu',
  },
};

export const ALL_MANUAL_MEALS: Record<MealSlotId, string> = {
  breakfast: MEAL_MANUAL_OPTION_ID,
  lunch: MEAL_MANUAL_OPTION_ID,
  dinner: MEAL_MANUAL_OPTION_ID,
  snack: MEAL_MANUAL_OPTION_ID,
};

export function sumMealsToGrams(selectedMeals: Record<MealSlotId, string>): DietGrams {
  const result: DietGrams = { ...EMPTY_DIET_GRAMS };
  for (const slot of MEAL_SLOTS) {
    const chosenId = selectedMeals[slot.id];
    const opt = MEAL_PRESET_OPTIONS[slot.id].find((o) => o.id === chosenId);
    if (!opt || opt.isManual) continue;
    for (const ing of DIET_INGREDIENTS) {
      const add = opt.grams[ing.id] || 0;
      result[ing.id] = Math.min(ing.maxGrams, result[ing.id] + add);
    }
  }
  return result;
}

/**
 * Updates diet grams when a single meal slot changes.
 * - If no slot is set to "manual", recomputes the exact sum of all 4 preset meals.
 * - If any slot is set to "manual", applies a clean delta (removes old slot preset grams,
 *   adds new slot preset grams) so custom gram edits in the table below are preserved.
 */
export function applyMealSlotChange(
  currentGrams: DietGrams,
  currentMeals: Record<MealSlotId, string>,
  slot: MealSlotId,
  nextMealId: string
): { nextMeals: Record<MealSlotId, string>; nextGrams: DietGrams } {
  const nextMeals: Record<MealSlotId, string> = { ...currentMeals, [slot]: nextMealId };
  const hasAnyManual = MEAL_SLOTS.some((s) => nextMeals[s.id] === MEAL_MANUAL_OPTION_ID);

  if (!hasAnyManual) {
    return { nextMeals, nextGrams: sumMealsToGrams(nextMeals) };
  }

  const prevOpt = MEAL_PRESET_OPTIONS[slot].find((o) => o.id === currentMeals[slot]);
  const nextOpt = MEAL_PRESET_OPTIONS[slot].find((o) => o.id === nextMealId);
  const nextGrams: DietGrams = { ...currentGrams };

  for (const ing of DIET_INGREDIENTS) {
    const prevAdd = prevOpt && !prevOpt.isManual ? prevOpt.grams[ing.id] || 0 : 0;
    const nextAdd = nextOpt && !nextOpt.isManual ? nextOpt.grams[ing.id] || 0 : 0;
    nextGrams[ing.id] = Math.max(0, Math.min(ing.maxGrams, nextGrams[ing.id] - prevAdd + nextAdd));
  }

  return { nextMeals, nextGrams };
}

export function calculateMealKg(grams: Partial<DietGrams>): number {
  let total = 0;
  for (const ing of DIET_INGREDIENTS) {
    const g = grams[ing.id] || 0;
    total += (g / 1000) * ing.kgCo2ePerKg;
  }
  return Math.round(total * 100) / 100;
}

export interface DietBreakdownResult {
  totalKg: number;
  dailyBudgetPct: number;
  rows: {
    id: DietIngredientId;
    grams: number;
    kgCo2e: number;
    budgetPct: number;
  }[];
}

export function calculateDietBreakdown(grams: DietGrams): DietBreakdownResult {
  let sum = 0;
  const rows = DIET_INGREDIENTS.map((ing) => {
    const safeGrams = Math.max(0, Math.min(ing.maxGrams, Number(grams[ing.id]) || 0));
    const kgCo2e = (safeGrams / 1000) * ing.kgCo2ePerKg;
    sum += kgCo2e;
    return {
      id: ing.id,
      grams: safeGrams,
      kgCo2e: Math.round(kgCo2e * 100) / 100,
      budgetPct: Math.round((kgCo2e / DAILY_FOOD_TARGET_KG) * 100),
    };
  });

  const totalKg = Math.round(sum * 100) / 100;
  return {
    totalKg,
    dailyBudgetPct: Math.round((totalKg / DAILY_FOOD_TARGET_KG) * 100),
    rows,
  };
}
