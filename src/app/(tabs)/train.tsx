// Train: the muscle load body, then the chosen muscle's (or group's) load over four weeks with its
// exercises one tap away, today's session (planned in the Coach chat) and past workouts by day.
import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Body3D, type BodyView } from '@/components/body3d';
import { LOAD_COLORS, loadColor, MUSCLE_SHAPES } from '@/components/body3d/model';
import { GROUPS, type Group } from '@/components/muscle-map';
import { Icon } from '@/components/icon';
import { LineChart } from '@/components/line-chart';
import { GROUPS as MUSCLE_GROUPS, muscleDef, type GroupKey } from '@/lib/muscles';
import {
  latestPlan,
  muscleLoadHistory,
  type Exercise,
  type Plan,
  type Session,
} from '@/lib/training';
import { useProfile } from '@/lib/profile';
import { useTraining } from '@/lib/use-training';
import { colors, words, screenTitle } from '@/theme/tokens';

const groupOf = (m: string | null): Group => GROUPS.find((g) => m && g.muscles.includes(m))?.key ?? 'back';

/** A muscle group's load per day: the most loaded of its muscles that day. */
function groupLoad(
  muscles: string[],
  sessions: Session[],
  byId: Map<string, Exercise>,
  weight: number | null,
): { day: string; load: number }[] {
  const series = muscles.map((m) => muscleLoadHistory(m, sessions, byId, weight, 28));
  return (series[0] ?? []).map((p, i) => ({ day: p.day, load: Math.max(...series.map((x) => x[i]?.load ?? 0)) }));
}

const dayWords = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

export default function TrainScreen() {
  const insets = useSafeAreaInsets();
  const { byId, sessions, load, loaded, error, weight, reload } = useTraining();
  const [muscle, setMuscle] = useState<string | null>(null);
  const [group, setGroup] = useState<GroupKey>('chest');
  const [view, setView] = useState<BodyView>('load');
  const { profile } = useProfile();
  // The body zooms to whatever was picked last: one muscle, or a whole group from the chips.
  const [focusGroup, setFocusGroup] = useState<GroupKey | null>(null);
  const selectMuscle = (id: string | null) => {
    setMuscle(id);
    setFocusGroup(null);
    const g = id ? muscleDef(id)?.group : null;
    if (g) setGroup(g);
  };
  const selectGroup = (g: GroupKey) => {
    setGroup(g);
    setMuscle(null);
    setFocusGroup(g);
  };
  const [plan, setPlan] = useState<Plan | null>(null);
  const [openedAt] = useState(() => Date.now());
  const groupName = MUSCLE_GROUPS.find((g) => g.key === group)?.label ?? 'Muscle';
  const chartName = (muscle ? MUSCLE_SHAPES.find((m) => m.id === muscle)?.label : null) ?? groupName;
  // Sessions in the chart's four weeks that worked this muscle (or group); under two, there's no trend.
  const worked = muscle ? [muscle] : MUSCLE_SHAPES.filter((m) => muscleDef(m.id)?.group === group).map((m) => m.id);
  const trainedIt = sessions.filter(
    (s) =>
      openedAt - Date.parse(s.started_at) < 28 * 86_400_000 &&
      s.gym_sets.some((x) => {
        const e = byId.get(x.exercise_id);
        return !!e && [...e.primary_muscles, ...e.secondary_muscles].some((m) => worked.includes(m));
      }),
  ).length;
  const series = muscle
    ? muscleLoadHistory(muscle, sessions, byId, weight, 28)
    : groupLoad(
        MUSCLE_SHAPES.filter((m) => muscleDef(m.id)?.group === group).map((m) => m.id),
        sessions,
        byId,
        weight,
      );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      latestPlan().then((p) => active && setPlan(p));
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.ink }}
      contentContainerStyle={[styles.page, { paddingTop: insets.top + 12 }]}
      refreshControl={<RefreshControl refreshing={false} onRefresh={reload} tintColor={colors.ember} />}>
      <View style={{ gap: 2 }}>
        <Text style={screenTitle} accessibilityRole="header">
          Train
        </Text>
      </View>

      <Link href="/coach?session=1" asChild>
        <Pressable style={styles.banner} accessibilityRole="button">
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[words(600), { fontSize: 15, color: colors.text }]}>
              {plan
                ? `${plan.name}, ${plan.duration_min} min, ${plan.exercises.length} exercises`
                : 'Plan today’s session'}
            </Text>
          </View>
          <Icon name="chevron" size={15} color={colors.yellow} strokeWidth={2.4} />
        </Pressable>
      </Link>

      <View style={styles.bodyFrame}>
        <View style={styles.viewToggle} accessibilityRole="tablist">
          {(['load', 'anatomy'] as const).map((v) => (
            <Pressable
              key={v}
              onPress={() => setView(v)}
              style={[styles.viewBtn, view === v && styles.viewBtnOn]}
              accessibilityRole="tab"
              accessibilityState={{ selected: view === v }}>
              <Text style={[words(600), { fontSize: 12, color: view === v ? colors.text : colors.muted }]}>
                {v === 'load' ? 'Load' : 'Anatomy'}
              </Text>
            </Pressable>
          ))}
        </View>
        <Body3D
          load={load}
          selected={muscle}
          focusGroup={focusGroup}
          onSelect={selectMuscle}
          height={400}
          fallbackGroup={groupOf(muscle)}
          view={view}
          sex={profile?.sex === 'female' ? 'female' : 'male'}
        />
        <View style={[styles.legend, { paddingHorizontal: 16, paddingBottom: 12 }]}>
          {view === 'anatomy' ? (
            <View />
          ) : (
            <View style={{ flexDirection: 'row', gap: 12 }}>
              {[
                [LOAD_COLORS.fresh, 'Fresh'],
                [LOAD_COLORS.working, 'Working'],
                [LOAD_COLORS.loaded, 'Loaded'],
              ].map(([c, l]) => (
                <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: c }} />
                  <Text style={[words(400), styles.small]}>{l}</Text>
                </View>
              ))}
            </View>
          )}
          {muscle || focusGroup ? (
            <Pressable onPress={() => selectMuscle(null)} accessibilityRole="button" hitSlop={8}>
              <Text style={[words(600), { fontSize: 12, color: colors.fuel }]}>Whole body</Text>
            </Pressable>
          ) : (
            <Text style={[words(400), styles.small]}>Tap a muscle</Text>
          )}
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {MUSCLE_GROUPS.map((g) => {
          const on = g.key === group;
          return (
            <Pressable
              key={g.key}
              onPress={() => selectGroup(g.key)}
              style={[styles.chip, on && styles.chipOn]}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}>
              <Text style={[words(600), { fontSize: 13, color: on ? colors.ink : colors.soft }]}>{g.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={styles.subChips}>
        {MUSCLE_SHAPES.filter((m) => muscleDef(m.id)?.group === group).map((m) => {
          const on = m.id === muscle;
          return (
            <Pressable
              key={m.id}
              onPress={() => selectMuscle(on ? null : m.id)}
              style={[styles.subChip, on && { borderColor: colors.text }]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}>
              <View style={[styles.dot, { backgroundColor: loadColor(load[m.id]) }]} />
              <Text style={[words(500), { fontSize: 12, color: on ? colors.text : colors.soft }]}>{m.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* The chosen muscle (or the whole group): its load over four weeks, then its exercises */}
      <View style={styles.section}>
        <Text style={[words(600), { fontSize: 15, color: colors.text }]}>{chartName} load, 4 weeks</Text>
        {trainedIt >= 2 ? (
          <LineChart
            points={series.map((p) => ({ day: p.day, value: p.load }))}
            format={(v) => `${Math.round(v)}`}
            title={`${chartName} load, last 4 weeks`}
            min={0}
            max={100}
            guides={[
              { value: 35, color: colors.middling, label: 'Working' },
              { value: 65, color: colors.low, label: 'Loaded' },
            ]}
            color={colors.load}
          />
        ) : (
          <Text style={[words(400), styles.empty]}>Train {chartName.toLowerCase()} to see load here.</Text>
        )}
      </View>
      <Link href={{ pathname: '/muscle/[group]', params: { group } }} asChild>
        <Pressable style={styles.banner} accessibilityRole="button">
          <Text style={[words(600), { flex: 1, fontSize: 15, color: colors.text }]}>
            See {groupName.toLowerCase()} workouts
          </Text>
          <Icon name="chevron" size={15} color={colors.yellow} strokeWidth={2.4} />
        </Pressable>
      </Link>
      <Pressable
        style={[styles.banner, { borderTopWidth: 0 }]}
        onPress={() => router.push({ pathname: '/workout/[id]', params: { id: 'new' } })}
        accessibilityRole="button">
        <Text style={[words(600), { flex: 1, fontSize: 15, color: colors.text }]}>Log a workout</Text>
        <Icon name="chevron" size={15} color={colors.yellow} strokeWidth={2.4} />
      </Pressable>

      <View>
        <Text style={[words(600), { fontSize: 15, color: colors.text, paddingBottom: 8 }]}>Past workouts</Text>
        {!loaded && !error ? <ActivityIndicator color={colors.fuel} style={{ marginTop: 12 }} /> : null}
        {error ? <Text style={[words(400), styles.small, { color: colors.low }]}>{error}</Text> : null}
        {loaded && !sessions.length ? <Text style={[words(400), styles.empty]}>Nothing logged yet.</Text> : null}
        {sessions.slice(0, 14).map((s) => {
          const names = [...new Set(s.gym_sets.map((x) => byId.get(x.exercise_id)?.name ?? x.exercise_id))];
          return (
            <Pressable
              key={s.id}
              onPress={() => router.push({ pathname: '/workout/[id]', params: { id: s.id } })}
              style={({ pressed }) => [styles.session, pressed && { opacity: 0.7 }]}
              accessibilityRole="button">
              <Text style={[words(500), { width: 92, fontSize: 14, color: colors.muted }]}>
                {dayWords(s.started_at)}
              </Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[words(500), { fontSize: 15, color: colors.text }]} numberOfLines={1}>
                  {s.name || names.slice(0, 2).join(', ') || 'Workout'}
                </Text>
                <Text style={[words(400), styles.small]} numberOfLines={1}>
                  {s.gym_sets.length} sets, {names.length} {names.length === 1 ? 'exercise' : 'exercises'}
                </Text>
              </View>
              <Icon name="chevron" size={15} color={colors.muted} strokeWidth={2.4} />
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8, paddingTop: 4 },
  page: { paddingHorizontal: 20, paddingBottom: 120, gap: 12 },
  title: { fontSize: 24, letterSpacing: -0.3, color: colors.text },
  // Plan session: a ruled row on the board with a yellow chevron.
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.rule,
  },
  // Sections are written on the board between rules; only the body sits in the dashed frame.
  card: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.rule,
    paddingVertical: 12,
    gap: 8,
  },
  bodyFrame: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.dash,
    borderRadius: 10,
    overflow: 'hidden',
  },
  legend: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  small: { fontSize: 11, color: colors.muted },
  chip: {
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 11,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipOn: { backgroundColor: colors.ember, borderColor: colors.ember },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  viewToggle: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 2,
    flexDirection: 'row',
    backgroundColor: colors.board,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    padding: 3,
  },
  viewBtn: { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 7 },
  viewBtnOn: { backgroundColor: colors.line },
  subChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  subChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  rankTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.raised, overflow: 'hidden' },
  rankFill: { height: 6, borderRadius: 3 },
  tile: {
    flex: 1,
    backgroundColor: colors.raised,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 2,
  },
  tileValue: { fontSize: 19, color: colors.text },
  empty: { fontSize: 13, lineHeight: 19, color: colors.muted, paddingVertical: 8 },
  session: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  divider: { borderTopWidth: 1, borderTopColor: colors.hairline },
  note: { fontSize: 11, lineHeight: 16, color: colors.muted },
});
