// Today's session as a checklist inside the Coach chat. Tick each set as you do it (ticks are saved
// as you go); Done (or saying "done") logs the ticked sets as the workout. Tapping an exercise
// opens its page. After the coach changes the session only the newest version shows.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, Path, Svg } from '@/components/icon';
import { tickKey, type SetEdits, type Ticks } from '@/lib/session-chat';
import type { Plan } from '@/lib/training';
import { colors, numbers, words } from '@/theme/tokens';

export type SessionMeta = {
  ticks?: Ticks;
  /** Sets corrected by a long-press: what was actually done. */
  sets?: SetEdits;
  changes?: string[];
  session_id?: string | null;
  replaces?: string;
};

/** One set: 44 pt, the target reps written inside until it's ticked. */
function Tick({
  on,
  reps,
  onPress,
  onLongPress,
  label,
}: {
  on: boolean;
  reps: number;
  onPress: () => void;
  onLongPress: () => void;
  label: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityHint="Touch and hold to change the reps or weight"
      style={[styles.box, on && styles.boxOn]}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}>
      {on ? (
        <Svg width={18} height={18} viewBox="0 0 24 24">
          <Path d="M4 12.5l5.5 5.5L20 6" stroke={colors.board} strokeWidth={3.4} fill="none" strokeLinecap="round" />
        </Svg>
      ) : (
        <Text style={[numbers, { fontSize: 15, color: colors.chalkFaint }]}>{reps}</Text>
      )}
    </Pressable>
  );
}

export function SessionCard({
  plan,
  meta,
  names,
  latest,
  busy,
  onTick,
  onCorrect,
  onDone,
}: {
  plan: Plan;
  meta: SessionMeta | null;
  names: Map<string, string>;
  /** Only the newest version shows. */
  latest: boolean;
  busy: boolean;
  onTick: (key: string) => void;
  /** Long-press a set to say what was actually done. */
  onCorrect: (key: string, reps: number, kg: number | null) => void;
  onDone: () => void;
}) {
  if (!latest) return null; // only the newest version shows; the chat says what changed
  const ticks = meta?.ticks ?? {};
  const logged = !!meta?.session_id;
  const total = plan.exercises.reduce((a, e) => a + e.sets, 0);
  const done = Object.keys(ticks).length;
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={[words(600), { fontSize: 15, color: colors.text, flex: 1 }]}>
          {plan.name}, {plan.duration_min} min
        </Text>
        <Text style={[numbers, { fontSize: 17, color: done ? colors.yellow : colors.muted }]}>
          {done}/{total}
        </Text>
      </View>
      {meta?.changes?.length ? (
        <Text style={[words(400), { fontSize: 13, lineHeight: 18, color: colors.soft }]}>
          Changed: {meta.changes.join(', ')}
        </Text>
      ) : null}
      {plan.exercises.map((e) => {
        const name = names.get(e.exercise_id) ?? e.exercise_id;
        return (
          <View key={e.exercise_id} style={styles.row}>
            <Pressable
              onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: e.exercise_id } })}
              style={styles.nameRow}
              accessibilityRole="link"
              accessibilityLabel={`${name}, open its page`}>
              <View style={{ flex: 1 }}>
                <Text style={[words(500), { fontSize: 15, color: colors.text }]}>{name}</Text>
                <Text style={[words(400), { fontSize: 13, color: colors.muted }]}>
                  {e.sets} × {e.reps}
                  {e.weight_kg ? ` at ${e.weight_kg} kg` : ''}
                  {/^[+]/.test(e.change) ? <Text style={{ color: colors.good }}>{`  ${e.change}`}</Text> : null}
                </Text>
              </View>
              <Icon name="chevron" size={14} color={colors.muted} strokeWidth={2.4} />
            </Pressable>
            {!logged ? (
              <View style={styles.boxes}>
                {Array.from({ length: e.sets }, (_, i) => {
                  const key = tickKey(e.exercise_id, i + 1);
                  return (
                    <Tick
                      key={key}
                      reps={meta?.sets?.[key]?.reps ?? e.reps}
                      on={!!ticks[key]}
                      onPress={() => onTick(key)}
                      onLongPress={() => onCorrect(key, e.reps, e.weight_kg)}
                      label={`${name}, set ${i + 1}`}
                    />
                  );
                })}
              </View>
            ) : null}
          </View>
        );
      })}
      {logged ? (
        <Pressable
          onPress={() => router.push({ pathname: '/workout/[id]', params: { id: meta!.session_id! } })}
          accessibilityRole="button">
          <Text style={[words(600), { fontSize: 14, color: colors.yellow }]}>Logged. Open workout</Text>
        </Pressable>
      ) : (
        <Pressable
          onPress={onDone}
          disabled={!done || busy}
          style={[styles.done, (!done || busy) && { opacity: 0.45 }]}
          accessibilityRole="button">
          <Text style={[words(700), { fontSize: 15, color: colors.board }]}>
            {done ? `Done, log ${done} ${done === 1 ? 'set' : 'sets'}` : 'Tick sets as you go'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Today's session is the Coach screen's main thing, so it gets the dashed frame.
  card: {
    alignSelf: 'stretch',
    gap: 10,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.dash,
  },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  row: { gap: 8, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.rule },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  boxes: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  box: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.dash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.yellow, borderColor: colors.yellow },
  done: {
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.yellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
