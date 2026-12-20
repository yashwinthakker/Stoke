// Say your workout: tap the mic, speak, check what Stoke heard, then add it.
// Exercises Stoke knows are matched; a move it doesn't know is shown as NEW with the
// muscles it works, which you can correct, and is saved to your own list when you add it.
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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

import { ExerciseEditor } from '@/components/exercise-editor';
import { Icon, Rect, Svg } from '@/components/icon';
import { plainMuscles } from '@/lib/muscles';
import { listen, speechAvailable, type Listening } from '@/lib/speech';
import { createExercise, parseWorkout, type Exercise, type NewExercise, type ParsedItem } from '@/lib/training';
import { colors, numbers, overline, radius, words } from '@/theme/tokens';

export type VoiceBlock = { exerciseId: string; sets: { reps: number | null; weight_kg: number | null }[] };

const EXAMPLE = 'Bench press, 3 sets of 8 at 60. Then pull-ups, 3 sets of 10.';

/** "3 × 8 · 60 kg", "8, 6, 5 · +10 kg" for bodyweight, or "3 sets" when reps weren't said. */
function setsText(sets: ParsedItem['sets'], bodyweight: boolean): string {
  if (!sets.length || sets.every((s) => s.reps == null && s.weight_kg == null)) return 'Sets from last time';
  const reps = sets.map((s) => s.reps);
  const kgs = sets.map((s) => s.weight_kg).filter((w): w is number => w != null);
  const sameReps = reps.every((r) => r === reps[0]);
  const repText =
    reps[0] == null
      ? `${sets.length} sets`
      : sameReps
        ? `${sets.length} × ${reps[0]}`
        : reps.map((r) => r ?? '?').join(', ');
  const lo = Math.min(...kgs);
  const hi = Math.max(...kgs);
  const plus = bodyweight ? '+' : '';
  const kgText = !kgs.length ? '' : lo === hi ? `${plus}${lo} kg` : `${plus}${lo}–${hi} kg`;
  return kgText ? `${repText}, ${kgText}` : repText;
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function StopSquare() {
  return (
    <Svg width={26} height={26} viewBox="0 0 26 26">
      <Rect x={4} y={4} width={18} height={18} rx={4} fill={colors.ink} />
    </Svg>
  );
}

export function VoiceWorkout({
  visible,
  exercises,
  onAdd,
  onClose,
  typing = false,
}: {
  /** Opened with "Type it": no microphone, the keyboard straight away. */
  typing?: boolean;
  visible: boolean;
  exercises: Exercise[];
  onAdd: (blocks: VoiceBlock[], created: Exercise[]) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [phase, setPhase] = useState<'say' | 'reading' | 'review' | 'saving'>('say');
  const [items, setItems] = useState<ParsedItem[]>([]);
  const [missed, setMissed] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const session = useRef<Listening | null>(null);
  const before = useRef('');
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const canSpeak = speechAvailable() && !typing;

  function reset() {
    session.current?.stop();
    setText('');
    setItems([]);
    setMissed([]);
    setNote('');
    setEditing(null);
    setError(null);
    setPhase('say');
    setListening(false);
  }

  const leave = () => {
    reset();
    onClose();
  };

  /** Closing with words in the box asks first, so a whole spoken workout isn't lost by accident. */
  function close() {
    if (!text.trim() && !items.length) return leave();
    if (Platform.OS === 'web') {
      if (window.confirm('Discard this workout?')) leave();
      return;
    }
    Alert.alert('Discard this workout?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: leave },
    ]);
  }

  async function toggleMic() {
    setError(null);
    if (listening) {
      session.current?.stop();
      return;
    }
    before.current = text.trim();
    const s = await listen({
      hints: exercises.map((e) => e.name),
      onText: (t) => setText(before.current ? `${before.current} ${t}` : t),
      onEnd: () => {
        setListening(false);
        session.current = null;
      },
      onError: (m) => setError(m),
    });
    if (s) {
      session.current = s;
      setListening(true);
    }
  }

  async function read() {
    session.current?.stop();
    setPhase('reading');
    setError(null);
    try {
      const r = await parseWorkout(text.trim());
      setItems(r.items);
      setMissed(r.missed);
      setNote(r.note);
      setPhase('review');
    } catch {
      setError("Couldn't read that. Try again.");
      setPhase('say');
    }
  }

  const setNew = (i: number, v: NewExercise) =>
    setItems((xs) => xs.map((x, j) => (j === i ? { ...x, new_exercise: v } : x)));

  async function add() {
    setPhase('saving');
    setError(null);
    try {
      const created: Exercise[] = [];
      const blocks: VoiceBlock[] = [];
      for (const it of items) {
        let id = it.exercise_id;
        const n = it.new_exercise;
        if (!id && n && n.name.trim() && n.primary_muscles.length) {
          // Reuse an exercise with the same name rather than making a second copy.
          const existing = [...exercises, ...created].find((e) => sameName(e.name, n.name));
          const ex = existing ?? (await createExercise({ ...n, name: n.name.trim() }));
          if (!existing) created.push(ex);
          id = ex.id;
        }
        if (id) blocks.push({ exerciseId: id, sets: it.sets });
      }
      onAdd(blocks, created);
      reset();
    } catch {
      setError("Couldn't save. Try again.");
      setPhase('review');
    }
  }

  const reviewing = phase === 'review' || phase === 'saving';
  const editItem = editing != null ? items[editing] : null;
  const ready = items.every(
    (it) => it.exercise_id || (it.new_exercise?.name.trim() && it.new_exercise.primary_muscles.length),
  );

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <View style={[styles.page, { paddingTop: Platform.OS === 'ios' ? 16 : insets.top + 16 }]}>
        <View style={styles.header}>
          <Text style={[words(700), styles.title]} accessibilityRole="header">
            {editItem ? 'Edit exercise' : reviewing ? 'Check' : canSpeak ? 'Say your workout' : 'Type your workout'}
          </Text>
          <Pressable
            style={styles.round}
            onPress={editItem ? () => setEditing(null) : close}
            accessibilityRole="button"
            accessibilityLabel={editItem ? 'Done editing' : 'Close'}>
            <Icon name={editItem ? 'back' : 'close'} size={16} color={colors.text} strokeWidth={2.2} />
          </Pressable>
        </View>

        {editItem && editItem.new_exercise ? (
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <ExerciseEditor value={editItem.new_exercise} onChange={(v) => setNew(editing!, v)} />
          </ScrollView>
        ) : !reviewing ? (
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {canSpeak ? (
              <View style={{ alignItems: 'center', gap: 10, marginVertical: 8 }}>
                <Pressable
                  onPress={toggleMic}
                  style={[styles.mic, listening && styles.micOn]}
                  accessibilityRole="button"
                  accessibilityLabel={listening ? 'Stop listening' : 'Start listening'}>
                  {listening ? <StopSquare /> : <Icon name="mic" size={34} color={colors.fuel} strokeWidth={2.2} />}
                </Pressable>
                <Text style={[words(600), { fontSize: 15, color: colors.fuel, opacity: listening ? 1 : 0 }]}>
                  Listening
                </Text>
              </View>
            ) : null}
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={EXAMPLE}
              placeholderTextColor={colors.placeholder}
              autoFocus={typing}
              multiline
              style={[words(400), styles.input]}
              accessibilityLabel="What you did"
            />
            {error ? <Text style={[words(500), styles.error]}>{error}</Text> : null}
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={styles.body}>
            {items.map((it, i) => {
              const known = it.exercise_id ? byId.get(it.exercise_id) : null;
              const ex = known ?? it.new_exercise;
              if (!ex) return null;
              const card = (
                <>
                  <View style={styles.itemTop}>
                    <View style={{ flex: 1, gap: 4 }}>
                      {!known ? <Text style={overline}>New</Text> : null}
                      <Text style={[words(600), { fontSize: 17, color: colors.text }]}>{ex.name || 'Unnamed'}</Text>
                      <Text style={[numbers, { fontSize: 17, color: colors.text }]}>
                        {setsText(it.sets, ex.is_bodyweight)}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => setItems(items.filter((_, j) => j !== i))}
                      style={styles.remove}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${ex.name}`}>
                      <Icon name="close" size={16} color={colors.muted} />
                    </Pressable>
                  </View>
                  {known ? (
                    <Text style={[words(400), styles.muscles]}>{plainMuscles(ex.primary_muscles)}</Text>
                  ) : (
                    <View style={styles.editRow}>
                      <Text style={[words(400), styles.muscles, { flex: 1 }]}>
                        {plainMuscles(ex.primary_muscles)}
                        {ex.secondary_muscles.length ? (
                          <Text style={{ color: colors.muted }}>
                            {' '}
                            , also {plainMuscles(ex.secondary_muscles, 3).toLowerCase()}
                          </Text>
                        ) : null}
                      </Text>
                      <Text style={[words(600), { fontSize: 14, color: colors.fuel }]}>Edit</Text>
                    </View>
                  )}
                  <Text style={[words(400), styles.heard]} numberOfLines={2}>
                    “{it.heard}”
                  </Text>
                </>
              );
              return known ? (
                <View key={i} style={styles.item}>
                  {card}
                </View>
              ) : (
                <Pressable
                  key={i}
                  onPress={() => setEditing(i)}
                  style={({ pressed }) => [styles.item, pressed && { opacity: 0.8 }]}
                  accessibilityRole="button"
                  accessibilityHint="Edit its name and muscles">
                  {card}
                </Pressable>
              );
            })}
            {missed.map((m, i) => (
              <Text key={`m${i}`} style={[words(400), styles.note]}>
                Didn&apos;t catch “{m}”. Add it from the list.
              </Text>
            ))}
            {note ? <Text style={[words(400), styles.note]}>{note}</Text> : null}
            {error ? <Text style={[words(500), styles.error]}>{error}</Text> : null}
          </ScrollView>
        )}

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          {editItem ? (
            <Pressable style={styles.cta} onPress={() => setEditing(null)} accessibilityRole="button">
              <Text style={[words(700), { fontSize: 17, color: colors.ink }]}>Done</Text>
            </Pressable>
          ) : !reviewing ? (
            <Pressable
              style={[styles.cta, (!text.trim() || phase === 'reading') && styles.ctaOff]}
              disabled={!text.trim() || phase === 'reading'}
              onPress={read}
              accessibilityRole="button">
              {phase === 'reading' ? (
                <ActivityIndicator color={colors.ink} />
              ) : (
                <Text style={[words(700), { fontSize: 17, color: text.trim() ? colors.ink : colors.muted }]}>
                  Continue
                </Text>
              )}
            </Pressable>
          ) : (
            <>
              <Pressable
                style={[styles.cta, (!items.length || !ready || phase === 'saving') && styles.ctaOff]}
                disabled={!items.length || !ready || phase === 'saving'}
                onPress={add}
                accessibilityRole="button">
                {phase === 'saving' ? (
                  <ActivityIndicator color={colors.ink} />
                ) : (
                  <Text
                    style={[words(700), { fontSize: 17, color: items.length && ready ? colors.ink : colors.muted }]}>
                    Add {items.length} {items.length === 1 ? 'exercise' : 'exercises'}
                  </Text>
                )}
              </Pressable>
              <Pressable onPress={() => setPhase('say')} style={styles.again} accessibilityRole="button">
                <Text style={[words(600), { fontSize: 15, color: colors.muted }]}>Edit what I said</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ink },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
  title: { fontSize: 24, letterSpacing: -0.4, color: colors.text },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { padding: 20, gap: 12 },
  mic: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.dash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micOn: { backgroundColor: colors.fuel },
  input: {
    minHeight: 120,
    padding: 16,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    fontSize: 17,
    lineHeight: 24,
    color: colors.text,
    textAlignVertical: 'top',
  },
  error: { fontSize: 14, lineHeight: 20, color: colors.recoveryMid },
  item: { gap: 8, padding: 16, borderRadius: radius.card, backgroundColor: colors.surface },
  itemTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  remove: { width: 44, height: 44, marginTop: -10, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  muscles: { fontSize: 14, lineHeight: 20, color: colors.soft },
  heard: { fontSize: 13, lineHeight: 18, color: colors.muted },
  note: { fontSize: 14, lineHeight: 20, color: colors.soft },
  footer: { paddingHorizontal: 20, paddingTop: 10, gap: 4 },
  cta: {
    height: 54,
    borderRadius: radius.button,
    backgroundColor: colors.fuel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaOff: { backgroundColor: colors.raised },
  again: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
});
