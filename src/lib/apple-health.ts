// Apple Health → Stoke. Reads the last few weeks from Apple Health on the phone,
// works out readiness and load (see health-math.ts), and saves one row per day to
// daily_health (source 'apple') plus workouts to health_workouts.
//
// Apple keeps health data on the phone; Stoke stores only these daily summaries,
// so the coach can use them. Nothing is ever written back to Apple Health.
import { healthKit } from '@/lib/healthkit';
import {
  dayKey,
  dedupeWorkouts,
  loadFromActiveKcal,
  readiness,
  SLEEP_NEED_MIN,
  sleepByWakeDay,
  toKcal,
  toMetres,
  type Interval,
} from '@/lib/health-math';
import { supabase } from '@/lib/supabase';

const READ = [
  'HKQuantityTypeIdentifierActiveEnergyBurned',
  'HKQuantityTypeIdentifierBasalEnergyBurned',
  'HKQuantityTypeIdentifierStepCount',
  'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
  'HKQuantityTypeIdentifierRestingHeartRate',
  'HKQuantityTypeIdentifierVO2Max',
  'HKQuantityTypeIdentifierBodyMass',
  'HKQuantityTypeIdentifierHeight',
  'HKCategoryTypeIdentifierSleepAnalysis',
  'HKWorkoutTypeIdentifier',
  'HKCharacteristicTypeIdentifierBiologicalSex',
  'HKCharacteristicTypeIdentifierDateOfBirth',
] as const;

/** What Stoke reads, in plain words, for the connect screen. */
export const HEALTH_READS = [
  'Calories burned (active and resting)',
  'Sleep',
  'Heart rate variability and resting heart rate',
  'Workouts, from any app',
  'Steps and VO2 max',
  'Height, weight, sex and date of birth (to fill in your profile)',
];

export const healthAvailable = () => healthKit() !== null;

/** Shows Apple's permission sheet. Apple never tells apps which items were allowed. */
export async function requestHealthAccess(): Promise<boolean> {
  const hk = healthKit();
  if (!hk) return false;
  return hk.requestAuthorization({ toRead: READ });
}

export type HealthProfile = {
  sex: 'female' | 'male' | 'other' | null;
  birthYear: number | null;
  heightCm: number | null;
  weightKg: number | null;
};

/** Sex, birth year, height and weight from Apple Health, where the person has them. */
export async function readHealthProfile(): Promise<HealthProfile> {
  const out: HealthProfile = { sex: null, birthYear: null, heightCm: null, weightKg: null };
  const hk = healthKit();
  if (!hk) return out;
  try {
    const sex = hk.getBiologicalSex();
    out.sex = sex === 1 ? 'female' : sex === 2 ? 'male' : sex === 3 ? 'other' : null;
  } catch {}
  try {
    const dob = hk.getDateOfBirth();
    if (dob) out.birthYear = dob.getFullYear();
  } catch {}
  try {
    const h = await hk.getMostRecentQuantitySample('HKQuantityTypeIdentifierHeight', 'cm');
    if (h) out.heightCm = Math.round(h.quantity);
  } catch {}
  try {
    const w = await hk.getMostRecentQuantitySample('HKQuantityTypeIdentifierBodyMass', 'kg');
    if (w) out.weightKg = Math.round(w.quantity * 10) / 10;
  } catch {}
  return out;
}

const DAY = 86400000;
const startOfDay = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d;
};

type DailyStat = 'cumulativeSum' | 'discreteAverage';

async function daily(
  id:
    | 'HKQuantityTypeIdentifierActiveEnergyBurned'
    | 'HKQuantityTypeIdentifierBasalEnergyBurned'
    | 'HKQuantityTypeIdentifierStepCount'
    | 'HKQuantityTypeIdentifierHeartRateVariabilitySDNN'
    | 'HKQuantityTypeIdentifierRestingHeartRate',
  stat: DailyStat,
  unit: string,
  from: Date,
  to: Date,
): Promise<Map<string, number>> {
  const hk = healthKit()!;
  const out = new Map<string, number>();
  try {
    const rows = await hk.queryStatisticsCollectionForQuantity(id, [stat], from, { day: 1 }, {
      filter: { date: { startDate: from, endDate: to } },
      unit,
    } as never);
    for (const r of rows) {
      const q = stat === 'cumulativeSum' ? r.sumQuantity : r.averageQuantity;
      if (r.startDate && q && q.quantity > 0) out.set(dayKey(r.startDate), q.quantity);
    }
  } catch {
    // Not allowed or no data: leave that measure empty.
  }
  return out;
}

/**
 * How many of the last 7 complete days have resting calories measured by a Watch or
 * other wearable. Under 3 means targets rely on the estimate, so setup asks how active
 * the person's day is.
 */
export async function measuredBurnDays(): Promise<number> {
  if (!healthKit()) return 0;
  const now = Date.now();
  const basal = await daily(
    'HKQuantityTypeIdentifierBasalEnergyBurned',
    'cumulativeSum',
    'kcal',
    startOfDay(now - 7 * DAY),
    startOfDay(now),
  );
  return [...basal.values()].filter((k) => k > 500).length;
}

const ASLEEP = new Set([1, 3, 4, 5]); // asleep (unspecified), core, deep, REM

/**
 * Syncs the last 14 days (readiness compares each day with the 30 before it).
 * `bmr` fills in resting calories when there's no Apple Watch to measure them.
 * Returns how many days were saved.
 */
export async function syncAppleHealth(userId: string, bmr: number | null): Promise<number> {
  const hk = healthKit();
  if (!hk) return 0;
  const now = Date.now();
  const today = dayKey(new Date(now));
  const historyFrom = startOfDay(now - 44 * DAY);
  const saveFrom = startOfDay(now - 13 * DAY);
  const to = new Date(now);

  const [active, basal, steps, hrv, rhr] = await Promise.all([
    daily('HKQuantityTypeIdentifierActiveEnergyBurned', 'cumulativeSum', 'kcal', saveFrom, to),
    daily('HKQuantityTypeIdentifierBasalEnergyBurned', 'cumulativeSum', 'kcal', saveFrom, to),
    daily('HKQuantityTypeIdentifierStepCount', 'cumulativeSum', 'count', saveFrom, to),
    daily('HKQuantityTypeIdentifierHeartRateVariabilitySDNN', 'discreteAverage', 'ms', historyFrom, to),
    daily('HKQuantityTypeIdentifierRestingHeartRate', 'discreteAverage', 'count/min', historyFrom, to),
  ]);

  let sleep = new Map<string, number>();
  try {
    const samples = await hk.queryCategorySamples('HKCategoryTypeIdentifierSleepAnalysis', {
      limit: 0,
      filter: { date: { startDate: new Date(saveFrom.getTime() - DAY), endDate: to } },
    });
    const asleep: Interval[] = samples
      .filter((s) => ASLEEP.has(Number(s.value)))
      .map((s) => ({ start: s.startDate.getTime(), end: s.endDate.getTime() }));
    sleep = sleepByWakeDay(asleep);
  } catch {}

  let vo2: number | null = null;
  try {
    const v = await hk.getMostRecentQuantitySample('HKQuantityTypeIdentifierVO2Max');
    if (v && v.quantity >= 10 && v.quantity <= 100) vo2 = Math.round(v.quantity * 10) / 10;
  } catch {}

  const rows = [];
  for (let t = saveFrom.getTime(); t <= now; t += DAY) {
    const d = new Date(t);
    const day = dayKey(d);
    const partial = day === today;
    const history = { hrv: [] as number[], rhr: [] as number[] };
    for (let k = 1; k <= 30; k++) {
      const prev = dayKey(new Date(t - k * DAY));
      if (hrv.has(prev)) history.hrv.push(hrv.get(prev)!);
      if (rhr.has(prev)) history.rhr.push(rhr.get(prev)!);
    }
    const a = active.get(day) ?? null;
    const b = basal.get(day) ?? null;
    const restingShare = partial ? (now - startOfDay(now).getTime()) / DAY : 1;
    // Resting calories are only measured by a Watch or other wearable. Without them a
    // complete day isn't counted as measured burn (targets then use the estimate);
    // today's running total still shows, with resting burn estimated.
    const burned = a != null && b != null ? a + b : partial && a != null && bmr ? a + bmr * restingShare : null;
    const sleepMin = sleep.get(day) ?? null;
    const h = hrv.get(day) ?? null;
    const r = rhr.get(day) ?? null;
    const row = {
      user_id: userId,
      day,
      source: 'apple',
      recovery_pct: readiness({ hrv: h, rhr: r, sleepMin }, history),
      hrv_ms: h != null ? Math.round(h * 10) / 10 : null,
      resting_hr: r != null ? Math.round(r) : null,
      strain: loadFromActiveKcal(a),
      kcal_burned: burned != null ? Math.round(burned) : null,
      active_kcal: a != null ? Math.round(a) : null,
      steps: steps.has(day) ? Math.round(steps.get(day)!) : null,
      sleep_minutes: sleepMin,
      sleep_performance_pct: sleepMin != null ? Math.min(100, Math.round((sleepMin / SLEEP_NEED_MIN) * 100)) : null,
      vo2max: partial ? vo2 : null,
      is_partial_day: partial,
    };
    const hasData = [row.hrv_ms, row.resting_hr, row.active_kcal, row.steps, row.sleep_minutes].some((v) => v != null);
    if (hasData) rows.push(row);
  }
  if (rows.length) {
    const { error } = await supabase.from('daily_health').upsert(rows, { onConflict: 'user_id,day' });
    if (error) throw new Error(error.message);
  }

  await syncWorkouts(userId, saveFrom);
  return rows.length;
}

async function syncWorkouts(userId: string, from: Date) {
  const hk = healthKit()!;
  let list: {
    id: string;
    start: number;
    end: number;
    kcal: number | null;
    activity: string;
    distance: number | null;
    sourceName: string | null;
  }[] = [];
  try {
    const workouts = await hk.queryWorkoutSamples({
      limit: 60,
      ascending: false,
      filter: { date: { startDate: from } },
    });
    const names = (hk as unknown as { WorkoutActivityType?: Record<number, string> }).WorkoutActivityType;
    list = workouts.map((w) => {
      const item = {
        id: w.uuid,
        start: w.startDate.getTime(),
        end: w.endDate.getTime(),
        kcal: toKcal(w.totalEnergyBurned),
        activity: names?.[Number(w.workoutActivityType)] ?? `type_${w.workoutActivityType}`,
        distance: toMetres(w.totalDistance),
        sourceName: w.sourceRevision?.source?.name?.slice(0, 80) ?? null,
      };
      w.dispose?.();
      return item;
    });
  } catch {
    return;
  }
  const rows = dedupeWorkouts(list).map((w) => ({
    user_id: userId,
    hk_uuid: w.id,
    activity: w.activity,
    started_at: new Date(w.start).toISOString(),
    ended_at: new Date(w.end).toISOString(),
    kcal: w.kcal,
    distance_m: w.distance,
    source_name: w.sourceName,
  }));
  if (rows.length) await supabase.from('health_workouts').upsert(rows, { onConflict: 'user_id,hk_uuid' });
}
