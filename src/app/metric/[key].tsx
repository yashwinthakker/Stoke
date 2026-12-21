// One number, explained: today's value, how it compares with your own average, a 7- or
// 30-day chart, a short breakdown and what the number means. Opened from Today.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Panel, ScreenFade, TrendChart, TrendMark } from '@/components/metrics';
import { fmt } from '@/data/sample-day';
import { DEMO, demoHistory } from '@/lib/demo';
import {
  advice,
  average,
  breakdown,
  changeText,
  METRICS,
  metricFor,
  metricHistory,
  rangeStart,
  trend,
  type MetricDay,
  type MetricKey,
} from '@/lib/metrics';
import { useProfile } from '@/lib/profile';
import { useDataSource } from '@/lib/source';
import { localToday } from '@/lib/whoop';
import { colors, label, numbers, overline, space, words } from '@/theme/tokens';

const RANGES = [7, 30] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
};

export default function MetricScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const source = useDataSource();
  const def = metricFor(key && key in METRICS ? (key as MetricKey) : 'fuel', source);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { targets: base } = useProfile();
  const today = localToday();
  const [range, setRange] = useState<(typeof RANGES)[number]>(30);
  const [days, setDays] = useState<MetricDay[] | null>(() =>
    DEMO ? demoHistory(rangeStart(today, 30), today, base) : null,
  );
  const baseKey = base ? `${base.kcal}-${base.protein}` : '';

  useEffect(() => {
    let active = true;
    const from = rangeStart(today, 30);
    if (!DEMO)
      metricHistory(from, today, base)
        .then((d) => active && setDays(d))
        .catch(() => active && setDays([]));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today, baseKey]);

  // Calories burned is only complete for past days, so its chart ends yesterday.
  const shown = (days ?? []).filter((d) => def.key !== 'burn' || d.day !== today).slice(-range);
  const todayDay = shown.find((d) => d.day === today) ?? null;
  // Burned is only complete for past days, so its headline is the latest full day.
  const headlineDay = def.key === 'burn' ? ([...shown].reverse().find((d) => def.value(d) != null) ?? null) : todayDay;
  const now = headlineDay ? def.value(headlineDay) : null;
  const avg = average(def, shown, headlineDay?.day);
  // A running total (steps, food, active calories) can't be compared with whole days until the day is over.
  const partial = def.cumulative && headlineDay?.day === today;
  const t = partial ? null : trend(def, now, avg);
  const sentence = days ? advice(def, shown, today) : null;
  const parts = breakdown(
    def,
    shown.filter((d) => d.day !== today || !def.cumulative),
  );
  const counted = parts.reduce((a, p) => a + p.count, 0);
  const chartWidth = Math.min(width, 520) - space.xl * 2 - 32;
  const hasData = shown.some((d) => def.value(d) != null);

  // Fuel's headline is what's left, with what you ate underneath; protein shows its target.
  const kcalTarget = todayDay?.targetKcal ?? null;
  const fuelLeft = def.key === 'fuel' && kcalTarget ? Math.max(0, kcalTarget - (todayDay?.kcal ?? 0)) : null;
  const headline = fuelLeft != null ? fmt(fuelLeft) : now != null ? def.format(now) : '–';
  const headUnit = fuelLeft != null ? 'kcal left' : now != null ? def.unit : '';
  const sub =
    def.key === 'fuel' && kcalTarget
      ? `${fmt(todayDay?.kcal ?? 0)} of ${fmt(kcalTarget)} eaten`
      : def.key === 'protein' && todayDay?.targetProtein
        ? `of ${todayDay.targetProtein} g`
        : null;

  return (
    <View style={{ flex: 1 }}>
      <ScreenFade />
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel="Back">
          <Icon name="back" size={20} color={colors.text} strokeWidth={2.2} />
        </Pressable>
        <Text style={label} accessibilityRole="header">
          {def.title}
        </Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 32 }]}>
        {/* Headline */}
        <View style={{ gap: 6 }}>
          <Text style={overline}>
            {def.key === 'burn' && headlineDay && headlineDay.day !== rangeStart(today, 2)
              ? short(headlineDay.day)
              : def.key === 'fuel'
                ? 'Today'
                : def.when}
          </Text>
          <Text style={[numbers, { fontSize: 56, color: colors.text }]}>
            {headline}
            {headUnit ? <Text style={{ fontSize: 22, color: colors.muted }}> {headUnit}</Text> : null}
          </Text>
          {sub ? <Text style={[words(500), styles.sub]}>{sub}</Text> : null}
          {now != null && avg != null && !partial ? (
            <View style={styles.chip}>
              {t === 'up' || t === 'down' ? <TrendMark trend={t} color={colors.soft} /> : null}
              <Text style={[words(600), { fontSize: 13, color: colors.soft }]}>{changeText(def, now, avg)}</Text>
            </View>
          ) : null}
        </View>

        {/* Range */}
        <View style={styles.segment} accessibilityRole="tablist">
          {RANGES.map((r) => (
            <Pressable
              key={r}
              onPress={() => setRange(r)}
              style={[styles.segmentItem, range === r && styles.segmentOn]}
              accessibilityRole="tab"
              accessibilityState={{ selected: range === r }}>
              <Text style={[words(600), { fontSize: 14, color: range === r ? colors.text : colors.muted }]}>
                {r} days
              </Text>
            </Pressable>
          ))}
        </View>

        {sentence ? <Text style={[words(500), styles.sentence]}>{sentence}</Text> : null}

        {/* Chart */}
        <Panel>
          {days === null ? (
            <Text style={[words(400), styles.muted]}>Loading…</Text>
          ) : !hasData ? (
            <Text style={[words(400), styles.muted]}>
              {def.intake
                ? 'Log a few meals and your days show here.'
                : 'Connect Apple Health and this fills in within a day.'}
            </Text>
          ) : (
            <TrendChart
              width={chartWidth}
              values={shown.map(def.value)}
              average={avg}
              averageLabel={avg != null ? def.format(avg) : null}
              color={def.color}
              days={shown.map((d) => d.day)}
              format={(v) => `${def.format(v)}${def.unit ? ` ${def.unit.trim()}` : ''}`}
              title={`${def.title}, last ${shown.length} days`}
              labels={[
                short(shown[0].day),
                short(shown[Math.floor(shown.length / 2)].day),
                def.key === 'burn' ? 'Yesterday' : 'Today',
              ]}
            />
          )}
        </Panel>

        {/* Breakdown */}
        {parts.length && counted > 0 ? (
          <View style={{ gap: 10 }}>
            <Text style={label}>Days</Text>
            <View style={styles.stack}>
              {parts.map((p) =>
                p.count ? <View key={p.label} style={{ flex: p.count, backgroundColor: p.color, height: 8 }} /> : null,
              )}
            </View>
            {parts.map((p) => (
              <View key={p.label} style={styles.legend}>
                <View style={[styles.swatch, { backgroundColor: p.color }]} />
                <Text style={[numbers, { width: 34, fontSize: 17, color: colors.text }]}>{p.count}</Text>
                <Text style={[words(400), { fontSize: 15, color: colors.soft }]}>{p.label}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {/* About */}
        <Panel style={{ gap: 8 }}>
          <Text style={label}>About {def.title.toLowerCase()}</Text>
          <Text style={[words(400), styles.body]}>{def.about}</Text>
        </Panel>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.xl - 8,
    paddingBottom: 8,
  },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  page: { paddingHorizontal: space.xl, paddingTop: 12, gap: 20 },
  sub: { fontSize: 15, color: colors.muted },
  chip: {
    backgroundColor: colors.raised,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  segment: { flexDirection: 'row', padding: 4, borderRadius: 12, backgroundColor: colors.surface },
  segmentItem: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  segmentOn: { backgroundColor: colors.raised },
  sentence: { fontSize: 17, lineHeight: 24, color: colors.text },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
  stack: { flexDirection: 'row', gap: 2, borderRadius: 4, overflow: 'hidden' },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  body: { fontSize: 15, lineHeight: 22, color: colors.soft },
});
