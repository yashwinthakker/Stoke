// Log anything in one message, from the Coach chat (and, through the back office, Siri):
// "3 eggs and toast, then chest: bench 3 by 8 at 60". The back office (log-anything) splits
// it, reads each part and saves it under one log id, so a retry never saves twice and Undo
// removes exactly that message's food and workout.
import { supabase } from '@/lib/supabase';

export type Logged = {
  kind: 'logged';
  reply: string;
  log_id: string;
  meal_ids: string[];
  session_id: string | null;
  added: string[];
  missed: string[];
  /** A question asked in the same message ("…, enough protein?"), for the coach to answer. */
  question?: string | null;
};

export type LogResult =
  /** Not a log (a question or chat): the coach answers it instead. */
  | { kind: 'chat' }
  /** Too vague to log: ask this, then send the answer with the earlier words. */
  | { kind: 'ask'; question: string }
  /** The same words were logged minutes ago: ask before logging again. */
  | { kind: 'repeat'; question: string }
  | Logged;

async function failure(error: unknown, fallback: string): Promise<Error> {
  const ctx = (error as { context?: Response }).context;
  const body = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
  return new Error(body?.error ?? fallback);
}

/** A fresh id for one message's log (kept for its retries). */
export function newLogId(): string {
  return 'l_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
}

/** `text` is everything said so far (earlier words plus an answer); `said` is just this message. */
export async function logAnything(text: string, said: string, logId: string, force = false): Promise<LogResult> {
  const { data, error } = await supabase.functions.invoke('log-anything', {
    body: { text, said, log_id: logId, force, source: 'chat' },
  });
  if (error) throw await failure(error, "Couldn't log that just now. Nothing was saved.");
  return data as LogResult;
}

export async function undoLog(logId: string): Promise<void> {
  const { error } = await supabase.functions.invoke('log-anything', { body: { undo: logId } });
  if (error) throw await failure(error, "Couldn't undo that. Try again.");
}

/** A new key that lets Siri log for this person without opening the app. */
export async function makeSiriKey(): Promise<string> {
  const { data, error } = await supabase.functions.invoke('log-anything', { body: { siri_key: true } });
  if (error || !data?.key) throw await failure(error, "Couldn't turn on Siri.");
  return data.key as string;
}

/** Their answer to a question, added to what they said first, so the reader sees the whole story. */
export function joinAnswer(before: string | null, answer: string): string {
  const a = answer.trim();
  const b = before?.trim();
  return b ? `${b}\n${a}` : a;
}
