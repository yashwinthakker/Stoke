// Re-learns habits from the last 21 days of meals when Today opens, and saves them to
// the profile at most once a day (or sooner when there's a new logged day), so the
// coach and the "noticed" card always have fresh numbers.
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { learnHabits } from '@/lib/habits';
import { recentMeals } from '@/lib/meals';
import { useProfile } from '@/lib/profile';

const todayKey = () => new Date().toLocaleDateString('en-CA');

export function useHabitRefresh() {
  const { profile, targets, update } = useProfile();
  const savedDay = profile?.habits_updated_at ? new Date(profile.habits_updated_at).toLocaleDateString('en-CA') : null;
  const savedDays = profile?.habits?.days_logged ?? -1;
  const protein = targets?.protein ?? null;
  const ready = !!profile;

  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      let active = true;
      recentMeals(21)
        .then((meals) => {
          if (!active) return;
          const habits = learnHabits(meals, protein);
          if (savedDay === todayKey() && habits.days_logged === savedDays) return;
          return update({ habits, habits_updated_at: new Date().toISOString() });
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [ready, protein, savedDay, savedDays, update]),
  );
}
