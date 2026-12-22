// One exercise: the 3D demonstration with the worked muscles tinted (the screen's main thing), your
// history on it (always shown, with a Log it button; touch the chart to read a day), then how to do it,
// the mistakes to avoid, and where the work goes on the body. Opened from the session in the chat, a muscle's list and past workouts.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Box } from '@/components/box';
import { ExerciseLoad, HELP_COLOR, MAIN_COLOR } from '@/components/exercise-load';
import { Icon } from '@/components/icon';
import { LineChart } from '@/components/line-chart';
import { dayShort } from '@/components/metrics';
import { ExerciseScene } from '@/components/rig/exercise-scene';
import { RIG_MOVES } from '@/data/rig-moves';
import { catalogueEntry, isTimed } from '@/lib/catalogue';
import { DEMO } from '@/lib/demo';
import { exerciseHistory, type ExercisePoint } from '@/lib/exercise-history';
import { plainMuscles } from '@/lib/muscles';
import { useProfile } from '@/lib/profile';
import { recentSessions, type Session } from '@/lib/training';
import { useTraining } from '@/lib/use-training';
import { colors, numbers, screenTitle, words } from '@/theme/tokens';

type Measure = 'best' | 'e1rm' | 'volume' | 'bestReps' | 'totalReps';
const WEIGHTED: { key: Measure; label: string }[] = [
  { key: 'best', label: 'Best set' },
  { key: 'e1rm', label: 'Est. 1-rep max' },
  { key: 'volume', label: 'Volume' },
];
const BODYWEIGHT: { key: Measure; label: string }[] = [
  { key: 'bestReps', label: 'Best set' },
  { key: 'totalReps', label: 'Total reps' },
];

const fmtKg = (n: number) => `${Math.round(n * 10) / 10} kg`;
const NONE: string[] = [];

export default function ExerciseScreen() {
  const insets = useSafeAreaInsets();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { byId, sessions: recent, loaded } = useTraining();
  const { profile } = useProfile();
  // A year of this person's sessions, so a strength trend has room to show.
  const [year, setYear] = useState<Session[] | null>(null);
  useEffect(() => {
    recentSessions(365)
      .then(setYear)
      .catch(() => setYear(null));
  }, []);
  const sessions = year && (year.length || !DEMO) ? year : recent;
  const db = byId.get(id);
  const guide = catalogueEntry(id);
  const name = db?.name ?? guide?.name;
  const primary = guide?.primary ?? db?.primary_muscles ?? NONE;
  const secondary = guide?.secondary ?? db?.secondary_muscles ?? NONE;
  const muscles = { primary, secondary };
  const bodyweight = !!(db?.is_bodyweight ?? guide?.bodyweight);
  const [measure, setMeasure] = useState<Measure | null>(null);
  const options = bodyweight ? BODYWEIGHT : WEIGHTED;
  const chosen = measure && options.some((o) => o.key === measure) ? measure : options[0].key;
  const history: ExercisePoint[] = exerciseHistory(sessions, id);
  const value = (p: ExercisePoint): number | null =>
    chosen === 'volume'
      ? p.volume
      : chosen === 'bestReps'
        ? p.bestReps
        : chosen === 'totalReps'
          ? p.totalReps
          : p[chosen];
  const format = (v: number) => (chosen === 'bestReps' || chosen === 'totalReps' ? `${v} reps` : fmtKg(v));
  const move = RIG_MOVES[id];
  const label = options.find((o) => o.key === chosen)?.label ?? '';
  const latest = history.length ? value(history[history.length - 1]) : null;
  const first = history.length > 1 ? value(history[0]) : null;
  const change =
    latest != null && first != null && latest !== first
      ? `, ${latest > first ? 'up' : 'down'} ${format(Math.abs(latest - first))} since ${dayShort(history[0].day)}`
      : history.length
        ? `, ${dayShort(history[history.length - 1].day)}`
        : '';
  // Logging goes through the workout screen, with this exercise already added (exercises in the database only).
  const logIt = () => {
    const last = history[history.length - 1];
    const plan = [{ exercise_id: id, sets: 1, reps: last?.bestReps ?? 8, weight_kg: last?.best ?? null }];
    router.push({ pathname: '/workout/[id]', params: { id: 'new', plan: JSON.stringify(plan), name: name ?? '' } });
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace('/train'));

  return (
    <View style={[styles.page, { paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <Pressable style={styles.round} onPress={back} accessibilityRole="button" accessibilityLabel="Back">
          <Icon name="back" size={18} color={colors.text} strokeWidth={2.2} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 40 }]}>
        <Text style={screenTitle} accessibilityRole="header">
          {name ?? (loaded ? 'Exercise' : ' ')}
        </Text>
        {primary.length ? <Text style={[words(400), styles.sub]}>{plainMuscles(primary)}</Text> : null}

        {/* How it moves: the screen's one big thing */}
        {move ? (
          <Box style={styles.stage}>
            <View accessible accessibilityLabel={`${name}, shown in 3D, main muscles in red, helpers in orange`}>
              <ExerciseScene
                move={move}
                sex={profile?.sex === 'female' ? 'female' : 'male'}
                height={300}
                muscles={muscles}
              />
            </View>
            <View style={styles.legend} importantForAccessibility="no-hide-descendants">
              <Dot color={MAIN_COLOR} label="Main" />
              {secondary.length ? <Dot color={HELP_COLOR} label="Helping" /> : null}
            </View>
          </Box>
        ) : null}

        {/* History: always here; it fills in once the exercise is logged */}
        <Box>
          <Text style={[words(600), styles.head]}>History</Text>
          {latest != null ? (
            <View>
              <Text style={[numbers, styles.headline]}>{format(latest)}</Text>
              <Text style={[words(400), styles.faint]}>
                {label}
                {change}
              </Text>
            </View>
          ) : null}
          {history.length ? (
            <View style={styles.tabs} accessibilityRole="tablist">
              {options.map((o) => {
                const on = o.key === chosen;
                return (
                  <Pressable
                    key={o.key}
                    onPress={() => setMeasure(o.key)}
                    style={[styles.tab, on && styles.tabOn]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}>
                    <Text style={[words(600), { fontSize: 14, color: on ? colors.text : colors.muted }]}>
                      {o.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {/* Every logged day is a dot, joined by a line to show the trend; the grid shows even before the first */}
          <LineChart
            points={history.map((p) => ({ day: p.day, value: value(p), note: p.sets }))}
            format={format}
            title={`${name} history`}
            dots
            byDate
            grid
            height={history.length ? 140 : 100}
            empty={isTimed(id) ? 'Time and distance logging comes next.' : 'Log it once to start your history.'}
          />
          {db && !isTimed(id) ? (
            <Pressable
              onPress={logIt}
              style={({ pressed }) => [styles.log, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={`Log ${name}`}>
              <Text style={[words(600), styles.logText]}>Log it</Text>
            </Pressable>
          ) : null}
        </Box>

        {guide ? (
          <>
            <Box>
              <Text style={[words(600), styles.head]}>How to do it</Text>
              {guide.steps.map((s, i) => (
                <View key={s} style={styles.step}>
                  <Text style={[numbers, styles.stepNo]}>{i + 1}</Text>
                  <Text style={[words(400), styles.text]}>{s}</Text>
                </View>
              ))}
            </Box>
            <Box>
              <Text style={[words(600), styles.head]}>Common mistakes</Text>
              {guide.mistakes.map((m) => (
                <View key={m} style={styles.step}>
                  <View style={styles.mark} />
                  <Text style={[words(400), styles.text]}>{m}</Text>
                </View>
              ))}
            </Box>
            <ExerciseLoad
              name={name ?? ''}
              primary={guide.primary}
              secondary={guide.secondary}
              sex={profile?.sex === 'female' ? 'female' : 'male'}
            />
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Dot({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.dotRow}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[words(400), styles.faint]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.board },
  header: { paddingHorizontal: 20, paddingBottom: 4 },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.rule,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { paddingHorizontal: 20, gap: 12 },
  sub: { fontSize: 15, color: colors.muted, marginTop: -6 },
  stage: { padding: 0, paddingBottom: 12, overflow: 'hidden' },
  legend: { flexDirection: 'row', gap: 16, paddingHorizontal: 16 },
  dotRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  head: { fontSize: 15, color: colors.chalk },
  tabs: { flexDirection: 'row', gap: 18, borderBottomWidth: 1, borderBottomColor: colors.boxLine },
  tab: { paddingVertical: 8, borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  tabOn: { borderBottomColor: colors.yellow },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stepNo: { width: 16, fontSize: 15, lineHeight: 21, color: colors.chalkDim },
  mark: { width: 8, height: 2, borderRadius: 1, marginTop: 10, marginRight: 4, backgroundColor: colors.chalkDim },
  text: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.chalkSoft },
  faint: { fontSize: 13, color: colors.chalkDim },
  headline: { fontSize: 28, color: colors.chalk },
  log: {
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.yellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logText: { fontSize: 16, color: colors.board },
});
