// The coach's card on Today. In order of priority:
//   1. "Your coach noticed": habits learned from 3+ days of logs (meals a day and their
//      times), shown for a one-tap yes instead of asking.
//   2. "Quick question from your coach": profile questions setup leaves out, one a day.
//      Meals a day isn't asked in the first week, because logging answers it.
//   3. A noticed pattern (protein gap and the lowest-protein meal), at most once a week.
// Each answer goes straight into the profile, where the coach reads it.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Card, Overline } from '@/components/ui';
import { MIN_DAYS } from '@/lib/habits';
import { useProfile, type Profile } from '@/lib/profile';
import { colors, words } from '@/theme/tokens';

type Option = { label: string; value: unknown };
type Question = {
  key: keyof Profile;
  ask: string;
  options: Option[];
  multi?: boolean;
};

const opts = (labels: string[]) => labels.map((l) => ({ label: l, value: l }));
const times = (labels: string[]) => labels.map((l) => ({ label: l, value: l }));

const QUESTIONS: Question[] = [
  {
    key: 'meals_per_day',
    ask: 'How many meals a day?',
    options: [2, 3, 4, 5, 6].map((n) => ({
      label: n === 6 ? '6+' : String(n),
      value: n,
    })),
  },
  {
    key: 'cuisines',
    ask: 'Which foods do you eat most?',
    multi: true,
    options: opts([
      'North Indian',
      'South Indian',
      'Mediterranean',
      'Spanish',
      'Italian',
      'Middle Eastern',
      'Mexican',
      'Chinese',
      'Japanese',
      'Thai',
      'American',
      'British',
    ]),
  },
  {
    key: 'coach_style',
    ask: 'How should your coach talk to you?',
    options: [
      { label: 'Gentle', value: 'gentle' },
      { label: 'Balanced', value: 'balanced' },
      { label: 'Tough', value: 'tough' },
    ],
  },
  {
    key: 'wake_time',
    ask: 'When do you wake up?',
    options: times(['05:00', '05:30', '06:00', '06:30', '07:00', '07:30', '08:00', '09:00']),
  },
  {
    key: 'sleep_time',
    ask: 'When do you go to bed?',
    options: times(['21:30', '22:00', '22:30', '23:00', '23:30', '00:00', '00:30', '01:00']),
  },
  {
    key: 'alcohol',
    ask: 'How often do you drink alcohol?',
    options: [
      { label: 'Never', value: 'never' },
      { label: 'Rarely', value: 'rarely' },
      { label: 'Most weeks', value: 'weekly' },
      { label: 'Several a week', value: 'often' },
    ],
  },
  {
    key: 'caffeine',
    ask: 'Coffees, teas or energy drinks a day?',
    options: [
      { label: 'None', value: 'none' },
      { label: '1', value: 'one' },
      { label: '2 to 3', value: 'two_three' },
      { label: '4 or more', value: 'four_plus' },
    ],
  },
  {
    key: 'fasting',
    ask: 'Do you fast?',
    options: opts(['No', 'Intermittent', 'Religious fasts', 'Sometimes']),
  },
];

const answered = (p: Profile, q: Question) => {
  const v = p[q.key];
  return Array.isArray(v) ? v.length > 0 : v != null;
};

// Kept on the profile (ui_state), so a new phone or a reinstall doesn't ask again.
const ASKED = 'coach_question_day';
const NOTICED = 'protein_notice_at';
const todayKey = () => new Date().toLocaleDateString('en-CA');
const daysSince = (iso: string | null) => (iso ? (Date.now() - Date.parse(iso)) / 86_400_000 : 99);

const PROTEIN_IDEAS: Record<string, string> = {
  Vegan: 'tofu, soy milk or lentils',
  Vegetarian: 'Greek yogurt, paneer or lentils',
  Eggetarian: 'eggs, Greek yogurt or paneer',
  Pescatarian: 'eggs, Greek yogurt or fish',
};

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/**
 * `started`: the person has logged a meal, or it's past their first day. Before that, no questions.
 * `compact`: Today shows one line that opens the question on its own screen; `onDone` closes that screen.
 */
export function CoachQuestion({
  started,
  compact,
  onDone,
}: {
  started: boolean;
  compact?: boolean;
  onDone?: () => void;
}) {
  const { profile, targets, update } = useProfile();
  const ui = profile?.ui_state ?? {};
  const read = (k: string) => ui[k] ?? null;
  const write = (k: string, v: string) => update({ ui_state: { ...ui, [k]: v } }).catch(() => {});
  const [answeredToday, setAnsweredToday] = useState(() => read(ASKED) === todayKey());
  const [noticedSeen, setNoticedSeen] = useState(() => daysSince(read(NOTICED)) < 7);
  const [notQuite, setNotQuite] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [picked, setPicked] = useState<unknown[]>([]);
  const [saving, setSaving] = useState(false);
  const [thanks, setThanks] = useState(false);

  if (!profile || hidden || !started) return null;
  const h = profile.habits;
  const learned = !!h && h.days_logged >= MIN_DAYS && !!h.meals_per_day;
  // Meals a day is learned from logging, so it's only asked if a week passes without 3 logged days.
  const waitForLogs = !learned && daysSince(profile.onboarded_at) < 7;
  const question = QUESTIONS.find((q) => !answered(profile, q) && !(q.key === 'meals_per_day' && waitForLogs));
  const canConfirm = learned && profile.meals_per_day == null && !notQuite;
  const p = h?.protein;
  const target = targets?.protein ?? p?.target_g ?? null;
  const proteinGap = !!p && !!target && h!.days_logged >= MIN_DAYS && p.avg_g < target * 0.85;

  if (compact) {
    // Read fresh each time: the question screen may have just answered it.
    const askedToday = read(ASKED) === todayKey();
    const noticedRecently = daysSince(read(NOTICED)) < 7;
    const kind = canConfirm
      ? 'Your coach noticed something'
      : question && !askedToday
        ? '1 quick question'
        : proteinGap && !noticedRecently
          ? 'Your coach noticed something'
          : null;
    if (!kind) return null;
    return (
      <Pressable
        onPress={() => router.push('/question')}
        style={({ pressed }) => [styles.compact, pressed && { opacity: 0.75 }]}
        accessibilityRole="button"
        accessibilityLabel={`Coach: ${kind}`}>
        <View style={styles.dot} />
        <Text style={[words(600), { fontSize: 15, color: colors.text }]}>Coach</Text>
        <Text style={[words(400), { flex: 1, fontSize: 15, color: colors.muted }]} numberOfLines={1}>
          {kind}
        </Text>
        <Icon name="chevron" size={16} color={colors.muted} strokeWidth={2.4} />
      </Pressable>
    );
  }

  if (thanks) {
    return (
      <Card style={{ gap: 6 }}>
        <Text style={[words(500), styles.why]}>Saved. Your coach will use it.</Text>
      </Card>
    );
  }

  async function confirmHabits() {
    setSaving(true);
    try {
      await update({
        meals_per_day: h!.meals_per_day,
        meal_times: h!.meal_times,
      });
      setThanks(true);
      setTimeout(() => (onDone ? onDone() : setThanks(false)), 1200);
    } catch {}
    setSaving(false);
  }

  if (canConfirm) {
    return (
      <Card style={{ gap: 12 }}>
        <View style={{ gap: 4 }}>
          <Overline>Coach noticed</Overline>
          <Text style={[words(600), styles.ask]}>
            You usually eat {h!.meals_per_day} {h!.meals_per_day === 1 ? 'time' : 'times'} a day, around{' '}
            {list(h!.meal_times)}. Right?
          </Text>
        </View>
        <View style={styles.actions}>
          <Pressable onPress={() => setNotQuite(true)} accessibilityRole="button" style={styles.later}>
            <Text style={[words(500), { fontSize: 14, color: colors.muted }]}>Not quite</Text>
          </Pressable>
          <Pressable
            onPress={confirmHabits}
            disabled={saving}
            style={[styles.save, saving && { opacity: 0.5 }]}
            accessibilityRole="button">
            <Text style={[words(700), { fontSize: 14, color: colors.ink }]}>Yes</Text>
          </Pressable>
        </View>
      </Card>
    );
  }

  if (!question || answeredToday) {
    if (!proteinGap || noticedSeen) return null;
    const ideas = PROTEIN_IDEAS[profile.diet_type ?? ''] ?? 'eggs, Greek yogurt or chicken';
    return (
      <Card style={{ gap: 10 }}>
        <Overline>Coach noticed</Overline>
        <Text style={[words(600), styles.ask]}>
          Protein: {p!.avg_g} g a day lately. Target {target} g.
        </Text>
        {p!.lowest_slot && p!.lowest_slot_avg_g != null ? (
          <Text style={[words(400), styles.why]}>
            {p!.lowest_slot} is lowest (~{p!.lowest_slot_avg_g} g). Add {ideas} there.
          </Text>
        ) : null}
        <Pressable
          onPress={() => {
            write(NOTICED, new Date().toISOString());
            setNoticedSeen(true);
            onDone?.();
          }}
          accessibilityRole="button"
          style={[styles.save, { alignSelf: 'flex-end' }]}>
          <Text style={[words(700), { fontSize: 14, color: colors.ink }]}>Got it</Text>
        </Pressable>
      </Card>
    );
  }

  async function answer(value: unknown) {
    setSaving(true);
    try {
      await update({ [question!.key]: value, ui_state: { ...ui, [ASKED]: todayKey() } } as Partial<Profile>);
      setAnsweredToday(true);
      setThanks(true);
      setTimeout(() => (onDone ? onDone() : setHidden(true)), 1200);
    } catch {
      // Leave the card up so they can try again.
    }
    setSaving(false);
  }

  const pills = (
    <View style={styles.pills}>
      {question.options.map((o) => {
        const on = picked.includes(o.value);
        return (
          <Pressable
            key={o.label}
            disabled={saving}
            onPress={() =>
              question.multi
                ? setPicked(on ? picked.filter((x) => x !== o.value) : [...picked, o.value])
                : answer(o.value)
            }
            style={[styles.pill, on && styles.pillOn]}
            accessibilityRole={question.multi ? 'checkbox' : 'button'}
            accessibilityState={question.multi ? { checked: on } : undefined}>
            <Text style={[words(600), { fontSize: 15, color: on ? colors.ink : colors.text }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  // On its own screen: the question is the title, the screen's X is "later", and Save is full width.
  if (onDone) {
    const off = !picked.length || saving;
    return (
      <View style={{ gap: 24 }}>
        <Text style={[words(700), styles.title]} accessibilityRole="header">
          {question.ask}
        </Text>
        {pills}
        {question.multi ? (
          <Pressable
            onPress={() => answer(picked)}
            disabled={off}
            style={[styles.saveWide, off && { backgroundColor: colors.raised }]}
            accessibilityRole="button"
            accessibilityState={{ disabled: off }}>
            <Text style={[words(700), { fontSize: 17, color: off ? colors.muted : colors.ink }]}>Save</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <Card style={{ gap: 12 }}>
      <View style={{ gap: 4 }}>
        <Overline>Coach</Overline>
        <Text style={[words(600), styles.ask]}>{question.ask}</Text>
      </View>
      {pills}
      <View style={styles.actions}>
        <Pressable onPress={() => setHidden(true)} accessibilityRole="button" style={styles.later}>
          <Text style={[words(500), { fontSize: 14, color: colors.muted }]}>Later</Text>
        </Pressable>
        {question.multi ? (
          <Pressable
            onPress={() => answer(picked)}
            disabled={!picked.length || saving}
            style={[styles.save, (!picked.length || saving) && { opacity: 0.5 }]}
            accessibilityRole="button">
            <Text style={[words(700), { fontSize: 14, color: colors.ink }]}>Save</Text>
          </Pressable>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  ask: { fontSize: 17, lineHeight: 23, color: colors.text },
  title: { fontSize: 28, lineHeight: 34, letterSpacing: -0.5, color: colors.text },
  saveWide: {
    height: 54,
    borderRadius: 14,
    backgroundColor: colors.fuel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  why: { fontSize: 13, lineHeight: 18, color: colors.muted },
  // A section box on Today, like the others.
  compact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: colors.box,
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.fuel },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    paddingHorizontal: 14,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.line,
  },
  pillOn: { backgroundColor: colors.fuel, borderColor: colors.fuel },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  later: { minHeight: 44, justifyContent: 'center' },
  save: {
    paddingHorizontal: 20,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.fuel,
    justifyContent: 'center',
  },
});
