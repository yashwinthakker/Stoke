// Today: food first, and every number opens its own screen.
//   Fuel tally (kcal left + macros) → one ruled list: this morning's plan (yesterday under it),
//   energy, training, recovery and sleep, "What should I eat next?" → Meals → My numbers.
// Explanations live one level down, on the metric screens, never here.
import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CoachQuestion } from '@/components/coach-question';
import { Icon, Path, Svg } from '@/components/icon';
import { Box } from '@/components/box';
import { ChalkTally } from '@/components/chalk-tally';
import { MetricRow, ScreenFade } from '@/components/metrics';
import { Bar } from '@/components/ui';
import { dayLabel, fmt } from '@/data/sample-day';
import { getMorning, type DaySummary, type MorningPlan } from '@/lib/briefs';
import { DEMO, demoHistory, demoLatest, demoMeals } from '@/lib/demo';
import { addDays } from '@/lib/progress';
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
import { balanceOf, onPace } from '@/lib/energy';
import { fibreEaten, fibreTarget } from '@/lib/fibre';
import { activeFromStrain, bmr, todaysTargets, usualBefore } from '@/lib/targets';
import { useHabitRefresh } from '@/lib/use-habits';
import { localToday, useWhoop } from '@/lib/whoop';
import { colors, numbers, overline, radius, screenTitle, space, words } from '@/theme/tokens';

// Today's burn is in the energy rows at the top and yesterday's final one in the Yesterday brief.
const NUMBER_ROWS: MetricKey[] = ['hrv', 'rhr', 'steps'];

const hmm = (m: number) => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`;

/** One macro in the fuel box: the name, grams eaten, the target under it, and a bar. */
function MacroLine({ name, value, target, color }: { name: string; value: number; target: number; color: string }) {
  return (
    <View style={{ flex: 1, gap: 3 }}>
      <Text style={[words(500), { fontSize: 13, color: colors.muted }]}>{name}</Text>
      <Text style={[numbers, { fontSize: 20, lineHeight: 22, color: colors.text }]} numberOfLines={1}>
        {Math.round(value)}
        <Text style={[words(500), { fontSize: 12, color: colors.muted }]}> g</Text>
      </Text>
      <Text style={[words(400), { fontSize: 12, color: colors.chalkFaint }]} numberOfLines={1}>
        of {target}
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
      accessibilityLabel={`${meal.title ?? 'Meal'}, ${Math.round(t.kcal)} kcal. Open to edit.`}>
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

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekday = (iso: string) => WEEKDAYS[new Date(`${iso}T12:00:00`).getDay()];

/**
 * Energy at the top of Today, like a header: Burned, Eaten and the balance in three aligned columns.
 * During the day a deficit "so far" mostly means "hasn't eaten yet", so until 8pm the third column is
 * On pace: where the day ends if they eat their target. Colour (green when it matches the goal) only
 * once the day is done.
 */
function EnergyHeader({
  eaten,
  burned,
  target,
  restingPerDay,
  done,
  goal,
}: {
  eaten: number;
  burned: number | null;
  target: number;
  restingPerDay: number;
  /** The day is over (an earlier day, or after 8pm): show the real balance. */
  done: boolean;
  goal: string | null;
}) {
  const now = new Date();
  const dayLeft = (24 - now.getHours() - now.getMinutes() / 60) / 24;
  const balance = done ? balanceOf(eaten, burned) : onPace({ burnedSoFar: burned, restingPerDay, dayLeft, target });
  const matches =
    !!balance &&
    ((goal === 'lose_fat' && balance.word === 'deficit') || (goal === 'build_muscle' && balance.word === 'surplus'));
  const third = done
    ? {
        label: !balance || balance.word === 'even' ? 'Balance' : balance.word === 'deficit' ? 'Deficit' : 'Surplus',
        value: balance ? fmt(balance.kcal) : '–',
        caption: 'kcal',
        color: matches ? colors.good : colors.text,
      }
    : { label: 'On pace', value: balance ? fmt(balance.kcal) : '–', caption: balance?.word ?? ' ', color: colors.text };
  const cols = [
    {
      label: 'Burned',
      value: burned ? fmt(burned) : '–',
      caption: burned ? (done ? 'kcal' : 'so far') : 'syncing',
      color: colors.text,
    },
    { label: 'Eaten', value: fmt(eaten), caption: `of ${fmt(target)}`, color: colors.text },
    third,
  ];
  return (
    <Box
      onPress={() => router.push('/metric/burn')}
      label={cols.map((c) => `${c.label} ${c.value} ${c.caption}`).join(', ')}
      style={styles.energy}>
      {cols.map((c, i) => (
        <View key={c.label} style={[styles.energyCol, i > 0 && styles.energyDivided]}>
          <Text style={[words(500), styles.energyLabel]}>{c.label}</Text>
          <Text style={[numbers, styles.energyValue, { color: c.color }]} numberOfLines={1} adjustsFontSizeToFit>
            {c.value}
          </Text>
          <Text style={[words(400), styles.energyCaption]}>{c.caption}</Text>
        </View>
      ))}
    </Box>
  );
}

/** A box's title row: the name on the left, a chevron on the right when the box opens something. */
function BoxHead({ title, open = false }: { title: string; open?: boolean }) {
  return (
    <View style={styles.boxHead}>
      <Text style={[words(600), styles.boxTitle]}>{title}</Text>
      {open ? <Icon name="chevron" size={14} color={colors.chalkDim} strokeWidth={2.4} /> : null}
    </View>
  );
}

/** A stat box's body: the detail on the left, the number big in the right corner. */
function StatFoot({ detail, value, unit, color }: { detail: string; value: string; unit?: string; color: string }) {
  return (
    <View style={styles.statFoot}>
      <Text style={[words(400), styles.small, { flex: 1 }]} numberOfLines={2}>
        {detail}
      </Text>
      <Text style={[numbers, styles.statValue, { color }]} numberOfLines={1}>
        {value}
        {unit ? <Text style={[words(500), { fontSize: 13, color: colors.muted }]}>{unit}</Text> : null}
      </Text>
    </View>
  );
}

const TILE_TINT: Record<string, string> = {
  training: colors.boxLoad,
  readiness: colors.boxRecovery,
  sleep: colors.boxSleep,
};

/** Yesterday in one quiet line under today's plan: what was eaten against the target. */
function yesterdayLine(s: DaySummary | null): string | undefined {
  if (!s) return undefined;
  if (!s.logged) return 'Yesterday nothing logged';
  return `Yesterday ${fmt(s.eaten_kcal)}${s.target_kcal ? ` of ${fmt(s.target_kcal)}` : ''} kcal`;
}

/** The streak as a number and a small chalk tally, no pill. */
function StreakMark({ n }: { n: number }) {
  return (
    <Link href="/progress" asChild>
      <Pressable style={styles.streak} accessibilityLabel={`${n}-day logging streak`} hitSlop={8}>
        <Svg width={16} height={14} viewBox="0 0 64 56">
          <Path
            d="M10 6v44M22 6v44M34 6v44M46 6v44M2 40L56 14"
            stroke={colors.yellow}
            strokeWidth={6}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
        <Text style={[numbers, { fontSize: 22, color: colors.yellow }]}>{n}</Text>
      </Pressable>
    </Link>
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
        <Text style={[words(400), styles.small]}>
          In Health, tap your photo, then Apps, then Stoke, then Turn On All.
        </Text>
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
  const { targets: base, loading: profileLoading, profile, body } = useProfile();
  useHabitRefresh();
  const hideKcal = !!profile?.hide_numbers;
  const realToday = localToday();
  // The day on screen, as days back from today, so the app stays on the real today overnight.
  const [back, setBack] = useState(0);
  const today = addDays(realToday, -back);
  const isToday = back === 0;
  const [tick, setTick] = useState(0);
  const apple = useHealth();
  const source = useDataSource();
  // Apple Health data reaches the server only when the app syncs, so the briefs wait for this open's sync.
  const synced = source !== 'apple' || !apple.connected || apple.lastSyncedAt != null;
  // Coming back to the app (say the next morning) redraws it for the new day.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => st === 'active' && setTick((t) => t + 1));
    return () => sub.remove();
  }, []);
  const [refreshing, setRefreshing] = useState(false);
  const [meals, setMeals] = useState<Meal[] | null>(null);
  const [streak, setStreak] = useState(0);
  const [plan, setPlan] = useState<MorningPlan | null>(null);
  const [summary, setSummary] = useState<DaySummary | null>(null);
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
      if (isToday && synced && new Date().getHours() >= 4) {
        getMorning(source === 'apple')
          .then((m) => {
            if (!active) return;
            setPlan(m.plan.day === today ? m.plan : null);
            setSummary(m.summary);
          })
          .catch(() => {});
      }
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [today, baseKey, tick, synced]),
  );
  const { status, latest: realLatest, loading, sync: syncWhoop } = useWhoop();
  const latest = DEMO ? demoLatest(today) : realLatest;
  const whoopConnected = source === 'whoop' && !!status?.connected;
  const healthOn = DEMO || (source === 'apple' ? apple.connected : whoopConnected);
  // Only the chosen source's days count.
  const health = latest && (DEMO || latest.source === source) ? latest : null;
  const healthToday = health && health.day === today ? health : null;
  const connectedFor = profile?.health_connected_at
    ? (openedAt - Date.parse(profile.health_connected_at)) / 3_600_000
    : 0;
  const readyFoods = (meals ?? []).filter((m) => m.status === 'ready').flatMap((m) => m.food_items);
  const eaten = sumItems(readyFoods);
  const fibre = fibreEaten(readyFoods);
  // Extra fuel only for activity above your own usual (see trainingExtra in targets.ts).
  const todayActive = history.find((d) => d.day === today)?.active ?? activeFromStrain(healthToday?.strain);
  const usual = usualBefore(today, history);
  const target = base ? todaysTargets(base, todayActive, usual) : null;
  const left = target ? Math.max(0, target.kcal - eaten.kcal) : 0;
  // The coach's questions wait until the first meal is logged, or until the day after setup.
  const onboardedDay = profile?.onboarded_at ? new Date(profile.onboarded_at).toLocaleDateString('en-CA') : today;
  // Back as far as setup, no further.
  const canGoBack = DEMO ? back < 7 : today > onboardedDay;
  const restingPerDay = body ? Math.round(bmr(body)) : 1600;
  const started =
    isToday && ((meals?.length ?? 0) > 0 || (profile?.habits?.days_logged ?? 0) > 0 || onboardedDay < today);
  /** Pull down: fetch the newest from WHOOP or Apple Health, then reload the day. */
  const refresh = async () => {
    setRefreshing(true);
    await (source === 'whoop' ? syncWhoop() : apple.sync()).catch(() => {});
    setTick((t) => t + 1);
    setRefreshing(false);
  };

  const todayRow = history.find((d) => d.day === today) ?? null;
  const lastWeek = history.filter((d) => d.day >= rangeStart(today, 7));
  const readiness = healthToday?.recovery_pct ?? null;
  const hrvDays = lastWeek.filter((d) => d.hrv != null).length;
  const sleepMin = healthToday?.sleep_minutes ?? null;
  const active = todayRow?.active ?? null;

  const tiles: Tile[] = [];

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
            ? isToday
              ? 'Extra kcal today'
              : 'Extra kcal that day'
            : active != null
              ? `${fmt(active)} kcal active`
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
    const lastWithValue = [...history].reverse().find((d) => def.value(d) != null);
    const current = todayRow;
    const value = current ? def.value(current) : null;
    const avg = average(def, history, current?.day);
    return { def, value, avg, any: !!lastWithValue };
  }).filter((r) => r.any);

  return (
    <View style={{ flex: 1 }}>
      <ScreenFade />
      <ScrollView
        contentContainerStyle={[styles.page, { paddingTop: insets.top + 8 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.ember} />}>
        {/* Header: the day, with arrows either side */}
        <View style={styles.header}>
          <View style={{ gap: 2 }}>
            <View style={styles.dayRow}>
              <Pressable
                onPress={() => canGoBack && setBack((n) => n + 1)}
                disabled={!canGoBack}
                hitSlop={12}
                style={!canGoBack && { opacity: 0.3 }}
                accessibilityRole="button"
                accessibilityLabel="Previous day">
                <Icon name="back" size={14} color={colors.muted} strokeWidth={2.4} />
              </Pressable>
              <Text style={overline}>{dayLabel(today)}</Text>
              <Pressable
                onPress={() => !isToday && setBack((n) => n - 1)}
                disabled={isToday}
                hitSlop={12}
                style={isToday && { opacity: 0.3 }}
                accessibilityRole="button"
                accessibilityLabel="Next day">
                <Icon name="chevron" size={14} color={colors.muted} strokeWidth={2.4} />
              </Pressable>
            </View>
            <Text style={screenTitle} accessibilityRole="header">
              {isToday ? 'Today' : today === addDays(realToday, -1) ? 'Yesterday' : weekday(today)}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
            {!isToday ? (
              <Pressable onPress={() => setBack(0)} hitSlop={8} accessibilityRole="button">
                <Text style={[words(600), { fontSize: 15, color: colors.yellow }]}>Today</Text>
              </Pressable>
            ) : streak > 0 ? (
              <StreakMark n={streak} />
            ) : null}
            <Link href="/profile" asChild>
              <Pressable style={styles.iconButton} accessibilityLabel="Profile and settings">
                <Icon name="profile" size={18} color={colors.text} />
              </Pressable>
            </Link>
          </View>
        </View>

        {/* Energy first, like a header: burned, eaten and the balance */}
        {target && healthOn ? (
          <EnergyHeader
            eaten={eaten.kcal}
            burned={healthToday?.kcal_burned ?? todayRow?.kcalBurned ?? null}
            target={target.kcal}
            restingPerDay={restingPerDay}
            done={!isToday || hour >= 20}
            goal={profile?.goal ?? null}
          />
        ) : null}

        {/* Fuel: what's left to eat as the chalk tally, then the macros */}
        {target ? (
          <Box tint={colors.boxFuel}>
            <Pressable
              onPress={() => router.push('/metric/fuel')}
              style={({ pressed }) => pressed && { opacity: 0.8 }}
              accessibilityRole="button">
              {isToday ? (
                <ChalkTally left={left} target={target.kcal} hideNumbers={hideKcal} style={styles.tally} />
              ) : (
                <ChalkTally
                  left={left}
                  target={target.kcal}
                  hideNumbers={hideKcal}
                  value={hideKcal ? undefined : fmt(eaten.kcal)}
                  caption={hideKcal ? undefined : `eaten of ${fmt(target.kcal)}`}
                  style={styles.tally}
                />
              )}
            </Pressable>
            <View style={styles.boxRule} />
            <Pressable
              onPress={() => router.push('/metric/protein')}
              style={styles.macros}
              accessibilityRole="button"
              accessibilityLabel={`Protein ${Math.round(eaten.protein)} of ${target.protein} grams`}>
              <MacroLine name="Protein" value={eaten.protein} target={target.protein} color={colors.protein} />
              <MacroLine name="Carbs" value={eaten.carbs} target={target.carbs} color={colors.carbs} />
              <MacroLine name="Fat" value={eaten.fat} target={target.fat} color={colors.fat} />
              <MacroLine name="Fibre" value={fibre} target={fibreTarget(target.kcal)} color={colors.fibre} />
            </Pressable>
          </Box>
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

        {/* This morning's plan, yesterday quietly under it; opens the briefs in the Coach chat */}
        {plan && isToday ? (
          <Box onPress={() => router.push('/coach?brief=1')} label={`Today's plan. ${plan.headline}`}>
            <BoxHead title="Today's plan" open />
            <Text style={[words(500), { fontSize: 16, lineHeight: 22, color: colors.text }]}>{plan.headline}</Text>
            {yesterdayLine(summary) ? <Text style={[words(400), styles.small]}>{yesterdayLine(summary)}</Text> : null}
          </Box>
        ) : null}

        {/* Training full width; recovery and sleep side by side, each in its own tint */}
        {tiles
          .filter((t) => t.key === 'training')
          .map((t) => (
            <Box
              key={t.key}
              tint={TILE_TINT[t.key]}
              onPress={() => router.push(t.href as never)}
              label={`${t.title}: ${t.status}${t.unit ?? ''}. ${t.detail}`}>
              <BoxHead title={t.title} open />
              <StatFoot detail={t.detail} value={t.status} unit={t.unit} color={t.statusColor} />
            </Box>
          ))}
        {tiles.some((t) => t.key !== 'training') ? (
          <View style={styles.pair}>
            {tiles
              .filter((t) => t.key !== 'training')
              .map((t) => (
                <Box
                  key={t.key}
                  tint={TILE_TINT[t.key] ?? colors.box}
                  onPress={() => router.push(t.href as never)}
                  label={`${t.title}: ${t.status}. ${t.detail}`}
                  style={{ flex: 1 }}>
                  <BoxHead title={t.title} open />
                  <StatFoot detail={t.detail} value={t.status} unit={t.unit} color={t.statusColor} />
                </Box>
              ))}
          </View>
        ) : null}

        {target && isToday ? (
          <Box onPress={() => router.push('/coach?ask=next')} label="What should I eat next?">
            <BoxHead title="What should I eat next?" open />
            <Text style={[words(400), styles.small]}>
              {!hideKcal ? `A meal that fits your ${fmt(left)} kcal left` : 'A meal that fits your day'}
            </Text>
          </Box>
        ) : null}
        {isToday && hour >= 17 && (meals?.length ?? 0) > 0 ? (
          <Box onPress={() => router.push('/review')} label="Review your day">
            <BoxHead title="Review your day" open />
          </Box>
        ) : null}

        {isToday && !DEMO && source === 'whoop' && !loading && !whoopConnected ? <ConnectWhoopCard /> : null}
        {isToday && !DEMO && source === 'apple' && apple.available && !apple.connected ? <ConnectHealthCard /> : null}
        {isToday && !DEMO && source === 'apple' && apple.connected && !health && connectedFor > 48 ? (
          <HealthQuietCard />
        ) : null}
        {isToday && profile?.onboarded_at && !profile.goal_text && !(profile.goals ?? []).length ? <GoalsCard /> : null}

        {isToday ? <CoachQuestion started={started} compact /> : null}

        {/* Meals */}
        <Box style={{ gap: 4 }}>
          <BoxHead title="Meals" />
          {meals === null ? (
            <Text style={[words(400), styles.small, { paddingVertical: 10 }]}>Loading…</Text>
          ) : meals.length === 0 ? (
            isToday ? (
              <Text style={[words(400), styles.small, { paddingVertical: 10 }]}>Tap + to log a meal.</Text>
            ) : (
              <Pressable
                onPress={() => router.push({ pathname: '/log', params: { day: today } })}
                style={{ paddingVertical: 10 }}
                accessibilityRole="button">
                <Text style={[words(400), styles.small]}>
                  Nothing logged. <Text style={{ color: colors.yellow }}>Add to {weekday(today)}</Text>
                </Text>
              </Pressable>
            )
          ) : (
            meals.map((m, i) => <MealRow key={m.id} meal={m} last={i === meals.length - 1} hideKcal={hideKcal} />)
          )}
          {!isToday && (meals?.length ?? 0) > 0 ? (
            <Pressable
              onPress={() => router.push({ pathname: '/log', params: { day: today } })}
              hitSlop={8}
              style={{ paddingTop: 8 }}
              accessibilityRole="button">
              <Text style={[words(600), { fontSize: 15, color: colors.yellow }]}>Add to {weekday(today)}</Text>
            </Pressable>
          ) : null}
        </Box>

        {/* My numbers */}
        {rows.length && isToday ? (
          <Box style={{ gap: 0 }}>
            <BoxHead title="My numbers" />
            {rows.map(({ def, value, avg }, i) => (
              <MetricRow
                key={def.key}
                icon={def.icon}
                title={def.title}
                last={i === rows.length - 1}
                value={value != null ? def.format(value) : '–'}
                unit={value != null ? def.unit : undefined}
                avg={avg != null ? def.format(avg) : null}
                trend={def.cumulative ? null : trend(def, value, avg)}
                href={`/metric/${def.key}`}
              />
            ))}
          </Box>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  list: { borderTopWidth: 1, borderTopColor: colors.rule },
  rule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.rule,
  },
  ruleLabel: { fontSize: 15, color: colors.chalkSoft, flexShrink: 1 },
  ruleValue: { fontSize: 26, lineHeight: 28, color: colors.text },
  half: { flex: 1, gap: 2, paddingVertical: 12 },
  halfDivided: { borderLeftWidth: 1, borderLeftColor: colors.rule, paddingLeft: 14 },
  // Energy header: three equal columns, centred, with a hairline between them.
  energy: { flexDirection: 'row', gap: 0, paddingVertical: 14, paddingHorizontal: 4 },
  energyCol: { flex: 1, alignItems: 'center', gap: 2 },
  energyDivided: { borderLeftWidth: 1, borderLeftColor: colors.boxLine },
  energyLabel: { fontSize: 13, color: colors.chalkDim },
  energyValue: { fontSize: 28, lineHeight: 32, color: colors.text },
  energyCaption: { fontSize: 12, color: colors.chalkFaint },
  boxHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  boxTitle: { fontSize: 15, color: colors.chalkSoft, flexShrink: 1 },
  boxRule: { height: 1, backgroundColor: colors.boxLine },
  statFoot: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  statValue: { fontSize: 30, lineHeight: 32, textAlign: 'right' },
  pair: { flexDirection: 'row', gap: 12 },
  // The tally sits inside the fuel box, so it drops its own dashed frame.
  tally: { borderWidth: 0, padding: 0 },
  page: { paddingHorizontal: space.xl, paddingBottom: 112, gap: 12 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  title: { fontSize: 28, letterSpacing: -0.5, color: colors.text },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44 },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: { gap: 16 },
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
  meal: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  mealDivider: { borderBottomWidth: 1, borderBottomColor: colors.hairline },
  mealTime: { width: 52, fontSize: 14, color: colors.muted },
  mealName: { fontSize: 15, color: colors.text },
  small: { fontSize: 13, lineHeight: 18, color: colors.muted },
});
