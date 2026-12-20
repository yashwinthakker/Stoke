import { Platform, type TextStyle } from 'react-native';

/**
 * Design tokens from the approved design ("Direction A, refined").
 * Every colour and font in the app comes from here, so a change in one place
 * changes the whole app.
 */
export const colors = {
  // Ember (approved 20 Dec 2026): warm charcoal ground, cards lifted by colour alone.
  ink: '#1F1C1A', // screen background
  inkTop: '#252120', // top of the screen background fade
  surface: '#2A2623', // cards
  raised: '#3B3531', // chips, tiles and tracks inside cards
  line: '#3B3531', // empty ring and bar tracks
  hairline: '#36302C', // dividers between rows
  text: '#F3EEE7',
  muted: '#A39B92',
  placeholder: '#7A7169', // hint text inside empty fields
  soft: '#C9C0B6', // secondary text on tinted cards

  // One brand colour: ember, for the fuel gauge and main buttons only.
  ember: '#FF6B2C',
  emberText: '#FF8A55',
  emberTint: '#3A2418',
  fuel: '#FF6B2C', // older name for ember, kept so every screen picks it up
  fuelDeep: '#3A2418',
  fuelBorder: '#5A3420',

  // Food colours for the macros, and one colour per measure.
  protein: '#8BD17C', // cardamom
  carbs: '#F7B32B', // saffron
  fat: '#C287E8', // plum
  sleep: '#8C9EFF',
  load: '#FF8A55', // training
  streak: '#FF8A55',
  streakDeep: '#3A2418',
  streakBorder: '#5A3420',

  // Status: good, middling, low.
  good: '#6ED39A',
  middling: '#F7B32B',
  low: '#FF6B5B',
  recoveryHigh: '#6ED39A',
  recoveryMid: '#F7B32B',
  recoveryLow: '#FF6B5B',
} as const;

export const radius = { chip: 999, card: 20, tile: 14, button: 16 } as const;

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 24 } as const;

/** Fonts that must be loaded before the first screen shows. */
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

/** Numbers: wide, extra-bold Archivo (cut by scripts/cut-archivo.py), digits lined up in columns. */
export const NUMBERS_FONT = 'ArchivoExpanded_800';
export const numbers: TextStyle = {
  fontFamily: NUMBERS_FONT,
  letterSpacing: -0.4,
  fontVariant: ['tabular-nums'],
};

/** Small quiet label above a group, in sentence case, e.g. "Recent workouts". */
export const overline: TextStyle = {
  ...words(500),
  fontSize: 13,
  color: colors.muted,
};

/** Card, tile and row titles, in sentence case like every label. */
export const label: TextStyle = {
  ...words(600),
  fontSize: 15,
  color: colors.text,
};
