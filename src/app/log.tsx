// Log a meal: photo (camera or library), voice (dictation), or text. One tap for usual meals.
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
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
import { Overline } from '@/components/ui';
import { mealKey, slotOf, usualMeals, type UsualMeal } from '@/lib/habits';
import {
  clock,
  favourites,
  logAgain,
  logFavourite,
  logPhoto,
  logWords,
  setLogDay,
  mealSlot,
  recentMeals,
  sumItems,
  type Favourite,
} from '@/lib/meals';
import { colors, numbers, words } from '@/theme/tokens';

type Mode = 'photo' | 'voice' | 'text' | 'gym';
const MODES: { key: Mode; label: string }[] = [
  { key: 'photo', label: 'Photo' },
  { key: 'voice', label: 'Voice' },
  { key: 'text', label: 'Text' },
  { key: 'gym', label: 'Gym' },
];

function Corner({ style }: { style: object }) {
  return <View style={[styles.corner, style]} />;
}

export default function LogScreen() {
  const insets = useSafeAreaInsets();
  // Opened from an earlier day on Today: meals logged here go to that day.
  const { day } = useLocalSearchParams<{ day?: string }>();
  useEffect(() => {
    setLogDay(day ?? null);
    return () => setLogDay(null);
  }, [day]);
  const [mode, setMode] = useState<Mode>('photo');
  const [text, setText] = useState('');
  const [flash, setFlash] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [favs, setFavs] = useState<Favourite[]>([]);
  const [learned, setLearned] = useState<UsualMeal[]>([]);
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const now = new Date().toISOString();

  useEffect(() => {
    favourites()
      .then(setFavs)
      .catch(() => setFavs([]));
    // Meals you've logged on 2+ days, ones usually eaten at this time of day first.
    const slot = slotOf(new Date().getHours() * 60 + new Date().getMinutes());
    recentMeals(21)
      .then((meals) => setLearned(usualMeals(meals).sort((a, b) => Number(b.slot === slot) - Number(a.slot === slot))))
      .catch(() => setLearned([]));
  }, []);
  const saved = new Set(favs.map((f) => mealKey({ title: f.name, food_items: [] })));
  const learnedOnly = learned.filter((u) => !saved.has(u.key)).slice(0, 6);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const open = (id: string) => router.replace({ pathname: '/meal/[id]', params: { id } });

  async function run(task: () => Promise<string>) {
    setBusy(true);
    setError(null);
    try {
      open(await task());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  async function shutter() {
    if (busy) return;
    if (mode === 'photo') {
      if (!permission?.granted) {
        const res = await requestPermission();
        if (!res.granted) return setError('Camera access is off. Allow it in Settings, or pick a photo instead.');
        return;
      }
      await run(async () => {
        const shot = await camera.current?.takePictureAsync({ quality: 0.7 });
        if (!shot?.uri) throw new Error('No photo was taken. Try again.');
        return logPhoto(shot.uri);
      });
    } else if (mode === 'gym') {
      router.replace({ pathname: '/workout/[id]', params: { id: 'new' } });
    } else if (mode === 'voice' || mode === 'text') {
      if (!text.trim()) return setError('Describe what you ate first.');
      await run(() => logWords(text, mode));
    }
  }

  async function pickPhoto() {
    if (busy) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (res.canceled || !res.assets[0]) return;
    await run(() => logPhoto(res.assets[0].uri));
  }

  const usual = favs[0];
  const shutterLabel = mode === 'photo' ? 'Take photo' : mode === 'gym' ? 'Start a workout' : 'Log it';

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Viewfinder area */}
      <View style={styles.view}>
        {mode === 'photo' ? (
          permission?.granted ? (
            <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" flash={flash ? 'on' : 'off'} />
          ) : (
            <View style={styles.center}>
              <Text style={[words(600), styles.big]}>Snap your plate</Text>
              <Text style={[words(400), styles.hint]}>Stoke needs the camera to read meals from a photo.</Text>
              <Pressable style={styles.allow} onPress={requestPermission} accessibilityRole="button">
                <Text style={[words(600), { color: colors.ink, fontSize: 15 }]}>Allow camera</Text>
              </Pressable>
            </View>
          )
        ) : null}

        {mode === 'photo' && permission?.granted ? (
          <>
            <View style={styles.frame} pointerEvents="none">
              <Corner style={{ top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 10 }} />
              <Corner style={{ top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 10 }} />
              <Corner
                style={{ bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 10 }}
              />
              <Corner
                style={{ bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 10 }}
              />
            </View>
            <Text style={[words(400), styles.caption]}>Fit the whole plate in the frame</Text>
          </>
        ) : null}

        {mode === 'voice' || mode === 'text' ? (
          <ScrollView
            contentContainerStyle={[styles.textMode, { paddingTop: insets.top + 76 }]}
            keyboardShouldPersistTaps="handled">
            <Overline>
              {mode === 'voice' ? 'Tap the mic on your keyboard and speak' : 'Type it like a message'}
            </Overline>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={
                mode === 'voice'
                  ? 'Dal, two rotis with a bit of ghee, and a small salad'
                  : 'Dal, 2 rotis with ghee, small salad'
              }
              placeholderTextColor={colors.placeholder}
              multiline
              autoFocus
              style={[words(400), styles.input]}
              accessibilityLabel="What did you eat?"
            />
            <Text style={[words(400), styles.hint]}>
              {mode === 'voice'
                ? 'Speak naturally. Brand names and portions help. (One-tap voice arrives with the App Store build.)'
                : 'Try: "2 eggs, toast with butter, black coffee" or "half a portion of biryani".'}
            </Text>
          </ScrollView>
        ) : null}

        {mode === 'gym' ? (
          <View style={styles.center}>
            <Overline>Log your sets</Overline>
            <Text style={[words(400), styles.hint]}>Pick exercises and log weight and reps for each set.</Text>
            <Pressable
              style={styles.allow}
              onPress={() => router.replace({ pathname: '/workout/[id]', params: { id: 'new' } })}
              accessibilityRole="button">
              <Text style={[words(600), { color: colors.ink, fontSize: 15 }]}>Start a workout</Text>
            </Pressable>
            <Pressable
              onPress={() => router.replace('/coach?session=1')}
              accessibilityRole="button"
              style={{ paddingVertical: 8 }}>
              <Text style={[words(600), { color: colors.fuel, fontSize: 14 }]}>
                Or get today&apos;s suggested session
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Top bar */}
        <View style={[styles.topBar, { top: insets.top + 8 }]}>
          <Pressable style={styles.roundButton} onPress={close} accessibilityRole="button" accessibilityLabel="Close">
            <Icon name="close" size={18} color={colors.text} strokeWidth={2.2} />
          </Pressable>
          <View style={styles.slot}>
            <Text style={[words(600), { fontSize: 13, color: colors.text }]}>
              {mealSlot(now)}, {clock(now)}
            </Text>
          </View>
          {mode === 'photo' ? (
            <Pressable
              style={[styles.roundButton, flash && { backgroundColor: colors.text }]}
              onPress={() => setFlash((f) => !f)}
              accessibilityRole="switch"
              accessibilityState={{ checked: flash }}
              accessibilityLabel="Flash">
              <Icon name="flash" size={18} color={flash ? colors.ink : colors.text} />
            </Pressable>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>
      </View>

      {/* Bottom panel */}
      <View style={[styles.panel, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        {error ? <Text style={[words(500), styles.error]}>{error}</Text> : null}

        <View style={styles.segments} accessibilityRole="tablist">
          {MODES.map((m) => {
            const on = m.key === mode;
            return (
              <Pressable
                key={m.key}
                onPress={() => {
                  setMode(m.key);
                  setError(null);
                }}
                style={[styles.segment, on && styles.segmentOn]}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}>
                <Text style={[words(600), { fontSize: 13, color: on ? colors.ink : colors.muted }]}>{m.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.actions}>
          <Pressable
            style={styles.square}
            onPress={pickPhoto}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Choose from photos">
            <Icon name="image" size={20} color={colors.text} />
          </Pressable>

          <Pressable
            onPress={shutter}
            disabled={busy}
            style={({ pressed }) => [styles.shutter, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityLabel={shutterLabel}>
            <View style={styles.shutterInner}>
              {busy ? (
                <ActivityIndicator color={colors.ink} />
              ) : mode === 'photo' ? null : mode === 'gym' ? (
                <Icon name="mic" size={24} color={colors.ink} />
              ) : (
                <Icon name="arrow" size={24} color={colors.ink} strokeWidth={2.4} />
              )}
            </View>
          </Pressable>

          <Pressable
            style={[styles.square, { borderRadius: 22 }, !usual && { opacity: 0.4 }]}
            disabled={!usual || busy}
            onPress={() => usual && run(() => logFavourite(usual))}
            accessibilityRole="button"
            accessibilityLabel={usual ? `Log my usual: ${usual.name}` : 'No usual meals saved yet'}>
            <Icon name="star" size={20} color={colors.text} />
          </Pressable>
        </View>

        <View style={{ gap: 8 }}>
          <Overline>Your usual meals, one tap</Overline>
          {favs.length || learnedOnly.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {learnedOnly.map((u) => (
                <Pressable
                  key={`learned-${u.key}`}
                  style={styles.chip}
                  disabled={busy}
                  onPress={() => run(() => logAgain(u.name, u.items))}
                  accessibilityRole="button"
                  accessibilityLabel={`Log ${u.name} again, logged on ${u.days} days`}>
                  <Text style={[words(600), { fontSize: 13, color: colors.text }]}>{u.name}</Text>
                  <Text style={[numbers, { fontSize: 14, color: colors.muted }]}>
                    {u.kcal} kcal,{' '}
                    <Text style={[words(500), { fontSize: 12, color: colors.fuel }]}>{u.days}× lately</Text>
                  </Text>
                </Pressable>
              ))}
              {favs.map((f) => (
                <Pressable
                  key={f.id}
                  style={styles.chip}
                  disabled={busy}
                  onPress={() => run(() => logFavourite(f))}
                  accessibilityRole="button"
                  accessibilityLabel={`Log ${f.name}`}>
                  <Text style={[words(600), { fontSize: 13, color: colors.text }]}>{f.name}</Text>
                  <Text style={[numbers, { fontSize: 14, color: colors.muted }]}>
                    {Math.round(sumItems(f.items).kcal)} kcal
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <Text style={[words(400), styles.hint, { textAlign: 'left' }]}>
              Meals you log on 2 or more days appear here by themselves. You can also tap “Save as usual” when reviewing
              a meal.
            </Text>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ink },
  view: { flex: 1, backgroundColor: '#000', overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 32 },
  big: { fontSize: 22, color: colors.text, textAlign: 'center' },
  hint: { fontSize: 13, lineHeight: 19, color: colors.muted, textAlign: 'center' },
  allow: {
    backgroundColor: colors.fuel,
    borderRadius: 24,
    height: 48,
    paddingHorizontal: 24,
    justifyContent: 'center',
  },
  frame: { position: 'absolute', alignSelf: 'center', top: '18%', width: 280, height: 300 },
  corner: { position: 'absolute', width: 34, height: 34, borderColor: colors.fuel },
  caption: { position: 'absolute', bottom: 22, alignSelf: 'center', fontSize: 13, color: colors.text },
  textMode: { paddingHorizontal: 20, gap: 12 },
  input: {
    minHeight: 120,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.fuel,
    borderRadius: 14,
    padding: 14,
    fontSize: 17,
    lineHeight: 24,
    color: colors.text,
    textAlignVertical: 'top',
  },
  topBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  roundButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.board,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slot: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.board,
    borderWidth: 1,
    borderColor: colors.line,
    justifyContent: 'center',
  },
  panel: { paddingHorizontal: 16, paddingTop: 16, gap: 18, backgroundColor: colors.ink },
  error: { fontSize: 13, color: colors.recoveryMid, textAlign: 'center' },
  segments: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  segment: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    minHeight: 34,
    justifyContent: 'center',
  },
  segmentOn: { backgroundColor: colors.text },
  actions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12 },
  square: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.fuel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: 2,
  },
});
