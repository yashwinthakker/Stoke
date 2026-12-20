// Train: muscle load map, strength progress per muscle group, the suggested session,
// and your logged workouts.
import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Body3D, type BodyView } from '@/components/body3d';
import { LOAD_COLORS, loadColor, MUSCLE_SHAPES } from '@/components/body3d/model';
import { GROUPS, type Group } from '@/components/muscle-map';
import { Icon } from '@/components/icon';
import { Overline } from '@/components/ui';
import { GROUPS as MUSCLE_GROUPS, muscleDef, type GroupKey } from '@/lib/muscles';
import {
  exercisesThatBuild,
  groupStats,
  hoursUntilFresh,
  latestPlan,
  muscleLoadHistory,
  recentExercisesFor,
  setTarget,
  weeklySets,
  type Exercise,
  type Plan,
  type Session,
} from '@/lib/training';
import { useProfile } from '@/lib/profile';
import { useTraining } from '@/lib/use-training';
import { colors, numbers, words, screenTitle } from '@/theme/tokens';

function status(load: number) {
  if (load >= 65) return { text: 'Still loaded: rest it 1 to 2 more days', color: colors.low };
  if (load >= 35) return { text: 'Working: light work is fine', color: colors.carbs };
  return { text: 'Fresh: ready to train', color: colors.good };
}

const fmtKg = (n: number) => `${Math.round(n).toLocaleString('en-US')} kg`;
const pct = (n: number | null) => (n == null ? null : `${n >= 0 ? '+' : ''}${n}%`);

const groupOf = (m: string | null): Group => GROUPS.find((g) => m && g.muscles.includes(m))?.key ?? 'back';

/** A muscle's load index day by day, with the "working" (35) and "loaded" (65) lines. */
function LoadChart({ series }: { series: { day: string; load: number }[] }) {
  const W = 326;
  const H = 110;
  const x = (i: number) => 8 + (i * (W - 16)) / Math.max(1, series.length - 1);
  const y = (v: number) => H - 8 - (v / 100) * (H - 16);
  const last = series[series.length - 1];
  const first = series[0];
  const label = (d: string) =>
    new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return (
    <View style={{ gap: 4 }}>
      <Svg
        width="100%"
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        accessibilityLabel={`Load over ${series.length} days, now ${last?.load ?? 0}`}>
        <Line x1={8} x2={W - 8} y1={y(65)} y2={y(65)} stroke={colors.low} strokeDasharray="4 4" strokeWidth={1} />
        <Line x1={8} x2={W - 8} y1={y(35)} y2={y(35)} stroke={colors.middling} strokeDasharray="4 4" strokeWidth={1} />
        <Polyline
          points={series.map((p, i) => `${x(i).toFixed(1)},${y(p.load).toFixed(1)}`).join(' ')}
          fill="none"
          stroke={colors.fuel}
          strokeWidth={2.2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {last ? <Circle cx={x(series.length - 1)} cy={y(last.load)} r={4} fill={loadColor(last.load)} /> : null}
      </Svg>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={[words(400), styles.small]}>{first ? label(first.day) : ''}</Text>
        <Text style={[words(400), styles.small]}>Dashed lines: working 35, loaded 65</Text>
        <Text style={[words(400), styles.small]}>Today</Text>
      </View>
    </View>
  );
}

function MuscleCard({
  muscle,
  load,
  sessions,
  byId,
  catalogue,
  weight,
  recovery,
}: {
  catalogue: Exercise[];
  muscle: string;
  load: Record<string, number>;
  sessions: Session[];
  byId: Map<string, Exercise>;
  weight: number | null;
  recovery: number | null;
}) {
  const shape = MUSCLE_SHAPES.find((m) => m.id === muscle);
  if (!shape) return null;
  const idx = load[muscle] ?? 0;
  const st = status(idx);
  const series = muscleLoadHistory(muscle, sessions, byId, weight, 28);
  const stats = groupStats([muscle], sessions, byId, load, weight);
  const exercises = recentExercisesFor(muscle, sessions, byId);
  const hours = hoursUntilFresh(idx, recovery);
  const sets = weeklySets(muscle, sessions, byId);
  const [lo, hi] = setTarget(muscle);
  const builders = exercisesThatBuild(muscle, catalogue).slice(0, 4);
  const setsColor = sets >= lo ? colors.fuel : sets > 0 ? colors.carbs : colors.muted;
  const fresh =
    hours <= 0
      ? 'Ready to train'
      : hours < 24
        ? `Fresh in about ${Math.ceil(hours)} h`
        : `Fresh in about ${(hours / 24).toFixed(1)} days`;
  return (
    <View style={[styles.card, { gap: 12, paddingVertical: 14 }]}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[words(600), { fontSize: 17, color: colors.text }]}>{shape.label}</Text>
          <Text style={[words(400), styles.small]}>{muscleDef(muscle)?.note}</Text>
          <Text style={[words(400), { fontSize: 12, color: st.color }]}>{st.text}</Text>
          {hours > 0 ? <Text style={[words(400), styles.small]}>{fresh}</Text> : null}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[numbers, { fontSize: 30, lineHeight: 32, color: st.color }]}>{idx}</Text>
          <Text style={[words(400), styles.small]}>Load index</Text>
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={[words(600), { fontSize: 13, color: colors.text }]}>Load, last 4 weeks</Text>
        <LoadChart series={series} />
      </View>
      <View style={{ gap: 6 }}>
        <View style={[styles.rowBetween, { alignItems: 'baseline' }]}>
          <Text style={[words(600), { fontSize: 13, color: colors.text }]}>Hard sets this week</Text>
          <Text style={[numbers, { fontSize: 18, color: setsColor }]}>
            {sets}
            <Text style={[words(400), { fontSize: 12, color: colors.muted }]}>
              {' '}
              / {lo}–{hi} for growth
            </Text>
          </Text>
        </View>
        <View style={styles.rankTrack}>
          <View
            style={[styles.rankFill, { width: `${Math.min(100, (sets / hi) * 100)}%`, backgroundColor: setsColor }]}
          />
        </View>
        <Text style={[words(400), styles.small]}>
          {sets >= hi
            ? 'At the top of the usual range: more sets now mostly add fatigue.'
            : sets >= lo
              ? 'In the usual growth range for this muscle.'
              : `Below the usual range. Main-muscle sets count 1, helper sets count half.`}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={styles.tile}>
          <Text style={[words(400), styles.small]}>Weekly volume</Text>
          <Text style={[numbers, styles.tileValue]}>{fmtKg(stats.weeklyVolume)}</Text>
          <Text style={[words(400), { fontSize: 11, color: colors.fuel }]}>
            {pct(stats.volumeChangePct) ? `${pct(stats.volumeChangePct)} vs 4 weeks ago` : 'No comparison yet'}
          </Text>
        </View>
        <View style={styles.tile}>
          <Text style={[words(400), styles.small]} numberOfLines={1}>
            {stats.lift ? `${stats.lift.name}, best` : 'Best lift'}
          </Text>
          <Text style={[numbers, styles.tileValue]}>{stats.lift ? fmtKg(stats.lift.best) : '–'}</Text>
          <Text style={[words(400), { fontSize: 11, color: colors.fuel }]}>
            {stats.lift
              ? pct(stats.lift.changePct)
                ? `${pct(stats.lift.changePct)} in 8 weeks`
                : 'Trend shows after 2 weeks'
              : 'Log it to track it'}
          </Text>
        </View>
      </View>
      <View style={{ gap: 4 }}>
        <Text style={[words(600), { fontSize: 13, color: colors.text }]}>Best exercises for it</Text>
        <Text style={[words(400), { fontSize: 13, color: colors.soft }]}>
          {builders.length
            ? builders.map((e) => e.name).join(', ')
            : 'No exercise in the list targets it directly yet.'}
        </Text>
      </View>
      <View style={{ gap: 4 }}>
        <Text style={[words(600), { fontSize: 13, color: colors.text }]}>Worked by, last 2 weeks</Text>
        {exercises.length ? (
          exercises.slice(0, 5).map((e) => (
            <Text key={e.name} style={[words(400), { fontSize: 13, color: colors.soft }]}>
              {e.name}, {e.sets} {e.sets === 1 ? 'set' : 'sets'}
              {e.primary ? '' : ' (helper muscle, counts half)'}
            </Text>
          ))
        ) : (
          <Text style={[words(400), styles.small]}>Nothing logged for this muscle in the last 2 weeks.</Text>
        )}
      </View>
    </View>
  );
}

export default function TrainScreen() {
  const insets = useSafeAreaInsets();
  const { byId, exercises: catalogue, sessions, load, loaded, error, weight, recovery, reload } = useTraining();
  const [muscle, setMuscle] = useState<string | null>(null);
  const [group, setGroup] = useState<GroupKey>('chest');
  const [view, setView] = useState<BodyView>('load');
  const { profile } = useProfile();
  const [openedAt] = useState(() => Date.now());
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

  useFocusEffect(
    useCallback(() => {
      let active = true;
      latestPlan().then((p) => active && setPlan(p));
      return () => {
        active = false;
      };
    }, []),
  );

  const ranked = MUSCLE_SHAPES.map((m) => ({ id: m.id, label: m.label, load: load[m.id] ?? 0 })).sort(
    (a, b) => b.load - a.load,
  );
  // Trainer check: big muscles under 10 hard sets this week, once there's recent training.
  const trainedRecently = sessions.some((s) => openedAt - Date.parse(s.started_at) < 14 * 86_400_000);
  const behind = trainedRecently
    ? MUSCLE_SHAPES.map((m) => ({
        id: m.id,
        label: m.label,
        sets: weeklySets(m.id, sessions, byId),
        lo: setTarget(m.id)[0],
      }))
        .filter((m) => m.lo >= 10 && m.sets < m.lo)
        .sort((a, b) => a.sets - b.sets)
        .slice(0, 5)
    : [];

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

      <Link href="/plan" asChild>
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

      {muscle ? (
        <MuscleCard
          muscle={muscle}
          load={load}
          sessions={sessions}
          byId={byId}
          catalogue={catalogue}
          weight={weight}
          recovery={recovery}
        />
      ) : (
        <View style={[styles.card, { gap: 10, paddingVertical: 14 }]}>
          <Text style={[words(600), { fontSize: 15, color: colors.text }]}>Most loaded right now</Text>
          {ranked
            .filter((m) => m.load > 0)
            .slice(0, 4)
            .map((m) => (
              <Pressable key={m.id} onPress={() => setMuscle(m.id)} style={styles.rankRow} accessibilityRole="button">
                <Text style={[words(500), { flex: 1, fontSize: 14, color: colors.text }]}>{m.label}</Text>
                <View style={styles.rankTrack}>
                  <View
                    style={[styles.rankFill, { width: `${Math.max(2, m.load)}%`, backgroundColor: loadColor(m.load) }]}
                  />
                </View>
                <Text style={[numbers, { width: 30, textAlign: 'right', fontSize: 16, color: colors.text }]}>
                  {m.load}
                </Text>
              </Pressable>
            ))}
          {behind.length ? (
            <View style={{ gap: 4, marginTop: 4 }}>
              <Text style={[words(600), { fontSize: 13, color: colors.text }]}>
                Behind this week (under 10 hard sets)
              </Text>
              {behind.map((m) => (
                <Pressable key={m.id} onPress={() => selectMuscle(m.id)} accessibilityRole="button">
                  <Text style={[words(400), { fontSize: 13, color: colors.soft }]}>
                    {m.label}, {m.sets} {m.sets === 1 ? 'set' : 'sets'}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {!ranked.some((m) => m.load > 0) ? (
            <Text style={[words(400), styles.empty]}>
              Everything is fresh. Log a workout and the body lights up where you trained.
            </Text>
          ) : null}
        </View>
      )}

      <Pressable
        style={styles.cta}
        onPress={() => router.push({ pathname: '/workout/[id]', params: { id: 'new' } })}
        accessibilityRole="button">
        <Text style={[words(700), { fontSize: 16, color: colors.ink }]}>Log a workout</Text>
      </Pressable>

      <View style={{ gap: 2 }}>
        <Overline>Recent workouts</Overline>
        {!loaded && !error ? <ActivityIndicator color={colors.fuel} style={{ marginTop: 12 }} /> : null}
        {error ? <Text style={[words(400), styles.small, { color: colors.recoveryMid }]}>{error}</Text> : null}
        {loaded && !sessions.length ? (
          <Text style={[words(400), styles.empty]}>
            No workouts logged yet. Log one and your muscle map and strength progress fill in from it.
          </Text>
        ) : null}
        {sessions.slice(0, 8).map((s, i) => {
          const names = [...new Set(s.gym_sets.map((x) => byId.get(x.exercise_id)?.name ?? x.exercise_id))];
          return (
            <Pressable
              key={s.id}
              onPress={() => router.push({ pathname: '/workout/[id]', params: { id: s.id } })}
              style={({ pressed }) => [styles.session, i > 0 && styles.divider, pressed && { opacity: 0.7 }]}
              accessibilityRole="button">
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[words(500), { fontSize: 14, color: colors.text }]} numberOfLines={1}>
                  {s.name || names.slice(0, 2).join(', ') || 'Workout'}
                </Text>
                <Text style={[words(400), styles.small]} numberOfLines={1}>
                  {new Date(s.started_at).toLocaleDateString('en-GB', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                  })}
                  , {s.gym_sets.length} sets, {names.length} {names.length === 1 ? 'exercise' : 'exercises'}
                </Text>
              </View>
              <Icon name="chevron" size={15} color={colors.muted} strokeWidth={2.4} />
            </Pressable>
          );
        })}
      </View>

      <Text style={[words(400), styles.note]}>
        The load index is an estimate from the sets you log: primary muscles count fully, secondary at half, fading over
        3 to 4 days (faster when your readiness is high).
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
  cta: { height: 50, borderRadius: 14, backgroundColor: colors.fuel, alignItems: 'center', justifyContent: 'center' },
  empty: { fontSize: 13, lineHeight: 19, color: colors.muted, paddingVertical: 8 },
  session: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  divider: { borderTopWidth: 1, borderTopColor: colors.hairline },
  note: { fontSize: 11, lineHeight: 16, color: colors.muted },
});
