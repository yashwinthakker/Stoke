// Setup, shown the first time someone signs in and again from Profile → Change goals.
//   connect (Apple Health or WHOOP, required) → goals in your own words → goal cards →
//   about you → training (+ optional event) → food → [daily life] → targets.
// "Daily life" is asked only when the burn can't be measured (no Watch data, or neither
// source connected yet): with a few days of measured burn, activity level changes nothing.
// The coach asks the remaining questions (cuisines, meal times, coach tone...) one a day on Today.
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

import { Icon, Path, Svg } from '@/components/icon';
import { Num } from '@/components/ui';
import { fmt } from '@/data/sample-day';
import { measuredBurnDays, type HealthProfile } from '@/lib/apple-health';
import { GoalCards } from '@/components/goal-cards';
import { SourceCard } from '@/components/welcome';
import {
  applyAim,
  cleanGoals,
  engineFrom,
  eventFromGoals,
  goalFromText,
  legacyGoals,
  paceOptions,
  paceRate,
  type EngineGoal,
  type UserGoal,
} from '@/lib/goal-math';
import { GoalReadError, parseGoals } from '@/lib/goals';
import { cmToFtIn, ftInToCm } from '@/lib/units';
import { useHealth } from '@/lib/health';
import { useSession, type DataSource } from '@/lib/session';
import { listen, speechAvailable, type Listening } from '@/lib/speech';
import { localToday, useWhoop } from '@/lib/whoop';
import { postChange } from '@/lib/change-note';
import { useProfile, type Profile } from '@/lib/profile';
import { ACTIVITIES, baseTargets, type Activity, type Body, type Pace, type Sex } from '@/lib/targets';
import { colors, numbers, radius, words, screenTitle } from '@/theme/tokens';

const DIETS = ['Anything', 'Vegetarian', 'Eggetarian', 'Vegan', 'Pescatarian'];
const SEXES: { key: Sex; label: string }[] = [
  { key: 'female', label: 'Female' },
  { key: 'male', label: 'Male' },
  { key: 'other', label: 'Prefer not to say' },
];
const NOT_TRAINING = 'Not training yet';
const TRAINING = [
  'Gym',
  'Running',
  'HYROX',
  'CrossFit',
  'Cycling',
  'Swimming',
  'Team sport',
  'Yoga or Pilates',
  'Walking',
  NOT_TRAINING,
];
const EXPERIENCE: { key: NonNullable<Profile['experience']>; label: string }[] = [
  { key: 'new', label: 'Under 1' },
  { key: 'some', label: '1–3' },
  { key: 'experienced', label: '3+' },
];
export type StepKey = 'connect' | 'goals' | 'goalCards' | 'body' | 'training' | 'food' | 'life' | 'targets';

const SOURCE_NAME: Record<DataSource, string> = { apple: 'Apple Health', whoop: 'WHOOP' };
const GOAL_EXAMPLE = 'Lose 8 kg before my shaadi in March and get my VO2 max up';
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
/** "2027-03-20" → "20 March". */
const dayMonth = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTH_NAMES[Number(iso.slice(5, 7)) - 1]}`;
const AIMS: { key: EngineGoal; label: string }[] = [
  { key: 'performance', label: 'Fuel training' },
  { key: 'lose_fat', label: 'Lose fat' },
  { key: 'maintain', label: 'Maintain' },
  { key: 'build_muscle', label: 'Build' },
];

const PLACEHOLDER = colors.placeholder;

/** The iOS-style check on a chosen row. */
function Tick() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path d="M4 12.5l5.5 5.5L20 6" stroke={colors.yellow} strokeWidth={3} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

function Radio({ on }: { on: boolean }) {
  return (
    <View style={[styles.radio, on && styles.radioOn]}>
      {on ? (
        <Svg width={20} height={20} viewBox="0 0 24 24">
          <Path
            d="M4 12.5l5.5 5.5L20 6"
            stroke={colors.yellow}
            strokeWidth={3.4}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      ) : null}
    </View>
  );
}

function Choice({
  label,
  on,
  onPress,
  multi,
  grow,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  multi?: boolean;
  grow?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.pill, grow && styles.pillGrow, on && styles.pillOn]}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={{ checked: on }}>
      <Text style={[words(600), { fontSize: 15, color: on ? colors.ink : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

function Label({ children }: { children: string }) {
  return <Text style={[words(500), styles.label]}>{children}</Text>;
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
    <View style={styles.group}>
      <Label>{label}</Label>
      <View style={styles.inputRow}>
        <TextInput
          value={value}
          onChangeText={onChange}
          keyboardType="decimal-pad"
          placeholder={placeholder}
          placeholderTextColor={PLACEHOLDER}
          style={[numbers, styles.numberInput]}
          accessibilityLabel={label}
        />
        {unit ? <Text style={[words(500), { fontSize: 15, color: colors.muted, flexShrink: 0 }]}>{unit}</Text> : null}
      </View>
    </View>
  );
}

/** Height in cm or in feet and inches; always kept as centimetres. */
function HeightField({ value, onChange }: { value: string; onChange: (cm: string) => void }) {
  // People in the US and UK usually think in feet; everyone else in centimetres.
  const [feet, setFeet] = useState(() => /-(US|GB)$/.test(Intl.DateTimeFormat().resolvedOptions().locale));
  const cm = Number(value.replace(',', '.'));
  const known = cm > 0 ? cmToFtIn(cm) : null;
  const [ft, setFt] = useState(known ? String(known.ft) : '');
  const [inch, setInch] = useState(known ? String(known.inch) : '');
  const setBoth = (f: string, i: string) => {
    setFt(f);
    setInch(i);
    onChange(f || i ? String(ftInToCm(Number(f), Number(i))) : '');
  };
  return (
    <View style={styles.group}>
      <View style={styles.labelRow}>
        <Label>Height</Label>
        <View style={styles.unitSwitch} accessibilityRole="radiogroup">
          {(['cm', 'ft'] as const).map((u) => {
            const on = (u === 'ft') === feet;
            return (
              <Pressable
                key={u}
                onPress={() => {
                  if (u === 'ft' && cm > 0) {
                    const f = cmToFtIn(cm);
                    setFt(String(f.ft));
                    setInch(String(f.inch));
                  }
                  setFeet(u === 'ft');
                }}
                style={[styles.unitOption, on && styles.unitOn]}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={u === 'ft' ? 'Feet and inches' : 'Centimetres'}>
                <Text style={[words(600), { fontSize: 13, color: on ? colors.ink : colors.muted }]}>
                  {u === 'ft' ? 'ft in' : 'cm'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      {feet ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {(
            [
              [ft, (t: string) => setBoth(t, inch), 'ft', '5', 'Feet'],
              [inch, (t: string) => setBoth(ft, t), 'in', '10', 'Inches'],
            ] as const
          ).map(([v, set, unit, ph, a11y]) => (
            <View key={unit} style={[styles.inputRow, { flex: 1 }]}>
              <TextInput
                value={v}
                onChangeText={set}
                keyboardType="number-pad"
                maxLength={2}
                placeholder={ph}
                placeholderTextColor={PLACEHOLDER}
                style={[numbers, styles.numberInput]}
                accessibilityLabel={a11y}
              />
              <Text style={[words(500), { fontSize: 15, color: colors.muted, flexShrink: 0 }]}>{unit}</Text>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.inputRow}>
          <TextInput
            value={value}
            onChangeText={onChange}
            keyboardType="decimal-pad"
            placeholder="175"
            placeholderTextColor={PLACEHOLDER}
            style={[numbers, styles.numberInput]}
            accessibilityLabel="Height in centimetres"
          />
          <Text style={[words(500), { fontSize: 15, color: colors.muted, flexShrink: 0 }]}>cm</Text>
        </View>
      )}
    </View>
  );
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  maxLength?: number;
}) {
  return (
    <View style={styles.group}>
      <Label>{label}</Label>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={PLACEHOLDER}
        maxLength={maxLength}
        style={[words(400), styles.textInput]}
        accessibilityLabel={label}
      />
    </View>
  );
}

export default function SetupScreen() {
  const { start, only } = useLocalSearchParams<{ start?: string; only?: string }>();
  return <Setup startAt={start === 'goals' ? 'goals' : undefined} goalsOnly={only === 'goals'} />;
}

export function Setup({
  firstRun = false,
  onlyConnect = false,
  goalsOnly = false,
  startAt,
}: {
  firstRun?: boolean;
  /** Just the connect step: for someone signed in whose data source isn't connected. */
  onlyConnect?: boolean;
  /** Just the goals: words, cards, then the new targets (Profile's "Change goals", and people set up before goals existed). */
  goalsOnly?: boolean;
  /** Open at this step (e.g. Profile → Change goals opens at "goals"). */
  startAt?: StepKey;
}) {
  const insets = useSafeAreaInsets();
  const { profile, body: saved, save, update, targets: savedTargets } = useProfile();
  const health = useHealth();
  const whoop = useWhoop();
  const { signOut } = useSession();
  // First time, nothing is chosen yet (the profile's default isn't a choice); later, the saved one.
  const [source, setSource] = useState<DataSource | null>(
    profile?.onboarded_at && profile.health_source !== 'none' ? (profile.health_source as DataSource) : null,
  );
  const whoopConnected = !!whoop.status?.connected;
  const sourceConnected = source === 'whoop' ? whoopConnected : source === 'apple' ? health.connected : false;
  // Connected and synced, but no Health days came back: read access was probably turned off.
  const appleEmpty =
    source === 'apple' &&
    health.connected &&
    !!health.lastSyncedAt &&
    !health.busy &&
    !(whoop.latest && whoop.latest.source === 'apple');
  // "How active is your day?" only matters when the burn can't be measured. WHOOP always
  // measures it; Apple Health does with a Watch. Decided once, right after connecting.
  const [askActivity, setAskActivity] = useState(!(health.connected || whoopConnected));
  useEffect(() => {
    if (!firstRun && health.connected) measuredBurnDays().then((d) => setAskActivity(d < 3));
    // Only on open; the first-run connect step decides it in connectSource().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const shortPath = goalsOnly && !!saved;
  const steps: StepKey[] = onlyConnect
    ? ['connect']
    : shortPath
      ? ['goals', 'goalCards', 'targets']
      : [
          ...(firstRun || !(health.connected || whoopConnected) ? (['connect'] as StepKey[]) : []),
          'goals',
          'goalCards',
          'body',
          'training',
          'food',
          ...(askActivity ? (['life'] as StepKey[]) : []),
          'targets',
        ];
  const lastQuestion = steps[steps.length - 2];
  const barSteps = steps.filter((k) => k !== 'connect');
  const [index, setIndex] = useState(() => {
    // Old cards to check first, when someone set up before goals existed opens their goals.
    const first =
      startAt === 'goals' &&
      !profile?.goal_text &&
      (profile?.goals ?? []).length === 0 &&
      profile?.onboarded_at &&
      profile.goal
        ? 'goalCards'
        : startAt;
    return Math.max(0, first ? steps.indexOf(first) : 0);
  });
  const step = steps[index] ?? steps[0];
  const today = localToday();
  const [goalText, setGoalText] = useState(profile?.goal_text ?? '');
  const [parsedText, setParsedText] = useState(profile?.goal_text ?? '');
  // People set up before goals existed start from their old goal and event.
  const [goals, setGoals] = useState<UserGoal[]>(() => {
    const kept = cleanGoals(profile?.goals ?? [], today);
    if (kept.length || !profile?.onboarded_at) return kept;
    return legacyGoals(
      {
        goal: profile.goal,
        weightKg: profile.weight_kg,
        targetWeightKg: profile.target_weight_kg,
        eventName: profile.event_name,
        eventDate: profile.event_date,
      },
      today,
    );
  });
  const [aim, setAim] = useState<EngineGoal | null>(null);
  const [showAim, setShowAim] = useState(false);
  // A pace picked under Change; otherwise the goals (or the last saved pace) decide.
  const [pickedPace, setPickedPace] = useState<Pace | null>(null);
  const [goalNote, setGoalNote] = useState('');
  const [listening, setListening] = useState(false);
  const mic = useRef<Listening | null>(null);
  const [sex, setSex] = useState<Sex | null>(saved?.sex ?? null);
  const [birthYear, setBirthYear] = useState(saved ? String(saved.birthYear) : '');
  const [height, setHeight] = useState(saved ? String(saved.heightCm) : '');
  const [weight, setWeight] = useState(saved ? String(saved.weightKg) : '');
  const [fromHealth, setFromHealth] = useState(false);
  const [training, setTraining] = useState<string[]>(profile?.training_types ?? []);
  const [days, setDays] = useState<number | null>(profile?.training_days || null);
  const [experience, setExperience] = useState<Profile['experience']>(profile?.experience ?? null);
  const [diet, setDiet] = useState(profile?.diet_type ?? 'Anything');
  const [allergies, setAllergies] = useState((profile?.allergies ?? []).join(', '));
  const [dislikes, setDislikes] = useState(profile?.food_dislikes ?? '');
  const [activity, setActivity] = useState<Activity | null>(profile?.activity_level ?? null);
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
  const usable = goals.filter((g) => g.title.trim());
  const engine = applyAim(engineFrom(usable, n(weight) || 0, today, { heightCm: n(height) || undefined }), aim);
  const goal = engine.goal;
  const paced = goal === 'lose_fat' || goal === 'build_muscle';
  // A pace someone picked before ("Faster") stays when the goals don't call for a different one.
  const datedWeight = usable.some((g) => g.kind === 'weight' && g.date && g.target);
  const keepPace = !firstRun && !aim && !datedWeight && profile?.goal === goal && profile?.goal_pace;
  const pace = pickedPace ?? (keepPace ? profile!.goal_pace : engine.pace) ?? 'steady';
  const event = eventFromGoals(usable);
  // The plan in words. A clear weight goal is stated, not asked again; the Lose fat /
  // Maintain / Build choice shows when goals are vague or clash, or when they tap Change.
  const weightGoalCard = usable.find((g) => g.kind === 'weight');
  const kgSaid =
    weightGoalCard?.target && /kg/i.test(weightGoalCard.target.unit) ? Math.abs(weightGoalCard.target.value) : null;
  // The line states the pace the targets are actually built on, and what it reaches by the date.
  const options = paceOptions(goal, kgSaid, weightGoalCard?.date ?? null, today);
  const chosen = options.find((o) => o.pace === pace);
  const rate = chosen?.rate ?? paceRate(goal, pace);
  const aimLine =
    goal === 'lose_fat' || goal === 'build_muscle'
      ? `About ${rate} kg a week ${goal === 'lose_fat' ? 'down' : 'up'}${
          chosen?.kg && weightGoalCard?.date ? `, ${chosen.kg} kg by ${dayMonth(weightGoalCard.date)}` : ''
        }.`
      : goal === 'performance'
        ? 'Stoke will fuel your training.'
        : 'Stoke will keep you at maintenance.';
  const askAim = showAim || !!aim || !weightGoalCard || !!engine.note?.includes('first');
  const weightGoal = usable.find((g) => g.kind === 'weight' && g.target && /kg/i.test(g.target.unit));
  const notTraining = training.includes(NOT_TRAINING);
  const body: Body | null = bodyValid
    ? {
        goal,
        sex: sex!,
        birthYear: Math.round(n(birthYear)),
        heightCm: n(height),
        weightKg: n(weight),
        pace: paced ? pace : undefined,
        activity: activity ?? undefined,
        trainingDays: notTraining ? 0 : (days ?? undefined),
      }
    : null;
  // After saving, show what was stored (it uses measured burn when there is some).
  const preview = step === 'targets' && savedTargets ? savedTargets : body ? baseTargets(body) : null;

  const back = () =>
    index > 0 ? setIndex(index - 1) : firstRun ? undefined : router.canGoBack() ? router.back() : router.replace('/');

  function fill(known: HealthProfile | null) {
    if (!known) return;
    let any = false;
    if (known.sex && !sex) {
      setSex(known.sex);
      any = true;
    }
    if (known.birthYear && !birthYear) {
      setBirthYear(String(known.birthYear));
      any = true;
    }
    if (known.heightCm && !height) {
      setHeight(String(known.heightCm));
      any = true;
    }
    if (known.weightKg && !weight) {
      setWeight(String(known.weightKg));
      any = true;
    }
    setFromHealth(any);
  }

  async function connectSource() {
    if (source === 'apple') {
      const known = await health.connect();
      fill(known);
      setAskActivity((await measuredBurnDays()) < 3);
      if (known || health.connected) setIndex((i) => Math.min(i + 1, steps.length - 1));
    } else if (source === 'whoop') {
      await whoop.connect(); // the button then reads Continue once WHOOP says connected
    }
  }

  async function toggleMic() {
    if (listening) return mic.current?.stop();
    const before = goalText.trim();
    const s = await listen({
      onText: (t) => setGoalText(before ? `${before} ${t}` : t),
      onEnd: () => setListening(false),
      onError: (m) => setError(m),
    });
    if (s) {
      mic.current = s;
      setListening(true);
    }
  }

  async function readGoals() {
    mic.current?.stop();
    if (goalText.trim() === parsedText.trim() && goals.length) return setIndex(index + 1);
    setBusy(true);
    setError(null);
    try {
      const r = await parseGoals(goalText.trim());
      setGoals(r.goals);
      setGoalNote(r.note);
      setParsedText(goalText);
      setAim(null);
      setPickedPace(null);
      setIndex(index + 1);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Couldn't read that.";
      if (err instanceof GoalReadError && err.refused) {
        setError(message); // not about health or training: let them reword it
      } else {
        // The AI is down or today's limit is reached: carry on with their words as one card to edit.
        setGoals([goalFromText(goalText.trim().slice(0, 60))]);
        setGoalNote(message);
        setParsedText(goalText);
        setIndex(index + 1);
      }
    }
    setBusy(false);
  }

  async function finish() {
    if (!body) return;
    setBusy(true);
    setError(null);
    // What the goals were, so the coach can say what changed (only once set up, not the first time).
    const before = profile?.onboarded_at
      ? {
          titles: (profile.goals ?? []).map((g) => g.title),
          goal: profile.goal ?? null,
          pace: profile.goal_pace ?? null,
          kcal: profile.target_kcal,
        }
      : null;
    try {
      await save(body, {
        diet_type: diet,
        allergies: allergies
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean)
          .slice(0, 12),
        food_dislikes: dislikes.trim().slice(0, 300) || null,
        target_weight_kg: weightGoal ? Math.round((n(weight) + weightGoal.target!.value) * 10) / 10 : null,
        goal_text: goalText.trim().slice(0, 800) || null,
        goals: usable,
        training_types: training,
        experience: notTraining ? null : experience,
        // The planner and daily brief read the first dated event card.
        event_name: event.name,
        event_date: event.date,
        // First time: setup counts as finished only after the targets screen.
        ...(firstRun && !profile?.onboarded_at ? { onboarded_at: null } : {}),
      });
      if (before) postChange('goals', before);
      setIndex(steps.indexOf('targets'));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
    setBusy(false);
  }

  async function done() {
    if (firstRun && !profile?.onboarded_at) {
      setBusy(true);
      await update({ onboarded_at: new Date().toISOString() }).catch((err) =>
        setError(err instanceof Error ? err.message : String(err)),
      );
      setBusy(false);
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  const stepReady =
    step === 'connect'
      ? !!source
      : step === 'goals'
        ? !!goalText.trim()
        : step === 'goalCards'
          ? usable.length > 0
          : step === 'body'
            ? bodyValid
            : step === 'training'
              ? training.length > 0 && (notTraining || days != null)
              : step === 'life'
                ? !!activity
                : true;
  const canContinue = stepReady && (step !== lastQuestion || !!body);
  // Apple Health and WHOOP's browser sign-in don't exist in the web preview or Expo Go;
  // while developing, the connect step can be passed without them.
  const cannotConnectHere = (source === 'apple' && !health.available) || (source === 'whoop' && Platform.OS === 'web');
  const next = () => {
    if (step === 'connect') {
      if (sourceConnected || (__DEV__ && cannotConnectHere)) {
        if (source === 'whoop') {
          update({ health_source: 'whoop' }).catch(() => {});
          setAskActivity(false);
        }
        if (!onlyConnect) setIndex(index + 1);
        return;
      }
      return connectSource();
    }
    if (step === 'goals') return readGoals();
    if (step === lastQuestion) return finish();
    if (step === 'targets') return done();
    setIndex(index + 1);
  };
  const cta =
    step === 'connect'
      ? sourceConnected || (__DEV__ && cannotConnectHere)
        ? 'Continue'
        : source
          ? `Connect ${SOURCE_NAME[source]}`
          : 'Continue'
      : step === lastQuestion
        ? 'See my targets'
        : step === 'targets'
          ? firstRun
            ? 'Start'
            : 'Done'
          : 'Continue';
  const ctaOff = !canContinue || busy || health.busy === 'connecting' || whoop.busy === 'connecting';

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.body, { paddingTop: insets.top + 8 }]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          {index > 0 || !firstRun ? (
            <Pressable style={styles.round} onPress={back} accessibilityRole="button" accessibilityLabel="Back">
              <Icon name="back" size={18} color={colors.text} strokeWidth={2.2} />
            </Pressable>
          ) : null}
          {step !== 'connect' ? (
            <View
              style={styles.progress}
              accessible
              accessibilityLabel={`Step ${barSteps.indexOf(step) + 1} of ${barSteps.length}`}>
              {barSteps.map((k, i) => (
                <View
                  key={k}
                  style={[styles.segment, i <= barSteps.indexOf(step) && { backgroundColor: colors.fuel }]}
                />
              ))}
            </View>
          ) : null}
          {step === 'connect' && (firstRun || onlyConnect) ? (
            <Pressable onPress={() => signOut()} style={styles.signOut} accessibilityRole="button" hitSlop={8}>
              <Text style={[words(500), { fontSize: 15, color: colors.muted }]}>Sign out</Text>
            </Pressable>
          ) : null}
        </View>

        {step === 'connect' ? (
          <>
            <Text style={screenTitle} accessibilityRole="header">
              {source ? `Connect ${SOURCE_NAME[source]}` : 'Where does your data live?'}
            </Text>
            <Text style={[words(400), styles.sub]}>
              {source ? 'Targets follow your sleep and training.' : 'An iPhone on its own is enough.'}
            </Text>
            {!source ? (
              <View style={{ gap: 12, marginTop: 24 }}>
                {(['apple', 'whoop'] as DataSource[]).map((k) => (
                  <SourceCard
                    key={k}
                    source={k}
                    selected={k === source}
                    onPress={() => setSource(k === source ? null : k)}
                  />
                ))}
              </View>
            ) : null}
            <Text style={[words(500), styles.note]}>
              {sourceConnected
                ? 'Connected. Stoke only reads, and never sells your data.'
                : cannotConnectHere
                  ? source === 'apple'
                    ? 'Apple Health works in the iPhone app only.'
                    : 'WHOOP sign-in is skipped in the web preview.'
                  : 'Stoke only reads, and never sells your data.'}
            </Text>
            {appleEmpty ? (
              <Text style={[words(500), styles.warn]}>
                Stoke can&apos;t see Health data. In Settings, open Health, then Data Access, then Stoke, and turn
                everything on.
              </Text>
            ) : null}
            {health.message && source === 'apple' ? (
              <Text style={[words(500), styles.warn]}>{health.message}</Text>
            ) : null}
            {whoop.message && source === 'whoop' ? (
              <Text style={[words(500), styles.warn]}>{whoop.message}</Text>
            ) : null}
          </>
        ) : null}

        {step === 'goals' ? (
          <>
            <Text style={screenTitle} accessibilityRole="header">
              What are you working towards?
            </Text>
            <Text style={[words(400), styles.sub]}>In your own words. Say it or type it.</Text>
            <View style={{ gap: 14, marginTop: 24 }}>
              <TextInput
                value={goalText}
                onChangeText={setGoalText}
                placeholder={GOAL_EXAMPLE}
                placeholderTextColor={PLACEHOLDER}
                multiline
                maxLength={800}
                style={[words(400), styles.goalInput]}
                accessibilityLabel="Your goals, in your own words"
              />
              {speechAvailable() ? (
                <Pressable
                  onPress={toggleMic}
                  style={[styles.micButton, listening && { backgroundColor: colors.ember }]}
                  accessibilityRole="button"
                  accessibilityLabel={listening ? 'Stop listening' : 'Say it'}>
                  <Icon name="mic" size={20} color={listening ? colors.ink : colors.emberText} strokeWidth={2.2} />
                  <Text style={[words(600), { fontSize: 15, color: listening ? colors.ink : colors.text }]}>
                    {listening ? 'Listening' : 'Say it'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </>
        ) : null}

        {step === 'goalCards' ? (
          <>
            <Text style={screenTitle} accessibilityRole="header">
              Your goals
            </Text>
            <Text style={[words(400), styles.sub]}>Tap one to change it.</Text>
            <View style={{ marginTop: 24 }}>
              <GoalCards goals={goals} onChange={setGoals} />
            </View>
            {usable.length ? (
              <View style={styles.aim}>
                <View style={styles.aimHead}>
                  {!(askAim && options.length) ? (
                    <Text style={[words(600), { fontSize: 15, lineHeight: 21, color: colors.text, flex: 1 }]}>
                      {aimLine}
                    </Text>
                  ) : null}
                  {!askAim ? (
                    <Pressable onPress={() => setShowAim(true)} hitSlop={10} accessibilityRole="button">
                      <Text style={[words(600), { fontSize: 14, color: colors.emberText }]}>Change</Text>
                    </Pressable>
                  ) : null}
                </View>
                {engine.note ? (
                  <Text style={[words(400), { fontSize: 14, color: colors.soft }]}>{engine.note}</Text>
                ) : null}
                {askAim ? (
                  <View style={styles.aimSwitch} accessibilityRole="radiogroup">
                    {AIMS.filter((a) => a.key !== 'performance' || goal === 'performance').map((a) => {
                      const on = goal === a.key;
                      return (
                        <Pressable
                          key={a.key}
                          onPress={() => setAim(a.key)}
                          style={[styles.aimOption, on && styles.aimOptionOn]}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on }}>
                          <Text style={[words(600), { fontSize: 14, color: on ? colors.ink : colors.soft }]}>
                            {a.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
                {askAim && options.length ? (
                  // Pace rows: what each pace gets to by the goal's date, the chosen one ticked.
                  <View style={{ marginTop: 12 }}>
                    <Text style={[words(500), { fontSize: 13, color: colors.chalkDim, paddingBottom: 6 }]}>
                      {weightGoalCard?.date ? `By ${dayMonth(weightGoalCard.date)}` : 'Each week'}
                    </Text>
                    <View style={styles.paces} accessibilityRole="radiogroup">
                      {options.map((o) => {
                        const on = o.pace === pace;
                        const name = o.pace === 'gentle' ? 'Gentle' : o.pace === 'steady' ? 'Steady' : 'Faster';
                        return (
                          <Pressable
                            key={o.pace}
                            onPress={() => setPickedPace(o.pace)}
                            style={styles.paceRow}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: on }}>
                            <Text
                              style={[
                                words(on ? 600 : 400),
                                { flex: 1, fontSize: 15, color: on ? colors.text : colors.soft },
                              ]}>
                              {name}
                            </Text>
                            <Text style={[numbers, { fontSize: 20, color: on ? colors.text : colors.soft }]}>
                              {o.kg != null && weightGoalCard?.date ? `${o.kg} kg` : `${o.rate} kg`}
                            </Text>
                            <Text style={[words(400), { width: 74, fontSize: 13, color: colors.chalkFaint }]}>
                              {o.kg != null && weightGoalCard?.date ? `${o.rate} a week` : 'a week'}
                            </Text>
                            <View style={{ width: 22, alignItems: 'center' }}>{on ? <Tick /> : null}</View>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ) : null}
                {kgSaid && (goal === 'maintain' || goal === 'performance') ? (
                  <Text style={[words(400), { fontSize: 14, color: colors.soft }]}>
                    Your {kgSaid}&nbsp;kg goal stays listed but won&apos;t set your food.
                  </Text>
                ) : null}
              </View>
            ) : (
              <Text style={[words(500), styles.warn]}>Add at least one goal.</Text>
            )}
            {goalNote ? <Text style={[words(400), styles.note]}>{goalNote}</Text> : null}
          </>
        ) : null}

        {step === 'body' ? (
          <>
            <Text style={screenTitle} accessibilityRole="header">
              About you
            </Text>
            {fromHealth ? (
              <Text style={[words(400), styles.sub]}>
                From {SOURCE_NAME[source ?? 'apple']}. Check they&apos;re right.
              </Text>
            ) : null}
            <View style={styles.stack}>
              <View style={styles.group}>
                <Label>Sex</Label>
                <View style={styles.pills} accessibilityRole="radiogroup">
                  {SEXES.map((s) => (
                    <Choice key={s.key} label={s.label} on={sex === s.key} onPress={() => setSex(s.key)} />
                  ))}
                </View>
              </View>
              <Field label="Year of birth" value={birthYear} onChange={setBirthYear} unit="" placeholder="1995" />
              <HeightField value={height} onChange={setHeight} />
              <Field label="Weight" value={weight} onChange={setWeight} unit="kg" placeholder="72" />
            </View>
          </>
        ) : null}

        {step === 'training' ? (
          <>
            <Text style={screenTitle} accessibilityRole="header">
              How do you train?
            </Text>
            <Text style={[words(400), styles.sub]}>Pick all that apply.</Text>
            <View style={styles.stack}>
              <View style={styles.pills}>
                {TRAINING.map((t) => {
                  const on = training.includes(t);
                  return (
                    <Choice
                      key={t}
                      label={t}
                      on={on}
                      multi
                      onPress={() =>
                        setTraining(
                          t === NOT_TRAINING
                            ? on
                              ? []
                              : [t]
                            : on
                              ? training.filter((x) => x !== t)
                              : [...training.filter((x) => x !== NOT_TRAINING), t],
                        )
                      }
                    />
                  );
                })}
              </View>
              {!notTraining ? (
                <>
                  <View style={styles.group}>
                    <Label>Days a week</Label>
                    <View style={styles.days} accessibilityRole="radiogroup">
                      {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                        <Choice key={d} label={String(d)} on={days === d} onPress={() => setDays(d)} grow />
                      ))}
                    </View>
                  </View>
                  <View style={styles.group}>
                    <Label>Years training</Label>
                    <View style={styles.days} accessibilityRole="radiogroup">
                      {EXPERIENCE.map((e) => (
                        <Choice
                          key={e.key}
                          label={e.label}
                          on={experience === e.key}
                          onPress={() => setExperience(e.key)}
                          grow
                        />
                      ))}
                    </View>
                  </View>
                </>
              ) : null}
            </View>
          </>
        ) : null}

        {step === 'food' ? (
          <>
            <Text style={screenTitle} accessibilityRole="header">
              How do you eat?
            </Text>
            <View style={styles.stack}>
              <View style={styles.pills} accessibilityRole="radiogroup">
                {DIETS.map((d) => (
                  <Choice key={d} label={d} on={diet === d} onPress={() => setDiet(d)} />
                ))}
              </View>
              <TextField
                label="Allergies (optional)"
                value={allergies}
                onChange={setAllergies}
                placeholder="e.g. peanuts, shellfish"
              />
              <TextField
                label="Dislikes (optional)"
                value={dislikes}
                onChange={setDislikes}
                placeholder="e.g. mushrooms, olives"
                maxLength={300}
              />
            </View>
          </>
        ) : null}

        {step === 'life' ? (
          <>
            <Text style={screenTitle} accessibilityRole="header">
              How active is your day?
            </Text>
            <Text style={[words(400), styles.sub]}>Outside training.</Text>
            <View style={styles.options} accessibilityRole="radiogroup">
              {ACTIVITIES.map((a) => {
                const on = activity === a.key;
                return (
                  <Pressable
                    key={a.key}
                    onPress={() => setActivity(a.key)}
                    style={[styles.option, on && styles.optionOn]}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}>
                    <View style={styles.optionRow}>
                      <View style={{ flex: 1, gap: 3 }}>
                        <Text style={[words(600), { fontSize: 17, color: colors.text }]}>{a.label}</Text>
                        <Text style={[words(400), { fontSize: 14, color: colors.muted }]}>{a.detail}</Text>
                      </View>
                      <Radio on={on} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        {step === 'targets' && preview ? (
          <>
            <Text style={screenTitle} accessibilityRole="header">
              Your daily targets
            </Text>
            <Text style={[words(400), styles.sub]}>Higher on hard training days.</Text>
            <View style={styles.targetFrame}>
              <View style={styles.hero}>
                  <Num value={fmt(preview.kcal)} unit=" kcal" size={60} color={colors.fuel} />
              </View>
              <View style={styles.macros}>
                {(
                  [
                    ['Protein', preview.protein, colors.protein],
                    ['Carbs', preview.carbs, colors.carbs],
                    ['Fat', preview.fat, colors.fat],
                  ] as const
                ).map(([label, grams, color], i) => (
                  <View key={label} style={[styles.macro, i > 0 && styles.macroDivided]}>
                    <Text style={[words(500), styles.heroLabel]}>{label}</Text>
                    <Num value={grams} unit=" g" size={24} color={color} fit />
                  </View>
                ))}
              </View>
            </View>
            <Text style={[words(400), styles.fine]}>
              Pregnant, or have a medical or eating condition? Check with a doctor first.
            </Text>
          </>
        ) : null}

        {error ? <Text style={[words(500), styles.warn]}>{error}</Text> : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <Pressable
          onPress={next}
          disabled={ctaOff}
          style={[styles.cta, !canContinue && styles.ctaOff]}
          accessibilityRole="button"
          accessibilityState={{ disabled: ctaOff }}>
          {busy || health.busy === 'connecting' ? (
            <ActivityIndicator color={colors.ink} />
          ) : (
            <Text
              style={[
                words(700),
                {
                  fontSize: 17,
                  color: canContinue ? colors.ink : colors.muted,
                },
              ]}>
              {cta}
            </Text>
          )}
        </Pressable>
        {step === 'connect' && source && !sourceConnected ? (
          <Pressable
            onPress={() => {
              setSource(source === 'apple' ? 'whoop' : 'apple');
            }}
            style={styles.swap}
            accessibilityRole="button">
            <Text style={[words(600), { fontSize: 15, color: colors.emberText }]}>
              Use {SOURCE_NAME[source === 'apple' ? 'whoop' : 'apple']} instead
            </Text>
          </Pressable>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ink },
  body: { paddingHorizontal: 20, paddingBottom: 48 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, height: 44 },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progress: { flex: 1, flexDirection: 'row', gap: 6 },
  // Steps as chalk rules on the board: 2 pt lines, the done ones in yellow.
  segment: {
    flex: 1,
    height: 2,
    backgroundColor: colors.rule,
  },
  title: {
    marginTop: 36,
    fontSize: 30,
    letterSpacing: -0.6,
    color: colors.text,
  },
  sub: { marginTop: 8, fontSize: 16, lineHeight: 22, color: colors.muted },
  note: { marginTop: 28, fontSize: 14, color: colors.soft },
  warn: {
    marginTop: 12,
    fontSize: 14,
    lineHeight: 20,
    color: colors.recoveryMid,
  },
  // Choices are ruled rows on the board; the chosen one gets the yellow tick and chalk-white words.
  options: { marginTop: 24, borderTopWidth: 1, borderTopColor: colors.rule },
  option: {
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.rule,
  },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  optionOn: {},
  stack: { gap: 22, marginTop: 24 },
  group: { gap: 8 },
  hint: { fontSize: 13, color: colors.muted },
  label: { fontSize: 13, color: colors.muted },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Chosen: a chalk-yellow tick, no filled dot.
  radioOn: { borderWidth: 0 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  days: { flexDirection: 'row', gap: 3 },
  pill: {
    paddingHorizontal: 16,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.chip,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  pillGrow: { flex: 1, paddingHorizontal: 0 },
  pillOn: { backgroundColor: colors.fuel, borderColor: colors.fuel },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.button,
    paddingRight: 16,
  },
  numberInput: {
    flex: 1,
    minWidth: 0,
    height: 52,
    paddingHorizontal: 16,
    fontSize: 20,
    color: colors.text,
  },
  textInput: {
    height: 52,
    paddingHorizontal: 16,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.button,
  },
  goalInput: {
    minHeight: 140,
    padding: 16,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    fontSize: 17,
    lineHeight: 24,
    color: colors.text,
    textAlignVertical: 'top',
  },
  micButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: radius.button,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.dash,
  },
  // The plan line is plain chalk text on the board, Change inline.
  aim: { gap: 4, marginTop: 20 },
  aimSwitch: { flexDirection: 'row', gap: 6, marginTop: 12 },
  paces: { borderTopWidth: 1, borderTopColor: colors.rule },
  paceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    borderBottomWidth: 1,
    borderBottomColor: colors.rule,
  },
  aimHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  aimOption: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: colors.rule,
  },
  aimOptionOn: { backgroundColor: colors.yellow, borderColor: colors.yellow },
  signOut: { marginLeft: 'auto', minHeight: 44, justifyContent: 'center' },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  unitSwitch: { flexDirection: 'row', gap: 4, padding: 3, borderRadius: 999, backgroundColor: colors.surface },
  unitOption: {
    minHeight: 30,
    minWidth: 48,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  unitOn: { backgroundColor: colors.ember },
  swap: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', marginTop: 4 },
  textButton: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
  },
  targetFrame: {
    marginTop: 28,
    padding: 16,
    gap: 16,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.dash,
  },
  hero: { gap: 2 },
  heroLabel: { fontSize: 13, color: colors.muted },
  macros: { flexDirection: 'row', paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.rule },
  macro: { flex: 1, gap: 4 },
  macroDivided: { borderLeftWidth: 1, borderLeftColor: colors.rule, paddingLeft: 12 },
  fine: { marginTop: 28, fontSize: 13, lineHeight: 18, color: colors.muted },
  footer: { paddingHorizontal: 20, paddingTop: 10 },
  cta: {
    height: 54,
    borderRadius: radius.button,
    backgroundColor: colors.fuel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaOff: { backgroundColor: colors.raised },
  skip: {
    alignSelf: 'center',
    minHeight: 44,
    justifyContent: 'center',
    marginTop: 4,
  },
});
