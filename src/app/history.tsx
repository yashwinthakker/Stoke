// History (approved design): a month calendar coloured by Fuel score, and the selected
// day's numbers. Tap a day to see it; share it from there.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Overline } from '@/components/ui';
import { dayLabel, fmt } from '@/data/sample-day';
import { useProfile } from '@/lib/profile';
import { daySummaries, type DaySummary } from '@/lib/progress';
import { localToday } from '@/lib/whoop';
import { colors, numbers, words } from '@/theme/tokens';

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

function cellStyle(s: DaySummary | undefined) {
  if (!s?.logged || s.score == null) return { bg: 'transparent', fg: colors.muted, border: colors.hairline };
  if (s.score >= 80) return { bg: colors.fuel, fg: colors.ink, border: 'transparent' };
  if (s.score >= 65) return { bg: colors.good, fg: colors.ink, border: 'transparent' };
  return { bg: 'transparent', fg: colors.carbs, border: colors.carbs };
}

const scoreColor = (n: number) => (n >= 80 ? colors.fuel : n >= 65 ? '#2E9E6E' : colors.carbs);

export default function HistoryScreen() {
  const insets = useSafeAreaInsets();
  const { targets } = useProfile();
  const today = localToday();
  const [ym, setYm] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) }));
  const [days, setDays] = useState<Map<string, DaySummary> | null>(null);
  const [selected, setSelected] = useState(today);

  const first = `${ym.y}-${String(ym.m).padStart(2, '0')}-01`;
  const daysInMonth = new Date(Date.UTC(ym.y, ym.m, 0)).getUTCDate();
  const last = `${ym.y}-${String(ym.m).padStart(2, '0')}-${daysInMonth}`;

  useFocusEffect(
    useCallback(() => {
      let active = true;
      daySummaries(first, last, targets)
        .then((d) => active && setDays(new Map(d.map((x) => [x.day, x]))))
        .catch(() => active && setDays(new Map()));
      return () => {
        active = false;
      };
    }, [first, last, targets]),
  );

  const lead = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7; // weeks start Monday
  const cells = Array.from({ length: Math.ceil((lead + daysInMonth) / 7) * 7 }, (_, i) => i - lead + 1);
  const isCurrentMonth = today.slice(0, 7) === first.slice(0, 7);
  const sel = days?.get(selected);
  const shift = (delta: number) => {
    const d = new Date(Date.UTC(ym.y, ym.m - 1 + delta, 1));
    setDays(null);
    setYm({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 });
  };

  return (
    <View style={[styles.page, { paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <Pressable
          style={styles.round}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/progress'))}
          accessibilityRole="button"
          accessibilityLabel="Back to Progress">
          <Icon name="back" size={18} color={colors.text} strokeWidth={2.2} />
        </Pressable>
        <Text style={[words(600), styles.title]} accessibilityRole="header">
          History
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <View style={[styles.card, { gap: 10 }]}>
          <View style={styles.rowBetween}>
            <Pressable
              style={styles.monthBtn}
              onPress={() => shift(-1)}
              accessibilityRole="button"
              accessibilityLabel="Previous month">
              <Text style={[words(500), { fontSize: 18, color: colors.text }]}>‹</Text>
            </Pressable>
            <Text style={[words(600), { fontSize: 15, color: colors.text }]}>
              {MONTHS[ym.m - 1]} {ym.y}
            </Text>
            <Pressable
              style={styles.monthBtn}
              onPress={() => shift(1)}
              disabled={isCurrentMonth}
              accessibilityRole="button"
              accessibilityLabel="Next month"
              accessibilityState={{ disabled: isCurrentMonth }}>
              <Text style={[words(500), { fontSize: 18, color: isCurrentMonth ? colors.muted : colors.text }]}>›</Text>
            </Pressable>
          </View>
          <View style={styles.grid}>
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
              <Text key={i} style={[words(400), styles.weekday]}>
                {d}
              </Text>
            ))}
          </View>
          {!days ? <ActivityIndicator color={colors.fuel} style={{ marginVertical: 40 }} /> : null}
          {days ? (
            <View style={styles.grid}>
              {cells.map((n, i) => {
                if (n < 1 || n > daysInMonth) return <View key={`b${i}`} style={styles.cellWrap} />;
                const day = `${first.slice(0, 8)}${String(n).padStart(2, '0')}`;
                const s = days.get(day);
                const c = cellStyle(s);
                const future = day > today;
                return (
                  <View key={day} style={styles.cellWrap}>
                    <Pressable
                      onPress={() => setSelected(day)}
                      disabled={future}
                      style={[
                        styles.cell,
                        { backgroundColor: c.bg, borderColor: day === selected ? colors.text : c.border },
                        day === selected && { borderWidth: 2 },
                        future && { opacity: 0.4 },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`${n} ${MONTHS[ym.m - 1]}, ${s?.score != null ? `Fuel score ${s.score}` : 'no data yet'}`}>
                      <Text style={[numbers, { fontSize: 17, color: c.fg }]}>{n}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 14, paddingTop: 2 }}>
            {[
              [colors.fuel, 'Score 80+'],
              [colors.good, '65–79'],
              [colors.carbs, 'Under 65'],
            ].map(([c, l]) => (
              <Text key={l} style={[words(400), { fontSize: 11, color: colors.muted }]}>
                <Text style={{ color: c }}>● </Text>
                {l}
              </Text>
            ))}
          </View>
        </View>

        {days && selected.slice(0, 7) === first.slice(0, 7) ? (
          <View style={[styles.card, { gap: 12 }]}>
            <View style={styles.rowBetween}>
              <View style={{ gap: 2, flex: 1 }}>
                <Overline>{dayLabel(selected)}</Overline>
                <Text style={[words(600), { fontSize: 15, color: colors.text }]}>
                  {!sel?.logged
                    ? 'Nothing logged'
                    : selected === today
                      ? 'Today, so far'
                      : sel.targetProtein && sel.protein >= 0.9 * sel.targetProtein
                        ? 'Protein target hit'
                        : (sel.score ?? 0) >= 80
                          ? 'On target'
                          : 'Room to improve'}
                </Text>
              </View>
              {sel?.score != null ? (
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[numbers, { fontSize: 36, lineHeight: 38, color: scoreColor(sel.score) }]}>
                    {sel.score}
                  </Text>
                  <Text style={[words(400), { fontSize: 11, color: colors.muted }]}>Fuel score</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.tiles}>
              <View style={styles.tile}>
                <Text style={[words(400), styles.tileLabel]}>Calories</Text>
                <Text style={[numbers, styles.tileValue]}>
                  {fmt(sel?.kcal ?? 0)}
                  {sel?.targetKcal ? (
                    <Text style={[words(400), { fontSize: 13, color: colors.muted }]}> / {fmt(sel.targetKcal)}</Text>
                  ) : null}
                </Text>
              </View>
              <View style={styles.tile}>
                <Text style={[words(400), styles.tileLabel]}>Protein</Text>
                <Text style={[numbers, styles.tileValue, { color: colors.protein }]}>
                  {Math.round(sel?.protein ?? 0)} g
                </Text>
              </View>
              <View style={styles.tile}>
                <Text style={[words(400), styles.tileLabel]}>Meals logged</Text>
                <Text style={[numbers, styles.tileValue]}>{sel?.meals ?? 0}</Text>
              </View>
              <View style={styles.tile}>
                <Text style={[words(400), styles.tileLabel]}>Readiness</Text>
                <Text style={[numbers, styles.tileValue]}>{sel?.recovery != null ? `${sel.recovery}%` : '–'}</Text>
              </View>
            </View>
            {sel?.logged ? (
              <Pressable
                onPress={() => router.push({ pathname: '/share', params: { day: selected } })}
                accessibilityRole="button"
                style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
                <Text style={[words(600), { fontSize: 13, color: colors.fuel }]}>Share this day</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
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
  title: { fontSize: 24, color: colors.text },
  body: { paddingHorizontal: 20, paddingBottom: 32, gap: 14 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: 18,
    padding: 14,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  monthBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: `${100 / 7}%`, textAlign: 'center', fontSize: 11, color: colors.muted },
  cellWrap: { width: `${100 / 7}%`, padding: 3 },
  cell: { height: 44, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: colors.raised,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 2,
  },
  tileLabel: { fontSize: 11, color: colors.muted },
  tileValue: { fontSize: 19, color: colors.text },
});
