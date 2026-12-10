// Train: muscle load map, strength progress per muscle group, the suggested session,
// and your logged workouts.
import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FILL, GROUPS, MuscleMap, type Group } from '@/components/muscle-map';
import { Overline } from '@/components/ui';
import { groupStats, latestPlan, type Plan } from '@/lib/training';
import { useTraining } from '@/lib/use-training';
import { colors, numbers, words } from '@/theme/tokens';

function status(load: number) {
  if (load >= 65) return { text: 'Still loaded: rest it 1 to 2 more days', color: '#FF7A72' };
  if (load >= 35) return { text: 'Working: light work is fine', color: colors.carbs };
  return { text: 'Fresh: ready to train', color: colors.fuel };
}

function Sparkline({ series, label }: { series: number[]; label: string }) {
  if (series.length < 2) return null;
  const lo = Math.min(...series);
  const hi = Math.max(...series);
  const pts = series.map((v, i) => [8 + i * (310 / (series.length - 1)), 40 - ((v - lo) / (hi - lo || 1)) * 34]);
  const last = pts[pts.length - 1];
  return (
    <Svg width="100%" height={46} viewBox="0 0 326 46" preserveAspectRatio="none" accessibilityLabel={label}>
      <Polyline
        points={pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
        fill="none"
        stroke={colors.fuel}
        strokeWidth={2.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <Circle cx={last[0]} cy={last[1]} r={4} fill={colors.fuel} />
    </Svg>
  );
}

const fmtKg = (n: number) => `${Math.round(n).toLocaleString('en-US')} kg`;
const pct = (n: number | null) => (n == null ? null : `${n >= 0 ? '+' : ''}${n}%`);

export default function TrainScreen() {
  const insets = useSafeAreaInsets();
  const { byId, sessions, load, loaded, error, weight } = useTraining();
  const [group, setGroup] = useState<Group>('back');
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

  const g = GROUPS.find((x) => x.key === group)!;
  const stats = groupStats(g.muscles, sessions, byId, load, weight);
  const st = status(stats.load);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.ink }} contentContainerStyle={[styles.page, { paddingTop: insets.top + 12 }]}>
      <View style={{ gap: 2 }}>
        <Overline>Strength and muscle load</Overline>
        <Text style={[words(600), styles.title]} accessibilityRole="header">
          Train
        </Text>
      </View>

      <Link href="/plan" asChild>
        <Pressable style={styles.banner} accessibilityRole="button">
          <View style={{ flex: 1, gap: 2 }}>
            <Overline color={colors.fuel}>{plan ? 'Suggested session · today' : 'Suggested session'}</Overline>
            <Text style={[words(600), { fontSize: 15, color: colors.text }]}>
              {plan
                ? `${plan.name} · ${plan.duration_min} min · ${plan.exercises.length} exercises`
                : 'Plan today’s session from your recovery and muscle load'}
            </Text>
          </View>
          <Text style={[words(400), { fontSize: 20, color: colors.fuel }]}>›</Text>
        </Pressable>
      </Link>

      <View style={styles.card}>
        <View style={{ alignItems: 'center' }}>
          <MuscleMap load={load} selected={group} />
        </View>
        <View style={styles.legend}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {[
              [FILL.fresh, 'Fresh'],
              [FILL.working, 'Working'],
              [FILL.loaded, 'Loaded'],
            ].map(([c, l]) => (
              <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: c }} />
                <Text style={[words(400), styles.small]}>{l}</Text>
              </View>
            ))}
          </View>
          <Text style={[words(400), styles.small]}>Front · Back</Text>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {GROUPS.map((x) => {
          const on = x.key === group;
          return (
            <Pressable
              key={x.key}
              onPress={() => setGroup(x.key)}
              style={[styles.chip, on && styles.chipOn]}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}>
              <Text style={[words(600), { fontSize: 13, color: on ? colors.ink : colors.soft }]}>{x.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={[styles.card, { gap: 12, padding: 14 }]}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[words(600), { fontSize: 17, color: colors.text }]}>{g.label}</Text>
            <Text style={[words(400), { fontSize: 12, color: st.color }]}>{st.text}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[numbers, { fontSize: 30, lineHeight: 32, color: st.color }]}>{stats.load}</Text>
            <Text style={[words(400), styles.small]}>Load index</Text>
          </View>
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
              {stats.lift ? `${stats.lift.name} · best` : 'Best lift'}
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
        {stats.lift && stats.lift.series.length > 1 ? (
          <View style={{ gap: 4 }}>
            <Text style={[words(400), styles.small]}>{stats.lift.name}, estimated one-rep max, last 8 weeks</Text>
            <Sparkline
              series={stats.lift.series}
              label={`${stats.lift.name} went from ${stats.lift.series[0]} to ${stats.lift.best} kg`}
            />
          </View>
        ) : null}
      </View>

      <Pressable style={styles.cta} onPress={() => router.push({ pathname: '/workout/[id]', params: { id: 'new' } })} accessibilityRole="button">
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
                  {new Date(s.started_at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} ·{' '}
                  {s.gym_sets.length} sets · {names.length} {names.length === 1 ? 'exercise' : 'exercises'}
                </Text>
              </View>
              <Text style={[words(400), { fontSize: 18, color: colors.muted }]}>›</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[words(400), styles.note]}>
        The load index is an estimate from the sets you log: primary muscles count fully, secondary at half, fading over
        3 to 4 days (faster when WHOOP recovery is high).
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 16, paddingBottom: 32, gap: 12 },
  title: { fontSize: 24, letterSpacing: -0.3, color: colors.text },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.fuelDeep,
    borderWidth: 1,
    borderColor: colors.fuelBorder,
    borderRadius: 16,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hairline, borderRadius: 18, padding: 12, gap: 8 },
  legend: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  small: { fontSize: 11, color: colors.muted },
  chip: { borderRadius: 999, paddingVertical: 8, paddingHorizontal: 11, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  chipOn: { backgroundColor: colors.text, borderColor: colors.text },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  tile: { flex: 1, backgroundColor: colors.raised, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  tileValue: { fontSize: 19, color: colors.text },
  cta: { height: 50, borderRadius: 14, backgroundColor: colors.fuel, alignItems: 'center', justifyContent: 'center' },
  empty: { fontSize: 13, lineHeight: 19, color: colors.muted, paddingVertical: 8 },
  session: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  divider: { borderTopWidth: 1, borderTopColor: colors.hairline },
  note: { fontSize: 11, lineHeight: 16, color: colors.muted },
});
