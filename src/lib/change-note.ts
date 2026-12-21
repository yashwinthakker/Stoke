// After someone changes their goals or targets, the coach posts what changed (old → new) with a
// short analysis in the chat (supabase/functions/change-note). Never blocks the save.
import { supabase } from '@/lib/supabase';

export type TargetsBefore = { kcal: number; protein: number; carbs: number; fat: number };
export type GoalsBefore = { titles: string[]; goal: string | null; pace: string | null; kcal?: number | null };

export function postChange(what: 'targets', before: TargetsBefore): void;
export function postChange(what: 'goals', before: GoalsBefore): void;
export function postChange(what: 'targets' | 'goals', before: TargetsBefore | GoalsBefore): void {
  supabase.functions.invoke('change-note', { body: { what, before } }).catch(() => {});
}
