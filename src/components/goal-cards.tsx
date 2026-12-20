// Goal cards: what the AI understood from your words, one card per goal. Tap a card to
// change its words or date, or remove it; "Add goal" for anything it missed.
import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { fromIso, isoDay, parseDate, showDate } from '@/lib/day-input';
import { goalFromText, retitle, type GoalKind, type UserGoal } from '@/lib/goal-math';
import { useDataSource } from '@/lib/source';
import { colors, radius, words } from '@/theme/tokens';

const KIND_LABEL: Record<GoalKind, string> = {
  weight: 'Weight',
  event: 'Event',
  performance: 'Performance',
  body: 'Body',
  habit: 'Habit',
  health: 'Health',
};

const MONTHS = [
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
/** "2027-03-15" → "15 March 2027" (the year only when it isn't this one). */
function dayText(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const year = y !== new Date().getFullYear() ? ` ${y}` : '';
  return `${d} ${MONTHS[m - 1]}${year}`;
}

/** The line under a card's title: an event shows its day; a goal on an event's day says "by Shaadi". */
function subtitle(g: UserGoal, all: UserGoal[], source: string | null): string | null {
  // WHOOP doesn't share VO2 max, so a VO2 goal can only show progress from Apple Health.
  if (source === 'whoop' && /vo2/i.test(g.title)) return 'Tracked with Apple Health only';
  if (!g.date) return null;
  if (g.kind === 'event') return dayText(g.date);
  const event = all.find((e) => e.kind === 'event' && e.date === g.date);
  return event ? `by ${event.title}` : `by ${dayText(g.date)}`;
}

/** Change a card's date: the iPhone date picker, or DD/MM/YYYY typed on the web preview. */
function DateRow({ date, onChange }: { date?: string; onChange: (date: string | undefined) => void }) {
  const [text, setText] = useState(showDate(date ?? null));
  const [open, setOpen] = useState(!!date);
  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} style={styles.textButton} accessibilityRole="button">
        <Text style={[words(600), { fontSize: 15, color: colors.emberText }]}>Add a date</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.dateRow}>
      <Text style={[words(500), styles.kind]}>Date</Text>
      {Platform.OS === 'ios' ? (
        <DateTimePicker
          value={fromIso(date ?? null) ?? new Date()}
          mode="date"
          display="compact"
          minimumDate={new Date()}
          themeVariant="dark"
          accentColor={colors.ember}
          onChange={(_, d) => d && onChange(isoDay(d))}
        />
      ) : (
        <TextInput
          value={text}
          onChangeText={(t) => {
            setText(t);
            const d = parseDate(t);
            if (d !== 'invalid') onChange(d ?? undefined);
          }}
          placeholder="DD/MM/YYYY"
          placeholderTextColor={colors.placeholder}
          style={[words(500), styles.dateInput]}
          accessibilityLabel="Date"
        />
      )}
      <Pressable
        onPress={() => {
          setOpen(false);
          setText('');
          onChange(undefined);
        }}
        style={styles.textButton}
        accessibilityRole="button"
        accessibilityLabel="Remove date">
        <Text style={[words(500), { fontSize: 14, color: colors.muted }]}>Clear</Text>
      </Pressable>
    </View>
  );
}

export function GoalCards({ goals, onChange }: { goals: UserGoal[]; onChange: (goals: UserGoal[]) => void }) {
  const [editing, setEditing] = useState<number | null>(null);
  const source = useDataSource();
  const set = (i: number, g: UserGoal) => onChange(goals.map((x, j) => (j === i ? g : x)));
  const remove = (i: number) => {
    setEditing(null);
    onChange(goals.filter((_, j) => j !== i));
  };

  return (
    <View style={{ gap: 10 }}>
      {/* One grouped list, a hairline between goals. */}
      {goals.length ? (
        <View style={styles.group}>
          {goals.map((g, i) =>
            editing === i ? (
              <View key={i} style={[styles.card, styles.cardOn, i > 0 && styles.divided]}>
                <Text style={[words(500), styles.kind]}>{KIND_LABEL[g.kind]}</Text>
                <TextInput
                  value={g.title}
                  onChangeText={(t) =>
                    // Goals typed by hand are sorted again as they're typed ("Lose 5 kg" becomes a weight goal).
                    set(i, g.source === 'hand' ? { ...goalFromText(t), date: g.date } : retitle(g, t))
                  }
                  autoFocus
                  maxLength={60}
                  placeholder="e.g. Lose 5 kg"
                  placeholderTextColor={colors.placeholder}
                  onSubmitEditing={() => setEditing(null)}
                  style={[words(600), styles.input]}
                  accessibilityLabel="Goal"
                />
                <DateRow
                  date={g.date}
                  onChange={(date) =>
                    set(i, { ...g, date, ...(g.source === 'ai' ? { source: 'edited' as const } : null) })
                  }
                />
                <View style={styles.row}>
                  <Pressable onPress={() => remove(i)} style={styles.textButton} accessibilityRole="button">
                    <Text style={[words(600), { fontSize: 15, color: colors.low }]}>Remove</Text>
                  </Pressable>
                  <Pressable onPress={() => setEditing(null)} style={styles.textButton} accessibilityRole="button">
                    <Text style={[words(600), { fontSize: 15, color: colors.emberText }]}>Done</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <Pressable
                key={i}
                onPress={() => setEditing(i)}
                style={({ pressed }) => [styles.card, i > 0 && styles.divided, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
                accessibilityHint="Change or remove this goal">
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[words(500), styles.kind]}>{KIND_LABEL[g.kind]}</Text>
                  <Text style={[words(600), styles.title]}>{g.title || 'New goal'}</Text>
                  {subtitle(g, goals, source) ? (
                    <Text style={[words(400), styles.date]}>{subtitle(g, goals, source)}</Text>
                  ) : null}
                </View>
                <Icon name="chevron" size={16} color={colors.muted} strokeWidth={2.4} />
              </Pressable>
            ),
          )}
        </View>
      ) : null}
      {goals.length < 6 ? (
        <Pressable
          onPress={() => {
            onChange([...goals, { kind: 'habit', title: '', source: 'hand' }]);
            setEditing(goals.length);
          }}
          style={styles.add}
          accessibilityRole="button">
          <Icon name="plus" size={16} color={colors.emberText} strokeWidth={2.4} />
          <Text style={[words(600), { fontSize: 15, color: colors.emberText }]}>Add goal</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.rule },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  divided: { borderTopWidth: 1, borderTopColor: colors.rule },
  cardOn: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 10,
    marginVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.dash,
  },
  kind: { fontSize: 13, color: colors.muted },
  title: { fontSize: 18, color: colors.text },
  date: { fontSize: 14, color: colors.soft },
  input: {
    height: 48,
    paddingHorizontal: 14,
    borderRadius: radius.button,
    backgroundColor: colors.surface,
    fontSize: 17,
    color: colors.text,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dateInput: {
    flex: 1,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: radius.button,
    backgroundColor: colors.surface,
    fontSize: 16,
    color: colors.text,
  },
  textButton: { minHeight: 44, justifyContent: 'center' },
  add: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 4 },
});
