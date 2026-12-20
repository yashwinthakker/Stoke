// Today: food first, and every number opens its own screen.
//   Fuel hero (kcal left + macros) → tiles: Protein, Training, Readiness, Sleep → coach line
//   → Meals and "What should I eat next?" → My numbers (Apple Health against your average).
// Explanations live one level down, on the metric screens, never here.
import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CoachQuestion } from '@/components/coach-question';
import { Icon } from '@/components/icon';
import { FuelGauge } from '@/components/fuel-gauge';
import { MetricRow, Panel, ScreenFade, SectionHeader, StatusTile } from '@/components/metrics';
import { Bar } from '@/components/ui';
import { dayLabel, fmt } from '@/data/sample-day';
import { getBrief, type MorningPlan } from '@/lib/briefs';
import { DEMO, demoHistory, demoLatest, demoMeals } from '@/lib/demo';
import { useDataSource } from '@/lib/source';
import { useHealth } from '@/lib/health';
import { clock, loggingStreak, mealsForDay, sumItems, type Meal } from '@/lib/meals';
import {
  average,
  metricFor,
  metricHistory,
  rangeStart,
  readinessState,
  trend,
  type MetricDay,
  type MetricKey,
} from '@/lib/metrics';
import { useProfile } from '@/lib/profile';
import { activeFromStrain, todaysTargets, usualBefore } from '@/lib/targets';
import { useHabitRefresh } from '@/lib/use-habits';
import { localToday, useWhoop } from '@/lib/whoop';
import { colors, label, numbers, overline, radius, space, words } from '@/theme/tokens';

const NUMBER_ROWS: MetricKey[] = ['hrv', 'rhr', 'steps', 'burn'];

const hmm = (m: number) => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`;

function MacroLine({ name, value, target, color }: { name: string; value: number; target: number; color: string }) {
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={[words(500), { fontSize: 13, color: colors.muted }]}>{name}</Text>
      <Text style={[numbers, { fontSize: 17, color: colors.text }]} numberOfLines={1}>
        {Math.round(value)}
        <Text style={[words(500), { fontSize: 12, color: colors.muted }]}> / {target} g</Text>
      </Text>
      <Bar value={value / Math.max(1, target)} color={color} height={5} />
    </View>
  );
}

type Tile = {
  key: string;
  title: string;
  icon: 'egg' | 'bolt' | 'moon' | 'heart';
  status: string;
  unit?: string;
  statusColor: string;
  detail: string;
  href: string;
};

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
            {pending ? 'Estimating…' : 'Needs your input, tap to add foods'}
          </Text>
        ) : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <MacroTag letter="P" grams={Math.round(t.protein)} color={colors.protein} />
            <MacroTag letter="C" grams={Math.round(t.carbs)} color={colors.carbs} />
            <MacroTag letter="F" grams={Math.round(t.fat)} color={colors.fat} />
          </View>
        )}
      </View>
      {!hideKcal ? (
        <Text style={[numbers, { fontSize: 18, color: colors.text }]}>{pending ? '–' : fmt(t.kcal)}</Text>
      ) : null}
    </Pressable>
  );
}

function MacroTag({ letter, grams, color }: { letter: string; grams: number; color: string }) {
  return (
    <Text style={[words(400), styles.small]}>
      <Text style={{ color }}>{letter}</Text>{' '}
      <Text style={[numbers, { fontSize: 13, color: colors.text }]}>{grams}</Text>g
    </Text>
  );
}

function ConnectHealthCard() {
  const { connect, busy, message } = useHealth();
  return (
    <Pressable
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}
      onPress={connect}
      disabled={!!busy}
      accessibilityRole="button"
      accessibilityLabel="Connect Apple Health"
      accessibilityState={{ busy: busy === 'connecting' }}>
      <View style={styles.actionIcon}>
        {busy === 'connecting' ? (
          <ActivityIndicator color={colors.ink} />
        ) : (
          <Icon name="heart" size={17} color={colors.ink} strokeWidth={2.4} />
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[words(600), { fontSize: 15, color: colors.text }]}>Connect Apple Health</Text>
        <Text style={[words(400), styles.small, message ? { color: colors.recoveryMid } : null]}>
          {message ?? 'Sleep, readiness and training load'}
        </Text>
      </View>
    </Pressable>
  );
}

function ConnectWhoopCard() {
  const { connect, busy, message, status } = useWhoop();
  // A connection on record that's now off: WHOOP was disconnected, or its sign-in expired.
  const lost = !!status && !status.connected;
  return (
    <Pressable
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}
      onPress={connect}
      disabled={!!busy}
      accessibilityRole="button"
      accessibilityLabel={lost ? 'Reconnect WHOOP' : 'Connect WHOOP'}>
      <View style={styles.actionIcon}>
        {busy === 'connecting' ? (
          <ActivityIndicator color={colors.ink} />
        ) : (
          <Icon name="arrow" size={17} color={colors.ink} strokeWidth={2.4} />
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[words(600), { fontSize: 15, color: colors.text }]}>
          {lost ? 'WHOOP disconnected' : 'Connect WHOOP'}
        </Text>
        <Text style={[words(400), styles.small, message ? { color: colors.recoveryMid } : null]}>
          {message ?? (lost ? 'Tap to reconnect' : 'Recovery, strain and sleep')}
        </Text>
      </View>
    </Pressable>
  );
}

/** Apple Health connected two days ago but nothing has arrived: read access was probably turned off. */
function HealthQuietCard() {
  return (
    <Pressable
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}
      onPress={() => Linking.openURL('x-apple-health://').catch(() => Linking.openSettings())}
      accessibilityRole="button"
      accessibilityLabel="Stoke can't see Health data. Opens the Health app.">
      <View style={styles.actionIcon}>
        <Icon name="heart" size={17} color={colors.ink} strokeWidth={2.4} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[words(600), { fontSize: 15, color: colors.text }]}>Stoke can&apos;t see Health data</Text>
        <Text style={[words(400), styles.small]}>In Health: your photo › Apps › Stoke › Turn On All</Text>
      </View>
    </Pressable>
  );
}

/** For people set up before goals existed: one tap to say what they're working towards. */
function GoalsCard() {
  return (
    <Link href={{ pathname: '/setup', params: { start: 'goals', only: 'goals' } }} asChild>
      <Pressable style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]} accessibilityRole="button">
        <View style={styles.actionIcon}>
          <Icon name="arrow" size={17} color={colors.ink} strokeWidth={2.4} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[words(600), { fontSize: 15, color: colors.text }]}>What are you working towards?</Text>
          <Text style={[words(400), styles.small]}>Your food and coaching will follow it</Text>
        </View>
      </Pressable>
    </Link>
  );
}

export default function TodayScreen() {
  const insets = useSafeAreaInsets();
  const [openedAt] = useState(() => Date.now());
  const { targets: base, loading: profileLoading, profile } = useProfile();
  useHabitRefresh();
  const hideKcal = !!profile?.hide_numbers;
  const today = localToday();
  const [meals, setMeals] = useState<Meal[] | null>(null);
  const [streak, setStreak] = useState(0);
  const [plan, setPlan] = useState<MorningPlan | null>(null);
  const [history, setHistory] = useState<MetricDay[]>([]);
  const hour = new Date().getHours();
  // Reload history only when the targets actually change, not on every new object.
  const baseKey = base ? `${base.kcal}-${base.protein}` : '';
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const from = rangeStart(today, 30);
      if (DEMO) {
        setMeals(demoMeals(today));
        setStreak(12);
        setHistory(demoHistory(from, today, base));
        return () => {
          active = false;
        };
      }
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
      metricHistory(from, today, base)
        .then((h) => active && setHistory(h))
        .catch(() => {});
      // The morning plan is written once a day (from 4am) and reused after that.
      if (new Date().getHours() >= 4) {
        getBrief('morning_plan')
          .then((p) => active && setPlan(p.day === today ? p : null))
          .catch(() => {});
      }
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [today, baseKey]),
  );
  const { status, latest: realLatest, loading } = useWhoop();
  const apple = useHealth();
  const latest = DEMO ? demoLatest(today) : realLatest;
  const source = useDataSource();
  const whoopConnected = source === 'whoop' && !!status?.connected;
  const healthOn = DEMO || (source === 'apple' ? apple.connected : whoopConnected);
  // Only the chosen source's days count.
  const health = latest && (DEMO || latest.source === source) ? latest : null;
  const healthToday = health && health.day === today ? health : null;
  const connectedFor = profile?.health_connected_at
    ? (openedAt - Date.parse(profile.health_connected_at)) / 3_600_000
    : 0;
  const eaten = sumItems((meals ?? []).filter((m) => m.status === 'ready').flatMap((m) => m.food_items));
  // Extra fuel only for activity above your own usual (see trainingExtra in targets.ts).
  const todayActive = history.find((d) => d.day === today)?.active ?? activeFromStrain(healthToday?.strain);
  const usual = usualBefore(today, history);
  const target = base ? todaysTargets(base, todayActive, usual) : null;
  const left = target ? Math.max(0, target.kcal - eaten.kcal) : 0;
  // The coach's questions wait until the first meal is logged, or until the day after setup.
  const onboardedDay = profile?.onboarded_at ? new Date(profile.onboarded_at).toLocaleDateString('en-CA') : today;
  const started = (meals?.length ?? 0) > 0 || (profile?.habits?.days_logged ?? 0) > 0 || onboardedDay < today;

  const todayRow = history.find((d) => d.day === today) ?? null;
  const lastWeek = history.filter((d) => d.day >= rangeStart(today, 7));
  const readiness = healthToday?.recovery_pct ?? null;
  const hrvDays = lastWeek.filter((d) => d.hrv != null).length;
  const sleepMin = healthToday?.sleep_minutes ?? null;
  const active = todayRow?.active ?? null;

  const tiles: Tile[] = [];
  const tileWidth = (t: Tile, i: number) => {
    if (t.key === 'training') return '100%';
    const rest = tiles.filter((x) => x.key !== 'training');
    return rest.length % 2 === 1 && i === tiles.length - 1 ? '100%' : '48.6%';
  };
  if (target && healthOn) {
    tiles.push({
      key: 'training',
      title: 'Training',
      icon: 'bolt',
      status: target.bonus > 0 ? `+${target.bonus}` : 'Normal',
      unit: target.bonus > 0 ? ' kcal' : undefined,
      statusColor: target.bonus > 0 ? colors.load : colors.text,
      detail:
        source === 'whoop'
          ? healthToday?.strain != null
            ? target.bonus > 0
              ? `Added for strain ${Number(healthToday.strain).toFixed(1)}`
              : `Strain ${Number(healthToday.strain).toFixed(1)}`
            : 'Syncing WHOOP'
          : target.bonus > 0
            ? 'Extra kcal today'
            : active != null
              ? `${fmt(active)} kcal active`
              : 'No training yet',
      href: '/metric/load',
    });
  }
  if (source === 'whoop' && healthOn) {
    // WHOOP's own numbers, as WHOOP shows them.
    const r = readiness;
    tiles.push({
      key: 'readiness',
      title: 'Recovery',
      icon: 'heart',
      status: r != null ? `${r}%` : '–',
      statusColor: r == null ? colors.muted : r >= 67 ? colors.good : r >= 34 ? colors.middling : colors.low,
      detail: r != null ? 'From WHOOP' : 'Syncing WHOOP',
      href: '/metric/readiness',
    });
  } else if (healthOn && readiness != null) {
    const s = readinessState(readiness);
    tiles.push({
      key: 'readiness',
      title: 'Readiness',
      icon: 'heart',
      status: s.word,
      statusColor: s.color,
      detail: `Score ${readiness}`,
      href: '/metric/readiness',
    });
  } else if (healthOn && hrvDays > 0 && hrvDays < 7) {
    tiles.push({
      key: 'readiness',
      title: 'Readiness',
      icon: 'heart',
      status: `Day ${hrvDays} of 7`,
      statusColor: colors.muted,
      detail: 'Learning your baseline',
      href: '/metric/readiness',
    });
  }
  if (healthOn && sleepMin != null) {
    tiles.push({
      key: 'sleep',
      title: 'Sleep',
      icon: 'moon',
      status: hmm(sleepMin),
      statusColor: colors.sleep,
      detail: 'Last night',
      href: '/metric/sleep',
    });
  }

  const rows = NUMBER_ROWS.map((k) => {
    const def = metricFor(k, source);
    // Burned is only complete for past days; everything else is today's value.
    const lastWithValue = [...history].reverse().find((d) => def.value(d) != null);
    const current = k === 'burn' ? lastWithValue : todayRow;
    const value = current ? def.value(current) : null;
    const avg = average(def, history, current?.day);
    return { def, value, avg, any: !!lastWithValue };
  }).filter((r) => r.any);

  return (
    <View style={{ flex: 1 }}>
      <ScreenFade />
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: insets.top + 8 }]}>
        {/* Header */}
        <View style={styles.header}>
          <View style={{ gap: 2 }}>
            <Text style={overline}>{dayLabel(today)}</Text>
            <Text style={[words(700), styles.title]} accessibilityRole="header">
              Today
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            {streak > 0 ? (
              <Link href="/progress" asChild>
                <Pressable style={styles.streak} accessibilityLabel={`${streak}-day logging streak`}>
                  <Icon name="flame" size={14} color={colors.streak} />
                  <Text style={[numbers, { fontSize: 17, color: colors.streak }]}>{streak}</Text>
                </Pressable>
              </Link>
            ) : null}
            <Link href="/profile" asChild>
              <Pressable style={styles.iconButton} accessibilityLabel="Profile and settings">
                <Icon name="profile" size={18} color={colors.text} />
              </Pressable>
            </Link>
          </View>
        </View>

        {/* Fuel hero */}
        {target ? (
          <View style={styles.hero}>
            <Pressable
              onPress={() => router.push('/metric/fuel')}
              style={({ pressed }) => pressed && { opacity: 0.8 }}
              accessibilityRole="button"
              accessibilityLabel={
                hideKcal
                  ? `Fuel: ${Math.round((left / target.kcal) * 100)}% left`
                  : `Fuel: ${fmt(left)} kcal left of ${fmt(target.kcal)}`
              }>
              <FuelGauge left={left} target={target.kcal} hideNumbers={hideKcal} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/metric/protein')}
              style={styles.macros}
              accessibilityRole="button"
              accessibilityLabel={`Protein ${Math.round(eaten.protein)} of ${target.protein} grams`}>
              <MacroLine name="Protein" value={eaten.protein} target={target.protein} color={colors.protein} />
              <MacroLine name="Carbs" value={eaten.carbs} target={target.carbs} color={colors.carbs} />
              <MacroLine name="Fat" value={eaten.fat} target={target.fat} color={colors.fat} />
            </Pressable>
          </View>
        ) : !profileLoading ? (
          <Link href="/setup" asChild>
            <Pressable style={styles.action} accessibilityRole="button">
              <View style={styles.actionIcon}>
                <Icon name="arrow" size={17} color={colors.ink} strokeWidth={2.4} />
              </View>
              <Text style={[words(600), { fontSize: 15, color: colors.text, flex: 1 }]}>Set your goal</Text>
            </Pressable>
          </Link>
        ) : null}

        {target ? (
          <Link href={{ pathname: '/coach', params: { ask: 'next' } }} asChild>
            <Pressable style={styles.next} accessibilityRole="button">
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[words(600), { fontSize: 15, color: colors.text }]}>What should I eat next?</Text>
                <Text style={[words(400), styles.small]}>
                  {target && !hideKcal ? `A meal that fits your ${fmt(left)} kcal left` : 'A meal that fits your day'}
                </Text>
              </View>
              <Icon name="chevron" size={16} color={colors.muted} strokeWidth={2.4} />
            </Pressable>
          </Link>
        ) : null}

        {/* Tiles: two a row; an odd last tile takes the full width */}
        {tiles.length ? (
          <View style={styles.tiles}>
            {tiles.map((t, i) => (
              // Training first and full width; the rest side by side (a lone last one full width).
              <View key={t.key} style={{ width: tileWidth(t, i) }}>
                <StatusTile
                  title={t.title}
                  status={t.status}
                  unit={t.unit}
                  statusColor={t.statusColor}
                  detail={t.detail}
                  href={t.href}
                />
              </View>
            ))}
          </View>
        ) : null}

        {!DEMO && source === 'whoop' && !loading && !whoopConnected ? <ConnectWhoopCard /> : null}
        {!DEMO && source === 'apple' && apple.available && !apple.connected ? <ConnectHealthCard /> : null}
        {!DEMO && source === 'apple' && apple.connected && !health && connectedFor > 48 ? <HealthQuietCard /> : null}
        {profile?.onboarded_at && !profile.goal_text && !(profile.goals ?? []).length ? <GoalsCard /> : null}

        <CoachQuestion started={started} compact />

        {plan ? (
          <Link href="/coach" asChild>
            <Pressable
              style={styles.planCard}
              accessibilityRole="button"
              accessibilityLabel={`Today's plan. ${plan.headline}`}>
              <View style={styles.rowBetween}>
                <Text style={label}>Today&apos;s plan</Text>
                <Icon name="chevron" size={14} color={colors.muted} strokeWidth={2.4} />
              </View>
              <Text style={[words(400), { fontSize: 15, lineHeight: 21, color: colors.soft }]}>{plan.headline}</Text>
            </Pressable>
          </Link>
        ) : null}

        {hour >= 17 && (meals?.length ?? 0) > 0 ? (
          <Link href="/review" asChild>
            <Pressable style={styles.review} accessibilityRole="button">
              <Icon name="moon" size={18} color={colors.sleep} />
              <Text style={[words(600), { flex: 1, fontSize: 15, color: colors.text }]}>Review your day</Text>
              <Icon name="chevron" size={16} color={colors.soft} strokeWidth={2.4} />
            </Pressable>
          </Link>
        ) : null}

        {/* Meals */}
        <SectionHeader title="Meals" />
        <Panel style={{ paddingVertical: 4 }}>
          {meals === null ? (
            <Text style={[words(400), styles.small, { paddingVertical: 14 }]}>Loading…</Text>
          ) : meals.length === 0 ? (
            <Text style={[words(400), styles.small, { paddingVertical: 14 }]}>
              No meals yet. Tap + to snap, say or type one.
            </Text>
          ) : (
            meals.map((m, i) => <MealRow key={m.id} meal={m} last={i === meals.length - 1} hideKcal={hideKcal} />)
          )}
        </Panel>

        {/* My numbers */}
        {rows.length ? (
          <>
            <SectionHeader title="My numbers" />
            <Panel style={{ paddingVertical: 2 }}>
              {rows.map(({ def, value, avg }, i) => (
                <MetricRow
                  key={def.key}
                  icon={def.icon}
                  title={def.key === 'burn' ? 'Burned yesterday' : def.title}
                  last={i === rows.length - 1}
                  value={value != null ? def.format(value) : '–'}
                  unit={value != null ? def.unit : undefined}
                  avg={avg != null ? def.format(avg) : null}
                  trend={def.cumulative ? null : trend(def, value, avg)}
                  href={`/metric/${def.key}`}
                />
              ))}
            </Panel>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.xl, paddingBottom: 112, gap: 12 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  title: { fontSize: 28, letterSpacing: -0.5, color: colors.text },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: colors.streakDeep,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: {
    alignItems: 'center',
    gap: 6,
    paddingTop: 18,
    paddingBottom: 16,
    paddingHorizontal: 16,
    borderRadius: 24,
    backgroundColor: colors.surface,
  },
  macros: { flexDirection: 'row', gap: 12, alignSelf: 'stretch' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  planCard: { gap: 8, padding: 16, borderRadius: radius.card, backgroundColor: colors.surface },
  review: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 16,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.fuel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radius.card,
    backgroundColor: colors.fuelDeep,
  },
  meal: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  mealDivider: { borderBottomWidth: 1, borderBottomColor: colors.hairline },
  mealTime: { width: 52, fontSize: 14, color: colors.muted },
  mealName: { fontSize: 15, color: colors.text },
  small: { fontSize: 13, lineHeight: 18, color: colors.muted },
});
