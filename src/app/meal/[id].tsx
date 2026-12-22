// Review a logged meal: the AI's estimate, food by food. Adjust portions, fix numbers,
// add what it missed, then save (optionally as a "usual" meal for one-tap logging).
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { Overline } from '@/components/ui';
import { fmt } from '@/data/sample-day';
import {
  clock,
  deleteMeal,
  estimate,
  getMeal,
  mealSlot,
  saveFavourite,
  saveMeal,
  setMealTime,
  sumItems,
  toDraft,
  type FoodDraft,
  type Meal,
} from '@/lib/meals';
import { fibreEaten } from '@/lib/fibre';
import { scaleToGrams } from '@/lib/food-scale';
import { colors, numbers, words } from '@/theme/tokens';

/** An item on screen: the saved food plus a portion multiplier from the − / + buttons. */
type Row = { key: string; base: FoodDraft; scale: number };

const STEP = 0.25;
let keySeq = 0;
const newKey = () => `row-${keySeq++}`;

function scaled(r: Row): FoodDraft {
  const s = r.scale;
  const r1 = (n: number | null) => (n == null ? null : Math.round(n * s * 10) / 10);
  if (s === 1) return r.base;
  return {
    ...r.base,
    portion: r.base.portion ? `${s}× ${r.base.portion}` : `${s}× portion`,
    grams: r1(r.base.grams),
    kcal: Math.round(r.base.kcal * s),
    protein_g: r1(r.base.protein_g) ?? 0,
    carbs_g: r1(r.base.carbs_g) ?? 0,
    fat_g: r1(r.base.fat_g) ?? 0,
    fibre_g: r1(r.base.fibre_g),
  };
}

const blankFood: FoodDraft = {
  name: '',
  portion: '',
  grams: null,
  kcal: 0,
  protein_g: 0,
  carbs_g: 0,
  fat_g: 0,
  fibre_g: null,
  confidence: 'high',
};

function MacroDot({ letter, value, color }: { letter: string; value: number; color: string }) {
  return (
    <Text style={[words(400), styles.macro]}>
      <Text style={{ color }}>● </Text>
      {letter} <Text style={[numbers, { fontSize: 14, color: colors.text }]}>{Math.round(value)}</Text> g
    </Text>
  );
}

function FoodCard({ row, onStep, onEdit }: { row: Row; onStep: (delta: number) => void; onEdit: () => void }) {
  const f = scaled(row);
  const unsure = row.base.confidence === 'low';
  return (
    <View style={[styles.card, unsure && { borderColor: colors.carbs }]}>
      <Pressable
        onPress={onEdit}
        accessibilityRole="button"
        accessibilityLabel={`Edit ${f.name}`}
        style={styles.rowBetween}>
        <Text style={[words(600), styles.foodName]} numberOfLines={2}>
          {f.name}
        </Text>
        <Text style={[numbers, { fontSize: 20, color: colors.text }]}>
          {fmt(f.kcal)}
          <Text style={[words(400), { fontSize: 13, color: colors.muted }]}> kcal</Text>
        </Text>
      </Pressable>
      <View style={styles.rowBetween}>
        <Text style={[words(400), styles.portion]} numberOfLines={2}>
          {[
            f.portion,
            // Skip the grams if the portion already says them, e.g. "1 bowl (200 g)".
            f.grams && !(f.portion ?? '').includes(`${Math.round(f.grams)} g`) ? `${Math.round(f.grams)} g` : null,
          ]
            .filter(Boolean)
            .join(', ') || 'Portion not set'}
        </Text>
        <View style={styles.stepper}>
          <Pressable
            style={styles.stepButton}
            onPress={() => onStep(-STEP)}
            disabled={row.scale <= STEP}
            accessibilityRole="button"
            accessibilityLabel={`Less ${f.name}`}>
            <Text style={[words(600), styles.stepText, row.scale <= STEP && { color: colors.muted }]}>−</Text>
          </Pressable>
          <View style={styles.stepDivider} />
          <Pressable
            style={styles.stepButton}
            onPress={() => onStep(STEP)}
            accessibilityRole="button"
            accessibilityLabel={`More ${f.name}`}>
            <Text style={[words(600), styles.stepText]}>+</Text>
          </Pressable>
        </View>
      </View>
      <View style={[styles.rowBetween, { justifyContent: 'flex-start', gap: 14 }]}>
        <MacroDot letter="P" value={f.protein_g} color={colors.protein} />
        <MacroDot letter="C" value={f.carbs_g} color={colors.carbs} />
        <MacroDot letter="F" value={f.fat_g} color={colors.fat} />
        {unsure ? <Text style={[words(600), styles.check]}>Check this</Text> : null}
      </View>
      {unsure ? (
        <Text style={[words(400), styles.macro]}>The AI wasn&apos;t sure about this one. Tap its name to fix it.</Text>
      ) : null}
    </View>
  );
}

const STEPS_MIN = [-60, -15, 15, 60];

function TimeEditor({
  visible,
  initial,
  onSave,
  onClose,
}: {
  visible: boolean;
  initial: Date;
  onSave: (d: Date) => void;
  onClose: () => void;
}) {
  const [t, setT] = useState(initial);
  const [openedAt] = useState(() => Date.now()); // the editor remounts each time it opens
  const future = t.getTime() > openedAt + 5 * 60 * 1000;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.sheetWrap}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          <Text style={[words(600), { fontSize: 18, color: colors.text }]}>When did you eat this?</Text>
          <Text style={[numbers, { fontSize: 40, color: colors.text, textAlign: 'center' }]}>
            {clock(t.toISOString())}
          </Text>
          <Text style={[words(400), { fontSize: 13, color: colors.muted, textAlign: 'center' }]}>
            {mealSlot(t.toISOString())},{' '}
            {t.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {STEPS_MIN.map((m) => (
              <Pressable
                key={m}
                style={[styles.button, styles.buttonGhost, { flex: 1, height: 44 }]}
                onPress={() => setT((d) => new Date(d.getTime() + m * 60_000))}
                accessibilityRole="button"
                accessibilityLabel={`${m > 0 ? 'Later' : 'Earlier'} by ${Math.abs(m)} minutes`}>
                <Text style={[words(600), { fontSize: 14, color: colors.text }]}>
                  {m > 0 ? '+' : '−'}
                  {Math.abs(m) === 60 ? '1 h' : `${Math.abs(m)} m`}
                </Text>
              </Pressable>
            ))}
          </View>
          {future ? (
            <Text style={[words(500), { fontSize: 13, color: colors.recoveryMid }]}>That time is in the future.</Text>
          ) : null}
          <Pressable
            style={[styles.button, styles.buttonPrimary, future && { opacity: 0.5 }]}
            disabled={future}
            onPress={() => onSave(t)}
            accessibilityRole="button">
            <Text style={[words(700), { color: colors.ink, fontSize: 16 }]}>Save time</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={[words(500), { fontSize: 12, color: colors.muted }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        style={[numbers, styles.field]}
        accessibilityLabel={label}
        selectTextOnFocus
      />
    </View>
  );
}

function FoodEditor({
  food,
  onSave,
  onRemove,
  onClose,
}: {
  food: FoodDraft | null;
  onSave: (f: FoodDraft) => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  // The parent remounts this editor (via key) for each food, so these start from that food.
  const [name, setName] = useState(food?.name ?? '');
  const [portion, setPortion] = useState(food?.portion ?? '');
  const [kcal, setKcal] = useState(food ? String(Math.round(food.kcal)) : '');
  const [p, setP] = useState(food ? String(food.protein_g) : '');
  const [c, setC] = useState(food ? String(food.carbs_g) : '');
  const [fat, setFat] = useState(food ? String(food.fat_g) : '');
  const [grams, setGrams] = useState(food?.grams ? String(Math.round(food.grams)) : '');
  // What the food is at a known weight. Every new weight scales from this, never from the
  // last keystroke, so typing 1, 2, 20, 200 lands on exactly what 200 g should be.
  const [basis, setBasis] = useState(food?.grams ? food : null);
  const changeGrams = (text: string) => {
    setGrams(text);
    const g = Number(text.replace(',', '.'));
    if (!basis || !(g > 0)) return;
    const next = scaleToGrams(basis, g);
    setKcal(String(next.kcal));
    setP(String(next.protein_g));
    setC(String(next.carbs_g));
    setFat(String(next.fat_g));
  };
  /** A number typed by hand becomes the new basis at the current weight. */
  const typed = (set: (v: string) => void, key: 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g') => (v: string) => {
    set(v);
    const g = Number(grams.replace(',', '.'));
    if (basis && g > 0) {
      const now = scaleToGrams(basis, g);
      setBasis({ ...now, [key]: num(v), grams: g });
    }
  };

  const num = (s: string) => Math.max(0, Number(s.replace(',', '.')) || 0);
  const canSave = name.trim().length > 0;

  return (
    <Modal visible={!!food} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.sheetWrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close editor" />
        <View style={styles.sheet}>
          <Text style={[words(600), { fontSize: 18, color: colors.text }]}>
            {onRemove ? 'Fix this food' : 'Add a food'}
          </Text>
          <View style={{ gap: 4 }}>
            <Text style={[words(500), { fontSize: 12, color: colors.muted }]}>Food</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="e.g. Greek yogurt"
              placeholderTextColor={colors.placeholder}
              style={[words(400), styles.field]}
            />
          </View>
          <View style={{ gap: 4 }}>
            <Text style={[words(500), { fontSize: 12, color: colors.muted }]}>Portion</Text>
            <TextInput
              value={portion}
              onChangeText={setPortion}
              placeholder="e.g. 1 bowl, 150 g"
              placeholderTextColor={colors.placeholder}
              style={[words(400), styles.field]}
            />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <NumberField label="Grams" value={grams} onChange={changeGrams} />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <NumberField label="kcal" value={kcal} onChange={typed(setKcal, 'kcal')} />
            <NumberField label="Protein g" value={p} onChange={typed(setP, 'protein_g')} />
            <NumberField label="Carbs g" value={c} onChange={typed(setC, 'carbs_g')} />
            <NumberField label="Fat g" value={fat} onChange={typed(setFat, 'fat_g')} />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {onRemove ? (
              <Pressable
                style={[styles.button, styles.buttonGhost, { flex: 1 }]}
                onPress={onRemove}
                accessibilityRole="button">
                <Text style={[words(600), { color: colors.recoveryLow, fontSize: 15 }]}>Remove</Text>
              </Pressable>
            ) : null}
            <Pressable
              style={[styles.button, styles.buttonPrimary, { flex: 2 }, !canSave && { opacity: 0.5 }]}
              disabled={!canSave}
              onPress={() =>
                onSave({
                  ...(food ?? blankFood),
                  name: name.trim(),
                  portion: portion.trim() || null,
                  grams: Number(grams.replace(',', '.')) > 0 ? Number(grams.replace(',', '.')) : (food?.grams ?? null),
                  kcal: Math.round(num(kcal)),
                  protein_g: num(p),
                  carbs_g: num(c),
                  fat_g: num(fat),
                  confidence: 'high',
                })
              }
              accessibilityRole="button">
              <Text style={[words(700), { color: colors.ink, fontSize: 16 }]}>Done</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default function MealReview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [meal, setMeal] = useState<Meal | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState<'loading' | 'reading' | 'ready' | 'failed' | 'missing'>('loading');
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState<'meal' | 'usual' | null>(null);
  const [editing, setEditing] = useState<{ key: string | null; food: FoodDraft; seq: number } | null>(null);
  const started = useRef(false);
  const [editingTime, setEditingTime] = useState(false);

  const load = useCallback(async () => {
    const m = await getMeal(id);
    if (!m) return setStatus('missing');
    setMeal(m);
    setRows(m.food_items.map((f) => ({ key: newKey(), base: toDraft(f), scale: 1 })));
    return m;
  }, [id]);

  const read = useCallback(async () => {
    setStatus('reading');
    setMessage(null);
    const err = await estimate(id);
    await load();
    setMessage(err);
    setStatus(err ? 'failed' : 'ready');
  }, [id, load]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    load().then((m) => {
      if (!m) return;
      if (m.status === 'estimating') read();
      else if (m.status === 'failed') {
        setStatus('failed');
        if (!m.food_items.length)
          setMessage("This meal wasn't read automatically. Try again, or add the foods by hand.");
      } else setStatus('ready');
    });
  }, [load, read]);

  const items = rows.map(scaled);
  const total = sumItems(items);
  const title = meal ? `${mealSlot(meal.eaten_at)}, ${clock(meal.eaten_at)}` : 'Meal';
  const source =
    meal?.source === 'photo' ? 'your photo' : meal?.source === 'favourite' ? 'your usual meal' : 'what you said';

  const leave = () => router.replace('/');

  async function save(asUsual: boolean) {
    if (!meal) return;
    setSaving(asUsual ? 'usual' : 'meal');
    try {
      await saveMeal(meal.id, items, meal.title);
      if (asUsual)
        await saveFavourite(
          meal.title ||
            items
              .map((f) => f.name)
              .slice(0, 2)
              .join(', '),
          items,
        );
      leave();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
      setSaving(null);
    }
  }

  function confirmDelete() {
    if (!meal) return;
    const go = async () => {
      await deleteMeal(meal);
      leave();
    };
    if (Platform.OS === 'web') return void go();
    Alert.alert('Delete this meal?', 'It will be removed from today and your history.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: go },
    ]);
  }

  return (
    <View style={[styles.page, { paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <Pressable style={styles.round} onPress={leave} accessibilityRole="button" accessibilityLabel="Back to Today">
          <Icon name="back" size={18} color={colors.text} strokeWidth={2.2} />
        </Pressable>
        <Pressable
          style={{ flex: 1, gap: 2 }}
          onPress={() => meal && setEditingTime(true)}
          disabled={!meal}
          accessibilityRole="button"
          accessibilityLabel={`${title}. Change the time`}>
          <Text style={[words(600), { fontSize: 20, color: colors.text }]} accessibilityRole="header">
            {title} <Text style={[words(400), { fontSize: 13, color: colors.fuel }]}>edit</Text>
          </Text>
          <Text style={[words(400), { fontSize: 12, color: colors.muted }]}>
            {status === 'reading' ? 'Reading your meal…' : `Estimated from ${source}, tap a food to fix it`}
          </Text>
        </Pressable>
        {meal ? (
          <Pressable
            style={styles.round}
            onPress={confirmDelete}
            accessibilityRole="button"
            accessibilityLabel="Delete meal">
            <Icon name="trash" size={17} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {status === 'loading' || status === 'reading' ? (
          <View style={[styles.card, styles.reading]}>
            <ActivityIndicator color={colors.fuel} />
            <Text style={[words(500), { fontSize: 15, color: colors.text }]}>
              {status === 'reading' ? 'Reading your meal… this takes a few seconds' : 'Loading…'}
            </Text>
            <Text style={[words(400), styles.macro]}>You can leave this screen; the meal is already saved.</Text>
          </View>
        ) : null}

        {status === 'missing' ? <Text style={[words(400), styles.macro]}>This meal no longer exists.</Text> : null}

        {message ? (
          <View style={[styles.card, { borderColor: colors.carbs, gap: 10 }]}>
            <Text style={[words(500), { fontSize: 14, lineHeight: 20, color: colors.text }]}>{message}</Text>
            {status === 'failed' && (meal?.photo_path || meal?.raw_input) ? (
              <Pressable onPress={read} accessibilityRole="button" style={styles.retry}>
                <Text style={[words(600), { fontSize: 13, color: colors.fuel }]}>Try reading it again</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {meal?.raw_input && status !== 'reading' ? (
          <Text style={[words(400), styles.macro]}>You said: “{meal.raw_input}”</Text>
        ) : null}

        {status === 'ready' || status === 'failed'
          ? rows.map((row) => (
              <FoodCard
                key={row.key}
                row={row}
                onStep={(d) =>
                  setRows((rs) =>
                    rs.map((r) =>
                      r.key === row.key ? { ...r, scale: Math.max(STEP, Math.round((r.scale + d) * 100) / 100) } : r,
                    ),
                  )
                }
                onEdit={() => setEditing({ key: row.key, food: scaled(row), seq: Date.now() })}
              />
            ))
          : null}

        {status === 'ready' || status === 'failed' ? (
          <Pressable
            style={styles.add}
            onPress={() => setEditing({ key: null, food: blankFood, seq: Date.now() })}
            accessibilityRole="button">
            <Text style={[words(500), { fontSize: 13, color: colors.muted }]}>+ Add something I missed</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={[styles.rowBetween, { alignItems: 'baseline' }]}>
          <Overline>Meal total</Overline>
          <Text style={[numbers, { fontSize: 26, color: colors.text }]}>
            {fmt(total.kcal)}
            <Text style={[words(400), { fontSize: 14, color: colors.muted }]}>
              {' '}
              kcal, P {Math.round(total.protein)}, C {Math.round(total.carbs)}, F {Math.round(total.fat)}, fibre{' '}
              {Math.round(fibreEaten(items))} g
            </Text>
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable
            style={[styles.button, styles.buttonGhost, { flex: 1 }, (!items.length || !!saving) && { opacity: 0.5 }]}
            disabled={!items.length || !!saving}
            onPress={() => save(true)}
            accessibilityRole="button">
            {saving === 'usual' ? (
              <ActivityIndicator color={colors.text} />
            ) : (
              <Text style={[words(600), { fontSize: 14, color: colors.text }]}>Save as usual</Text>
            )}
          </Pressable>
          <Pressable
            style={[styles.button, styles.buttonPrimary, { flex: 2 }, (!items.length || !!saving) && { opacity: 0.5 }]}
            disabled={!items.length || !!saving}
            onPress={() => save(false)}
            accessibilityRole="button">
            {saving === 'meal' ? (
              <ActivityIndicator color={colors.ink} />
            ) : (
              <Text style={[words(700), { fontSize: 16, color: colors.ink }]}>Save meal</Text>
            )}
          </Pressable>
        </View>
      </View>

      {meal ? (
        <TimeEditor
          key={editingTime ? 'time-open' : 'time-closed'}
          visible={editingTime}
          initial={new Date(meal.eaten_at)}
          onClose={() => setEditingTime(false)}
          onSave={async (d) => {
            setEditingTime(false);
            try {
              await setMealTime(meal.id, d);
              setMeal({ ...meal, eaten_at: d.toISOString(), day: d.toLocaleDateString('en-CA') });
            } catch (err) {
              setMessage(err instanceof Error ? err.message : String(err));
            }
          }}
        />
      ) : null}

      <FoodEditor
        key={editing ? `edit-${editing.seq}` : 'edit-closed'}
        food={editing?.food ?? null}
        onClose={() => setEditing(null)}
        onRemove={
          editing?.key
            ? () => {
                setRows((rs) => rs.filter((r) => r.key !== editing.key));
                setEditing(null);
              }
            : undefined
        }
        onSave={(f) => {
          setRows((rs) =>
            editing?.key
              ? rs.map((r) => (r.key === editing.key ? { ...r, base: f, scale: 1 } : r))
              : [...rs, { key: newKey(), base: f, scale: 1 }],
          );
          setEditing(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ink },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 10 },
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
  body: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 6,
  },
  reading: { alignItems: 'center', paddingVertical: 28, gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  foodName: { flex: 1, fontSize: 15, color: colors.text },
  portion: { flex: 1, fontSize: 13, color: colors.soft },
  macro: { fontSize: 12, lineHeight: 17, color: colors.muted },
  check: { marginLeft: 'auto', fontSize: 11, color: colors.carbs },
  stepper: { flexDirection: 'row', borderRadius: 10, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  stepButton: { width: 44, height: 36, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 18, color: colors.text },
  stepDivider: { width: 1, backgroundColor: colors.line },
  add: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.line,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  retry: { alignSelf: 'flex-start', paddingVertical: 6 },
  footer: {
    backgroundColor: colors.ink,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    paddingHorizontal: 16,
    paddingTop: 14,
    gap: 12,
  },
  button: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  buttonPrimary: { backgroundColor: colors.fuel },
  buttonGhost: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  sheetWrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 34,
    gap: 14,
    borderTopWidth: 1,
    borderColor: colors.line,
  },
  field: {
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 16,
    color: colors.text,
  },
});
