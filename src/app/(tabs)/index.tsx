import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Bar, Card, Num, Overline, Ring } from '@/components/ui';
import { dayLabel, fmt, sleepLabel } from '@/data/sample-day';
import { getBrief, type MorningPlan } from '@/lib/briefs';
import { clock, loggingStreak, mealsForDay, sumItems, type Meal } from '@/lib/meals';
import { useProfile } from '@/lib/profile';
import { fuelScore } from '@/lib/progress';
import { todaysTargets } from '@/lib/targets';
import { localToday, useWhoop } from '@/lib/whoop';
import { colors, numbers, radius, space, words } from '@/theme/tokens';

function recoveryColor(r: number) {
  if (r >= 67) return colors.recoveryHigh;
  if (r >= 34) return colors.recoveryMid;
  return colors.recoveryLow;
}

function Macro({ label, value, target, color }: { label: string; value: number; target: number; color: string }) {
  return (
    <View style={styles.macro}>
      <Text style={[words(400), styles.small]}>{label}</Text>
      <Num value={Math.round(value)} unit={` / ${target} g`} size={19} />
      <Bar value={value / target} color={color} />
    </View>
  );
}

function MealRow({ meal, last, hideKcal }: { meal: Meal; last: boolean; hideKcal?: boolean }) {
  const t = sumItems(meal.food_items);
  const pending = meal.status === 'estimating';
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/meal/[id]', params: { id: meal.id } })}
      style={({ pressed }) => [styles.meal, !last && styles.mealDivider, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
      accessibilityLabel={`${meal.title ?? 'Meal'}, ${Math.round(t.kcal)} kcal. Open to edit.`}>
      <Text style={[numbers, styles.mealTime]}>{clock(meal.eaten_at)}</Text>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[words(500), styles.mealName]} numberOfLines={1}>
          {meal.title ?? (pending ? 'Reading your meal…' : 'Meal')}
        </Text>
        {pending || meal.status === 'failed' ? (
          <Text style={[words(400), styles.small, meal.status === 'failed' && { color: colors.recoveryMid }]}>
            {pending ? 'Estimating…' : 'Needs your input · tap to add foods'}
          </Text>
        ) : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <MacroTag letter="P" grams={Math.round(t.protein)} color={colors.protein} />
            <MacroTag letter="C" grams={Math.round(t.carbs)} color={colors.carbs} />
            <MacroTag letter="F" grams={Math.round(t.fat)} color={colors.fat} />
          </View>
        )}
      </View>
      {!hideKcal ? <Text style={[numbers, { fontSize: 18, color: colors.text }]}>{pending ? '–' : fmt(t.kcal)}</Text> : null}
    </Pressable>
  );
}

function MacroTag({ letter, grams, color }: { letter: string; grams: number; color: string }) {
  return (
    <Text style={[words(400), styles.small]}>
      <Text style={{ color }}>{letter}</Text> <Text style={[numbers, { fontSize: 13, color: colors.text }]}>{grams}</Text>g
    </Text>
  );
}

function ConnectWhoopCard() {
  const { connect, busy, message } = useWhoop();
  return (
    <Pressable
      style={({ pressed }) => [styles.next, pressed && { opacity: 0.7 }]}
      onPress={connect}
      disabled={!!busy}
      accessibilityRole="button"
      accessibilityLabel="Connect WHOOP"
      accessibilityState={{ busy: busy === 'connecting' }}>
      <View style={styles.nextIcon}>
        {busy === 'connecting' ? (
          <ActivityIndicator color={colors.ink} />
        ) : (
          <Icon name="arrow" size={17} color={colors.ink} strokeWidth={2.4} />
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[words(600), { fontSize: 15, color: colors.text }]}>Connect WHOOP</Text>
        <Text style={[words(400), styles.small, message ? { color: colors.recoveryMid } : null]}>
          {message ?? 'Tap to bring in your recovery, strain and sleep'}
        </Text>
      </View>
    </Pressable>
  );
}

export default function TodayScreen() {
  const insets = useSafeAreaInsets();
  const { targets: base, loading: profileLoading, profile } = useProfile();
  const hideKcal = !!profile?.hide_numbers;
  const today = localToday();
  const [meals, setMeals] = useState<Meal[] | null>(null);
  const [streak, setStreak] = useState(0);
  const [plan, setPlan] = useState<MorningPlan | null>(null);
  const hour = new Date().getHours();
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const load = () =>
        mealsForDay(today)
          .then((m) => {
            if (!active) return;
            setMeals(m);
            // Re-check while a meal is still being read.
            if (m.some((x) => x.status === 'estimating')) setTimeout(() => active && load(), 3000);
          })
          .catch(() => active && setMeals([]));
      load();
      loggingStreak(today).then((n) => active && setStreak(n));
      // The morning plan is written once a day (from 4am) and reused after that.
      if (new Date().getHours() >= 4) {
        getBrief('morning_plan')
          .then((p) => active && setPlan(p.day === today ? p : null))
          .catch(() => {});
      }
      return () => {
        active = false;
      };
    }, [today]),
  );
  const { status, latest, loading } = useWhoop();
  const connected = !!status?.connected;
  const health = connected ? latest : null;
  const healthLabel = !health ? null : health.day === today ? 'WHOOP · today' : `WHOOP · ${dayLabel(health.day)}`;
  const eaten = sumItems((meals ?? []).filter((m) => m.status === 'ready').flatMap((m) => m.food_items));
  const todayStrain = health && health.day === today ? health.strain : null;
  const target = base ? todaysTargets(base, todayStrain) : null;
  const left = target ? Math.max(0, target.kcal - eaten.kcal) : 0;
  // Interim Fuel Score (shared with Progress and the back office; never below 0).
  const score = target ? fuelScore(eaten.kcal, eaten.protein, target.kcal, target.protein) : null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.ink }}
      contentContainerStyle={[styles.page, { paddingTop: insets.top + 12 }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={{ gap: 2 }}>
          <Overline>{dayLabel(today)}</Overline>
          <Text style={[words(600), styles.title]} accessibilityRole="header">
            Today
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Link href="/progress" asChild>
            <Pressable style={styles.streak} accessibilityLabel={`${streak}-day logging streak`}>
              <Icon name="flame" size={15} color={colors.streak} />
              <Text style={[numbers, { fontSize: 18, color: colors.streak }]}>{streak}</Text>
              <Text style={[words(400), { fontSize: 11, color: '#C9A68A' }]}>{streak === 1 ? 'day' : 'days'}</Text>
            </Pressable>
          </Link>
          <Link href="/profile" asChild>
            <Pressable style={styles.iconButton} accessibilityLabel="Profile and settings">
              <Icon name="profile" size={17} color={colors.text} />
            </Pressable>
          </Link>
        </View>
      </View>

      {!loading && !connected ? <ConnectWhoopCard /> : null}

      {plan ? (
        <Link href="/coach" asChild>
          <Pressable style={styles.planCard} accessibilityRole="button" accessibilityLabel={`Today's plan. ${plan.headline}`}>
            <Overline color={colors.fuel}>Today&apos;s plan</Overline>
            <Text style={[words(500), { fontSize: 14, lineHeight: 20, color: colors.text }]}>{plan.headline}</Text>
            <Text style={[words(400), { fontSize: 13, lineHeight: 19, color: colors.soft }]}>
              {plan.training}
            </Text>
          </Pressable>
        </Link>
      ) : null}

      {hour >= 17 && (meals?.length ?? 0) > 0 ? (
        <Link href="/review" asChild>
          <Pressable style={styles.next} accessibilityRole="button">
            <View style={styles.nextIcon}>
              <Icon name="arrow" size={17} color={colors.ink} strokeWidth={2.4} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[words(600), { fontSize: 15, color: colors.text }]}>Review your day</Text>
              <Text style={[words(400), styles.small]}>Your nutritionist and trainer on how today went</Text>
            </View>
          </Pressable>
        </Link>
      ) : null}

      {/* Fuel Score + WHOOP */}
      <Card style={styles.scoreCard}>
        <Ring value={score ?? 0} label={score == null ? '–' : String(score)} caption="SO FAR" />
        <View style={{ flex: 1, gap: 8 }}>
          <View style={{ gap: 1 }}>
            <Text style={[words(600), { fontSize: 15, color: colors.text }]}>Fuel Score</Text>
            {healthLabel ? <Text style={[words(400), { fontSize: 11, color: colors.muted }]}>{healthLabel}</Text> : null}
          </View>
          <Stat
            label="Recovery"
            value={health?.recovery_pct != null ? `${health.recovery_pct}%` : '–'}
            color={health?.recovery_pct != null ? recoveryColor(health.recovery_pct) : colors.muted}
          />
          <Stat label="Strain" value={health?.strain != null ? health.strain.toFixed(1) : '–'} />
          <Stat label="Sleep" value={health?.sleep_minutes != null ? sleepLabel(health.sleep_minutes) : '–'} />
        </View>
      </Card>

      {/* Fuel left */}
      {target ? (
        <Card style={{ gap: 12 }}>
          <View style={styles.rowBetweenEnd}>
            <View style={{ gap: 2 }}>
              <Overline>Fuel left</Overline>
              {hideKcal ? (
                <Num value={`${Math.round((left / target.kcal) * 100)}%`} unit=" of today" size={52} />
              ) : (
                <Num value={fmt(left)} unit=" kcal" size={52} />
              )}
            </View>
            <View style={{ alignItems: 'flex-end', gap: 3 }}>
              {!hideKcal ? (
                <Text style={[words(400), styles.small]}>
                  {fmt(eaten.kcal)} of {fmt(target.kcal)}
                </Text>
              ) : null}
              {target.bonus > 0 ? (
                <Text style={[words(600), styles.pill]}>{hideKcal ? 'Strain day: eat more' : `+${target.bonus} strain day`}</Text>
              ) : null}
            </View>
          </View>
          <Bar value={eaten.kcal / target.kcal} color={colors.fuel} height={8} />
          <View style={{ flexDirection: 'row', gap: 14 }}>
            <Macro label="Protein" value={eaten.protein} target={target.protein} color={colors.protein} />
            <Macro label="Carbs" value={eaten.carbs} target={target.carbs} color={colors.carbs} />
            <Macro label="Fat" value={eaten.fat} target={target.fat} color={colors.fat} />
          </View>
        </Card>
      ) : !profileLoading ? (
        <Link href="/setup" asChild>
          <Pressable style={styles.next} accessibilityRole="button" accessibilityLabel="Set your goal">
            <View style={styles.nextIcon}>
              <Icon name="arrow" size={17} color={colors.ink} strokeWidth={2.4} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[words(600), { fontSize: 15, color: colors.text }]}>Set your goal</Text>
              <Text style={[words(400), styles.small]}>
                {fmt(eaten.kcal)} kcal eaten so far · takes a minute to get your daily targets
              </Text>
            </View>
          </Pressable>
        </Link>
      ) : null}

      {/* What next */}
      <Link href={{ pathname: '/coach', params: { ask: 'next' } }} asChild>
        <Pressable style={styles.next} accessibilityRole="button">
          <View style={styles.nextIcon}>
            <Icon name="arrow" size={17} color={colors.ink} strokeWidth={2.4} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[words(600), { fontSize: 15, color: colors.text }]}>What should I eat next?</Text>
            <Text style={[words(400), styles.small]}>
              {target && !hideKcal ? `A meal that fits your ${fmt(left)} kcal left` : 'Ask the coach for an idea'}
            </Text>
          </View>
        </Pressable>
      </Link>

      {/* Meals */}
      <View>
        <View style={[styles.rowBetweenEnd, { marginBottom: 2 }]}>
          <Overline>Meals</Overline>
        </View>
        {meals === null ? (
          <Text style={[words(400), styles.small, { paddingVertical: 9 }]}>Loading…</Text>
        ) : meals.length === 0 ? (
          <Text style={[words(400), styles.small, { paddingVertical: 9 }]}>
            Nothing logged yet today. Tap + to snap, say or type your first meal.
          </Text>
        ) : (
          meals.map((m, i) => <MealRow key={m.id} meal={m} last={i === meals.length - 1} hideKcal={hideKcal} />)
        )}
      </View>
    </ScrollView>
  );
}

function Stat({ label, value, color = colors.text }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.rowBetween}>
      <Text style={[words(400), { fontSize: 13, color: colors.muted }]}>{label}</Text>
      <Text style={[numbers, { fontSize: 17, color }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.xl, paddingBottom: 32, gap: 14 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 24, letterSpacing: -0.3, color: colors.text },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: colors.streakDeep,
    borderWidth: 1,
    borderColor: colors.streakBorder,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreCard: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  planCard: {
    gap: 6,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.fuelBorder,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowBetweenEnd: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  small: { fontSize: 12, color: colors.muted },
  pill: {
    fontSize: 11,
    color: colors.ink,
    backgroundColor: colors.fuel,
    borderRadius: radius.chip,
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  macro: { flex: 1, gap: 5 },
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.fuelDeep,
    borderWidth: 1,
    borderColor: colors.fuelBorder,
  },
  nextIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.fuel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meal: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 },
  mealDivider: { borderBottomWidth: 1, borderBottomColor: colors.hairline },
  mealTime: { width: 38, fontSize: 12, color: colors.muted },
  mealName: { fontSize: 14, color: colors.text },
});
