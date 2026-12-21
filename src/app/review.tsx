// Day review (approved design): Fuel Score, today's numbers, the nutritionist's and the
// trainer's notes, and tomorrow's focus.
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Path, Svg } from '@/components/icon';
import { Overline, Ring } from '@/components/ui';
import { dayLabel, fmt } from '@/data/sample-day';
import { getBrief, type DayReview } from '@/lib/briefs';
import { colors, numbers, words } from '@/theme/tokens';

function Stat({
  label,
  value,
  of,
  color = colors.text,
}: {
  label: string;
  value: string;
  of?: string;
  color?: string;
}) {
  return (
    <View style={{ width: '46%', gap: 2 }}>
      <Text style={[words(400), { fontSize: 11, color: colors.muted }]}>{label}</Text>
      <Text style={[numbers, { fontSize: 17, color }]}>
        {value}
        {of ? <Text style={[words(400), { fontSize: 13, color: colors.muted }]}> / {of}</Text> : null}
      </Text>
    </View>
  );
}

function Advice({
  title,
  icon,
  tint,
  bg,
  border,
  lines,
}: {
  title: string;
  icon: string;
  tint: string;
  bg: string;
  border: string;
  lines: [string, string][];
}) {
  return (
    <View style={[styles.advice, { backgroundColor: bg, borderColor: border }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Svg width={16} height={16} viewBox="0 0 24 24">
          <Path d={icon} stroke={tint} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
        <Text style={[words(600), { fontSize: 13, color: tint }]}>{title}</Text>
      </View>
      {lines.map(([lead, text]) => (
        <Text key={lead} style={[words(400), styles.adviceText]}>
          <Text style={[words(700), { color: colors.text }]}>{lead}: </Text>
          {text}
        </Text>
      ))}
    </View>
  );
}

export default function ReviewScreen() {
  const insets = useSafeAreaInsets();
  const [review, setReview] = useState<DayReview | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (refresh: boolean) => {
    setBusy(true);
    setError(null);
    try {
      setReview(await getBrief('day_review', refresh));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
    setBusy(false);
  }, []);

  // First load: busy already starts true, so only set state once the answer arrives.
  useEffect(() => {
    let active = true;
    getBrief('day_review')
      .then((r) => active && setReview(r))
      .catch((err) => active && setError(err instanceof Error ? err.message : String(err)))
      .finally(() => active && setBusy(false));
    return () => {
      active = false;
    };
  }, []);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const score = review?.fuel_score ?? null;

  return (
    <View style={[styles.page, { paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <Pressable style={styles.round} onPress={close} accessibilityRole="button" accessibilityLabel="Close">
          <Icon name="close" size={16} color={colors.text} strokeWidth={2.2} />
        </Pressable>
        <View style={{ flex: 1, gap: 2 }}>
          <Overline>{review ? dayLabel(review.day) : 'Today'}</Overline>
          <Text style={[words(600), styles.title]} accessibilityRole="header">
            Day review
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {busy ? (
          <View style={[styles.card, { alignItems: 'center', paddingVertical: 28, gap: 10 }]}>
            <ActivityIndicator color={colors.fuel} />
            <Text style={[words(500), { fontSize: 15, color: colors.text }]}>
              Your nutritionist and trainer are reviewing today…
            </Text>
          </View>
        ) : null}
        {error ? (
          <View style={[styles.card, { gap: 8 }]}>
            <Text style={[words(500), { fontSize: 14, color: colors.text }]}>{error}</Text>
            <Pressable onPress={() => load(false)} accessibilityRole="button">
              <Text style={[words(600), { fontSize: 13, color: colors.fuel }]}>Try again</Text>
            </Pressable>
          </View>
        ) : null}

        {review && !busy ? (
          <>
            <View style={[styles.card, styles.scoreCard]}>
              <Ring value={score ?? 0} label={score == null ? '–' : String(score)} caption="SCORE" size={80} />
              <View style={styles.stats}>
                <Stat
                  label="Calories"
                  value={fmt(review.eaten_kcal)}
                  of={review.target_kcal ? fmt(review.target_kcal) : undefined}
                />
                <Stat
                  label="Protein"
                  value={String(Math.round(review.eaten_protein_g))}
                  of={review.target_protein_g ? `${review.target_protein_g} g` : undefined}
                  color={colors.protein}
                />
                <Stat label="Load" value={review.strain != null ? Number(review.strain).toFixed(1) : '–'} />
                <Stat
                  label="Streak"
                  value={`${review.streak_days} ${review.streak_days === 1 ? 'day' : 'days'}`}
                  color={colors.streak}
                />
              </View>
            </View>

            <Advice
              title="Nutritionist"
              icon="M12 3c-4 4-6 7-6 10a6 6 0 0 0 12 0c0-3-2-6-6-10z"
              tint={colors.protein}
              bg="transparent"
              border={colors.rule}
              lines={[
                ['Good', review.nutrition_good],
                ['Fix', review.nutrition_fix],
              ]}
            />
            <Advice
              title="Trainer"
              icon="M6 8v8M18 8v8M3 10.5v3M21 10.5v3M6 12h12"
              tint={colors.fuel}
              bg="transparent"
              border={colors.rule}
              lines={[
                ['Good', review.training_good],
                ['Watch', review.training_watch],
              ]}
            />

            <Pressable
              style={[styles.card, styles.tomorrow]}
              onPress={() => router.push('/coach?session=1')}
              accessibilityRole="button">
              <View style={{ flex: 1, gap: 3 }}>
                <Overline>Tomorrow</Overline>
                <Text style={[words(600), { fontSize: 15, color: colors.text }]}>{review.tomorrow_focus}</Text>
                <Text style={[words(400), { fontSize: 12, color: colors.muted }]}>Open a suggested session</Text>
              </View>
              <Icon name="chevron" size={15} color={colors.yellow} strokeWidth={2.4} />
            </Pressable>

            <Pressable
              onPress={() => load(true)}
              accessibilityRole="button"
              style={{ alignSelf: 'center', paddingVertical: 8 }}>
              <Text style={[words(600), { fontSize: 13, color: colors.muted }]}>
                Logged more since? Update the review
              </Text>
            </Pressable>
          </>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <Pressable style={[styles.button, styles.primary]} onPress={close} accessibilityRole="button">
          <Text style={[words(700), { fontSize: 16, color: colors.ink }]}>Done</Text>
        </Pressable>
      </View>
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
  title: { fontSize: 24, letterSpacing: -0.3, color: colors.text },
  body: { paddingHorizontal: 16, paddingBottom: 16, gap: 12 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: 18,
    padding: 14,
  },
  scoreCard: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  stats: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, columnGap: 12 },
  advice: { borderWidth: 1, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, gap: 6 },
  adviceText: { fontSize: 14, lineHeight: 20, color: colors.chalkSoft },
  tomorrow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, paddingVertical: 12 },
  footer: { paddingHorizontal: 16, paddingTop: 10 },
  button: { height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: colors.fuel },
});
