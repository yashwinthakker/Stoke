// Stoke's mark: a flame (fuel for the fire) on the brand green.
import { Text, View } from 'react-native';

import { Path, Svg } from '@/components/icon';
import { colors, words } from '@/theme/tokens';

export function LogoMark({ size = 72 }: { size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.28,
        backgroundColor: colors.fuel,
        alignItems: 'center',
        justifyContent: 'center',
      }}
      accessibilityElementsHidden
      importantForAccessibility="no">
      <Svg width={size * 0.62} height={size * 0.62} viewBox="0 0 64 64">
        <Path
          d="M33 4c2 10 14 16 14 31 0 10-7 18-15 18s-15-8-15-18c0-8 4-12 7-17 1 6 3 9 7 10-2-9 0-17 2-24z"
          fill={colors.ink}
        />
        <Path d="M32 33c2 4 7 7 7 12 0 5-3 8-7 8s-7-3-7-8c0-4 3-7 5-10 0 3 1 4 2 5 0-3 0-5 0-7z" fill={colors.fuel} />
      </Svg>
    </View>
  );
}

export function Logo({ size = 72 }: { size?: number }) {
  return (
    <View style={{ alignItems: 'center', gap: size * 0.22 }} accessible accessibilityRole="header" accessibilityLabel="Stoke">
      <LogoMark size={size} />
      <Text style={[words(700), { fontSize: size * 0.5, letterSpacing: -1, color: colors.text }]}>Stoke</Text>
    </View>
  );
}
