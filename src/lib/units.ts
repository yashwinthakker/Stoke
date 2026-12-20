// Height and weight in the units people think in. Stoke stores centimetres and kilos.
// Pure, so `npm test` runs it.

const r1 = (n: number) => Math.round(n * 10) / 10;

/** 5 ft 10 in → 177.8 cm (inches past 11 roll into feet; a blank counts as 0). */
export function ftInToCm(ft: number, inch: number): number {
  const total = (Number.isFinite(ft) ? ft : 0) * 12 + (Number.isFinite(inch) ? inch : 0);
  return r1(total * 2.54);
}

/** 177.8 cm → 5 ft 10 in, to the nearest inch. */
export function cmToFtIn(cm: number): { ft: number; inch: number } {
  const total = Math.round(cm / 2.54);
  return { ft: Math.floor(total / 12), inch: total % 12 };
}

export const lbToKg = (lb: number) => r1(lb * 0.45359237);
export const kgToLb = (kg: number) => Math.round(kg / 0.45359237);
