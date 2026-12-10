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
  | 'close'
  | 'image'
  | 'flash'
  | 'mic'
  | 'star'
  | 'trash';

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
      {name === 'image' && (
        <>
          <Rect x={3} y={5} width={18} height={14} rx={3} {...stroke} />
          <Circle cx={9} cy={10} r={1.8} {...stroke} />
          <Path d="M21 16l-5-5-8 8" {...stroke} strokeLinejoin="round" />
        </>
      )}
      {name === 'flash' && <Path d="M13 2L5 14h6l-1 8 8-12h-6z" {...stroke} strokeLinejoin="round" />}
      {name === 'mic' && (
        <>
          <Rect x={9} y={3} width={6} height={11} rx={3} {...stroke} />
          <Path d="M5 11a7 7 0 0 0 14 0M12 18v3" {...stroke} />
        </>
      )}
      {name === 'star' && (
        <Path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" {...stroke} strokeLinejoin="round" />
      )}
      {name === 'trash' && <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" {...stroke} strokeLinejoin="round" />}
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
