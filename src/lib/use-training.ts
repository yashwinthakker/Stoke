// Loads training data once per screen focus and works out the Muscle Load Index.
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';

import { DEMO, demoSessions } from '@/lib/demo';
import { useProfile } from '@/lib/profile';
import { exerciseCatalogue, muscleLoadIndex, recentSessions, type Exercise, type Session } from '@/lib/training';
import { localToday, useWhoop } from '@/lib/whoop';

export function useTraining() {
  const { body } = useProfile();
  const { latest } = useWhoop();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([exerciseCatalogue(), recentSessions(56)])
        .then(([cat, sess]) => {
          if (!active) return;
          setExercises(cat);
          setSessions(DEMO && sess.length === 0 ? demoSessions() : sess);
          setLoaded(true);
        })
        .catch((err) => active && setError(err instanceof Error ? err.message : String(err)));
      return () => {
        active = false;
      };
      // tick: pull to refresh loads again.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tick]),
  );
  /** Pull down to refresh: loads sessions and exercises again. */
  const reload = useCallback(() => setTick((t) => t + 1), []);

  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const recovery = latest && latest.day === localToday() ? latest.recovery_pct : null;
  const weight = body?.weightKg ?? null;
  const load = useMemo(() => muscleLoadIndex(sessions, byId, weight, recovery), [sessions, byId, weight, recovery]);

  return { exercises, byId, sessions, load, loaded, error, weight, recovery, reload };
}
