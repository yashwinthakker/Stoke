import { Platform, type TextStyle } from 'react-native';

/**
 * Design tokens: the Chalkboard brand (chosen 20 Dec 2026; full guidelines in the
 * "Stoke brand guidelines: Chalkboard" doc). Chalk on a dark green board, one chalk
 * yellow for the brand, one chalk colour per measure. Every colour in the app comes from
 * here, so a change in one place changes the whole app.
 *
 * Older names (ink, surface, ember, fuel...) are kept so every screen picks up the
 * board and chalk without renaming; new code uses the Chalkboard names.
 */
const board = '#1D2A25';
const boardHigh = '#22322B';
const frame = '#2A3A33';
const rule = '#33443C';
const dash = '#5E7066';
const chalk = '#EEF1E7';
const chalkSoft = '#CFD6CC';
const chalkDim = '#A9B5AA';
const chalkFaint = '#7E8C82';
const yellow = '#F2E16B';
const yellowTint = '#343D2B'; // a chalk-yellow wash on the board, for the one suggestion card

export const colors = {
  // Chalkboard names
  board,
  boardHigh,
  frame,
  rule,
  dash,
  chalk,
  chalkSoft,
  chalkDim,
  chalkFaint,
  yellow,
  yellowTint,

  // Section boxes (WHOOP-style): the board lifted a step, each tinted ~7% towards the colour of
  // what it holds, so sections read apart at a glance without shouting.
  box: '#24342D', // neutral: energy, meals, my numbers
  boxFuel: '#2D392D', // food and the tally (yellow)
  boxRecovery: '#263A31', // recovery or readiness (green)
  boxSleep: '#273A37', // sleep (blue)
  boxLoad: '#2D3833', // training (pink)
  boxLine: '#304239', // dividers inside a box

  // Older names, now on the board
  ink: board, // screen background (also the text colour on yellow)
  inkTop: boardHigh,
  surface: boardHigh, // the rare filled block; lists use ruled rows instead
  raised: frame, // chips, inputs, tracks
  line: rule,
  hairline: rule,
  text: chalk,
  muted: chalkDim,
  placeholder: chalkFaint,
  soft: chalkSoft,
  ember: yellow, // the brand colour: fuel, primary buttons, selected chips
  emberText: yellow,
  emberTint: yellowTint,
  fuel: yellow,
  fuelDeep: yellowTint,
  fuelBorder: dash,

  // One chalk colour per measure.
  protein: '#9BE3A8',
  carbs: '#F5C07A',
  fat: '#E3B0F2',
  fibre: '#D8D29A',
  sleep: '#9CCBF0',
  load: '#F7A8C4', // training load
  streak: yellow,
  streakDeep: yellowTint,
  streakBorder: dash,

  // Status: good, middling, low (WHOOP's recovery bands use these).
  good: '#7FD8A0',
  middling: '#F5C07A',
  low: '#F28B82',
  recoveryHigh: '#7FD8A0',
  recoveryMid: '#F5C07A',
  recoveryLow: '#F28B82',
} as const;

/** Corners by job: frames and tiles 10, buttons 12, chips round. */
export const radius = { chip: 999, card: 10, tile: 10, button: 12, sheet: 20 } as const;

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 28, xxxl: 40 } as const;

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

/** Numbers and screen titles: Big Shoulders Display, the scoreboard voice. Digits line up in columns. */
export const NUMBERS_FONT = 'BigShouldersDisplay_800ExtraBold';
export const HERO_FONT = 'BigShouldersDisplay_900Black';
export const numbers: TextStyle = {
  fontFamily: NUMBERS_FONT,
  letterSpacing: 0.2,
  fontVariant: ['tabular-nums'],
};
/** Screen titles ("Today", "Train") in sentence case. */
export const screenTitle: TextStyle = { fontFamily: NUMBERS_FONT, fontSize: 34, lineHeight: 36, color: chalk };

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
