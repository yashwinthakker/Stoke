import { Link } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Bar, Card, Num, Overline, Ring } from '@/components/ui';
import { dayLabel, fmt, sampleDay, sleepLabel, totals, type Meal } from '@/data/sample-day';
import { colors, numbers, radius, space, words } from '@/theme/tokens';

function recoveryColor(r: number) {
  if (r >= 67) return colors.recoveryHigh;
  if (r >= 34) return colors.recoveryMid;
  return colors.recoveryLow;
}

function Macro({ label, value, target, color }: { label: string; value: number; target: number; color: string }) {
  return (
    <View style={styles.macro}>
      <Text style={[words(400), styles.small]}>{label}</Text>
      <Num value={value} unit={` / ${target} g`} size={19} />
      <Bar value={value / target} color={color} />
    </View>
  );
}

function MealRow({ meal, last }: { meal: Meal; last: boolean }) {
  return (
    <View style={[styles.meal, !last && styles.mealDivider]}>
      <Text style={[numbers, styles.mealTime]}>{meal.time}</Text>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[words(500), styles.mealName]}>{meal.name}</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <MacroTag letter="P" grams={meal.protein} color={colors.protein} />
          <MacroTag letter="C" grams={meal.carbs} color={colors.carbs} />
          <MacroTag letter="F" grams={meal.fat} color={colors.fat} />
        </View>
      </View>
      <Text style={[numbers, { fontSize: 18, color: colors.text }]}>{meal.kcal}</Text>
    </View>
  );
}

function MacroTag({ letter, grams, color }: { letter: string; grams: number; color: string }) {
  return (
    <Text style={[words(400), styles.small]}>
      <Text style={{ color }}>{letter}</Text> <Text style={[numbers, { fontSize: 13, color: colors.text }]}>{grams}</Text>g
    </Text>
  );
}

export default function TodayScreen() {
  const insets = useSafeAreaInsets();
  const day = sampleDay;
  const eaten = totals(day.meals);
  const left = Math.max(0, day.targets.kcal - eaten.kcal);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.ink }}
      contentContainerStyle={[styles.page, { paddingTop: insets.top + 12 }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={{ gap: 2 }}>
          <Overline>{dayLabel(day.date)}</Overline>
          <Text style={[words(600), styles.title]} accessibilityRole="header">
            Today
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Link href="/progress" asChild>
            <Pressable style={styles.streak} accessibilityLabel={`${day.streakDays}-day logging streak`}>
              <Icon name="flame" size={15} color={colors.streak} />
              <Text style={[numbers, { fontSize: 18, color: colors.streak }]}>{day.streakDays}</Text>
              <Text style={[words(400), { fontSize: 11, color: '#C9A68A' }]}>days</Text>
            </Pressable>
          </Link>
          <Link href="/profile" asChild>
            <Pressable style={styles.iconButton} accessibilityLabel="Profile and settings">
              <Icon name="profile" size={17} color={colors.text} />
            </Pressable>
          </Link>
        </View>
      </View>

      {/* Fuel Score + WHOOP */}
      <Card style={styles.scoreCard}>
        <Ring value={day.fuelScore} label={String(day.fuelScore)} caption="SO FAR" />
        <View style={{ flex: 1, gap: 8 }}>
          <Text style={[words(600), { fontSize: 15, color: colors.text }]}>Fuel Score</Text>
          <Stat label="Recovery" value={`${day.recovery}%`} color={recoveryColor(day.recovery)} />
          <Stat label="Strain" value={day.strain.toFixed(1)} />
          <Stat label="Sleep" value={sleepLabel(day.sleepMinutes)} />
        </View>
      </Card>

      {/* Fuel left */}
      <Card style={{ gap: 12 }}>
        <View style={styles.rowBetweenEnd}>
          <View style={{ gap: 2 }}>
            <Overline>Fuel left</Overline>
            <Num value={fmt(left)} unit=" kcal" size={52} />
          </View>
          <View style={{ alignItems: 'flex-end', gap: 3 }}>
            <Text style={[words(400), styles.small]}>
              {fmt(eaten.kcal)} of {fmt(day.targets.kcal)}
            </Text>
            <Text style={[words(600), styles.pill]}>+{day.targets.strainBonusKcal} strain day</Text>
          </View>
        </View>
        <Bar value={eaten.kcal / day.targets.kcal} color={colors.fuel} height={8} />
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <Macro label="Protein" value={eaten.protein} target={day.targets.protein} color={colors.protein} />
          <Macro label="Carbs" value={eaten.carbs} target={day.targets.carbs} color={colors.carbs} />
          <Macro label="Fat" value={eaten.fat} target={day.targets.fat} color={colors.fat} />
        </View>
      </Card>

      {/* What next */}
      <Link href="/coach" asChild>
        <Pressable style={styles.next} accessibilityRole="button">
          <View style={styles.nextIcon}>
            <Icon name="arrow" size={17} color={colors.ink} strokeWidth={2.4} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[words(600), { fontSize: 15, color: colors.text }]}>What should I eat next?</Text>
            <Text style={[words(400), styles.small]}>{day.nextIdea}</Text>
          </View>
        </Pressable>
      </Link>

      {/* Meals */}
      <View>
        <View style={[styles.rowBetweenEnd, { marginBottom: 2 }]}>
          <Overline>Meals</Overline>
        </View>
        {day.meals.map((m, i) => (
          <MealRow key={m.id} meal={m} last={i === day.meals.length - 1} />
        ))}
      </View>
    </ScrollView>
  );
}

function Stat({ label, value, color = colors.text }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.rowBetween}>
      <Text style={[words(400), { fontSize: 13, color: colors.muted }]}>{label}</Text>
      <Text style={[numbers, { fontSize: 17, color }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.xl, paddingBottom: 32, gap: 14 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 24, letterSpacing: -0.3, color: colors.text },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: colors.streakDeep,
    borderWidth: 1,
    borderColor: colors.streakBorder,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreCard: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowBetweenEnd: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  small: { fontSize: 12, color: colors.muted },
  pill: {
    fontSize: 11,
    color: colors.ink,
    backgroundColor: colors.fuel,
    borderRadius: radius.chip,
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  macro: { flex: 1, gap: 5 },
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.fuelDeep,
    borderWidth: 1,
    borderColor: colors.fuelBorder,
  },
  nextIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.fuel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meal: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 },
  mealDivider: { borderBottomWidth: 1, borderBottomColor: colors.hairline },
  mealTime: { width: 38, fontSize: 12, color: colors.muted },
  mealName: { fontSize: 14, color: colors.text },
});
