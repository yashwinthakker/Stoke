// Goal setup: goal → body numbers → food preferences → your targets.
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

import { Icon, Path, Svg } from '@/components/icon';
import { fmt } from '@/data/sample-day';
import { useProfile } from '@/lib/profile';
import { baseTargets, GOALS, type Body, type Goal, type Sex } from '@/lib/targets';
import { colors, numbers, words } from '@/theme/tokens';

const DIETS = ['Anything', 'Vegetarian', 'Eggetarian', 'Vegan', 'Pescatarian'];
const SEXES: { key: Sex; label: string }[] = [
  { key: 'female', label: 'Female' },
  { key: 'male', label: 'Male' },
  { key: 'other', label: 'Prefer not to say' },
];
const STEPS = 4;

function Radio({ on }: { on: boolean }) {
  return (
    <View style={[styles.radio, on && styles.radioOn]}>
      {on ? (
        <Svg width={12} height={12} viewBox="0 0 24 24">
          <Path d="M5 12l5 5 9-10" stroke={colors.ink} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      ) : null}
    </View>
  );
}

function Choice({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.pill, on && styles.pillOn]}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}>
      <Text style={[words(600), { fontSize: 14, color: on ? colors.ink : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

function Field({
  label,
  value,
  onChange,
  unit,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  unit: string;
  placeholder: string;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={[words(500), styles.label]}>{label}</Text>
      <View style={styles.inputRow}>
        <TextInput
          value={value}
          onChangeText={onChange}
          keyboardType="decimal-pad"
          placeholder={placeholder}
          placeholderTextColor="#5C6470"
          style={[numbers, styles.input]}
          accessibilityLabel={label}
        />
        <Text style={[words(500), { fontSize: 15, color: colors.muted }]}>{unit}</Text>
      </View>
    </View>
  );
}

export default function Setup() {
  const insets = useSafeAreaInsets();
  const { profile, body: saved, save, targets: savedTargets } = useProfile();
  const [step, setStep] = useState(1);
  const [goal, setGoal] = useState<Goal>(saved?.goal ?? 'performance');
  const [sex, setSex] = useState<Sex | null>(saved?.sex ?? null);
  const [birthYear, setBirthYear] = useState(saved ? String(saved.birthYear) : '');
  const [height, setHeight] = useState(saved ? String(saved.heightCm) : '');
  const [weight, setWeight] = useState(saved ? String(saved.weightKg) : '');
  const [diet, setDiet] = useState(profile?.diet_type ?? 'Anything');
  const [allergies, setAllergies] = useState((profile?.allergies ?? []).join(', '));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const year = new Date().getFullYear();
  const n = (s: string) => Number(s.replace(',', '.'));
  const bodyValid =
    !!sex &&
    n(birthYear) >= year - 100 &&
    n(birthYear) <= year - 16 &&
    n(height) >= 120 &&
    n(height) <= 230 &&
    n(weight) >= 30 &&
    n(weight) <= 300;
  const body: Body | null = bodyValid
    ? { goal, sex: sex!, birthYear: Math.round(n(birthYear)), heightCm: n(height), weightKg: n(weight) }
    : null;
  // After saving, show what was stored (it uses WHOOP's real burn when available).
  const preview = step === 4 && savedTargets ? savedTargets : body ? baseTargets(body) : null;

  const back = () => (step > 1 ? setStep(step - 1) : router.canGoBack() ? router.back() : router.replace('/'));

  async function finish() {
    if (!body) return;
    setBusy(true);
    setError(null);
    try {
      await save(body, {
        diet_type: diet,
        allergies: allergies
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean)
          .slice(0, 12),
      });
      setStep(4);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
    setBusy(false);
  }

  const canContinue = step === 1 || (step === 2 && bodyValid) || step === 3 || step === 4;
  const next = () => {
    if (step === 3) return finish();
    if (step === 4) return router.canGoBack() ? router.back() : router.replace('/');
    setStep(step + 1);
  };

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.body, { paddingTop: insets.top + 12 }]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Pressable style={styles.round} onPress={back} accessibilityRole="button" accessibilityLabel="Back">
            <Icon name="back" size={18} color={colors.text} strokeWidth={2.2} />
          </Pressable>
          <View style={styles.progress} accessibilityLabel={`Step ${step} of ${STEPS}`}>
            {Array.from({ length: STEPS }, (_, i) => (
              <View key={i} style={[styles.segment, i < step && { backgroundColor: colors.fuel }]} />
            ))}
          </View>
        </View>

        <Text style={[words(600), styles.stepText]}>
          Step {step} of {STEPS}
        </Text>

        {step === 1 ? (
          <>
            <Text style={[words(700), styles.title]}>What&apos;s your main goal?</Text>
            <Text style={[words(400), styles.sub]}>This sets your daily targets. You can change it any time.</Text>
            <View style={{ gap: 10, marginTop: 22 }} accessibilityRole="radiogroup">
              {GOALS.map((g) => {
                const on = g.key === goal;
                return (
                  <Pressable
                    key={g.key}
                    onPress={() => setGoal(g.key)}
                    style={[styles.option, on && styles.optionOn]}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={[words(600), { fontSize: 17, color: colors.text }]}>{g.label}</Text>
                      <Text style={[words(400), { fontSize: 13, color: colors.muted }]}>{g.detail}</Text>
                    </View>
                    <Radio on={on} />
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Text style={[words(700), styles.title]}>About you</Text>
            <Text style={[words(400), styles.sub]}>
              Used only to estimate how much you burn at rest. WHOOP&apos;s numbers take over once there are a few days.
            </Text>
            <View style={{ gap: 16, marginTop: 22 }}>
              <View style={{ gap: 6 }}>
                <Text style={[words(500), styles.label]}>Sex (for the resting-burn formula)</Text>
                <View style={styles.pills} accessibilityRole="radiogroup">
                  {SEXES.map((s) => (
                    <Choice key={s.key} label={s.label} on={sex === s.key} onPress={() => setSex(s.key)} />
                  ))}
                </View>
              </View>
              <Field label="Year of birth" value={birthYear} onChange={setBirthYear} unit="" placeholder="1995" />
              <Field label="Height" value={height} onChange={setHeight} unit="cm" placeholder="175" />
              <Field label="Weight" value={weight} onChange={setWeight} unit="kg" placeholder="72" />
            </View>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Text style={[words(700), styles.title]}>How do you eat?</Text>
            <Text style={[words(400), styles.sub]}>The coach only suggests foods that fit.</Text>
            <View style={{ gap: 16, marginTop: 22 }}>
              <View style={styles.pills} accessibilityRole="radiogroup">
                {DIETS.map((d) => (
                  <Choice key={d} label={d} on={diet === d} onPress={() => setDiet(d)} />
                ))}
              </View>
              <View style={{ gap: 6 }}>
                <Text style={[words(500), styles.label]}>Allergies or foods to avoid (optional)</Text>
                <TextInput
                  value={allergies}
                  onChangeText={setAllergies}
                  placeholder="e.g. peanuts, shellfish"
                  placeholderTextColor="#5C6470"
                  style={[words(400), styles.input, styles.textInput]}
                  accessibilityLabel="Allergies or foods to avoid"
                />
              </View>
            </View>
          </>
        ) : null}

        {step === 4 && preview ? (
          <>
            <Text style={[words(700), styles.title]}>Your daily targets</Text>
            <Text style={[words(400), styles.sub]}>
              On hard training days Stoke adds a strain bonus on top. These update as WHOOP learns how much you burn.
            </Text>
            <View style={styles.targets}>
              <View style={styles.tile}>
                <Text style={[words(400), styles.tileLabel]}>Calories</Text>
                <Text style={[numbers, styles.tileValue]}>{fmt(preview.kcal)}</Text>
              </View>
              <View style={styles.tile}>
                <Text style={[words(400), styles.tileLabel]}>Protein</Text>
                <Text style={[numbers, styles.tileValue, { color: colors.protein }]}>{preview.protein} g</Text>
              </View>
              <View style={styles.tile}>
                <Text style={[words(400), styles.tileLabel]}>Carbs</Text>
                <Text style={[numbers, styles.tileValue, { color: colors.carbs }]}>{preview.carbs} g</Text>
              </View>
              <View style={styles.tile}>
                <Text style={[words(400), styles.tileLabel]}>Fat</Text>
                <Text style={[numbers, styles.tileValue, { color: colors.fat }]}>{preview.fat} g</Text>
              </View>
            </View>
            <Text style={[words(400), styles.sub, { fontSize: 13 }]}>
              Stoke is a wellness coach, not medical advice. If you have a medical condition, are pregnant, or have a
              history of disordered eating, check targets with a doctor or dietitian.
            </Text>
          </>
        ) : null}

        {error ? <Text style={[words(500), { color: colors.recoveryMid, marginTop: 12 }]}>{error}</Text> : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <Pressable
          onPress={next}
          disabled={!canContinue || busy}
          style={[styles.cta, (!canContinue || busy) && { opacity: 0.5 }]}
          accessibilityRole="button">
          {busy ? (
            <ActivityIndicator color={colors.ink} />
          ) : (
            <Text style={[words(700), { fontSize: 17, color: colors.ink }]}>
              {step === 3 ? 'See my targets' : step === 4 ? 'Done' : 'Continue'}
            </Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ink },
  body: { paddingHorizontal: 24, paddingBottom: 24 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14 },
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
  progress: { flex: 1, flexDirection: 'row', gap: 6 },
  segment: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.line },
  stepText: { marginTop: 32, fontSize: 13, color: colors.muted },
  title: { marginTop: 6, fontSize: 30, letterSpacing: -0.6, color: colors.text },
  sub: { marginTop: 8, fontSize: 15, lineHeight: 21, color: colors.muted },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.hairline,
  },
  optionOn: { backgroundColor: colors.fuelDeep, borderColor: colors.fuel },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#3A3F47', alignItems: 'center', justifyContent: 'center' },
  radioOn: { backgroundColor: colors.fuel, borderWidth: 0 },
  label: { fontSize: 13, color: colors.muted },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    paddingHorizontal: 14,
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  pillOn: { backgroundColor: colors.fuel, borderColor: colors.fuel },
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
  input: { flex: 1, height: 52, paddingHorizontal: 16, fontSize: 20, color: colors.text },
  textInput: {
    flex: 0,
    fontSize: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
  },
  targets: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 22, marginBottom: 14 },
  tile: { width: '47%', flexGrow: 1, backgroundColor: colors.raised, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, gap: 4 },
  tileLabel: { fontSize: 12, color: colors.muted },
  tileValue: { fontSize: 26, color: colors.text },
  footer: { paddingHorizontal: 24, paddingTop: 10 },
  cta: { height: 54, borderRadius: 16, backgroundColor: colors.fuel, alignItems: 'center', justifyContent: 'center' },
});
