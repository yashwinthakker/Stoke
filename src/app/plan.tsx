// Suggested session: today's AI-planned workout from recovery, muscle load and history.
// "Start session" opens the workout logger pre-filled; "Swap" plans a different one.
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Path, Svg } from '@/components/icon';
import { Overline } from '@/components/ui';
import { historySummary, latestPlan, suggestWorkout, type Plan } from '@/lib/training';
import { useTraining } from '@/lib/use-training';
import { colors, numbers, words } from '@/theme/tokens';

export default function PlanScreen() {
  const insets = useSafeAreaInsets();
  const { byId, sessions, load, loaded } = useTraining();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const generate = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setPlan(await suggestWorkout(load, historySummary(sessions, byId)));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
    setBusy(false);
  }, [load, sessions, byId]);

  // Reuse today's plan if there is one; otherwise plan one once training data has loaded.
  useEffect(() => {
    if (!loaded || started.current) return;
    started.current = true;
    latestPlan().then((p) => {
      if (p) {
        setPlan(p);
        setBusy(false);
      } else generate();
    });
  }, [loaded, generate]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/train'));
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <View style={[styles.page, { paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <Pressable style={styles.round} onPress={back} accessibilityRole="button" accessibilityLabel="Back to Train">
          <Icon name="back" size={18} color={colors.text} strokeWidth={2.2} />
        </Pressable>
        <View style={{ flex: 1, gap: 2 }}>
          <Overline>Today, {date}</Overline>
          <Text style={[words(600), styles.title]} accessibilityRole="header" numberOfLines={2}>
            {plan ? `${plan.name}, ${plan.duration_min} min` : 'Suggested session'}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {busy ? (
          <View style={[styles.card, styles.center]}>
            <ActivityIndicator color={colors.fuel} />
            <Text style={[words(500), { fontSize: 15, color: colors.text }]}>
              Planning from your recovery and muscle load…
            </Text>
          </View>
        ) : null}
        {error ? (
          <View style={[styles.card, { padding: 14, gap: 8 }]}>
            <Text style={[words(500), { fontSize: 14, color: colors.text }]}>{error}</Text>
            <Pressable onPress={generate} accessibilityRole="button">
              <Text style={[words(600), { fontSize: 13, color: colors.fuel }]}>Try again</Text>
            </Pressable>
          </View>
        ) : null}

        {plan && !busy ? (
          <>
            <View style={styles.pills}>
              {plan.why.map((w) => (
                <Text key={w} style={[words(400), styles.pill]}>
                  {w}
                </Text>
              ))}
            </View>

            <View style={[styles.card, { paddingVertical: 4, paddingHorizontal: 14 }]}>
              {plan.exercises.map((e, i) => {
                const up = /^\+/.test(e.change);
                return (
                  <View
                    key={`${e.exercise_id}-${i}`}
                    style={[styles.row, i < plan.exercises.length - 1 && styles.rowBorder]}>
                    <Text style={[numbers, { width: 18, fontSize: 15, color: colors.muted }]}>{i + 1}</Text>
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={[words(600), { fontSize: 15, color: colors.text }]}>
                        {byId.get(e.exercise_id)?.name ?? e.exercise_id}
                      </Text>
                      <Text style={[words(400), { fontSize: 12, color: colors.muted }]}>
                        {/^not logged/i.test(e.last) ? e.last : `Last: ${e.last}`}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 3 }}>
                      <Text style={[numbers, { fontSize: 17, color: colors.text }]}>
                        {e.sets} × {e.reps}
                        {e.weight_kg ? `, ${e.weight_kg} kg` : ''}
                      </Text>
                      <Text style={[words(up ? 700 : 600), up ? styles.badgeUp : styles.badgeSame]}>{e.change}</Text>
                    </View>
                  </View>
                );
              })}
            </View>

            <View style={styles.fuel}>
              <Svg width={20} height={20} viewBox="0 0 24 24">
                <Path
                  d="M12 3c-4 4-6 7-6 10a6 6 0 0 0 12 0c0-3-2-6-6-10z"
                  stroke={colors.protein}
                  strokeWidth={2}
                  fill="none"
                />
              </Svg>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[words(600), { fontSize: 14, color: colors.text }]}>Fuel for it</Text>
                <Text style={[words(400), { fontSize: 13, lineHeight: 19, color: colors.soft }]}>{plan.fuel_tip}</Text>
              </View>
            </View>
          </>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <Pressable
          style={[styles.button, styles.ghost, { flex: 1 }, busy && { opacity: 0.5 }]}
          onPress={generate}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Plan a different session">
          <Text style={[words(600), { fontSize: 15, color: colors.text }]}>Swap</Text>
        </Pressable>
        <Pressable
          style={[styles.button, styles.primary, { flex: 2 }, (!plan || busy) && { opacity: 0.5 }]}
          disabled={!plan || busy}
          onPress={() =>
            plan &&
            router.replace({
              pathname: '/workout/[id]',
              params: {
                id: 'new',
                name: plan.name,
                plan: JSON.stringify(
                  plan.exercises.map(({ exercise_id, sets, reps, weight_kg }) => ({
                    exercise_id,
                    sets,
                    reps,
                    weight_kg,
                  })),
                ),
              },
            })
          }
          accessibilityRole="button">
          <Text style={[words(700), { fontSize: 16, color: colors.ink }]}>Start session</Text>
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
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hairline, borderRadius: 18 },
  center: { alignItems: 'center', gap: 10, paddingVertical: 28, paddingHorizontal: 20 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: {
    fontSize: 12,
    color: colors.soft,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 10,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.hairline },
  badgeUp: {
    fontSize: 11,
    color: colors.ink,
    backgroundColor: colors.fuel,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  badgeSame: {
    fontSize: 11,
    color: colors.muted,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  fuel: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.rule,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 10 },
  button: { height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  ghost: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  primary: { backgroundColor: colors.fuel },
});
