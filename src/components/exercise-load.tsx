// Where an exercise's work goes: Train's 3D body with the worked muscles lit (main in Train's "loaded"
// red, helpers in its "working" orange), the shares as a list (a muscle's heads counted once), and a
// two-line note on where the numbers come from. Drag to turn the body; tap a muscle for its share.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Body3D } from '@/components/body3d';
import { LOAD_COLORS } from '@/components/body3d/model';
import { Box } from '@/components/box';
import { MuscleMap } from '@/components/muscle-map';
import { loadShare, MUSCLE_NAME, shareByPart } from '@/lib/load-share';
import { muscleLabel } from '@/lib/muscles';
import { colors, numbers, words } from '@/theme/tokens';

export const MAIN_COLOR = LOAD_COLORS.loaded;
export const HELP_COLOR = LOAD_COLORS.working;

/** Muscles on the back of the body: when most of an exercise's main work is here, the body starts turned round. */
const BACK = new Set([
  'lats',
  'mid_back',
  'traps',
  'rear_delts',
  'lower_back',
  'glutes_max',
  'glutes_med',
  'hamstrings_outer',
  'hamstrings_inner',
  'triceps_long',
  'triceps_lateral',
  'calves',
  'soleus',
]);

export function ExerciseLoad({
  name,
  primary,
  secondary,
  sex,
}: {
  name: string;
  primary: string[];
  secondary: string[];
  sex: 'male' | 'female';
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const rows = loadShare(primary, secondary);
  if (!rows.length) return null;
  const top = Math.max(...rows.map((r) => r.pct));
  const nameOf = (key: string) => MUSCLE_NAME[key] ?? muscleLabel(key);
  const rowOf = new Map(rows.flatMap((r) => r.parts.map((p) => [p, r])));
  const said = rows.map((r) => `${nameOf(r.key)} ${r.pct}%`).join(', ');
  const fromBehind = primary.filter((m) => BACK.has(m)).length > primary.length / 2;

  return (
    <>
      <Box>
        <Text style={[words(600), styles.head]}>Where the work goes</Text>
        <View accessible accessibilityLabel={`${name}: ${said}`}>
          <Body3D
            load={{}}
            selected={picked}
            onSelect={(id) => setPicked((p) => (p === id ? null : id))}
            height={340}
            sex={sex}
            startFacing={fromBehind ? 'back' : 'front'}
            tint={(id) => {
              const r = rowOf.get(id);
              return r
                ? { color: r.main ? MAIN_COLOR : HELP_COLOR, strength: r.main ? 1 : 0.85 }
                : { color: colors.chalkFaint, strength: 0 };
            }}
            describe={(id) => {
              const r = rowOf.get(id);
              return r
                ? { text: `${nameOf(r.key)}, ${r.pct}%`, color: r.main ? MAIN_COLOR : HELP_COLOR }
                : { text: `${muscleLabel(id)}, not worked`, color: colors.chalkFaint };
            }}
            fallback={
              <MuscleMap
                load={shareByPart(rows)}
                fill={(v) => (v == null || !v ? colors.frame : v >= top ? MAIN_COLOR : HELP_COLOR)}
                width={320}
              />
            }
          />
        </View>
        <View importantForAccessibility="no-hide-descendants">
          {rows.map((r) => (
            <View key={r.key} style={styles.row}>
              <Text style={[words(400), styles.muscle]} numberOfLines={1}>
                {nameOf(r.key)}
              </Text>
              <View style={styles.track}>
                <View
                  style={[
                    styles.bar,
                    { width: `${(r.pct / top) * 100}%`, backgroundColor: r.main ? MAIN_COLOR : HELP_COLOR },
                  ]}
                />
              </View>
              <Text style={[numbers, styles.pct]}>{r.pct}%</Text>
            </View>
          ))}
        </View>
      </Box>
      <Box tint={colors.boardHigh} style={styles.noteBox}>
        <Text style={[words(400), styles.note]}>
          %: main muscle 1 set, helpers ½ (Pelland 2024, preprint). Which muscles help is our call.
        </Text>
        <Text style={[words(400), styles.note]}>
          Load Index: your weight × reps on this split, fading as you recover. The fade is our estimate.
        </Text>
      </Box>
    </>
  );
}

const styles = StyleSheet.create({
  head: { fontSize: 15, color: colors.chalk },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 3 },
  muscle: { width: 168, fontSize: 14, color: colors.chalkSoft },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.boxLine, overflow: 'hidden' },
  bar: { height: 6, borderRadius: 3 },
  pct: { width: 40, textAlign: 'right', fontSize: 14, color: colors.chalk },
  noteBox: { paddingVertical: 10, gap: 4 },
  note: { fontSize: 12, lineHeight: 17, color: colors.chalkDim },
});
