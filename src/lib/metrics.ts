// The numbers behind Today's hero ring, tiles and "My numbers" rows, and the detail screen
// each one opens: a 7- or 30-day history, your own average, a short breakdown and what the
// number means. Everything comes from your logs and Apple Health; nothing is invented.
// Stoke's own scales: training is shown in calories (food, not a 0–21 score) and readiness
// uses Stoke's bands and words (Ready / Steady / Ease off).
import type { IconName } from '@/components/icon';
import { sleepLabel } from '@/data/sample-day';
import { addDays, daySummaries, type DaySummary } from '@/lib/progress';
import { supabase } from '@/lib/supabase';
import type { Targets } from '@/lib/targets';
import { colors } from '@/theme/tokens';

export type MetricKey = 'fuel' | 'protein' | 'readiness' | 'sleep' | 'load' | 'rhr' | 'hrv' | 'steps' | 'burn';

export type MetricDay = DaySummary & {
  hrv: number | null;
  rhr: number | null;
  steps: number | null;
};

type Band = { label: string; color: string; test: (v: number, d: MetricDay) => boolean };

export type MetricDef = {
  key: MetricKey;
  title: string;
  icon: IconName;
  color: string;
  /** true: up is good; false: down is good; null: neither. */
  higherIsBetter: boolean | null;
  /** Food you log: only days with food count. */
  intake: boolean;
  /** Adds up through the day (steps, active calories), so today isn't comparable until it's over. */
  cumulative: boolean;
  /** Compare in points rather than percent (scores out of 100). */
  points?: boolean;
  /** The label above the headline number. */
  when: string;
  value: (d: MetricDay) => number | null;
  format: (v: number) => string;
  unit: string;
  bands: Band[];
  about: string;
};

const round = (v: number) => Math.round(v).toLocaleString('en-US');
const SLEEP_NEED = 450;

/** Stoke's readiness words. The score is centred on 55 (see health-math.ts), so these sit around it. */
export function readinessState(v: number): { word: string; color: string } {
  if (v >= 70) return { word: 'Ready', color: colors.recoveryHigh };
  if (v >= 45) return { word: 'Steady', color: colors.recoveryMid };
  return { word: 'Ease off', color: colors.recoveryLow };
}

export const METRICS: Record<MetricKey, MetricDef> = {
  fuel: {
    key: 'fuel',
    title: 'Fuel',
    icon: 'flame',
    color: colors.fuel,
    higherIsBetter: null,
    intake: true,
    cumulative: true,
    when: 'Eaten today',
    value: (d) => (d.logged ? d.kcal : null),
    format: round,
    unit: 'kcal',
    bands: [
      {
        label: 'On target',
        color: colors.recoveryHigh,
        test: (v, d) => !!d.targetKcal && v >= d.targetKcal * 0.9 && v <= d.targetKcal * 1.1,
      },
      { label: 'Under', color: colors.recoveryMid, test: (v, d) => !!d.targetKcal && v < d.targetKcal * 0.9 },
      { label: 'Over', color: colors.recoveryLow, test: (v, d) => !!d.targetKcal && v > d.targetKcal * 1.1 },
    ],
    about:
      'Your target is your usual burn, adjusted for your goal, with extra on big training days. Aim for within 10% most days.',
  },
  protein: {
    key: 'protein',
    title: 'Protein',
    icon: 'egg',
    color: colors.protein,
    higherIsBetter: null,
    intake: true,
    cumulative: true,
    when: 'Eaten today',
    value: (d) => (d.logged ? d.protein : null),
    format: round,
    unit: 'g',
    bands: [
      { label: 'Hit', color: colors.recoveryHigh, test: (v, d) => !!d.targetProtein && v >= d.targetProtein * 0.9 },
      {
        label: 'Close',
        color: colors.recoveryMid,
        test: (v, d) => !!d.targetProtein && v >= d.targetProtein * 0.7 && v < d.targetProtein * 0.9,
      },
      { label: 'Low', color: colors.recoveryLow, test: (v, d) => !!d.targetProtein && v < d.targetProtein * 0.7 },
    ],
    about: 'Protein repairs muscle after training. Spread it over 3–4 meals rather than one big serving.',
  },
  readiness: {
    key: 'readiness',
    title: 'Readiness',
    icon: 'bolt',
    color: colors.recoveryHigh,
    higherIsBetter: true,
    intake: false,
    cumulative: false,
    points: true,
    when: 'This morning',
    value: (d) => d.recovery,
    format: (v) => String(Math.round(v)),
    unit: '',
    bands: [
      { label: 'Ready', color: colors.recoveryHigh, test: (v) => v >= 70 },
      { label: 'Steady', color: colors.recoveryMid, test: (v) => v >= 45 && v < 70 },
      { label: 'Ease off', color: colors.recoveryLow, test: (v) => v < 45 },
    ],
    about:
      'Stoke’s score from last night’s heart rate variability, resting heart rate and sleep, each against your own last 30 days.',
  },
  sleep: {
    key: 'sleep',
    title: 'Sleep',
    icon: 'moon',
    color: colors.sleep,
    higherIsBetter: true,
    intake: false,
    cumulative: false,
    when: 'Last night',
    value: (d) => d.sleepMinutes,
    format: (m) => sleepLabel(Math.round(m)),
    unit: '',
    bands: [
      { label: '7h 30m or more', color: colors.recoveryHigh, test: (v) => v >= SLEEP_NEED },
      { label: '6h to 7h 30m', color: colors.recoveryMid, test: (v) => v >= 360 && v < SLEEP_NEED },
      { label: 'Under 6h', color: colors.recoveryLow, test: (v) => v < 360 },
    ],
    about:
      'Time asleep, from Apple Health. Most people who train need 7–9 hours. Short nights raise hunger the next day.',
  },
  load: {
    key: 'load',
    title: 'Training',
    icon: 'bolt',
    color: colors.load,
    higherIsBetter: null,
    intake: false,
    cumulative: true,
    when: 'Active today',
    value: (d) => d.active,
    format: round,
    unit: 'kcal',
    bands: [
      { label: 'Extra fuel days', color: colors.load, test: (_v, d) => d.extra > 0 },
      { label: 'Normal days', color: colors.muted, test: (_v, d) => d.extra === 0 },
    ],
    about:
      'Calories you burned moving and training, from Apple Health. On big days Stoke adds food to your target so you refuel.',
  },
  rhr: {
    key: 'rhr',
    title: 'Resting heart rate',
    icon: 'heart',
    color: colors.soft,
    higherIsBetter: false,
    intake: false,
    cumulative: false,
    when: 'This morning',
    value: (d) => d.rhr,
    format: round,
    unit: 'bpm',
    bands: [],
    about:
      'Your heart rate at rest. A few beats above your usual can mean stress, short sleep, alcohol or illness. Lower over months usually means fitter.',
  },
  hrv: {
    key: 'hrv',
    title: 'Heart rate variability',
    icon: 'pulse',
    color: colors.soft,
    higherIsBetter: true,
    intake: false,
    cumulative: false,
    when: 'This morning',
    value: (d) => d.hrv,
    format: round,
    unit: 'ms',
    bands: [],
    about:
      'The small variation between heartbeats. Above your usual means you’re recovered; below can mean an easier day.',
  },
  steps: {
    key: 'steps',
    title: 'Steps',
    icon: 'steps',
    color: colors.soft,
    higherIsBetter: true,
    intake: false,
    cumulative: true,
    when: 'Today so far',
    value: (d) => d.steps,
    format: round,
    unit: '',
    bands: [
      { label: '10,000 or more', color: colors.recoveryHigh, test: (v) => v >= 10000 },
      { label: '5,000 to 10,000', color: colors.recoveryMid, test: (v) => v >= 5000 && v < 10000 },
      { label: 'Under 5,000', color: colors.muted, test: (v) => v < 5000 },
    ],
    about: 'Steps from your iPhone or Watch. Walking burns more without eating into recovery.',
  },
  burn: {
    key: 'burn',
    title: 'Calories burned',
    icon: 'flame',
    color: colors.soft,
    higherIsBetter: null,
    intake: false,
    cumulative: false,
    when: 'Yesterday',
    value: (d) => d.kcalBurned,
    format: round,
    unit: 'kcal',
    bands: [],
    about:
      'Active calories from Apple Health plus your resting burn. Stoke uses your average burn to set your calorie target.',
  },
};

/** Days from `from` to `to`, oldest first, with Apple Health extras. */
export async function metricHistory(from: string, to: string, base: Targets | null): Promise<MetricDay[]> {
  const [days, extra] = await Promise.all([
    daySummaries(from, to, base),
    supabase.from('daily_health').select('day, hrv_ms, resting_hr, steps').gte('day', from).lte('day', to),
  ]);
  const byDay = new Map((extra.data ?? []).map((e) => [e.day as string, e]));
  const num = (v: unknown) => (v != null ? Number(v) : null);
  return days.map((d) => {
    const e = byDay.get(d.day);
    return { ...d, hrv: num(e?.hrv_ms), rhr: num(e?.resting_hr), steps: num(e?.steps) };
  });
}

export const rangeStart = (today: string, days: number) => addDays(today, -(days - 1));

/** Average over the days that have a value, leaving out `skip` (usually today). */
export function average(def: MetricDef, days: MetricDay[], skip?: string): number | null {
  const vals = days
    .filter((d) => d.day !== skip)
    .map(def.value)
    .filter((v): v is number => v != null);
  return vals.length ? vals.reduce((a, v) => a + v, 0) / vals.length : null;
}

export type Trend = 'up' | 'down' | 'flat';

/** Within 3% (or 2 points) counts as flat. */
export function trend(def: MetricDef, value: number | null, avg: number | null): Trend | null {
  if (value == null || avg == null || avg === 0) return null;
  const diff = value - avg;
  const flat = def.points ? Math.abs(diff) < 2 : Math.abs(diff / avg) < 0.03;
  return flat ? 'flat' : diff > 0 ? 'up' : 'down';
}

/** "+7 vs avg" for scores, "+10% vs avg" for everything else. */
export function changeText(def: MetricDef, value: number, avg: number): string {
  if (def.points) {
    const d = Math.round(value - avg);
    return d === 0 ? 'Same as avg' : `${d > 0 ? '+' : '−'}${Math.abs(d)} vs avg`;
  }
  const pct = Math.round(((value - avg) / avg) * 100);
  return pct === 0 ? 'Same as avg' : `${pct > 0 ? '+' : '−'}${Math.abs(pct)}% vs avg`;
}

/** A sentence only when it tells you something to do. */
export function advice(def: MetricDef, days: MetricDay[], today: string): string | null {
  const past = days.filter((d) => d.day !== today);
  if (def.intake) {
    const logged = past.filter((d) => def.value(d) != null);
    if (logged.length < 3) return null;
    const hit = logged.filter((d) => def.bands[0].test(def.value(d)!, d)).length;
    return def.key === 'protein'
      ? `Hit on ${hit} of ${logged.length} logged days. Add some to your lowest meal.`
      : `On target ${hit} of ${logged.length} logged days.`;
  }
  const now = days.find((d) => d.day === today);
  if (def.key === 'readiness' && now?.recovery != null) {
    const s = readinessState(now.recovery).word;
    return s === 'Ready'
      ? 'Ready: train as planned.'
      : s === 'Steady'
        ? 'Steady: train, but don’t max out.'
        : 'Ease off: keep today light.';
  }
  if (def.key === 'load' && now) {
    const bonus = now.extra;
    return bonus > 0 ? `Extra fuel: ${bonus} kcal added to your target.` : null;
  }
  return null;
}

/** How many days fell in each band. */
export function breakdown(def: MetricDef, days: MetricDay[]): { label: string; color: string; count: number }[] {
  return def.bands.map((b) => ({
    label: b.label,
    color: b.color,
    count: days.filter((d) => {
      const v = def.value(d);
      return v != null && b.test(v, d);
    }).length,
  }));
}

/**
 * The same measure as WHOOP users know it: Recovery (%) on WHOOP's own bands and Strain
 * (WHOOP's 0–21). Apple Health users get Stoke's Readiness and training calories.
 */
export function metricFor(key: MetricKey, source: 'apple' | 'whoop'): MetricDef {
  const def = METRICS[key];
  if (source !== 'whoop') return def;
  if (key === 'readiness') {
    return {
      ...def,
      title: 'Recovery',
      format: (v) => `${Math.round(v)}%`,
      bands: [
        { label: 'Green (67%+)', color: colors.good, test: (v) => v >= 67 },
        { label: 'Yellow (34–66%)', color: colors.middling, test: (v) => v >= 34 && v < 67 },
        { label: 'Red (under 34%)', color: colors.low, test: (v) => v < 34 },
      ],
      about: 'WHOOP’s recovery score for this morning, from your band. Stoke fuels harder days when it’s green.',
    };
  }
  if (key === 'load') {
    return {
      ...def,
      title: 'Strain',
      value: (d) => d.strain,
      format: (v) => v.toFixed(1),
      unit: '',
      about: 'WHOOP’s strain for the day, from your band. On big days Stoke adds food to your target so you refuel.',
    };
  }
  if (key === 'sleep') return { ...def, about: def.about.replace('from Apple Health', 'from WHOOP') };
  return def;
}
