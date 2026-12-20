// WHOOP in the app: connection status, connect/disconnect, sync, and the latest day's numbers.
// The phone never sees WHOOP tokens; it asks the back office functions to do the work.
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useSession } from '@/lib/session';
import { useProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';

export type DailyHealth = {
  day: string;
  recovery_pct: number | null;
  hrv_ms: number | null;
  resting_hr: number | null;
  strain: number | null;
  kcal_burned: number | null;
  sleep_minutes: number | null;
  sleep_performance_pct: number | null;
  is_partial_day: boolean;
  /** 'apple': recovery_pct is Stoke's readiness and strain is load, worked out from Apple Health. */
  source: 'whoop' | 'apple';
  updated_at: string;
};

type Status = { connected: boolean; lastSyncedAt: string | null; lastError: string | null };

type WhoopState = {
  loading: boolean;
  status: Status | null;
  /** True once the back office has answered at least once (a failed check keeps the last answer). */
  checked: boolean;
  latest: DailyHealth | null;
  busy: 'connecting' | 'syncing' | 'disconnecting' | null;
  message: string | null;
  connect: () => Promise<void>;
  sync: () => Promise<void>;
  disconnect: () => Promise<void>;
  /** Re-reads the latest health day (after an Apple Health sync, for example). */
  reload: () => Promise<boolean>;
};

const WhoopContext = createContext<WhoopState | null>(null);

/** Today's date on this phone, as YYYY-MM-DD. */
export const localToday = () => new Date().toLocaleDateString('en-CA');

const AUTO_SYNC_EVERY_MS = 10 * 60 * 1000;

async function errorText(error: unknown): Promise<string> {
  // Function errors carry the server's JSON body in `context`.
  const ctx = (error as { context?: Response })?.context;
  if (ctx && typeof ctx.json === 'function') {
    const body = await ctx.json().catch(() => null);
    if (body?.error) return String(body.error);
  }
  return error instanceof Error ? error.message : String(error);
}

export function WhoopProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const { update } = useProfile();
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<Status | null>(null);
  const [checked, setChecked] = useState(false);
  const [latest, setLatest] = useState<DailyHealth | null>(null);
  const [busy, setBusy] = useState<WhoopState['busy']>(null);
  const [message, setMessage] = useState<string | null>(null);
  const lastAutoSync = useRef(0);

  const load = useCallback(async () => {
    const [st, health] = await Promise.all([
      supabase.rpc('whoop_status'),
      supabase.from('daily_health').select('*').order('day', { ascending: false }).limit(1),
    ]);
    if (!health.error) setLatest((health.data?.[0] as DailyHealth | undefined) ?? null);
    setLoading(false);
    // Offline or a back-office hiccup: keep what we knew, so nobody is locked out by a failed check.
    if (st.error) return false;
    const row = (
      st.data as { connected: boolean; last_synced_at: string | null; last_error: string | null }[] | null
    )?.[0];
    setStatus(row ? { connected: row.connected, lastSyncedAt: row.last_synced_at, lastError: row.last_error } : null);
    setChecked(true);
    return row?.connected ?? false;
  }, []);

  const sync = useCallback(async () => {
    setBusy('syncing');
    setMessage(null);
    const { error } = await supabase.functions.invoke('whoop-sync', { method: 'POST' });
    if (error) setMessage(`Sync failed: ${await errorText(error)}`);
    lastAutoSync.current = Date.now();
    await load();
    setBusy(null);
  }, [load]);

  const connect = useCallback(async () => {
    setBusy('connecting');
    setMessage(null);
    try {
      const returnUrl = Linking.createURL('whoop-return');
      const { data, error } = await supabase.functions.invoke('whoop-connect', { body: { returnUrl } });
      if (error) throw new Error(await errorText(error));
      const result = await WebBrowser.openAuthSessionAsync(data.url as string, returnUrl);
      if (result.type === 'success') {
        const outcome = new URL(result.url).searchParams.get('whoop');
        if (outcome === 'denied') setMessage('WHOOP access was not allowed.');
        else if (outcome !== 'connected') setMessage('Connecting WHOOP failed. Please try again.');
      }
    } catch (err) {
      setMessage(`Couldn't start WHOOP sign-in: ${err instanceof Error ? err.message : String(err)}`);
    }
    // Connected: Stoke now uses WHOOP's data (not Apple Health's) everywhere.
    if (await load()) await update({ health_source: 'whoop' }).catch(() => {});
    setBusy(null);
  }, [load, update]);

  const disconnect = useCallback(async () => {
    setBusy('disconnecting');
    setMessage(null);
    const { error } = await supabase.functions.invoke('whoop-connect', { method: 'DELETE' });
    if (error) setMessage(`Disconnect failed: ${await errorText(error)}`);
    await load();
    setBusy(null);
  }, [load]);

  // Load once signed in, and refresh from WHOOP when the app opens or comes back to the front.
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    const refresh = async () => {
      const connected = await load();
      if (!cancelled && connected && Date.now() - lastAutoSync.current > AUTO_SYNC_EVERY_MS) await sync();
    };
    refresh();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [session, load, sync]);

  return (
    <WhoopContext.Provider
      value={{ loading, status, checked, latest, busy, message, connect, sync, disconnect, reload: load }}>
      {children}
    </WhoopContext.Provider>
  );
}

export function useWhoop(): WhoopState {
  const ctx = useContext(WhoopContext);
  if (!ctx) throw new Error('useWhoop must be used inside WhoopProvider');
  return ctx;
}
