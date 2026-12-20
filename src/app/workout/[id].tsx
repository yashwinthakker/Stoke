// Log or edit a gym session: exercises, then sets of weight x reps.
// Opened as /workout/new (optionally with a suggested plan) or /workout/<session id>.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { VoiceWorkout, type VoiceBlock } from '@/components/voice-workout';
import { Overline } from '@/components/ui';
import {
  deleteSession,
  exerciseCatalogue,
  getSession,
  muscleLabel,
  recentSessions,
  saveSession,
  type Exercise,
  type GymSet,
  type Session,
} from '@/lib/training';
import { colors, numbers, radius, words } from '@/theme/tokens';

// `done`: sets from a suggested plan start as planned and only count once ticked.
type SetRow = { key: string; weight: string; reps: string; done: boolean };
type Block = { key: string; exerciseId: string; sets: SetRow[] };
export type PlanItem = { exercise_id: string; sets: number; reps: number; weight_kg: number | null };

let seq = 0;
const k = () => `k${seq++}`;
const blankSet = (from?: SetRow): SetRow => ({
  key: k(),
  weight: from?.weight ?? '',
  reps: from?.reps ?? '',
  done: true,
});

function lastTime(exerciseId: string, sessions: Session[], skipId?: string): string | null {
  for (const s of sessions) {
    if (s.id === skipId) continue;
    const sets = s.gym_sets.filter((x) => x.exercise_id === exerciseId && x.reps);
    if (!sets.length) continue;
    const top = sets.reduce((a, b) => ((b.weight_kg ?? 0) > (a.weight_kg ?? 0) ? b : a));
    const date = new Date(s.started_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    return `Last time (${date}): ${sets.length} × ${top.reps}${top.weight_kg ? `, ${top.weight_kg} kg` : ''}`;
  }
  return null;
}

function Picker({
  visible,
  exercises,
  onPick,
  onClose,
}: {
  visible: boolean;
  exercises: Exercise[];
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const shown = exercises.filter((e) => {
    const s = q.trim().toLowerCase();
    if (!s) return true;
    return e.name.toLowerCase().includes(s) || e.primary_muscles.some((m) => muscleLabel(m).toLowerCase().includes(s));
  });
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.page, { paddingTop: Platform.OS === 'ios' ? 16 : insets.top + 16 }]}>
        <View style={[styles.header, { paddingHorizontal: 16 }]}>
          <Text style={[words(600), { flex: 1, fontSize: 20, color: colors.text }]}>Add exercise</Text>
          <Pressable style={styles.round} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
            <Icon name="close" size={16} color={colors.text} strokeWidth={2.2} />
          </Pressable>
        </View>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search, e.g. squat or back"
          placeholderTextColor={colors.placeholder}
          style={[words(400), styles.search]}
          autoFocus
          accessibilityLabel="Search exercises"
        />
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled">
          {shown.map((e) => (
            <Pressable
              key={e.id}
              onPress={() => {
                onPick(e.id);
                setQ('');
              }}
              style={({ pressed }) => [styles.pickRow, pressed && { opacity: 0.6 }]}
              accessibilityRole="button">
              <Text style={[words(500), { fontSize: 15, color: colors.text }]}>{e.name}</Text>
              <Text style={[words(400), { fontSize: 12, color: colors.muted }]}>
                {e.primary_muscles.map(muscleLabel).join(', ')}
              </Text>
            </Pressable>
          ))}
          {!shown.length ? (
            <Text style={[words(400), { color: colors.muted, paddingVertical: 16 }]}>No match.</Text>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

export default function WorkoutScreen() {
  const { id, plan, name: planName } = useLocalSearchParams<{ id: string; plan?: string; name?: string }>();
  const insets = useSafeAreaInsets();
  const isNew = id === 'new';
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [history, setHistory] = useState<Session[]>([]);
  const [name, setName] = useState(planName ?? '');
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [startedAt, setStartedAt] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [picking, setPicking] = useState(false);
  const [talking, setTalking] = useState(false);
  const [typing, setTyping] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const [cat, hist, existing] = await Promise.all([
        exerciseCatalogue(),
        recentSessions(120),
        isNew ? Promise.resolve(null) : getSession(id),
      ]);
      if (!active) return;
      setExercises(cat);
      setHistory(hist);
      if (existing) {
        setName(existing.name ?? '');
        setStartedAt(existing.started_at);
        const map = new Map<string, Block>();
        for (const s of [...existing.gym_sets].sort((a, b) => a.set_number - b.set_number)) {
          const b = map.get(s.exercise_id) ?? { key: k(), exerciseId: s.exercise_id, sets: [] };
          b.sets.push({
            key: k(),
            weight: s.weight_kg ? String(s.weight_kg) : '',
            reps: s.reps ? String(s.reps) : '',
            done: true,
          });
          map.set(s.exercise_id, b);
        }
        setBlocks([...map.values()]);
      } else if (plan) {
        try {
          const items = JSON.parse(plan) as PlanItem[];
          setBlocks(
            items
              .filter((p) => cat.some((e) => e.id === p.exercise_id))
              .map((p) => ({
                key: k(),
                exerciseId: p.exercise_id,
                sets: Array.from({ length: Math.max(1, Math.min(8, p.sets)) }, () => ({
                  key: k(),
                  weight: p.weight_kg ? String(p.weight_kg) : '',
                  reps: String(p.reps),
                  done: false,
                })),
              })),
          );
        } catch {
          // A malformed plan just starts an empty workout.
        }
      }
      setLoading(false);
    })().catch((err) => {
      setError(err instanceof Error ? err.message : String(err));
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [id, isNew, plan]);

  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const setCount = blocks.reduce((n, b) => n + b.sets.filter((s) => s.done && Number(s.reps) > 0).length, 0);
  const planned = blocks.reduce((n, b) => n + b.sets.filter((s) => !s.done).length, 0);

  const updateSet = (bk: string, sk: string, patch: Partial<SetRow>) =>
    setBlocks((bs) =>
      bs.map((b) => (b.key !== bk ? b : { ...b, sets: b.sets.map((s) => (s.key === sk ? { ...s, ...patch } : s)) })),
    );

  const close = () => (router.canGoBack() ? router.back() : router.replace('/train'));

  /** The sets from the last time this exercise was logged, for "same as last time". */
  function lastSets(exerciseId: string): VoiceBlock['sets'] {
    for (const s of history) {
      if (!isNew && s.id === id) continue;
      const sets = s.gym_sets.filter((x) => x.exercise_id === exerciseId && x.reps);
      if (sets.length) return sets.map((x) => ({ reps: x.reps, weight_kg: x.weight_kg }));
    }
    return [{ reps: null, weight_kg: null }];
  }

  /** Adds what was said: each exercise becomes a block of sets, ticked as done. */
  function addSpoken(spoken: VoiceBlock[], created: Exercise[]) {
    if (created.length) setExercises((xs) => [...xs, ...created].sort((a, b) => a.name.localeCompare(b.name)));
    setBlocks((bs) => [
      ...bs,
      ...spoken.map((v) => ({
        key: k(),
        exerciseId: v.exerciseId,
        sets: (v.sets.some((x) => x.reps != null || x.weight_kg != null) ? v.sets : lastSets(v.exerciseId)).map(
          (x) => ({
            key: k(),
            weight: x.weight_kg != null ? String(x.weight_kg) : '',
            reps: x.reps != null ? String(x.reps) : '',
            done: true,
          }),
        ),
      })),
    ]);
    setTalking(false);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      let n = 0;
      const sets: GymSet[] = blocks.flatMap((b) =>
        b.sets
          .filter((s) => s.done && Number(s.reps) > 0)
          .map((s) => ({
            exercise_id: b.exerciseId,
            set_number: ++n,
            reps: Math.round(Number(s.reps)),
            weight_kg: s.weight ? Number(s.weight.replace(',', '.')) || null : null,
          })),
      );
      await saveSession({ id: isNew ? undefined : id, name: name.trim() || null, started_at: startedAt }, sets);
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  }

  function confirmDelete() {
    const go = async () => {
      await deleteSession(id);
      close();
    };
    if (Platform.OS === 'web') return void go();
    Alert.alert('Delete this workout?', 'Its sets will be removed from your progress.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: go },
    ]);
  }

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { paddingTop: insets.top + 8, paddingHorizontal: 20 }]}>
        <Pressable style={styles.round} onPress={close} accessibilityRole="button" accessibilityLabel="Close">
          <Icon name="close" size={16} color={colors.text} strokeWidth={2.2} />
        </Pressable>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Workout name"
          placeholderTextColor={colors.placeholder}
          style={[words(600), styles.title]}
          accessibilityLabel="Workout name"
        />
        {!isNew ? (
          <Pressable
            style={styles.round}
            onPress={confirmDelete}
            accessibilityRole="button"
            accessibilityLabel="Delete workout">
            <Icon name="trash" size={16} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {loading ? <ActivityIndicator color={colors.fuel} style={{ marginTop: 40 }} /> : null}

        {blocks.map((b) => {
          const ex = byId.get(b.exerciseId);
          const last = lastTime(b.exerciseId, history, isNew ? undefined : id);
          return (
            <View key={b.key} style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[words(600), { fontSize: 16, color: colors.text }]}>{ex?.name ?? b.exerciseId}</Text>
                  <Text style={[words(400), { fontSize: 12, color: colors.muted }]}>
                    {last ?? (ex ? ex.primary_muscles.map(muscleLabel).join(', ') : '')}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setBlocks((bs) => bs.filter((x) => x.key !== b.key))}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${ex?.name ?? 'exercise'}`}
                  hitSlop={10}>
                  <Icon name="close" size={14} color={colors.muted} />
                </Pressable>
              </View>

              <View style={[styles.setRow, { marginTop: 6 }]}>
                <Text style={[words(500), styles.colHead, { width: 34 }]}>Set</Text>
                <Text style={[words(500), styles.colHead, { flex: 1 }]}>{ex?.is_bodyweight ? 'Extra kg' : 'kg'}</Text>
                <Text style={[words(500), styles.colHead, { flex: 1 }]}>Reps</Text>
                <Text style={[words(500), styles.colHead, { width: 36, textAlign: 'center' }]}>Done</Text>
                <View style={{ width: 22 }} />
              </View>
              {b.sets.map((s, i) => (
                <View key={s.key} style={styles.setRow}>
                  <Text style={[numbers, { width: 34, fontSize: 16, color: colors.muted }]}>{i + 1}</Text>
                  <TextInput
                    value={s.weight}
                    onChangeText={(v) => updateSet(b.key, s.key, { weight: v })}
                    keyboardType="decimal-pad"
                    placeholder={ex?.is_bodyweight ? '0' : '–'}
                    placeholderTextColor={colors.placeholder}
                    style={[numbers, styles.cell]}
                    accessibilityLabel={`Set ${i + 1} weight`}
                  />
                  <TextInput
                    value={s.reps}
                    onChangeText={(v) => updateSet(b.key, s.key, { reps: v })}
                    keyboardType="number-pad"
                    placeholder="–"
                    placeholderTextColor={colors.placeholder}
                    style={[numbers, styles.cell]}
                    accessibilityLabel={`Set ${i + 1} reps`}
                  />
                  <Pressable
                    style={[styles.tick, s.done && styles.tickOn]}
                    onPress={() => updateSet(b.key, s.key, { done: !s.done })}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: s.done }}
                    accessibilityLabel={`Set ${i + 1} done`}>
                    {s.done ? <Text style={[words(700), { fontSize: 14, color: colors.ink }]}>✓</Text> : null}
                  </Pressable>
                  <Pressable
                    style={{ width: 22, alignItems: 'center' }}
                    onPress={() =>
                      setBlocks((bs) =>
                        bs.map((x) => (x.key === b.key ? { ...x, sets: x.sets.filter((y) => y.key !== s.key) } : x)),
                      )
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Remove set ${i + 1}`}
                    hitSlop={8}>
                    <Text style={[words(500), { fontSize: 18, color: colors.muted }]}>−</Text>
                  </Pressable>
                </View>
              ))}
              <Pressable
                style={styles.addSet}
                onPress={() =>
                  setBlocks((bs) =>
                    bs.map((x) =>
                      x.key === b.key ? { ...x, sets: [...x.sets, blankSet(x.sets[x.sets.length - 1])] } : x,
                    ),
                  )
                }
                accessibilityRole="button">
                <Text style={[words(600), { fontSize: 13, color: colors.fuel }]}>+ Add set</Text>
              </Pressable>
            </View>
          );
        })}

        {!loading ? (
          <View style={{ flexDirection: 'row', gap: 10, marginTop: blocks.length ? 4 : 12 }}>
            <Pressable
              style={[styles.addButton, !blocks.length && styles.addButtonMain]}
              onPress={() => {
                setTyping(false);
                setTalking(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Say your sets">
              <Icon name="mic" size={18} color={blocks.length ? colors.fuel : colors.ink} strokeWidth={2.2} />
              <Text style={[words(700), { fontSize: 15, color: blocks.length ? colors.text : colors.ink }]}>
                Say it
              </Text>
            </Pressable>
            <Pressable
              style={styles.addButton}
              onPress={() => {
                setTyping(true);
                setTalking(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Type your sets">
              <Icon name="keys" size={18} color={colors.soft} strokeWidth={2.2} />
              <Text style={[words(700), { fontSize: 15, color: colors.text }]}>Type it</Text>
            </Pressable>
            <Pressable style={styles.addButton} onPress={() => setPicking(true)} accessibilityRole="button">
              <Icon name="plus" size={18} color={colors.soft} strokeWidth={2.2} />
              <Text style={[words(700), { fontSize: 15, color: colors.text }]}>From list</Text>
            </Pressable>
          </View>
        ) : null}
        {error ? <Text style={[words(500), { color: colors.recoveryMid }]}>{error}</Text> : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={styles.rowBetween}>
          <Overline>{planned ? `Sets done, ${planned} planned` : 'Sets done'}</Overline>
          <Text style={[numbers, { fontSize: 22, color: colors.text }]}>{setCount}</Text>
        </View>
        <Pressable
          style={[styles.cta, (!setCount || saving) && { backgroundColor: colors.raised }]}
          disabled={!setCount || saving}
          onPress={save}
          accessibilityRole="button">
          {saving ? (
            <ActivityIndicator color={colors.ink} />
          ) : (
            <Text style={[words(700), { fontSize: 17, color: setCount ? colors.ink : colors.muted }]}>
              {isNew ? 'Save workout' : 'Save changes'}
            </Text>
          )}
        </Pressable>
      </View>

      <Picker
        visible={picking}
        exercises={exercises}
        onClose={() => setPicking(false)}
        onPick={(exId) => {
          setBlocks((bs) => [...bs, { key: k(), exerciseId: exId, sets: [blankSet(), blankSet(), blankSet()] }]);
          setPicking(false);
        }}
      />
      <VoiceWorkout
        visible={talking}
        typing={typing}
        exercises={exercises}
        onAdd={addSpoken}
        onClose={() => setTalking(false)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ink },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 10 },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, fontSize: 20, color: colors.text, paddingVertical: 6 },
  body: { paddingHorizontal: 20, paddingBottom: 24, gap: 10 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    padding: 14,
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  colHead: { fontSize: 11, color: colors.muted },
  cell: {
    flex: 1,
    minWidth: 0,
    width: 0, // lets the two boxes share the row instead of growing to their natural width
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    fontSize: 17,
    color: colors.text,
  },
  addSet: { alignSelf: 'flex-start', paddingVertical: 6 },
  tick: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickOn: { backgroundColor: colors.fuel, borderColor: colors.fuel },
  addButton: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.button,
    backgroundColor: colors.raised,
  },
  addButtonMain: { backgroundColor: colors.fuel },
  footer: {
    backgroundColor: colors.ink,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 10,
  },
  cta: {
    height: 54,
    borderRadius: radius.button,
    backgroundColor: colors.fuel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  search: {
    marginHorizontal: 16,
    marginVertical: 12,
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.text,
  },
  pickRow: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.hairline, gap: 2 },
});
