// Morning plan and day review: written once a day by the back office and reused.
import { supabase } from '@/lib/supabase';

export type MorningPlan = {
  kind: 'morning_plan';
  day: string;
  recovery_pct: number | null;
  sleep_minutes: number | null;
  target_kcal: number | null;
  target_protein_g: number | null;
  target_carbs_g: number | null;
  headline: string;
  fuel: string;
  training: string;
};

export type DayReview = {
  kind: 'day_review';
  day: string;
  eaten_kcal: number;
  target_kcal: number | null;
  eaten_protein_g: number;
  target_protein_g: number | null;
  strain: number | null;
  streak_days: number;
  fuel_score: number | null;
  nutrition_good: string;
  nutrition_fix: string;
  training_good: string;
  training_watch: string;
  tomorrow_focus: string;
};

export async function getBrief<K extends 'morning_plan' | 'day_review'>(
  kind: K,
  refresh = false,
): Promise<K extends 'morning_plan' ? MorningPlan : DayReview> {
  const { data, error } = await supabase.functions.invoke('daily-brief', { body: { kind, refresh } });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const body = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
    throw new Error(body?.error ?? 'The coach is unavailable right now.');
  }
  return data.brief;
}
