// Building blocks for the number-first screens: the soft background fade, the Fuel hero
// ring, status tiles, metric rows and the trend chart. Each one leads somewhere when tapped.
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { Scrub } from '@/components/scrub';
import { Icon, type IconName } from '@/components/icon';
import type { Trend } from '@/lib/metrics';
import { colors, label, numbers, radius, words } from '@/theme/tokens';

/** The screen background: deep slate that lightens slightly towards the top. */
export function ScreenFade({ height = 460 }: { height?: number }) {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.ink }]} pointerEvents="none">
      <Svg width="100%" height={height}>
        <Defs>
          <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.inkTop} stopOpacity={1} />
            <Stop offset="1" stopColor={colors.ink} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height={height} fill="url(#fade)" />
      </Svg>
    </View>
  );
}

/** A progress ring. `progress` 0 to 1; null draws only the track. */
export function Ring({
  size,
  stroke,
  progress,
  color,
  children,
}: {
  size: number;
  stroke: number;
  progress: number | null;
  color: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const filled = progress == null ? 0 : Math.max(0, Math.min(1, progress)) * c;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <G transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.line} strokeWidth={stroke} fill="none" />
          {filled > 0 ? (
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              stroke={color}
              strokeWidth={stroke}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${filled} ${c}`}
            />
          ) : null}
        </G>
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
}

/** A half-width card: title, a coloured status, and one line of detail. */
export function StatusTile({
  title,
  status,
  unit,
  statusColor,
  detail,
  href,
  icon,
}: {
  title: string;
  status: string;
  /** A unit set smaller after the status, e.g. " kcal". */
  unit?: string;
  statusColor: string;
  detail: string;
  href: string;
  /** Optional: Today's tiles go without, their titles say enough. */
  icon?: IconName;
}) {
  return (
    <Pressable
      onPress={() => router.push(href as never)}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${status}${unit ?? ''}. ${detail}`}>
      <View style={styles.rowBetween}>
        <View style={styles.tileTitle}>
          {icon ? <Icon name={icon} size={15} color={colors.muted} strokeWidth={2.2} /> : null}
          <Text style={[words(500), styles.tileName]}>{title}</Text>
        </View>
        <Icon name="chevron" size={14} color={colors.muted} strokeWidth={2.4} />
      </View>
      <Text style={[numbers, styles.status, { color: statusColor }]} numberOfLines={1} adjustsFontSizeToFit>
        {status}
        {unit ? <Text style={[words(600), { fontSize: 15, color: colors.muted }]}>{unit}</Text> : null}
      </Text>
      <Text style={[words(400), styles.detail]} numberOfLines={1}>
        {detail}
      </Text>
    </Pressable>
  );
}

/** One line of "My numbers": icon, label, the value, its average, and which way it moved. */
export function MetricRow({
  icon,
  title,
  value,
  unit,
  avg,
  trend,
  href,
  last = true,
}: {
  icon: IconName;
  title: string;
  value: string;
  unit?: string;
  avg: string | null;
  trend: Trend | null;
  href: string;
  /** Rows sit together in one card; every row but the last gets a divider. */
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={() => router.push(href as never)}
      style={({ pressed }) => [styles.row, !last && styles.rowDivider, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${value}${unit ? ` ${unit}` : ''}${avg ? `, average ${avg}` : ''}`}>
      <Icon name={icon} size={18} color={colors.muted} strokeWidth={1.8} />
      <Text style={[label, { flex: 1 }]} numberOfLines={1}>
        {title}
      </Text>
      <View style={{ alignItems: 'flex-end' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={[numbers, { fontSize: 22, color: colors.text }]}>
            {value}
            {unit ? <Text style={{ fontSize: 13, color: colors.muted }}> {unit}</Text> : null}
          </Text>
          <TrendMark trend={trend} />
        </View>
        {avg ? <Text style={[words(400), styles.avg]}>avg {avg}</Text> : null}
      </View>
    </Pressable>
  );
}

/** A small grey triangle: up, down, or a gap when flat or unknown. */
export function TrendMark({ trend, color = colors.muted }: { trend: Trend | null; color?: string }) {
  if (!trend || trend === 'flat') return <View style={{ width: 9 }} />;
  return (
    <Svg width={9} height={7} viewBox="0 0 9 7">
      <Path d={trend === 'up' ? 'M4.5 0.5L8.5 6.5H0.5Z' : 'M4.5 6.5L8.5 0.5H0.5Z'} fill={color} />
    </Svg>
  );
}

/** A section title with an optional action on the right. */
export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View style={[styles.rowBetween, { marginTop: 10 }]}>
      <Text style={[words(700), styles.section]} accessibilityRole="header">
        {title}
      </Text>
      {action}
    </View>
  );
}

/** A plain card with no border, lifted off the background by colour alone. */
export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

/** A day as "Mon 15 Dec". */
export function dayShort(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

/**
 * Bars for each day and a dashed line at your average, labelled with its value. With `days` and
 * `format` it can be touched: drag across it to read any day.
 */
export function TrendChart({
  values,
  average,
  averageLabel,
  color,
  labels,
  height = 180,
  width,
  days,
  format,
  title = 'Chart',
}: {
  values: (number | null)[];
  average: number | null;
  averageLabel: string | null;
  color: string;
  labels: [string, string, string];
  height?: number;
  width: number;
  days?: string[];
  format?: (v: number) => string;
  title?: string;
}) {
  const plotH = height - 22;
  const max = Math.max(1, ...values.map((v) => v ?? 0), average ?? 0) * 1.15;
  const n = values.length;
  const gap = n > 14 ? 3 : 8;
  const barW = Math.max(2, (width - gap * (n - 1)) / n);
  const y = (v: number) => plotH - (v / max) * plotH;
  const shown = values.map((v) => (v != null && v > 0 ? v : null));
  const draw = (pick: number | null) => (
    <View>
      <Svg width={width} height={plotH}>
        {[0.25, 0.5, 0.75].map((f) => (
          <Line key={f} x1={0} x2={width} y1={plotH * f} y2={plotH * f} stroke={colors.hairline} strokeWidth={1} />
        ))}
        {shown.map((v, i) =>
          v == null ? null : (
            <Rect
              key={i}
              x={i * (barW + gap)}
              y={y(v)}
              width={barW}
              height={plotH - y(v)}
              rx={Math.min(3, barW / 2)}
              fill={color}
              opacity={pick == null ? (i === n - 1 ? 1 : 0.7) : i === pick ? 1 : 0.35}
            />
          ),
        )}
        {average != null ? (
          <Line
            x1={0}
            x2={width}
            y1={y(average)}
            y2={y(average)}
            stroke={colors.text}
            strokeWidth={1}
            strokeDasharray="4 4"
          />
        ) : null}
      </Svg>
      {average != null && averageLabel && pick == null ? (
        <View style={[styles.avgTag, { top: Math.max(0, y(average) - 11) }]}>
          <Text style={[numbers, styles.avgText]}>avg {averageLabel}</Text>
        </View>
      ) : null}
    </View>
  );
  return (
    <View>
      {days && format ? (
        <Scrub
          values={shown}
          kind="bars"
          label={title}
          describe={(i) => `${dayShort(days[i])}: ${shown[i] != null ? format(shown[i]!) : 'nothing logged'}`}>
          {(pick) => draw(pick)}
        </Scrub>
      ) : (
        <View
          accessible
          accessibilityLabel={`Chart of the last ${n} days${averageLabel ? `, average ${averageLabel}` : ''}`}>
          {draw(null)}
        </View>
      )}
      <View style={[styles.rowBetween, { marginTop: 6 }]}>
        {labels.map((l, i) => (
          <Text key={i} style={[words(500), styles.axis]}>
            {l}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  // Boxes only where things sit side by side: an outline in chalk rule, no fill.
  tile: {
    flex: 1,
    gap: 6,
    padding: 14,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.rule,
    minHeight: 104,
  },
  tileTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tileName: { fontSize: 14, color: colors.muted },
  status: { fontSize: 30, lineHeight: 32, marginTop: 4 },
  detail: { fontSize: 13, color: colors.muted },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingVertical: 10,
  },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.hairline },
  avg: { fontSize: 12, color: colors.muted, marginRight: 15 },
  section: { fontSize: 22, letterSpacing: -0.3, color: colors.text },
  // A list is written on the board: rules above and below, no filled card.
  panel: { paddingHorizontal: 0, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.rule },
  avgTag: {
    position: 'absolute',
    left: 0,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: colors.text,
  },
  avgText: { fontSize: 12, color: colors.ink },
  axis: { fontSize: 11, color: colors.muted },
});
