// Share a day as an Instagram Story card (approved design, 9:16).
// The card is turned into an image and handed to the phone's share sheet, where
// Instagram Stories is one of the options. Calories can be hidden from the card.
import * as Sharing from 'expo-sharing';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { dayLabel, fmt } from '@/data/sample-day';
import { useProfile } from '@/lib/profile';
import { addDays, daySummaries, streaks, type DaySummary } from '@/lib/progress';
import { localToday } from '@/lib/whoop';
import { colors, numbers, words } from '@/theme/tokens';

const CARD_W = 360;
const CARD_H = 640;

function summaryLine(d: DaySummary): string {
  const parts: string[] = [];
  if (d.targetProtein && d.protein >= 0.9 * d.targetProtein) parts.push('Hit protein');
  if (d.targetKcal && Math.abs(d.kcal - d.targetKcal) <= 0.1 * d.targetKcal) parts.push('on target');
  if (d.meals >= 3) parts.push('every meal logged');
  if (!parts.length) return d.workouts ? 'Logged it and trained.' : 'Logged it. Consistency wins.';
  const s = parts.join(', ');
  return `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;
}

function Over({ children, color = colors.muted }: { children: string; color?: string }) {
  return (
    <Text style={[words(600), { fontSize: 10, letterSpacing: 1.4, textTransform: 'uppercase', color }]}>
      {children}
    </Text>
  );
}

export default function ShareScreen() {
  const { day: dayParam } = useLocalSearchParams<{ day?: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { targets, profile } = useProfile();
  const today = localToday();
  const day = dayParam && /^\d{4}-\d{2}-\d{2}$/.test(dayParam) ? dayParam : today;
  const [summary, setSummary] = useState<DaySummary | null>(null);
  const [streak, setStreak] = useState(0);
  const [showCalories, setShowCalories] = useState(!profile?.hide_numbers);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const card = useRef<ComponentRef<typeof View>>(null);

  useEffect(() => {
    let active = true;
    daySummaries(addDays(day, -365), day, targets).then((d) => {
      if (!active) return;
      setSummary(d[d.length - 1] ?? null);
      setStreak(streaks(d, day).current);
    });
    return () => {
      active = false;
    };
  }, [day, targets]);

  const scale = Math.min(1, (width - 40) / CARD_W);
  const total = summary ? summary.protein * 4 + summary.carbs * 4 + summary.fat * 9 : 0;
  const pct = (g: number, k: number) => (total ? Math.round(((g * k) / total) * 100) : 0);
  const split = summary
    ? { p: pct(summary.protein, 4), c: pct(summary.carbs, 4), f: pct(summary.fat, 9) }
    : { p: 0, c: 0, f: 0 };

  async function share() {
    setError(null);
    if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) {
      setError('Sharing works in the app on your phone.');
      return;
    }
    setSharing(true);
    try {
      const uri = await captureRef(card, { format: 'png', quality: 1, width: 1080, height: 1920 });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Share your day' });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
    setSharing(false);
  }

  const close = () => (router.canGoBack() ? router.back() : router.replace('/progress'));

  return (
    <View style={[styles.page, { paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <Pressable style={styles.round} onPress={close} accessibilityRole="button" accessibilityLabel="Close">
          <Icon name="close" size={16} color={colors.text} strokeWidth={2.2} />
        </Pressable>
        <Text style={[words(600), { flex: 1, fontSize: 20, color: colors.text }]}>Share your day</Text>
      </View>

      <ScrollView contentContainerStyle={{ alignItems: 'center', paddingBottom: 20 }}>
        {!summary ? <ActivityIndicator color={colors.fuel} style={{ marginTop: 60 }} /> : null}
        {summary ? (
          <View style={{ width: CARD_W * scale, height: CARD_H * scale }}>
            <View style={{ width: CARD_W, height: CARD_H, transform: [{ scale }], transformOrigin: 'top left' }}>
              <View ref={card} collapsable={false} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={[words(700), { fontSize: 15, letterSpacing: -0.2, color: colors.text }]}>Stoke</Text>
                  <Over>{dayLabel(day)}</Over>
                </View>

                <View style={{ marginTop: 8, gap: 4 }}>
                  <Over color={colors.fuel}>Fuel score</Over>
                  <Text style={[numbers, { fontSize: 132, lineHeight: 128, letterSpacing: -2, color: colors.fuel }]}>
                    {summary.score ?? '–'}
                  </Text>
                  <Text style={[words(400), { fontSize: 15, color: colors.soft }]}>{summaryLine(summary)}</Text>
                </View>

                <View style={styles.streak}>
                  <Icon name="flame" size={26} color={colors.streak} />
                  <Text style={[numbers, { fontSize: 26, color: colors.streak }]}>{streak}-day streak</Text>
                </View>

                <View style={styles.stats}>
                  {showCalories ? (
                    <View style={styles.stat}>
                      <Over>Calories</Over>
                      <Text style={[numbers, styles.statValue]}>
                        {fmt(summary.kcal)}
                        {summary.targetKcal ? (
                          <Text style={[words(400), { fontSize: 14, color: colors.muted }]}>
                            {' '}
                            / {fmt(summary.targetKcal)}
                          </Text>
                        ) : null}
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.stat}>
                    <Over>Protein</Over>
                    <Text style={[numbers, styles.statValue, { color: colors.protein }]}>
                      {Math.round(summary.protein)} g
                    </Text>
                  </View>
                  <View style={styles.stat}>
                    <Over>Readiness</Over>
                    <Text style={[numbers, styles.statValue, { color: colors.fuel }]}>
                      {summary.recovery != null ? `${summary.recovery}%` : '–'}
                    </Text>
                  </View>
                  <View style={styles.stat}>
                    <Over>Load</Over>
                    <Text style={[numbers, styles.statValue]}>
                      {summary.strain != null ? summary.strain.toFixed(1) : '–'}
                    </Text>
                  </View>
                </View>

                {total ? (
                  <View style={{ marginTop: 'auto', gap: 8 }}>
                    <View style={styles.macroBar}>
                      <View style={{ flex: split.p, backgroundColor: colors.protein }} />
                      <View style={{ flex: split.c, backgroundColor: colors.carbs }} />
                      <View style={{ flex: split.f, backgroundColor: colors.fat }} />
                    </View>
                    <View style={styles.rowBetween}>
                      <Text style={[words(400), styles.macroLabel]}>Protein {split.p}%</Text>
                      <Text style={[words(400), styles.macroLabel]}>Carbs {split.c}%</Text>
                      <Text style={[words(400), styles.macroLabel]}>Fat {split.f}%</Text>
                    </View>
                  </View>
                ) : null}
              </View>
            </View>
          </View>
        ) : null}

        <View style={styles.option}>
          <Text style={[words(500), { flex: 1, fontSize: 15, color: colors.text }]}>Show calories on the card</Text>
          <Switch
            value={showCalories}
            onValueChange={setShowCalories}
            trackColor={{ true: colors.fuel, false: colors.line }}
            accessibilityLabel="Show calories on the card"
          />
        </View>
        {error ? (
          <Text style={[words(500), { color: colors.recoveryMid, marginTop: 8, paddingHorizontal: 20 }]}>{error}</Text>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <Pressable
          style={[styles.cta, (!summary || sharing) && { opacity: 0.5 }]}
          disabled={!summary || sharing}
          onPress={share}
          accessibilityRole="button">
          {sharing ? (
            <ActivityIndicator color={colors.ink} />
          ) : (
            <Text style={[words(700), { fontSize: 16, color: colors.ink }]}>Share to Instagram Story</Text>
          )}
        </Pressable>
        <Text style={[words(400), { fontSize: 12, color: colors.muted, textAlign: 'center' }]}>
          Opens your share sheet. Pick Instagram, then Story.
        </Text>
      </View>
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
  card: {
    width: CARD_W,
    height: CARD_H,
    backgroundColor: colors.ink,
    paddingTop: 36,
    paddingHorizontal: 28,
    paddingBottom: 28,
    gap: 22,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.streakDeep,
    borderWidth: 1,
    borderColor: colors.streakBorder,
    alignSelf: 'stretch',
  },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: {
    width: '47%',
    flexGrow: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: 14,
    gap: 4,
  },
  statValue: { fontSize: 24, color: colors.text },
  macroBar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 2 },
  macroLabel: { fontSize: 11, color: colors.muted },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
    marginHorizontal: 20,
    alignSelf: 'stretch',
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  footer: { paddingHorizontal: 20, paddingTop: 10, gap: 8 },
  cta: { height: 52, borderRadius: 14, backgroundColor: colors.fuel, alignItems: 'center', justifyContent: 'center' },
});
