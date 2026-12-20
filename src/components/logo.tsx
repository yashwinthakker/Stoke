// Stoke's mark: a chalk tally of five (four strokes and one across them) in chalk yellow
// on the board, the hero's tally in its smallest form. See the brand guidelines.
import { Text, View } from 'react-native';

import { Path, Svg } from '@/components/icon';
import { colors, NUMBERS_FONT } from '@/theme/tokens';

export function LogoMark({ size = 72 }: { size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.22,
        backgroundColor: colors.board,
        alignItems: 'center',
        justifyContent: 'center',
      }}
      accessibilityElementsHidden
      importantForAccessibility="no">
      <Svg width={size * 0.6} height={size * 0.6} viewBox="0 0 64 64">
        <Path
          d="M14 10v44M26 10v44M38 10v44M50 10v44M6 46L58 16"
          stroke={colors.yellow}
          strokeWidth={6}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}

export function Logo({ size = 72 }: { size?: number }) {
  return (
    <View
      style={{ alignItems: 'center', gap: size * 0.22 }}
      accessible
      accessibilityRole="header"
      accessibilityLabel="Stoke">
      <LogoMark size={size} />
      <Text style={{ fontFamily: NUMBERS_FONT, fontSize: size * 0.6, color: colors.chalk }}>Stoke</Text>
    </View>
  );
}
