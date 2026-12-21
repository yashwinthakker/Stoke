// The coach's briefs: yesterday's summary and today's plan (written each morning by the back
// office, see supabase/functions/_shared/briefs.ts) and the evening review. Reused once written.
import { supabase } from '@/lib/supabase';

export type MorningPlan = {
  kind: 'morning_plan';
  day: string;
  recovery_pct: number | null;
  sleep_minutes: number | null;
  target_kcal: number | null;
  target_protein_g: number | null;
  target_carbs_g: number | null;
  target_fat_g?: number | null;
  event_name?: string | null;
  event_days?: number | null;
  headline: string;
  fuel: string;
  training: string;
};

export type DaySummary = {
  kind: 'day_summary';
  day: string;
  eaten_kcal: number;
  eaten_protein_g: number;
  target_kcal: number | null;
  target_protein_g: number | null;
  burned_kcal: number | null;
  balance_kcal: number | null;
  balance_word: 'deficit' | 'surplus' | 'even' | null;
  trained: string[];
  sleep_minutes: number | null;
  logged: boolean;
  went_well: string;
  fix_today: string;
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

let inFlight: Promise<{ summary: DaySummary | null; plan: MorningPlan }> | null = null;

/**
 * Yesterday's summary and today's plan, writing them if the morning schedule hasn't yet. Today and
 * Coach share one request. `fresh`: Apple Health has just synced, so a 7:00 brief written before
 * last night's data arrived may be rewritten once.
 */
export function getMorning(fresh = false): Promise<{ summary: DaySummary | null; plan: MorningPlan }> {
  if (!inFlight) {
    inFlight = fetchMorning(fresh).finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

async function fetchMorning(fresh: boolean): Promise<{ summary: DaySummary | null; plan: MorningPlan }> {
  const { data, error } = await supabase.functions.invoke('daily-brief', { body: { kind: 'morning', fresh } });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const body = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
    throw new Error(body?.error ?? 'The coach is unavailable right now.');
  }
  return { summary: data.summary ?? null, plan: data.plan };
}
