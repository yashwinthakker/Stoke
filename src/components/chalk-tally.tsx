// Today's fuel, as it would be chalked on a gym's workout board: the calories still to go in
// big chalk-yellow numbers, and two tally gates of five (like the logo). One stroke is chalked
// for every 10% of the day's food eaten; strokes not yet earned sit faint on the board. It's the
// one bold element on Today and the only thing in a frame (see the brand guidelines). Strokes
// chalk in one by one when it first shows, unless the phone asks for less motion.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { fmt } from '@/data/sample-day';
import { colors, HERO_FONT, radius, words } from '@/theme/tokens';

const STROKES = 10;
const STEP_MS = 70;

/** A small, repeatable wobble (-1..1) so each stroke looks drawn by hand, not by a ruler. */
function jitter(i: number, k: number) {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return (x - Math.floor(x) - 0.5) * 2;
}

/** Stroke `i` (0-9): four uprights then a diagonal across them, in two gates. */
export function strokePath(i: number): string {
  const gate = Math.floor(i / 5);
  const n = i % 5;
  const x0 = 12 + gate * 132;
  const w = (k: number, amount: number) => Math.round(jitter(i, k) * amount * 10) / 10;
  if (n < 4) {
    const x = x0 + n * 24;
    return `M${x + w(1, 1.6)} ${8 + w(2, 2)} Q${x + w(3, 2.6)} 36 ${x + w(4, 1.6)} ${64 + w(5, 2)}`;
  }
  return `M${x0 - 8 + w(6, 2)} ${52 + w(7, 2)} Q${x0 + 36} ${38 + w(8, 3)} ${x0 + 84 + w(9, 2)} ${20 + w(10, 2)}`;
}

/** How many strokes a share of the day's food earns: one per full 10%. */
export function strokesFor(left: number, target: number): number {
  if (!(target > 0)) return 0;
  const share = Math.max(0, Math.min(1, (target - left) / target));
  return Math.floor(share * STROKES + 1e-9);
}

export function ChalkTally({
  left,
  target,
  hideNumbers = false,
  value,
  caption,
  style,
}: {
  left: number;
  target: number;
  hideNumbers?: boolean;
  /** Replaces the big number and the words beside it (the welcome screen's example, earlier days). */
  value?: string;
  caption?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const share = target > 0 ? Math.max(0, Math.min(1, (target - left) / target)) : 0;
  const shown = useChalkIn(strokesFor(left, target));

  return (
    <View
      style={[styles.frame, style]}
      accessible
      accessibilityLabel={
        hideNumbers
          ? `${Math.round(share * 100)}% of today's food eaten`
          : value
            ? `${value} ${caption ?? ''}`
            : `${fmt(left)} kilocalories to go of ${fmt(target)}`
      }>
      <View style={styles.top}>
        <Text style={styles.hero} numberOfLines={1} adjustsFontSizeToFit>
          {value ?? (hideNumbers ? `${Math.round(share * 100)}%` : fmt(left))}
        </Text>
        <Text style={[words(500), styles.caption]}>
          {caption ?? (hideNumbers ? "of today's food" : `to go of ${fmt(target)}`)}
        </Text>
      </View>
      <Svg width="100%" height={52} viewBox="0 0 264 72" preserveAspectRatio="xMinYMid meet">
        {/* Faint strokes first, so a chalked one is never crossed out by a faint diagonal. */}
        {Array.from({ length: STROKES }, (_, i) =>
          i >= shown ? (
            <Path key={i} d={strokePath(i)} stroke={colors.dash} strokeOpacity={0.45} strokeWidth={6} strokeLinecap="round" fill="none" />
          ) : null,
        )}
        {Array.from({ length: shown }, (_, i) => (
          <Path
            key={`on${i}`}
            d={strokePath(i)}
            stroke={colors.yellow}
            strokeWidth={7}
            strokeLinecap="round"
            fill="none"
          />
        ))}
      </Svg>
    </View>
  );
}

/** Counts up to `to` a stroke at a time on first show; jumps straight there with reduced motion. */
function useChalkIn(to: number): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (cancelled) return;
      if (still || to === 0) return setNow(to);
      for (let i = 1; i <= to; i++) timers.push(setTimeout(() => !cancelled && setNow(i), i * STEP_MS));
    });
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [to]);
  return now;
}

const styles = StyleSheet.create({
  frame: {
    gap: 12,
    padding: 16,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.dash,
  },
  top: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  hero: { fontFamily: HERO_FONT, fontSize: 76, lineHeight: 72, color: colors.yellow, flexShrink: 1 },
  caption: { fontSize: 14, lineHeight: 18, color: colors.chalkDim, paddingBottom: 8, flexShrink: 0, maxWidth: 120 },
});
