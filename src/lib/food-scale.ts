// A food's calories and macros follow its weight: 150 g of rice at 195 kcal becomes 390 kcal
// at 300 g. Pure, so `npm test` runs it.

type Amounts = {
  grams: number | null;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fibre_g: number | null;
};

const r1 = (n: number) => Math.round(n * 10) / 10;

/** The same food at a new weight. Without a known weight to scale from, only the grams change. */
export function scaleToGrams<T extends Amounts>(food: T, grams: number): T {
  if (!Number.isFinite(grams) || grams <= 0) return food;
  if (!food.grams || food.grams <= 0) return { ...food, grams };
  const k = grams / food.grams;
  return {
    ...food,
    grams,
    kcal: Math.round(food.kcal * k),
    protein_g: r1(food.protein_g * k),
    carbs_g: r1(food.carbs_g * k),
    fat_g: r1(food.fat_g * k),
    fibre_g: food.fibre_g == null ? null : r1(food.fibre_g * k),
  };
}
