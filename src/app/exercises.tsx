// Your exercises: the ones you added (by voice or typing) that aren't in Stoke's list.
// Fix a name or the muscles it works, or remove one you never used. Opened from Profile.
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExerciseEditor } from '@/components/exercise-editor';
import { Icon } from '@/components/icon';
import { ScreenFade } from '@/components/metrics';
import { plainMuscles } from '@/lib/muscles';
import { myExercises, removeExercise, updateExercise, type Exercise, type NewExercise } from '@/lib/training';
import { colors, radius, space, words } from '@/theme/tokens';

const pick = (e: Exercise): NewExercise => ({
  name: e.name,
  primary_muscles: e.primary_muscles,
  secondary_muscles: e.secondary_muscles,
  equipment: e.equipment,
  is_bodyweight: e.is_bodyweight,
});

export default function ExercisesScreen() {
  const insets = useSafeAreaInsets();
  const [list, setList] = useState<Exercise[] | null>(null);
  const [editing, setEditing] = useState<Exercise | null>(null);
  const [draft, setDraft] = useState<NewExercise | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(() => {
    myExercises()
      .then(setList)
      .catch(() => setList([]));
  }, []);
  useEffect(load, [load]);

  const back = () => {
    if (editing) {
      setEditing(null);
      setMessage(null);
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/profile');
  };

  async function save() {
    if (!editing || !draft) return;
    setBusy(true);
    try {
      await updateExercise(editing.id, { ...draft, name: draft.name.trim() });
      setEditing(null);
      load();
    } catch {
      setMessage("Couldn't save. Try again.");
    }
    setBusy(false);
  }

  async function remove() {
    if (!editing) return;
    const go = async () => {
      setBusy(true);
      try {
        const gone = await removeExercise(editing.id);
        if (gone) {
          setEditing(null);
          load();
        } else {
          setMessage('It’s in a logged workout, so it stays. You can still fix its muscles.');
        }
      } catch {
        setMessage("Couldn't remove it. Try again.");
      }
      setBusy(false);
    };
    if (Platform.OS === 'web') return void go();
    Alert.alert(`Remove ${editing.name}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: go },
    ]);
  }

  const valid = !!draft && !!draft.name.trim() && draft.primary_muscles.length > 0;

  return (
    <View style={{ flex: 1 }}>
      <ScreenFade />
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <Pressable onPress={back} style={styles.round} accessibilityRole="button" accessibilityLabel="Back">
          <Icon name="back" size={20} color={colors.text} strokeWidth={2.2} />
        </Pressable>
        <Text style={[words(700), styles.title]} accessibilityRole="header">
          {editing ? 'Edit exercise' : 'Your exercises'}
        </Text>
      </View>

      {editing && draft ? (
        <>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <ExerciseEditor value={draft} onChange={setDraft} />
            {message ? <Text style={[words(400), styles.message]}>{message}</Text> : null}
            <Pressable onPress={remove} style={styles.removeButton} accessibilityRole="button">
              <Text style={[words(600), { fontSize: 15, color: colors.recoveryLow }]}>Remove exercise</Text>
            </Pressable>
          </ScrollView>
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <Pressable
              style={[styles.cta, (!valid || busy) && { backgroundColor: colors.raised }]}
              disabled={!valid || busy}
              onPress={save}
              accessibilityRole="button">
              {busy ? (
                <ActivityIndicator color={colors.ink} />
              ) : (
                <Text style={[words(700), { fontSize: 17, color: valid ? colors.ink : colors.muted }]}>Save</Text>
              )}
            </Pressable>
          </View>
        </>
      ) : (
        <ScrollView contentContainerStyle={styles.body}>
          {list === null ? (
            <ActivityIndicator color={colors.fuel} style={{ marginTop: 24 }} />
          ) : !list.length ? (
            <Text style={[words(400), styles.empty]}>
              None yet. Say a move Stoke doesn’t know while logging a workout and it appears here.
            </Text>
          ) : (
            list.map((e) => (
              <Pressable
                key={e.id}
                onPress={() => {
                  setEditing(e);
                  setDraft(pick(e));
                  setMessage(null);
                }}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.75 }]}
                accessibilityRole="button">
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[words(600), { fontSize: 16, color: colors.text }]}>{e.name}</Text>
                  <Text style={[words(400), { fontSize: 14, color: colors.muted }]}>
                    {plainMuscles(e.primary_muscles)}
                  </Text>
                </View>
                <Icon name="chevron" size={16} color={colors.muted} strokeWidth={2.4} />
              </Pressable>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: space.xl, paddingBottom: 8 },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 24, letterSpacing: -0.4, color: colors.text },
  body: { padding: space.xl, gap: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 16,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  empty: { fontSize: 15, lineHeight: 22, color: colors.muted },
  message: { fontSize: 14, lineHeight: 20, color: colors.recoveryMid },
  removeButton: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: 8 },
  footer: { paddingHorizontal: space.xl, paddingTop: 10 },
  cta: {
    height: 54,
    borderRadius: radius.button,
    backgroundColor: colors.fuel,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
