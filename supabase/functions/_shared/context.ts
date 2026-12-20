// The person's data as the AI coach sees it: profile (with training, food habits and
// coaching style), targets, today's meals, health days and workouts (Apple Health or
// WHOOP), and recent gym sessions. Shared by every coach feature.
import { admin } from './whoop.ts';

export type Row = Record<string, unknown>;

export function localDate(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
      new Date(),
    );
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function localTime(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false }).format(
      new Date(),
    );
  } catch {
    return new Date().toISOString().slice(11, 16);
  }
}

export async function buildData(db: ReturnType<typeof admin>, userId: string) {
  const { data: profile } = await db
    .from('profiles')
    .select(
      'display_name, goal, goal_pace, goal_text, goals, target_weight_kg, target_date, sex, birth_year, height_cm, weight_kg, diet_type, allergies, food_dislikes, cuisines, meals_per_day, fasting, alcohol, caffeine, training_types, training_days, experience, event_name, event_date, activity_level, wake_time, sleep_time, coach_style, meal_times, habits, timezone, target_kcal, target_protein_g, target_carbs_g, target_fat_g',
    )
    .eq('id', userId)
    .maybeSingle();
  const tz = (profile?.timezone as string) || 'UTC';
  const today = localDate(tz);

  const [meals, health, workouts, appleWorkouts, sessions] = await Promise.all([
    db
      .from('meals')
      .select('eaten_at, title, status, food_items(name, portion, kcal, protein_g, carbs_g, fat_g)')
      .eq('user_id', userId)
      .eq('day', today)
      .order('eaten_at'),
    db
      .from('daily_health')
      .select(
        'day, source, recovery_pct, hrv_ms, resting_hr, strain, kcal_burned, active_kcal, steps, sleep_minutes, vo2max, is_partial_day',
      )
      .eq('user_id', userId)
      .order('day', { ascending: false })
      .limit(29),
    db
      .from('whoop_workouts')
      .select('sport, started_at, strain, kcal')
      .eq('user_id', userId)
      .order('started_at', { ascending: false })
      .limit(5),
    db
      .from('health_workouts')
      .select('activity, started_at, ended_at, kcal, distance_m, source_name')
      .eq('user_id', userId)
      .order('started_at', { ascending: false })
      .limit(8),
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

  // Extra fuel: half of today's active calories above your usual (the average of recent
  // complete days), from 50 to 600 kcal. Same rule as the app's trainingExtra (src/lib/targets.ts):
  // your usual activity is already inside your base target, so ordinary days get nothing extra.
  const rows = (health.data ?? []) as Row[];
  const latest = rows[0];
  const activeOf = (r: Row | undefined): number | null => {
    if (!r) return null;
    if (r.active_kcal != null) return Number(r.active_kcal);
    const strain = Number(r.strain ?? 0);
    return strain > 0 ? -900 * Math.log(1 - Math.min(strain, 20.9) / 21) : null;
  };
  const activeToday = latest && latest.day === today ? activeOf(latest) : null;
  // Usual = the 28 days before today with a value (same window as the app); none with under 3.
  const windowStart = new Date(Date.parse(`${today}T00:00:00Z`) - 28 * 86400000).toISOString().slice(0, 10);
  const past = rows
    .filter((r) => String(r.day) >= windowStart && String(r.day) < today)
    .map(activeOf)
    .filter((v): v is number => v != null && v > 0);
  const usual = past.length >= 3 ? past.reduce((a, v) => a + v, 0) / past.length : null;
  const rawExtra = activeToday != null && usual != null ? Math.round(((activeToday - usual) * 0.5) / 10) * 10 : 0;
  const bonus = rawExtra >= 50 ? Math.min(600, rawExtra) : 0;
  const targetKcal = profile?.target_kcal ? Number(profile.target_kcal) + bonus : null;

  return {
    now: `${today} ${localTime(tz)} (${tz})`,
    profile: profile
      ? {
          first_name: profile.display_name,
          goals_in_their_words: profile.goal_text ?? null,
          goals: Array.isArray(profile.goals) && profile.goals.length ? profile.goals : 'not set',
          goal: profile.goal,
          goal_pace: profile.goal_pace,
          target_weight_kg: profile.target_weight_kg,
          sex: profile.sex,
          age: profile.birth_year ? new Date().getFullYear() - Number(profile.birth_year) : null,
          height_cm: profile.height_cm,
          weight_kg: profile.weight_kg,
          training: {
            types: profile.training_types,
            days_per_week: profile.training_days,
            experience: profile.experience,
            event: profile.event_name
              ? {
                  name: profile.event_name,
                  date: profile.event_date,
                  days_to_go: profile.event_date
                    ? Math.round((Date.parse(String(profile.event_date)) - Date.parse(today)) / 86400000)
                    : null,
                }
              : null,
          },
          food: {
            diet_type: profile.diet_type,
            allergies: profile.allergies,
            dislikes: profile.food_dislikes,
            cuisines: profile.cuisines,
            meals_per_day: profile.meals_per_day,
            fasting: profile.fasting,
            alcohol: profile.alcohol,
            caffeine: profile.caffeine,
          },
          daily_life: {
            activity: profile.activity_level,
            wakes: profile.wake_time,
            sleeps: profile.sleep_time,
            meal_times: profile.meal_times,
          },
          // Worked out by the app from the last 21 days of logged meals (plain maths, not guesses):
          // meals a day, usual meal times, meals logged on 2+ days, protein average and lowest meal.
          learned_from_logs: profile.habits ?? 'not enough logged days yet (needs 3)',
          coach_style: profile.coach_style ?? 'balanced',
        }
      : 'not set up yet',
    targets_today: targetKcal
      ? {
          kcal: targetKcal,
          extra_fuel_kcal: bonus,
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
        foods: ((m.food_items as Row[]) ?? []).map(
          (f) => `${f.name} (${f.portion ?? '?'}, ${f.kcal} kcal, P${f.protein_g})`,
        ),
      })),
    },
    remaining_today: targetKcal
      ? {
          kcal: Math.round(targetKcal - eaten.kcal),
          protein_g: Math.round(Number(profile?.target_protein_g ?? 0) - eaten.protein_g),
        }
      : null,
    health_recent_days: (health.data ?? []).length
      ? (health.data ?? []).slice(0, 7)
      : 'no health data yet (Apple Health not connected or still syncing)',
    health_notes:
      "Days with source 'apple' come from Apple Health: recovery_pct is Stoke's readiness estimate (last night's HRV and resting heart rate against the person's own 30-day normal, plus sleep; empty for the first 7 days), strain is a load estimate on WHOOP's 0-21 scale from active calories, and hrv_ms is SDNN, which reads lower than WHOOP's RMSSD. Days with source 'whoop' are WHOOP's own scores. In the app, readiness is shown as words: Ready (70+), Steady (45-69), Ease off (under 45); training is shown as active calories, not strain. targets_today.extra_fuel_kcal is food added for activity above the person's own 28-day usual (half the excess, 50-600 kcal); ordinary training days get none, so don't promise extra food for a normal session.",
    workouts_recent: [...(appleWorkouts.data ?? []), ...(workouts.data ?? [])],
    gym_sessions_recent: sessions.data ?? [],
  };
}

/** Same interim Fuel Score as the app: protein and calorie progress, minus points for going well over. */
export function fuelScore(
  eatenKcal: number,
  eatenProtein: number,
  targetKcal: number | null,
  targetProtein: number | null,
): number | null {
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
