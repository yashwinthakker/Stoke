// Apple Health in the app: connect once, then sync whenever the app opens or comes
// back to the front (at most every 10 minutes). Screens read the saved days through
// useWhoop().latest, which now holds whichever source the person uses.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { healthAvailable, readHealthProfile, requestHealthAccess, syncAppleHealth, type HealthProfile } from '@/lib/apple-health';
import { healthKit } from '@/lib/healthkit';
import { useProfile } from '@/lib/profile';
import { useSession } from '@/lib/session';
import { bmr } from '@/lib/targets';
import { useWhoop } from '@/lib/whoop';

type HealthState = {
  /** Apple Health exists here (an iPhone build of Stoke, not Expo Go or the web). */
  available: boolean;
  connected: boolean;
  busy: 'connecting' | 'syncing' | null;
  lastSyncedAt: number | null;
  message: string | null;
  /** Asks Apple for access, then syncs. Returns what Apple Health knows about the person. */
  connect: () => Promise<HealthProfile | null>;
  sync: () => Promise<void>;
};

const HealthContext = createContext<HealthState | null>(null);
const AUTO_SYNC_EVERY_MS = 10 * 60 * 1000;

export function HealthProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const { profile, body, update } = useProfile();
  const { reload } = useWhoop();
  const available = healthAvailable();
  const connected = available && !!profile?.health_connected_at;
  const [busy, setBusy] = useState<HealthState['busy']>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const running = useRef(false);
  const restingKcal = body ? Math.round(bmr(body)) : null;
  const uid = session?.user.id;

  const sync = useCallback(async () => {
    if (!uid || running.current) return;
    running.current = true;
    setBusy((b) => b ?? 'syncing');
    setMessage(null);
    try {
      await syncAppleHealth(uid, restingKcal);
      setLastSyncedAt(Date.now());
      await reload();
    } catch (err) {
      setMessage(`Apple Health sync failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    running.current = false;
    setBusy(null);
  }, [uid, restingKcal, reload]);

  const connect = useCallback(async () => {
    if (!available) return null;
    setBusy('connecting');
    setMessage(null);
    try {
      await requestHealthAccess();
      const known = await readHealthProfile();
      await update({ health_source: 'apple', health_connected_at: new Date().toISOString() });
      setBusy(null);
      sync();
      return known;
    } catch (err) {
      setMessage(`Couldn't connect Apple Health: ${err instanceof Error ? err.message : String(err)}`);
      setBusy(null);
      return null;
    }
  }, [available, update, sync]);

  // New sleep, HRV or active energy wakes Stoke in the background (hourly at most), so last night's
  // data reaches the server before the 7:00 brief is written instead of waiting for the app to open.
  useEffect(() => {
    const hk = healthKit();
    if (!connected || !hk) return;
    const types = [
      'HKCategoryTypeIdentifierSleepAnalysis',
      'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
      'HKQuantityTypeIdentifierActiveEnergyBurned',
    ] as const;
    hk.configureBackgroundTypes([...types], 2 /* hourly */).catch(() => {});
    const subs = types.map((t) => {
      try {
        return hk.subscribeToChanges(t, () => sync());
      } catch {
        return null;
      }
    });
    return () => subs.forEach((sub) => sub?.remove?.());
  }, [connected, sync]);

  // Sync on open and whenever the app comes back to the front.
  useEffect(() => {
    if (!connected) return;
    const maybeSync = () => {
      if (Date.now() - (lastSyncedAt ?? 0) > AUTO_SYNC_EVERY_MS) sync();
    };
    maybeSync();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') maybeSync();
    });
    return () => sub.remove();
  }, [connected, lastSyncedAt, sync]);

  return (
    <HealthContext.Provider value={{ available, connected, busy, lastSyncedAt, message, connect, sync }}>
      {children}
    </HealthContext.Provider>
  );
}

export function useHealth(): HealthState {
  const ctx = useContext(HealthContext);
  if (!ctx) throw new Error('useHealth must be used inside HealthProvider');
  return ctx;
}
