// Ticks on today's session, saved one at a time (the set_tick database function) so two quick taps
// can't overwrite each other. Each tick waits in a small queue on the phone until it's saved, so a
// gym with no signal, or closing the app, doesn't lose it; the queue is retried on the next tick,
// when Coach opens, and before Done.
import { AsyncStorage } from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

type Tick = { message: string; key: string; on: boolean; set?: { reps: number; weight_kg: number | null } };
const STORE = 'stoke.tickQueue';
let queue: Tick[] | null = null;
let flushing: Promise<boolean> | null = null;

// The web preview keeps the queue in memory only (its SQLite store needs extra browser setup).
const stored = Platform.OS !== 'web';

async function load(): Promise<Tick[]> {
  if (queue) return queue;
  if (!stored) return (queue = []);
  try {
    queue = JSON.parse((await AsyncStorage.getItem(STORE)) ?? '[]') as Tick[];
  } catch {
    queue = [];
  }
  return queue;
}

async function persist() {
  if (!stored) return;
  try {
    await AsyncStorage.setItem(STORE, JSON.stringify(queue ?? []));
  } catch {
    // The web preview may have no storage; the in-memory queue still retries.
  }
}

/** Queues one tick (or untick, or a corrected set) and tries to save everything waiting. */
export async function saveTick(t: Tick): Promise<boolean> {
  const q = await load();
  // A later change to the same set replaces an earlier one still waiting.
  queue = [...q.filter((x) => !(x.message === t.message && x.key === t.key)), t];
  await persist();
  return flushTicks();
}

/** Saves what's waiting, in order; true when nothing is left. */
export function flushTicks(): Promise<boolean> {
  if (flushing) return flushing;
  flushing = (async () => {
    const q = await load();
    while (q.length) {
      const t = q[0];
      const { error } = await supabase.rpc('set_tick', {
        p_message: t.message,
        p_key: t.key,
        p_on: t.on,
        p_set: t.set ?? null,
      });
      if (error) break;
      q.shift();
      await persist();
    }
    return q.length === 0;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Ticks still waiting for a message, applied over what the server has (so the screen never loses them). */
export async function pendingTicks(message: string): Promise<Tick[]> {
  return (await load()).filter((t) => t.message === message);
}
