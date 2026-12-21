// Touch a chart to read a day: drag across it and a line marks the day under your finger, with
// that day's value written above the chart. VoiceOver users swipe up and down to step through days.
// A tap on the same day again clears it.
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';

import { indexAt, nearestWithValue } from '@/lib/scrub';
import { colors, numbers } from '@/theme/tokens';

export function Scrub({
  values,
  kind,
  describe,
  label,
  children,
}: {
  /** One value per day (null when there's none); a day without a value snaps to the nearest one. */
  values: (number | null | undefined)[];
  kind: 'bars' | 'points';
  /** The words for one day, e.g. "Mon 15 Dec: 2,140 kcal". */
  describe: (i: number) => string;
  /** What the chart is, for VoiceOver ("Calories, last 30 days"). */
  label: string;
  /** Draws the chart; `index` is the chosen day (or null) so it can draw its marker. */
  children: (index: number | null, width: number) => ReactNode;
}) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState<number | null>(null);
  // Where the finger came down, what was chosen before, and whether it has moved since.
  const [touch, setTouch] = useState<{ x: number; before: number | null; moved: boolean } | null>(null);
  const n = values.length;
  const pick = (x: number) => nearestWithValue(values, indexAt(x, width, n, kind));
  // Plain responder props: a sideways drag stays ours, and the page may take over to scroll.
  const handlers = {
    onStartShouldSetResponder: () => true,
    onResponderTerminationRequest: () => true,
    onResponderGrant: (e: GestureResponderEvent) => {
      setTouch({ x: e.nativeEvent.locationX, before: index, moved: false });
      setIndex(pick(e.nativeEvent.locationX));
    },
    onResponderMove: (e: GestureResponderEvent) => {
      const x = e.nativeEvent.locationX;
      if (touch && Math.abs(x - touch.x) > 4 && !touch.moved) setTouch({ ...touch, moved: true });
      setIndex(pick(x));
    },
    onResponderRelease: () => {
      // A plain tap on the day already chosen clears it.
      if (touch && !touch.moved && touch.before != null && touch.before === pick(touch.x)) setIndex(null);
      setTouch(null);
    },
  };

  const withValue = values.map((v, i) => (v != null ? i : -1)).filter((i) => i >= 0);
  const step = (dir: 1 | -1) => {
    if (!withValue.length) return;
    const at = index == null ? (dir === 1 ? -1 : withValue.length) : withValue.indexOf(index);
    const next = withValue[Math.max(0, Math.min(withValue.length - 1, at + dir))];
    setIndex(next);
  };

  return (
    <View style={{ gap: 6 }}>
      <Text style={[numbers, styles.readout]} numberOfLines={1} accessibilityLiveRegion="polite">
        {index != null ? describe(index) : ' '}
      </Text>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: index != null ? describe(index) : 'Swipe up or down to read a day' }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
        {width > 0 ? children(index, width) : null}
        <View style={StyleSheet.absoluteFill} {...handlers} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  readout: { fontSize: 17, lineHeight: 20, minHeight: 20, color: colors.yellow },
});
