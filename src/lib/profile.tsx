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
  onboarded_at: string | null;
};

type ProfileState = {
  profile: Profile | null;
  loading: boolean;
  /** Base targets for a normal day, or null until the goal is set. */
  targets: (Targets & { fromWhoop: boolean }) | null;
  body: Body | null;
  save: (body: Body, extra?: { diet_type?: string | null; allergies?: string[] }) => Promise<void>;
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
      'goal, sex, birth_year, height_cm, weight_kg, diet_type, allergies, timezone, target_kcal, target_protein_g, target_carbs_g, target_fat_g, onboarded_at',
    )
    .maybeSingle();
  return (data as Profile | null) ?? null;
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
    fetchProfile().then((p) => {
      if (!active) return;
      setProfile(p);
      setLoading(false);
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
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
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
    <ProfileContext.Provider value={{ profile, loading, targets, body, save, reload }}>{children}</ProfileContext.Provider>
  );
}

export function useProfile(): ProfileState {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used inside ProfileProvider');
  return ctx;
}
