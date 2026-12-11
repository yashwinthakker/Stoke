// The signed-in person's goal, body numbers and daily targets, shared across screens.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { baseTargets, type Body, type Goal, type Sex, type Targets } from '@/lib/targets';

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
  onboarded_at: string | null;
};

type ProfileState = {
  profile: Profile | null;
  loading: boolean;
  /** Base targets for a normal day, or null until the goal is set. */
  targets: (Targets & { fromWhoop: boolean }) | null;
  body: Body | null;
  save: (body: Body, extra?: { diet_type?: string | null; allergies?: string[] }) => Promise<void>;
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
  };
}

/** WHOOP calories burned on recent complete days, to personalise targets. */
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
  const { data } = await supabase
    .from('profiles')
    .select(
      'goal, sex, birth_year, height_cm, weight_kg, diet_type, allergies, timezone, target_kcal, target_protein_g, target_carbs_g, target_fat_g, targets_manual, hide_numbers, onboarded_at',
    )
    .maybeSingle();
  return (data as Profile | null) ?? null;
}

const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/**
 * On app open: keep the time zone in step with the phone (the back office works out
 * "today" from it), and refresh automatic targets as WHOOP learns how much you burn.
 * Returns the updated profile, or null if nothing changed.
 */
async function keepFresh(p: Profile | null, uid: string): Promise<Profile | null> {
  if (!p) return null;
  const patch: Partial<Profile> = {};
  const tz = deviceTimeZone();
  if (p.timezone !== tz) patch.timezone = tz;
  const body = toBody(p);
  if (body && !p.targets_manual) {
    const t = baseTargets(body, await recentBurn());
    if (Math.abs(t.kcal - (p.target_kcal ?? 0)) >= 30 || t.protein !== p.target_protein_g || t.fat !== p.target_fat_g) {
      Object.assign(patch, { target_kcal: t.kcal, target_protein_g: t.protein, target_carbs_g: t.carbs, target_fat_g: t.fat });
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
    async (body: Body, extra: { diet_type?: string | null; allergies?: string[] } = {}) => {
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
      .update({ target_kcal: t.kcal, target_protein_g: t.protein, target_carbs_g: t.carbs, target_fat_g: t.fat, targets_manual: false })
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
    <ProfileContext.Provider value={{ profile, loading, targets, body, save, saveManualTargets, resetTargets, setHideNumbers, reload }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile(): ProfileState {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used inside ProfileProvider');
  return ctx;
}
