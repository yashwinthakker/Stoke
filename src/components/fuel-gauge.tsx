// Today's fuel gauge: a 240° arc from E to F, saffron to ember, that fills as you eat and
// reaches F at today's target. The number in the middle is what's left. It is the one bold element on Today (Ember design); everything else is quiet.
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';

import { fmt } from '@/data/sample-day';
import { colors, numbers, words } from '@/theme/tokens';

const SWEEP = 240 / 360; // share of the circle the arc covers
const START = 150; // degrees: the arc starts at the lower left and ends at the lower right

export function FuelGauge({
  left,
  target,
  hideNumbers = false,
  size = 250,
  value,
  caption,
}: {
  left: number;
  target: number;
  hideNumbers?: boolean;
  size?: number;
  /** Replaces the middle number and the line under it (the welcome screen's example). */
  value?: string;
  caption?: string;
}) {
  const stroke = 16;
  const r = (size - stroke) / 2 - 4;
  const c = 2 * Math.PI * r;
  const arc = c * SWEEP;
  // Filled by what's eaten, so it moves the same way as the macro bars below it.
  const share = target > 0 ? Math.max(0, Math.min(1, (target - left) / target)) : 0;
  const filled = arc * share;
  const cx = size / 2;
  // The arc's two ends sit 30° below the horizontal; E and F go just under them.
  const endX = r * Math.cos(Math.PI / 6);
  const endY = cx + r * Math.sin(Math.PI / 6);
  const labelY = endY + stroke / 2 + 16;
  const height = labelY + 4;
  return (
    <View
      style={{ width: size, height }}
      accessible
      accessibilityLabel={
        hideNumbers
          ? `${Math.round(share * 100)}% of today's food eaten`
          : `${fmt(left)} kilocalories left of ${fmt(target)}`
      }>
      <Svg width={size} height={height}>
        <Defs>
          <LinearGradient id="ember" x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor={colors.carbs} stopOpacity={1} />
            <Stop offset="1" stopColor={colors.ember} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Circle
          cx={cx}
          cy={cx}
          r={r}
          fill="none"
          stroke={colors.raised}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${arc} ${c}`}
          transform={`rotate(${START} ${cx} ${cx})`}
        />
        {filled > 0.5 ? (
          <Circle
            cx={cx}
            cy={cx}
            r={r}
            fill="none"
            stroke="url(#ember)"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${filled} ${c}`}
            transform={`rotate(${START} ${cx} ${cx})`}
          />
        ) : null}
        <SvgText
          x={cx - endX}
          y={labelY}
          fill={colors.muted}
          fontSize={12}
          fontFamily={words(500).fontFamily}
          textAnchor="middle">
          E
        </SvgText>
        <SvgText
          x={cx + endX}
          y={labelY}
          fill={colors.muted}
          fontSize={12}
          fontFamily={words(500).fontFamily}
          textAnchor="middle">
          F
        </SvgText>
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center, { paddingTop: size * 0.06 }]} pointerEvents="none">
        <Text
          style={[numbers, styles.value, { fontSize: size * 0.2, lineHeight: size * 0.232 }]}
          numberOfLines={1}
          adjustsFontSizeToFit>
          {value ?? (hideNumbers ? `${Math.round(share * 100)}%` : fmt(left))}
        </Text>
        <Text style={[words(400), styles.caption]}>
          {caption ?? (hideNumbers ? "of today's food" : `kcal to go of ${fmt(target)}`)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  value: { color: colors.text, maxWidth: '76%' },
  caption: { fontSize: 15, color: colors.muted },
});
