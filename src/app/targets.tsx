// Adjust daily targets by hand. Kept until "Use recommended" is tapped; the safety floor
// (1,200 kcal) still applies.
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { useProfile } from '@/lib/profile';
import type { Targets } from '@/lib/targets';
import { colors, numbers, words } from '@/theme/tokens';

const FLOOR = 1200;

function Field({ label, value, onChange, unit, color }: { label: string; value: string; onChange: (v: string) => void; unit: string; color: string }) {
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
  const { profile, saveManualTargets, resetTargets } = useProfile();
  const [kcal, setKcal] = useState(String(initial.kcal));
  const [protein, setProtein] = useState(String(initial.protein));
  const [carbs, setCarbs] = useState(String(initial.carbs));
  const [fat, setFat] = useState(String(initial.fat));
  const [busy, setBusy] = useState<'save' | 'reset' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const n = (s: string) => Math.round(Number(s) || 0);
  const fromMacros = n(protein) * 4 + n(carbs) * 4 + n(fat) * 9;
  const tooLow = n(kcal) < FLOOR;
  const close = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  async function run(kind: 'save' | 'reset') {
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'save') await saveManualTargets({ kcal: n(kcal), protein: n(protein), carbs: n(carbs), fat: n(fat) });
      else await resetTargets();
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(null);
    }
  }

  return (
    <KeyboardAvoidingView style={[styles.page, { paddingTop: insets.top + 8 }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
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
            : 'These are recommended from your goal and WHOOP. Change any number to set your own; the strain bonus still applies on hard days.'}
        </Text>
        <Field label="Calories" value={kcal} onChange={setKcal} unit="kcal" color={colors.text} />
        <Field label="Protein" value={protein} onChange={setProtein} unit="g" color={colors.protein} />
        <Field label="Carbs" value={carbs} onChange={setCarbs} unit="g" color={colors.carbs} />
        <Field label="Fat" value={fat} onChange={setFat} unit="g" color={colors.fat} />
        <Text style={[words(400), styles.note, Math.abs(fromMacros - n(kcal)) > 150 && { color: colors.carbs }]}>
          Your macros add up to {fromMacros.toLocaleString('en-US')} kcal
          {Math.abs(fromMacros - n(kcal)) > 150 ? ', which is far from your calorie target.' : '.'}
        </Text>
        {tooLow ? (
          <Text style={[words(500), styles.note, { color: colors.recoveryMid }]}>
            For safety, Stoke won&apos;t set a target below {FLOOR.toLocaleString('en-US')} kcal.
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
          {busy === 'reset' ? <ActivityIndicator color={colors.text} /> : <Text style={[words(600), { fontSize: 14, color: colors.text }]}>Use recommended</Text>}
        </Pressable>
        <Pressable
          style={[styles.button, styles.primary, { flex: 1 }, (tooLow || !!busy) && { opacity: 0.5 }]}
          onPress={() => run('save')}
          disabled={tooLow || !!busy}
          accessibilityRole="button">
          {busy === 'save' ? <ActivityIndicator color={colors.ink} /> : <Text style={[words(700), { fontSize: 16, color: colors.ink }]}>Save</Text>}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ink },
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
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    paddingRight: 16,
  },
  input: { flex: 1, minWidth: 0, height: 52, paddingHorizontal: 16, fontSize: 22 },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 10 },
  button: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  ghost: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  primary: { backgroundColor: colors.fuel },
});
