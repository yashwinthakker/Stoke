// Goals in your own words: asks the back office to turn what you said into goal cards.
import { cleanGoals, type UserGoal } from '@/lib/goal-math';
import { supabase } from '@/lib/supabase';
import { localToday } from '@/lib/whoop';

/** A goal reading that failed; `refused` when the words weren't about health or training. */
export class GoalReadError extends Error {
  refused: boolean;
  constructor(message: string, refused: boolean) {
    super(message);
    this.refused = refused;
  }
}

export async function parseGoals(text: string): Promise<{ goals: UserGoal[]; note: string }> {
  const today = localToday();
  const { data, error } = await supabase.functions.invoke('goal-parse', { body: { text, today } });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const body = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
    const refused = ctx?.status === 400;
    throw new GoalReadError(
      body?.error ?? "Couldn't read that, so it's one card for now. Tap it to change it.",
      refused,
    );
  }
  return {
    goals: cleanGoals(data?.goals, today).map((g) => ({ ...g, source: 'ai' as const })),
    note: typeof data?.note === 'string' ? data.note : '',
  };
}
