// One exercise: a chalk stick figure doing it (the screen's main thing), your history on it over the
// last year (touch the chart to read a day), and how to do it well. Opened from the session in the
// chat, a muscle's list and past workouts.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { LineChart } from '@/components/line-chart';
import { dayShort } from '@/components/metrics';
import { StickFigure } from '@/components/stick-figure';
import { tintFor } from '@/lib/exercise-tint';
import { moveFor } from '@/data/exercise-moves';
import { exerciseHistory, type ExercisePoint } from '@/lib/exercise-history';
import { DEMO } from '@/lib/demo';
import { plainMuscles } from '@/lib/muscles';
import { recentSessions, type Session } from '@/lib/training';
import { useTraining } from '@/lib/use-training';
import { colors, numbers, screenTitle, words } from '@/theme/tokens';

type Measure = 'best' | 'e1rm' | 'volume' | 'bestReps' | 'totalReps';
const WEIGHTED: { key: Measure; label: string }[] = [
  { key: 'best', label: 'Best set' },
  { key: 'e1rm', label: '1-rep max' },
  { key: 'volume', label: 'Volume' },
];
const BODYWEIGHT: { key: Measure; label: string }[] = [
  { key: 'bestReps', label: 'Best set' },
  { key: 'totalReps', label: 'Total reps' },
];

const fmtKg = (n: number) => `${Math.round(n * 10) / 10} kg`;

export default function ExerciseScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { byId, sessions: recent, load, loaded } = useTraining();
  // A year of this person's sessions, so a strength trend has room to show.
  const [year, setYear] = useState<Session[] | null>(null);
  useEffect(() => {
    recentSessions(365)
      .then(setYear)
      .catch(() => setYear(null));
  }, []);
  const sessions = year && (year.length || !DEMO) ? year : recent;
  const ex = byId.get(id ?? '');
  const bodyweight = !!ex?.is_bodyweight;
  const [measure, setMeasure] = useState<Measure | null>(null);
  const options = bodyweight ? BODYWEIGHT : WEIGHTED;
  const chosen = measure && options.some((o) => o.key === measure) ? measure : options[0].key;
  const history: ExercisePoint[] = ex ? exerciseHistory(sessions, ex.id) : [];
  const value = (p: ExercisePoint): number | null =>
    chosen === 'volume'
      ? p.volume
      : chosen === 'bestReps'
        ? p.bestReps
        : chosen === 'totalReps'
          ? p.totalReps
          : p[chosen];
  const format = (v: number) => (chosen === 'bestReps' || chosen === 'totalReps' ? `${v} reps` : fmtKg(v));
  const move = ex ? moveFor(ex) : null;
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
          {ex?.name ?? (loaded ? 'Exercise' : ' ')}
        </Text>
        {ex ? <Text style={[words(400), styles.sub]}>{plainMuscles(ex.primary_muscles)}</Text> : null}

        {/* How it moves: the screen's one frame, and all there is on day one */}
        {move && ex ? (
          <View style={styles.frame} accessible accessibilityLabel={`${ex.name}, shown by a stick figure`}>
            <StickFigure move={move} size={240} tint={tintFor(ex, load)} />
          </View>
        ) : null}

        {/* History: a chart from two sessions; one session is just its numbers */}
        {history.length >= 2 ? (
          <>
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
            <LineChart
              points={history.map((p) => ({ day: p.day, value: value(p), note: p.sets }))}
              format={format}
              title={`${ex?.name} history`}
            />
          </>
        ) : history.length === 1 ? (
          <View style={{ gap: 2, paddingVertical: 8 }}>
            <Text style={[numbers, { fontSize: 32, color: colors.chalk }]}>{history[0].top}</Text>
            <Text style={[words(400), { fontSize: 13, color: colors.chalkFaint }]}>{dayShort(history[0].day)}</Text>
          </View>
        ) : null}

        {/* How to do it */}
        {move ? (
          <View style={styles.list}>
            {move.cues.map((c) => (
              <View key={c} style={styles.rule}>
                <Text style={[words(400), styles.cue]}>{c}</Text>
              </View>
            ))}
            <View style={styles.rule}>
              <Text style={[words(400), styles.cue, { color: colors.middling }]}>Avoid: {move.mistake}</Text>
            </View>
          </View>
        ) : null}
      </ScrollView>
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
  body: { paddingHorizontal: 20, gap: 14 },
  sub: { fontSize: 15, color: colors.muted, marginTop: -8 },
  tabs: { flexDirection: 'row', gap: 18, borderBottomWidth: 1, borderBottomColor: colors.rule, marginTop: 8 },
  tab: { paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  tabOn: { borderBottomColor: colors.yellow },
  frame: {
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.dash,
  },
  list: { borderTopWidth: 1, borderTopColor: colors.rule },
  rule: { paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.rule },
  cue: { fontSize: 15, lineHeight: 21, color: colors.chalkSoft },
});
