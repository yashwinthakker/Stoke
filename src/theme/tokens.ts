import { Platform, type TextStyle } from 'react-native';

/**
 * Design tokens from the approved design ("Direction A, refined").
 * Every colour and font in the app comes from here, so a change in one place
 * changes the whole app.
 */
export const colors = {
  ink: '#08090B', // screen background
  surface: '#121418', // cards
  raised: '#1A1D23', // chips and tiles inside cards
  line: '#262A31', // borders and empty bar tracks
  hairline: '#1E2127', // dividers between rows
  text: '#F5F7FA',
  muted: '#9AA3AF',
  soft: '#C9D0D9', // secondary text on dark tinted cards

  fuel: '#3BF0A0', // brand green; also calories
  fuelDeep: '#0E2219', // green-tinted card
  fuelBorder: '#1D5A3E',
  protein: '#5EA8FF',
  carbs: '#FFB547',
  fat: '#FF6FA0',
  streak: '#FF8A3D',
  streakDeep: '#24170D',
  streakBorder: '#5A3216',

  recoveryLow: '#FF5A5A',
  recoveryMid: '#FFC233',
  recoveryHigh: '#3BF0A0',
} as const;

export const radius = { chip: 999, card: 18, tile: 12, button: 14 } as const;

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 24 } as const;

/** Fonts that must be loaded before the first screen shows. */
export { BarlowSemiCondensed_600SemiBold } from '@expo-google-fonts/barlow-semi-condensed/600SemiBold';
export { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
export { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
export { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
export { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';

type Weight = 400 | 500 | 600 | 700;

const interFamily: Record<Weight, string> = {
  400: 'Inter_400Regular',
  500: 'Inter_500Medium',
  600: 'Inter_600SemiBold',
  700: 'Inter_700Bold',
};

/**
 * Words: SF Pro (Apple's system font) on iPhone, Inter everywhere else.
 * Inter is what the mockups use, and it is very close to SF Pro.
 */
export function words(weight: Weight = 400): TextStyle {
  if (Platform.OS === 'ios') {
    return { fontWeight: String(weight) as TextStyle['fontWeight'] };
  }
  return { fontFamily: interFamily[weight] };
}

/** Numbers: Barlow Semi Condensed with digits that line up in columns. */
export const numbers: TextStyle = {
  fontFamily: 'BarlowSemiCondensed_600SemiBold',
  fontVariant: ['tabular-nums'],
};

/** Small uppercase label, e.g. "FUEL LEFT". */
export const overline: TextStyle = {
  ...words(600),
  fontSize: 11,
  letterSpacing: 1.2,
  textTransform: 'uppercase',
  color: colors.muted,
};
