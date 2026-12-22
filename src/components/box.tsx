// A section box, WHOOP-style: a rounded block lifted off the board, optionally tinted towards
// what it holds (colors.boxFuel, boxRecovery, boxSleep, boxLoad). Tappable when given onPress.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/theme/tokens';

export function Box({
  children,
  tint = colors.box,
  onPress,
  label,
  style,
}: {
  children: ReactNode;
  tint?: string;
  onPress?: () => void;
  /** Read by VoiceOver when the box opens something. */
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  if (!onPress) return <View style={[styles.box, { backgroundColor: tint }, style]}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.box, { backgroundColor: tint }, pressed && { opacity: 0.85 }, style]}
      accessibilityRole="button"
      accessibilityLabel={label}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 14, padding: 16, gap: 12 },
});
