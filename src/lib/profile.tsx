// The signed-in person's goal, body numbers and daily targets, shared across screens.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import type { Habits } from '@/lib/habits';
import type { UserGoal } from '@/lib/goal-math';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { baseTargets, type Activity, type Body, type Goal, type Pace, type Sex, type Targets } from '@/lib/targets';

export type Profile = {
  goal: Goal | null;
  sex: Sex | null;
  birth_year: number | null;
  height_cm: number | null;
  weight_kg: number | null;
  diet_type: string | null;
  allergies: string[];
  timezone: string;
  target_kcal: number | null;
  target_protein_g: number | null;
  target_carbs_g: number | null;
  target_fat_g: number | null;
  targets_manual: boolean;
  hide_numbers: boolean;
  /** The morning plan notification (on unless turned off in Profile). */
  brief_push?: boolean;
  /** When the app was last opened (updated at most every 6 hours). */
  last_seen_at?: string | null;
  onboarded_at: string | null;
  display_name: string | null;
  // Goal details
  goal_pace: Pace | null;
  target_weight_kg: number | null;
  target_date: string | null;
  // Training
  training_types: string[];
  training_days: number | null;
  experience: 'new' | 'some' | 'experienced' | null;
  event_name: string | null;
  event_date: string | null;
  // Food habits
  food_dislikes: string | null;
  cuisines: string[];
  meals_per_day: number | null;
  fasting: string | null;
  alcohol: 'never' | 'rarely' | 'weekly' | 'often' | null;
  caffeine: 'none' | 'one' | 'two_three' | 'four_plus' | null;
  // Daily life and coaching
  activity_level: Activity | null;
  wake_time: string | null;
  sleep_time: string | null;
  coach_style: 'gentle' | 'balanced' | 'tough' | null;
  meal_times: string[];
  /** Small app state that follows the person between phones, e.g. which coach question was asked today. */
  ui_state?: Record<string, string>;
  /** Learned from logged meals (lib/habits.ts), refreshed once a day. */
  habits: Habits | null;
  habits_updated_at: string | null;
  /** What they said their goal is, in their own words. */
  goal_text: string | null;
  /** The AI's structured goal cards (see goal-math.ts). */
  goals: UserGoal[];
  // Where health data comes from
  health_source: 'apple' | 'whoop' | 'none';
  health_connected_at: string | null;
};

type ProfileState = {
  profile: Profile | null;
  loading: boolean;
  /** Base targets for a normal day, or null until the goal is set. */
  targets: (Targets & { fromWhoop: boolean }) | null;
  body: Body | null;
  save: (body: Body, extra?: Partial<Profile>) => Promise<void>;
  /** Saves some profile answers without touching targets (coach questions, Apple Health). */
  update: (patch: Partial<Profile>) => Promise<void>;
  /** Targets set by hand: kept until reset; automatic recalculation skips them. */
  saveManualTargets: (t: Targets) => Promise<void>;
  resetTargets: () => Promise<void>;
  /** Guardrail: hide calorie numbers on Today and the share card. */
  setHideNumbers: (hide: boolean) => Promise<void>;
  reload: () => Promise<void>;
};

const ProfileContext = createContext<ProfileState | null>(null);

export function toBody(p: Profile | null): Body | null {
  if (!p?.goal || !p.sex || !p.birth_year || !p.height_cm || !p.weight_kg) return null;
  return {
    goal: p.goal,
    sex: p.sex,
    birthYear: p.birth_year,
    heightCm: Number(p.height_cm),
    weightKg: Number(p.weight_kg),
    pace: p.goal_pace ?? undefined,
    activity: p.activity_level ?? undefined,
    trainingDays: p.training_days ?? undefined,
  };
}

/** Calories burned on recent complete days (Apple Health or WHOOP), to personalise targets. */
async function recentBurn(): Promise<number[]> {
  const { data } = await supabase
    .from('daily_health')
    .select('kcal_burned, is_partial_day')
    .eq('is_partial_day', false)
    .order('day', { ascending: false })
    .limit(7);
  return (data ?? []).map((d) => Number(d.kcal_burned)).filter((k) => k > 0);
}

async function fetchProfile(): Promise<Profile | null> {
  const { data } = await supabase.from('profiles').select('*').maybeSingle();
  return (data as Profile | null) ?? null;
}

const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/**
 * On app open: keep the time zone in step with the phone (the back office works out
 * "today" from it), and refresh automatic targets as Apple Health learns how much you burn.
 * Returns the updated profile, or null if nothing changed.
 */
async function keepFresh(p: Profile | null, uid: string): Promise<Profile | null> {
  if (!p) return null;
  const patch: Partial<Profile> = {};
  const tz = deviceTimeZone();
  if (p.timezone !== tz) patch.timezone = tz;
  // Seen lately (at most every 6 hours): the morning briefs stop after 3 days away.
  if (!p.last_seen_at || Date.now() - Date.parse(p.last_seen_at) > 6 * 3_600_000) {
    patch.last_seen_at = new Date().toISOString();
  }
  const body = toBody(p);
  if (body && !p.targets_manual) {
    const t = baseTargets(body, await recentBurn());
    if (Math.abs(t.kcal - (p.target_kcal ?? 0)) >= 30 || t.protein !== p.target_protein_g || t.fat !== p.target_fat_g) {
      Object.assign(patch, {
        target_kcal: t.kcal,
        target_protein_g: t.protein,
        target_carbs_g: t.carbs,
        target_fat_g: t.fat,
      });
    }
  }
  if (!Object.keys(patch).length) return null;
  const { error } = await supabase.from('profiles').update(patch).eq('id', uid);
  return error ? null : { ...p, ...patch };
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setProfile(await fetchProfile());
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!session) return;
    let active = true;
    fetchProfile().then(async (p) => {
      if (!active) return;
      setProfile(p);
      setLoading(false);
      const fresh = await keepFresh(p, session.user.id);
      if (active && fresh) setProfile(fresh);
    });
    return () => {
      active = false;
    };
  }, [session]);

  const save = useCallback(
    async (body: Body, extra: Partial<Profile> = {}) => {
      const t = baseTargets(body, await recentBurn());
      const uid = session?.user.id;
      if (!uid) throw new Error('Not signed in');
      const { error } = await supabase
        .from('profiles')
        .update({
          goal: body.goal,
          sex: body.sex,
          birth_year: body.birthYear,
          height_cm: body.heightCm,
          weight_kg: body.weightKg,
          goal_pace: body.pace ?? null,
          activity_level: body.activity ?? null,
          training_days: body.trainingDays ?? null,
          timezone: deviceTimeZone(),
          targets_manual: false,
          target_kcal: t.kcal,
          target_protein_g: t.protein,
          target_carbs_g: t.carbs,
          target_fat_g: t.fat,
          onboarded_at: profile?.onboarded_at ?? new Date().toISOString(),
          ...extra,
        })
        .eq('id', uid);
      if (error) throw new Error(error.message);
      await reload();
    },
    [session, profile?.onboarded_at, reload],
  );

  const update = useCallback(
    async (patch: Partial<Profile>) => {
      const uid = session?.user.id;
      if (!uid) throw new Error('Not signed in');
      setProfile((p) => (p ? { ...p, ...patch } : p));
      const { error } = await supabase.from('profiles').update(patch).eq('id', uid);
      if (error) {
        await reload();
        throw new Error(error.message);
      }
    },
    [session, reload],
  );

  const saveManualTargets = useCallback(
    async (t: Targets) => {
      const uid = session?.user.id;
      if (!uid) throw new Error('Not signed in');
      const { error } = await supabase
        .from('profiles')
        .update({
          target_kcal: Math.max(1200, Math.round(t.kcal)),
          target_protein_g: Math.round(t.protein),
          target_carbs_g: Math.round(t.carbs),
          target_fat_g: Math.round(t.fat),
          targets_manual: true,
        })
        .eq('id', uid);
      if (error) throw new Error(error.message);
      await reload();
    },
    [session, reload],
  );

  const resetTargets = useCallback(async () => {
    const b = toBody(profile);
    const uid = session?.user.id;
    if (!b || !uid) return;
    const t = baseTargets(b, await recentBurn());
    const { error } = await supabase
      .from('profiles')
      .update({
        target_kcal: t.kcal,
        target_protein_g: t.protein,
        target_carbs_g: t.carbs,
        target_fat_g: t.fat,
        targets_manual: false,
      })
      .eq('id', uid);
    if (error) throw new Error(error.message);
    await reload();
  }, [profile, session, reload]);

  const setHideNumbers = useCallback(
    async (hide: boolean) => {
      const uid = session?.user.id;
      if (!uid) return;
      setProfile((p) => (p ? { ...p, hide_numbers: hide } : p));
      await supabase.from('profiles').update({ hide_numbers: hide }).eq('id', uid);
    },
    [session],
  );

  const body = toBody(profile);
  const targets =
    profile?.target_kcal && body
      ? {
          kcal: profile.target_kcal,
          protein: profile.target_protein_g ?? 0,
          carbs: profile.target_carbs_g ?? 0,
          fat: profile.target_fat_g ?? 0,
          fromWhoop: false,
        }
      : null;

  return (
    <ProfileContext.Provider
      value={{
        profile,
        loading,
        targets,
        body,
        save,
        update,
        saveManualTargets,
        resetTargets,
        setHideNumbers,
        reload,
      }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile(): ProfileState {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used inside ProfileProvider');
  return ctx;
}
