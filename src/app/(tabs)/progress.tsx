// Progress (approved design): streak, Fuel Score by day, energy balance, personal bests,
// and a link to share a day as an Instagram Story.
import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dayShort } from '@/components/metrics';
import { Scrub } from '@/components/scrub';
import { Icon, Path, Svg } from '@/components/icon';
import { Overline } from '@/components/ui';
import { fmt } from '@/data/sample-day';
import { useProfile } from '@/lib/profile';
import { addDays, daySummaries, streaks, weekStats, type DaySummary } from '@/lib/progress';
import { localToday } from '@/lib/whoop';
import { colors, numbers, words, screenTitle } from '@/theme/tokens';

const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const letter = (day: string) => LETTERS[new Date(`${day}T12:00:00Z`).getUTCDay()];

function Check() {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24">
      <Path
        d="M5 12l5 5 9-10"
        stroke={colors.ink}
        strokeWidth={3}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function ScoreBars({ days, today }: { days: DaySummary[]; today: string }) {
  const best = Math.max(0, ...days.filter((d) => d.day !== today).map((d) => d.score ?? 0));
  const compact = days.length > 10;
  return (
    <View style={{ gap: 6 }}>
      <Scrub
        values={days.map((d) => d.score)}
        kind="bars"
        label={`Fuel score, last ${days.length} days`}
        describe={(i) => `${dayShort(days[i].day)}: score ${days[i].score ?? 'not logged'}`}>
        {(pick) => (
          <View style={[styles.bars, { gap: compact ? 3 : 8 }]}>
            {days.map((d, i) => {
              const isToday = d.day === today;
              const isBest = !isToday && d.score != null && d.score === best && best > 0;
              const h = Math.max(d.score ? 4 : 0, (d.score ?? 0) * 0.9);
              return (
                <View key={d.day} style={[styles.barCol, pick != null && i !== pick && { opacity: 0.35 }]}>
                  {!compact && d.score != null ? (
                    <Text style={[numbers, { fontSize: 13, color: isBest ? colors.text : colors.muted }]}>
                      {d.score}
                    </Text>
                  ) : null}
                  <View
                    style={[
                      styles.bar,
                      { height: h, borderRadius: compact ? 3 : 6 },
                      isToday
                        ? {
                            borderWidth: 1.5,
                            borderStyle: 'dashed',
                            borderColor: colors.fuel,
                            backgroundColor: 'transparent',
                          }
                        : { backgroundColor: isBest ? colors.fuel : colors.good },
                    ]}
                  />
                </View>
              );
            })}
          </View>
        )}
      </Scrub>
      {!compact ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {days.map((d) => (
            <Text key={d.day} style={[words(400), styles.axis]}>
              {letter(d.day)}
            </Text>
          ))}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={[words(400), styles.axis, { flex: 0 }]}>
            {days[0]
              ? new Date(`${days[0].day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
              : ''}
          </Text>
          <Text style={[words(400), styles.axis, { flex: 0 }]}>Today</Text>
        </View>
      )}
    </View>
  );
}

export default function ProgressScreen() {
  const insets = useSafeAreaInsets();
  const { targets, profile } = useProfile();
  const [range, setRange] = useState<'week' | 'month'>('week');
  const [history, setHistory] = useState<DaySummary[] | null>(null);
  const [tick, setTick] = useState(0);
  const today = localToday();

  // One load covers the streak (up to a year back) and both ranges.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      daySummaries(addDays(today, -365), today, targets)
        .then((d) => active && setHistory(d))
        .catch(() => active && setHistory([]));
      return () => {
        active = false;
      };
      // tick: pull to refresh loads again.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [today, targets, tick]),
  );

  const n = range === 'week' ? 7 : 30;
  const days = history?.slice(-n) ?? [];
  const prev = history?.slice(-2 * n, -n) ?? [];
  const stats = weekStats(days);
  const before = weekStats(prev);
  const st = history ? streaks(history, today) : { current: 0, best: 0 };
  const week = history?.slice(-7) ?? [];

  // Energy balance: only days that have both food logged and WHOOP's burn.
  const balanced = days.filter((d) => d.logged && d.kcalBurned);
  const eaten = balanced.reduce((a, d) => a + d.kcal, 0);
  const burned = balanced.reduce((a, d) => a + (d.kcalBurned ?? 0), 0);
  const balance = eaten - burned;
  const goal = profile?.goal;
  const onTrack =
    goal === 'lose_fat'
      ? balance < 0
      : goal === 'build_muscle'
        ? balance > 0
        : Math.abs(balance) < 350 * balanced.length;

  // Personal bests across the loaded history.
  let proteinRun = 0;
  let proteinBest = 0;
  for (const d of history ?? []) {
    proteinRun = d.logged && d.targetProtein && d.protein >= 0.9 * d.targetProtein ? proteinRun + 1 : 0;
    proteinBest = Math.max(proteinBest, proteinRun);
  }
  let bestWeek = 0;
  for (let i = 0; history && i + 7 <= history.length; i++) {
    const w = weekStats(history.slice(i, i + 7));
    if (w.daysLogged >= 4 && w.avgScore != null) bestWeek = Math.max(bestWeek, Math.round(w.avgScore));
  }

  const loggedDays = (history ?? []).filter((d) => d.logged).length;
  const early = !!history && loggedDays < 3;
  const delta = stats.avgScore != null && before.avgScore != null ? Math.round(stats.avgScore - before.avgScore) : null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.ink }}
      contentContainerStyle={[styles.page, { paddingTop: insets.top + 12 }]}
      refreshControl={
        <RefreshControl refreshing={false} onRefresh={() => setTick((t) => t + 1)} tintColor={colors.ember} />
      }>
      <View style={styles.header}>
        <View style={{ gap: 2 }}>
          <Link href="/history" asChild>
            <Pressable accessibilityRole="link">
              <Overline>{range === 'week' ? 'Last 7 days' : 'Last 30 days'}. See history</Overline>
            </Pressable>
          </Link>
          <Text style={screenTitle} accessibilityRole="header">
            Progress
          </Text>
        </View>
        {!early ? (
          <View style={styles.segment} accessibilityRole="tablist">
            {(['week', 'month'] as const).map((r) => (
              <Pressable
                key={r}
                onPress={() => setRange(r)}
                style={[styles.segBtn, range === r && styles.segOn]}
                accessibilityRole="tab"
                accessibilityState={{ selected: range === r }}>
                <Text style={[words(600), { fontSize: 12, color: range === r ? colors.text : colors.muted }]}>
                  {r === 'week' ? 'Week' : 'Month'}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>

      {!history ? <ActivityIndicator color={colors.fuel} style={{ marginTop: 30 }} /> : null}

      {early ? (
        // Until three days are logged there's nothing to compare, so one line instead of zeros.
        <View style={[styles.card, { gap: 14 }]}>
          {/* The week as seven empty chalk columns, a stroke for each day logged so far. */}
          <View style={[styles.bars, { height: 64 }]} accessible accessibilityLabel={`${loggedDays} of 3 days logged`}>
            {Array.from({ length: 7 }, (_, i) => (
              <View key={i} style={[styles.barCol, { paddingHorizontal: 5 }]}>
                <View
                  style={[
                    styles.bar,
                    { height: i < loggedDays ? 48 : 2, backgroundColor: i < loggedDays ? colors.yellow : colors.rule },
                  ]}
                />
              </View>
            ))}
          </View>
          <Text style={[words(600), { fontSize: 17, color: colors.text }]}>
            {loggedDays === 0 ? 'Log a meal to start.' : `${loggedDays} of 3 days logged.`}
          </Text>
          <Text style={[words(400), styles.small]}>Your trends show up after three days.</Text>
        </View>
      ) : null}

      {history && !early ? (
        <>
          <View style={[styles.card, { gap: 12 }]}>
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Icon name="flame" size={30} color={colors.streak} />
                <View>
                  <Text style={[numbers, { fontSize: 30, lineHeight: 32, color: colors.text }]}>
                    {st.current} {st.current === 1 ? 'day' : 'days'}
                  </Text>
                  <Text style={[words(400), styles.small]}>Logging streak, best {st.best}</Text>
                </View>
              </View>
            </View>
            <View style={styles.rowBetween}>
              {week.map((d) => {
                const isToday = d.day === today;
                return (
                  <View key={d.day} style={{ alignItems: 'center', gap: 5 }}>
                    <View
                      style={[
                        styles.dot,
                        d.logged
                          ? { backgroundColor: colors.streak }
                          : isToday
                            ? { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.streak }
                            : { borderWidth: 1, borderColor: colors.line },
                      ]}
                      accessibilityLabel={`${d.day}: ${d.logged ? 'logged' : 'not logged'}`}>
                      {d.logged ? <Check /> : null}
                    </View>
                    <Text style={[words(400), { fontSize: 11, color: isToday ? colors.text : colors.muted }]}>
                      {letter(d.day)}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>

          <View style={[styles.card, { gap: 10 }]}>
            <View style={[styles.rowBetween, { alignItems: 'baseline' }]}>
              <Text style={[words(600), { fontSize: 15, color: colors.text }]}>Fuel score</Text>
              <Text style={[words(400), styles.small, { fontSize: 12 }]}>
                avg{' '}
                <Text style={[numbers, { fontSize: 18, color: colors.text }]}>
                  {stats.avgScore != null ? Math.round(stats.avgScore) : '–'}
                </Text>
                {delta != null ? `, ${delta >= 0 ? 'up' : 'down'} ${Math.abs(delta)}` : ''}
              </Text>
            </View>
            {targets ? (
              <ScoreBars days={days} today={today} />
            ) : (
              <Pressable onPress={() => router.push('/setup')} accessibilityRole="button">
                <Text style={[words(400), styles.small, { fontSize: 13 }]}>
                  Set your goal to get a Fuel score for each day. <Text style={{ color: colors.fuel }}>Set goal</Text>
                </Text>
              </Pressable>
            )}
          </View>

          <View style={[styles.card, styles.rowBetween]}>
            <View style={{ gap: 2, flex: 1 }}>
              <Overline>Energy balance</Overline>
              {balanced.length ? (
                <>
                  <Text style={[numbers, { fontSize: 30, lineHeight: 33, color: colors.text }]}>
                    {balance < 0 ? '−' : '+'}
                    {fmt(Math.abs(balance))} kcal
                  </Text>
                  <Text style={[words(400), styles.small, { fontSize: 12 }]}>
                    Eaten {fmt(eaten)}, burned {fmt(burned)}, {balanced.length} {balanced.length === 1 ? 'day' : 'days'}
                  </Text>
                </>
              ) : (
                <Text style={[words(400), styles.small, { fontSize: 13, marginTop: 4 }]}>
                  Shows once you have days with both meals logged and Apple Health connected.
                </Text>
              )}
            </View>
            {balanced.length ? (
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[numbers, { fontSize: 22, color: onTrack ? colors.fuel : colors.carbs }]}>
                  ≈ {balance < 0 ? '−' : '+'}
                  {(Math.abs(balance) / 7700).toFixed(1)} kg
                </Text>
                <Text style={[words(400), styles.small]}>{onTrack ? 'on track for goal' : 'off your goal'}</Text>
              </View>
            ) : null}
          </View>

          <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.rule }}>
            {[
              ['Longest streak', `${st.best} ${st.best === 1 ? 'day' : 'days'}`],
              ['Protein streak', `${proteinBest} ${proteinBest === 1 ? 'day' : 'days'}`],
              ['Best week', bestWeek ? `${bestWeek} avg` : '–'],
            ].map(([label, value], i) => (
              <View key={label} style={[styles.tile, i > 0 && styles.tileDivided]}>
                <Text style={[words(400), styles.small]}>{label}</Text>
                <Text style={[numbers, { fontSize: 20, color: colors.text }]}>{value}</Text>
              </View>
            ))}
          </View>

          <View style={[styles.card, { gap: 4, paddingVertical: 12 }]}>
            <Overline>This {range === 'week' ? 'week' : 'month'}</Overline>
            <Text style={[words(400), { fontSize: 13, lineHeight: 19, color: colors.soft }]}>
              {stats.daysLogged} of {n} days logged
              {stats.avgKcal != null ? `, avg ${fmt(stats.avgKcal)} kcal` : ''}
              {stats.avgProtein != null ? `, ${Math.round(stats.avgProtein)} g protein` : ''}
              {`, protein target hit ${stats.proteinHitDays}×`}
              {stats.workouts ? `, ${stats.workouts} gym ${stats.workouts === 1 ? 'session' : 'sessions'}` : ''}
              {stats.avgRecovery != null ? `, avg readiness ${Math.round(stats.avgRecovery)}%` : ''}
            </Text>
          </View>

          <Pressable style={styles.share} onPress={() => router.push('/share')} accessibilityRole="button">
            <Svg width={18} height={18} viewBox="0 0 24 24">
              <Path
                d="M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z"
                stroke={colors.ink}
                strokeWidth={2}
                fill="none"
              />
              <Path
                d="M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM17.5 6.5h.01"
                stroke={colors.ink}
                strokeWidth={2}
                fill="none"
                strokeLinecap="round"
              />
            </Svg>
            <Text style={[words(600), { fontSize: 15, color: colors.ink }]}>Share to Instagram Story</Text>
          </Pressable>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingBottom: 112, gap: 12 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  title: { fontSize: 24, letterSpacing: -0.3, color: colors.text },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    padding: 3,
  },
  segBtn: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 7 },
  segOn: { backgroundColor: colors.line },
  // Sections sit between chalk rules on the board, not in filled cards.
  card: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.rule,
    paddingVertical: 16,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  small: { fontSize: 11, color: colors.muted },
  dot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: 110 },
  barCol: { flex: 1, alignItems: 'stretch', justifyContent: 'flex-end', gap: 4 },
  bar: { width: '100%' },
  axis: { flex: 1, textAlign: 'center', fontSize: 11, color: colors.muted },
  tile: {
    flex: 1,
    paddingVertical: 10,
    gap: 2,
  },
  tileDivided: { borderLeftWidth: 1, borderLeftColor: colors.rule, paddingLeft: 12 },
  share: {
    height: 46,
    borderRadius: 14,
    backgroundColor: colors.text,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
