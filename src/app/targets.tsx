// Adjust daily targets by hand. Kept until "Use recommended" is tapped. The four numbers keep
// each other in step, the coach notes anything off (with a one-tap fix) and the person has the
// final say; only the hard safety floor (1,200 kcal) blocks saving.
import { router } from 'expo-router';
import { useState } from 'react';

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
import { useProfile } from '@/lib/profile';
import { postChange } from '@/lib/change-note';
import { checkTargets, kcalFrom, refillCarbs } from '@/lib/target-check';
import { bmr, type Targets } from '@/lib/targets';
import { colors, numbers, words } from '@/theme/tokens';

const FLOOR = 1200;

function Field({
  label,
  value,
  onChange,
  unit,
  color,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  unit: string;
  color: string;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={[words(500), { fontSize: 13, color: colors.muted }]}>{label}</Text>
      <View style={styles.inputRow}>
        <TextInput
          value={value}
          onChangeText={onChange}
          keyboardType="number-pad"
          style={[numbers, styles.input, { color }]}
          accessibilityLabel={label}
          selectTextOnFocus
        />
        <Text style={[words(500), { fontSize: 15, color: colors.muted }]}>{unit}</Text>
      </View>
    </View>
  );
}

export default function TargetsScreen() {
  const { targets } = useProfile();
  // Start the form only once the targets have loaded, so its boxes begin filled in.
  if (!targets) {
    return (
      <View style={[styles.page, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={colors.fuel} />
      </View>
    );
  }
  return <TargetsForm initial={targets} />;
}

function TargetsForm({ initial }: { initial: Targets }) {
  const insets = useSafeAreaInsets();
  const { profile, body, saveManualTargets, resetTargets } = useProfile();
  const [kcal, setKcal] = useState(String(initial.kcal));
  const [protein, setProtein] = useState(String(initial.protein));
  const [carbs, setCarbs] = useState(String(initial.carbs));
  const [fat, setFat] = useState(String(initial.fat));
  const [busy, setBusy] = useState<'save' | 'reset' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const n = (s: string) => Math.round(Number(s) || 0);
  // The four numbers keep each other in step: calories refill carbs (protein and fat stay put),
  // and a macro change updates the calories.
  const editKcal = (v: string) => {
    setKcal(v);
    setCarbs(String(refillCarbs(n(v), n(protein), n(fat))));
  };
  const editMacro = (which: 'protein' | 'carbs' | 'fat') => (v: string) => {
    const next = { protein: n(protein), carbs: n(carbs), fat: n(fat), [which]: n(v) };
    ({ protein: setProtein, carbs: setCarbs, fat: setFat })[which](v);
    setKcal(String(kcalFrom(next.protein, next.carbs, next.fat)));
  };
  /** A note's fix: a new calorie number refills carbs; a new protein or fat keeps the calories and refills carbs. */
  const applyFix = (patch: Partial<Targets>) => {
    const t = { kcal: n(kcal), protein: n(protein), carbs: n(carbs), fat: n(fat), ...patch };
    if (patch.protein != null) setProtein(String(t.protein));
    if (patch.fat != null) setFat(String(t.fat));
    if (patch.kcal != null) setKcal(String(t.kcal));
    setCarbs(String(refillCarbs(t.kcal, t.protein, t.fat)));
  };
  const fromMacros = n(protein) * 4 + n(carbs) * 4 + n(fat) * 9;
  const tooLow = n(kcal) < FLOOR;
  // The coach's check, as the numbers change. Notes only: they can save anyway.
  const personalFloor = body ? Math.max(Math.round(bmr(body) / 10) * 10, body.sex === 'male' ? 1500 : 1200) : FLOOR;
  const notes = tooLow
    ? []
    : checkTargets(
        { kcal: n(kcal), protein: n(protein), carbs: n(carbs), fat: n(fat) },
        { weightKg: body?.weightKg ?? 0, floorKcal: personalFloor },
      );
  const close = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  async function run(kind: 'save' | 'reset') {
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'save')
        await saveManualTargets({ kcal: n(kcal), protein: n(protein), carbs: n(carbs), fat: n(fat) });
      else await resetTargets();
      // The coach notes the change in the chat, with a short analysis.
      postChange('targets', initial);
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(null);
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.page, { paddingTop: insets.top + 8 }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <Pressable style={styles.round} onPress={close} accessibilityRole="button" accessibilityLabel="Back">
          <Icon name="back" size={18} color={colors.text} strokeWidth={2.2} />
        </Pressable>
        <Text style={[words(600), { fontSize: 20, color: colors.text }]}>Adjust targets</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={[words(400), styles.note]}>
          {profile?.targets_manual
            ? 'You set these by hand. Stoke keeps them until you switch back to the recommended targets.'
            : 'These are recommended from your goal and Apple Health. Change any number to set your own; hard days still add extra on top.'}
        </Text>
        <View style={styles.frame}>
          <Field label="Calories" value={kcal} onChange={editKcal} unit="kcal" color={colors.yellow} />
          <View style={styles.macroRow}>
            <View style={{ flex: 1 }}>
              <Field label="Protein" value={protein} onChange={editMacro('protein')} unit="g" color={colors.protein} />
            </View>
            <View style={[{ flex: 1 }, styles.macroCell]}>
              <Field label="Carbs" value={carbs} onChange={editMacro('carbs')} unit="g" color={colors.carbs} />
            </View>
            <View style={[{ flex: 1 }, styles.macroCell]}>
              <Field label="Fat" value={fat} onChange={editMacro('fat')} unit="g" color={colors.fat} />
            </View>
          </View>
        </View>
        {notes.length ? (
          <View style={styles.check} accessibilityLiveRegion="polite">
            <Text style={[words(600), { fontSize: 15, color: colors.text }]}>Coach check</Text>
            {notes.map((t) => (
              <View key={t.text} style={{ gap: 4 }}>
                <Text style={[words(400), { fontSize: 14, lineHeight: 20, color: colors.soft }]}>{t.text}</Text>
                {t.fix ? (
                  <Pressable onPress={() => applyFix(t.fix!.patch)} hitSlop={8} accessibilityRole="button">
                    <Text style={[words(600), { fontSize: 14, color: colors.yellow }]}>{t.fix.label}</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
        ) : (
          <Text style={[words(400), styles.note]}>
            Your macros add up to {fromMacros.toLocaleString('en-US')} kcal. Looks sensible.
          </Text>
        )}
        {tooLow ? (
          <Text style={[words(500), styles.note, { color: colors.recoveryMid }]}>
            For safety, Stoke won&apos;t set a target below {FLOOR.toLocaleString('en-US')} kcal.
          </Text>
        ) : null}
        {error ? <Text style={[words(500), { color: colors.recoveryMid }]}>{error}</Text> : null}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <Pressable
          style={[styles.button, styles.ghost, { flex: 1 }, !!busy && { opacity: 0.5 }]}
          onPress={() => run('reset')}
          disabled={!!busy}
          accessibilityRole="button">
          {busy === 'reset' ? (
            <ActivityIndicator color={colors.text} />
          ) : (
            <Text style={[words(600), { fontSize: 14, color: colors.text }]}>Use recommended</Text>
          )}
        </Pressable>
        <Pressable
          style={[styles.button, styles.primary, { flex: 1 }, (tooLow || !!busy) && { opacity: 0.5 }]}
          onPress={() => run('save')}
          disabled={tooLow || !!busy}
          accessibilityRole="button">
          {busy === 'save' ? (
            <ActivityIndicator color={colors.ink} />
          ) : (
            <Text style={[words(700), { fontSize: 16, color: colors.ink }]}>
              {notes.length ? 'Save anyway' : 'Save'}
            </Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ink },
  // The coach's notes: chalk text with an orange rule down the left, no filled box.
  // Calories and macros together in the screen's one dashed frame; macros in a ruled row of three.
  frame: {
    gap: 16,
    padding: 16,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.dash,
  },
  macroRow: { flexDirection: 'row', gap: 12, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.rule },
  macroCell: { borderLeftWidth: 1, borderLeftColor: colors.rule, paddingLeft: 12 },
  check: { gap: 6, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: colors.middling },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 12 },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { paddingHorizontal: 20, paddingBottom: 24, gap: 14 },
  note: { fontSize: 13, lineHeight: 19, color: colors.muted },
  // Numbers written on a chalk line, not in boxes.
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.dash,
  },
  input: { flex: 1, minWidth: 0, height: 48, paddingHorizontal: 0, fontSize: 28 },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 10 },
  button: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  ghost: { borderWidth: 1, borderColor: colors.rule },
  primary: { backgroundColor: colors.fuel },
});
