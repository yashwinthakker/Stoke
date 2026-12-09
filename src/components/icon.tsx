import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName =
  | 'today'
  | 'train'
  | 'progress'
  | 'coach'
  | 'plus'
  | 'profile'
  | 'flame'
  | 'arrow'
  | 'back'
  | 'close';

type Props = { name: IconName; size?: number; color: string; strokeWidth?: number };

/** Line icons drawn to match the mockups. */
export function Icon({ name, size = 22, color, strokeWidth = 2 }: Props) {
  const stroke = { stroke: color, strokeWidth, strokeLinecap: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'today' && <Path d="M4 11l8-7 8 7v9H4z" {...stroke} strokeLinejoin="round" />}
      {name === 'train' && <Path d="M6 8v8M18 8v8M3 10.5v3M21 10.5v3M6 12h12" {...stroke} />}
      {name === 'progress' && <Path d="M5 19V10M12 19V5M19 19v-6" {...stroke} />}
      {name === 'coach' && <Path d="M4 5h16v11H9l-5 4z" {...stroke} strokeLinejoin="round" />}
      {name === 'plus' && <Path d="M12 5v14M5 12h14" {...stroke} />}
      {name === 'arrow' && <Path d="M5 12h14M13 6l6 6-6 6" {...stroke} />}
      {name === 'back' && <Path d="M15 6l-6 6 6 6" {...stroke} />}
      {name === 'close' && <Path d="M6 6l12 12M18 6L6 18" {...stroke} />}
      {name === 'profile' && (
        <>
          <Circle cx={12} cy={8} r={4} {...stroke} />
          <Path d="M4 21c1-4 4-6 8-6s7 2 8 6" {...stroke} />
        </>
      )}
      {name === 'flame' && (
        <Path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-4 2-5 0 2 1 3 2 3 0-4-1-6 1-9z" fill={color} />
      )}
    </Svg>
  );
}

// Re-exported so screens can draw simple shapes without another import.
export { Circle, Path, Rect, Svg };
