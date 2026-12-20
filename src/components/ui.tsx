import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import { colors, numbers, overline, radius, space, words } from '@/theme/tokens';

/** A slate rounded card with no border, the basic container on every screen. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Small uppercase label. */
export function Overline({ children, color }: { children: ReactNode; color?: string }) {
  return <Text style={[overline, color ? { color } : null]}>{children}</Text>;
}

/** Horizontal progress bar. `value` is 0 to 1. */
export function Bar({ value, color, height = 6 }: { value: number; color: string; height?: number }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View
      style={[styles.track, { height, borderRadius: height / 2 }]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}>
      <View style={{ width: `${pct}%`, height: '100%', backgroundColor: color }} />
    </View>
  );
}

/** Circular progress ring with a number in the middle, e.g. the Fuel Score. */
export function Ring({
  value,
  size = 96,
  stroke = 8,
  color = colors.fuel,
  label,
  caption,
}: {
  value: number; // 0 to 100
  size?: number;
  stroke?: number;
  color?: string;
  label: string;
  caption?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const filled = (Math.max(0, Math.min(100, value)) / 100) * c;
  return (
    <View style={{ width: size, height: size }} accessible accessibilityLabel={`${caption ?? 'Score'} ${label}`}>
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
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text
          style={[
            numbers,
            {
              fontSize: size / 3,
              lineHeight: size / 3 + 2,
              color: colors.text,
            },
          ]}>
          {label}
        </Text>
        {caption ? <Text style={[words(600), styles.ringCaption]}>{caption}</Text> : null}
      </View>
    </View>
  );
}

/** A number in the numbers font with a smaller grey unit after it, e.g. "1,210 kcal". */
export function Num({
  value,
  unit,
  size = 18,
  color = colors.text,
  fit = false,
}: {
  value: string | number;
  unit?: string;
  size?: number;
  color?: string;
  /** Keep the number and unit on one line, shrinking a little if the space is narrow. */
  fit?: boolean;
}) {
  return (
    <Text style={[numbers, { fontSize: size, color }]} numberOfLines={fit ? 1 : undefined} adjustsFontSizeToFit={fit}>
      {value}
      {unit ? <Text style={{ fontSize: Math.round(size * 0.7), color: colors.muted }}>{unit}</Text> : null}
    </Text>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    padding: space.l,
  },
  track: { backgroundColor: colors.line, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  ringCaption: { fontSize: 9, letterSpacing: 1, color: colors.muted },
});
