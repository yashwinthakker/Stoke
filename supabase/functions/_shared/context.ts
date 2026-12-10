// The person's data as the AI coach sees it: profile, targets, today's meals,
// WHOOP days and workouts, and recent gym sessions. Shared by every coach feature.
import { admin } from './whoop.ts';

export type Row = Record<string, unknown>;

export function localDate(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function localTime(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
  } catch {
    return new Date().toISOString().slice(11, 16);
  }
}

export async function buildData(db: ReturnType<typeof admin>, userId: string) {
  const { data: profile } = await db
    .from('profiles')
    .select('goal, sex, birth_year, height_cm, weight_kg, diet_type, allergies, timezone, target_kcal, target_protein_g, target_carbs_g, target_fat_g')
    .eq('id', userId)
    .maybeSingle();
  const tz = (profile?.timezone as string) || 'UTC';
  const today = localDate(tz);

  const [meals, health, workouts, sessions] = await Promise.all([
    db
      .from('meals')
      .select('eaten_at, title, status, food_items(name, portion, kcal, protein_g, carbs_g, fat_g)')
      .eq('user_id', userId)
      .eq('day', today)
      .order('eaten_at'),
    db
      .from('daily_health')
      .select('day, recovery_pct, hrv_ms, resting_hr, strain, kcal_burned, sleep_minutes, is_partial_day')
      .eq('user_id', userId)
      .order('day', { ascending: false })
      .limit(7),
    db
      .from('whoop_workouts')
      .select('sport, started_at, strain, kcal')
      .eq('user_id', userId)
      .order('started_at', { ascending: false })
      .limit(5),
    db
      .from('gym_sessions')
      .select('day, name, gym_sets(exercise_id, reps, weight_kg)')
      .eq('user_id', userId)
      .order('started_at', { ascending: false })
      .limit(5),
  ]);

  const mealRows = (meals.data ?? []).filter((m: Row) => m.status === 'ready');
  const eaten = mealRows
    .flatMap((m: Row) => (m.food_items as Row[]) ?? [])
    .reduce(
      (t, f) => ({
        kcal: t.kcal + Number(f.kcal),
        protein_g: t.protein_g + Number(f.protein_g),
        carbs_g: t.carbs_g + Number(f.carbs_g),
        fat_g: t.fat_g + Number(f.fat_g),
      }),
      { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
    );

  const latest = (health.data ?? [])[0] as Row | undefined;
  const strain = latest && latest.day === today ? Number(latest.strain ?? 0) : 0;
  const bonus = strain > 10 ? Math.min(600, Math.round(((strain - 10) * 50) / 10) * 10) : 0;
  const targetKcal = profile?.target_kcal ? Number(profile.target_kcal) + bonus : null;

  return {
    now: `${today} ${localTime(tz)} (${tz})`,
    profile: profile
      ? {
          goal: profile.goal,
          sex: profile.sex,
          age: profile.birth_year ? new Date().getFullYear() - Number(profile.birth_year) : null,
          height_cm: profile.height_cm,
          weight_kg: profile.weight_kg,
          diet_type: profile.diet_type,
          allergies: profile.allergies,
        }
      : 'not set up yet',
    targets_today: targetKcal
      ? {
          kcal: targetKcal,
          strain_bonus_kcal: bonus,
          protein_g: profile?.target_protein_g,
          carbs_g: Number(profile?.target_carbs_g ?? 0) + Math.round(bonus / 4),
          fat_g: profile?.target_fat_g,
        }
      : 'no goal set yet',
    eaten_today: {
      ...Object.fromEntries(Object.entries(eaten).map(([k, v]) => [k, Math.round(v)])),
      meals: mealRows.map((m: Row) => ({
        time: String(m.eaten_at).slice(11, 16) + ' UTC',
        title: m.title,
        foods: ((m.food_items as Row[]) ?? []).map((f) => `${f.name} (${f.portion ?? '?'}, ${f.kcal} kcal, P${f.protein_g})`),
      })),
    },
    remaining_today: targetKcal
      ? {
          kcal: Math.round(targetKcal - eaten.kcal),
          protein_g: Math.round(Number(profile?.target_protein_g ?? 0) - eaten.protein_g),
        }
      : null,
    whoop_recent_days: (health.data ?? []).length ? health.data : 'WHOOP not connected or no data',
    whoop_recent_workouts: workouts.data ?? [],
    gym_sessions_recent: sessions.data ?? [],
  };
}

/** Same interim Fuel Score as the app: protein and calorie progress, minus points for going well over. */
export function fuelScore(eatenKcal: number, eatenProtein: number, targetKcal: number | null, targetProtein: number | null): number | null {
  if (!targetKcal || !targetProtein) return null;
  return Math.max(
    0,
    Math.round(
      50 * Math.min(1, eatenProtein / Math.max(1, targetProtein)) +
        50 * Math.min(1, eatenKcal / targetKcal) -
        Math.max(0, eatenKcal / targetKcal - 1.1) * 100,
    ),
  );
}

/** Days in a row, ending on `day` (or the day before if nothing is logged yet), with a saved meal. */
export async function streak(db: ReturnType<typeof admin>, userId: string, day: string): Promise<number> {
  const since = new Date(Date.parse(day) - 400 * 86_400_000).toISOString().slice(0, 10);
  const { data } = await db.from('meals').select('day').eq('user_id', userId).eq('status', 'ready').gte('day', since);
  const days = new Set((data ?? []).map((m) => m.day as string));
  const prev = (d: string) => new Date(Date.parse(d) - 86_400_000).toISOString().slice(0, 10);
  let cursor = days.has(day) ? day : prev(day);
  let n = 0;
  while (days.has(cursor)) {
    n += 1;
    cursor = prev(cursor);
  }
  return n;
}
