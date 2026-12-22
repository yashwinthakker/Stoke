// 2D front and back body map from the approved design. Each shape is coloured by
// its own muscle's load; the selected group gets a white outline.
import Svg, { Circle, Ellipse, G, Rect } from 'react-native-svg';
import { colors } from '@/theme/tokens';

export type Group = 'back' | 'legs' | 'chest' | 'shoulders' | 'arms';

export const GROUPS: { key: Group; label: string; muscles: string[] }[] = [
  { key: 'back', label: 'Back', muscles: ['traps', 'mid_back', 'lats', 'lower_back'] },
  {
    key: 'legs',
    label: 'Legs',
    muscles: [
      'glutes_max',
      'glutes_med',
      'quads_outer',
      'quads_middle',
      'quads_inner',
      'adductors',
      'hamstrings_outer',
      'hamstrings_inner',
      'calves',
      'soleus',
      'tibialis',
    ],
  },
  { key: 'chest', label: 'Chest', muscles: ['upper_chest', 'lower_chest'] },
  { key: 'shoulders', label: 'Shoulders', muscles: ['front_delts', 'side_delts', 'rear_delts'] },
  {
    key: 'arms',
    label: 'Arms',
    muscles: [
      'biceps_long',
      'biceps_short',
      'brachialis',
      'brachioradialis',
      'forearm_flexors',
      'forearm_extensors',
      'triceps_long',
      'triceps_lateral',
    ],
  },
];

// Same load colours as the 3D body: fresh green, working orange, loaded red, on the board.
export const FILL = { fresh: colors.good, working: colors.middling, loaded: colors.low, neutral: colors.frame };

export function fillFor(index: number | undefined): string {
  if (index == null) return FILL.neutral;
  if (index >= 65) return FILL.loaded;
  if (index >= 35) return FILL.working;
  return FILL.fresh;
}

export function MuscleMap({
  load,
  selected,
  width = 334,
  combine = 'max',
  fill = fillFor,
  label,
}: {
  load: Record<string, number>;
  selected?: Group;
  width?: number;
  /** How a region shows the detailed muscles it stands for: the most loaded (Train), or their total (an exercise's shares). */
  combine?: 'max' | 'sum';
  /** The colour for a region's value. */
  fill?: (value: number | undefined) => string;
  /** Read by VoiceOver in place of the load summary. */
  label?: string;
}) {
  const max = (...ms: string[]) =>
    combine === 'sum' ? ms.reduce((t, m) => t + (load[m] ?? 0), 0) : Math.max(...ms.map((m) => load[m] ?? 0));
  const f = (...ms: string[]) => fill(max(...ms));
  const sel = (g: Group) => (g === selected ? colors.chalk : 'none');
  const shoulderFront = fill(max('front_delts', 'side_delts'));
  const height = (width * 196) / 334;
  const summary =
    label ??
    `Body map, load index by group: ${GROUPS.map((g) => `${g.label} ${Math.max(...g.muscles.map((m) => load[m] ?? 0))}`).join(', ')}`;

  return (
    <Svg width={width} height={height} viewBox="0 0 260 240" accessibilityRole="image" accessibilityLabel={summary}>
      {/* Front */}
      <G>
        <Circle cx={60} cy={18} r={12} fill={FILL.neutral} />
        <Rect x={55} y={29} width={10} height={9} fill={FILL.neutral} />
        {/* The torso's outline, so the upper arms read as arms beside it */}
        <Rect x={37} y={40} width={46} height={80} rx={16} fill={FILL.neutral} opacity={0.45} />
        <Ellipse cx={34} cy={52} rx={10} ry={9} fill={shoulderFront} stroke={sel('shoulders')} strokeWidth={2} />
        <Ellipse cx={86} cy={52} rx={10} ry={9} fill={shoulderFront} stroke={sel('shoulders')} strokeWidth={2} />
        <Ellipse
          cx={49}
          cy={62}
          rx={11}
          ry={10}
          fill={f('upper_chest', 'lower_chest')}
          stroke={sel('chest')}
          strokeWidth={2}
        />
        <Ellipse
          cx={71}
          cy={62}
          rx={11}
          ry={10}
          fill={f('upper_chest', 'lower_chest')}
          stroke={sel('chest')}
          strokeWidth={2}
        />
        <Rect x={50} y={75} width={20} height={36} rx={6} fill={f('abs', 'obliques')} />
        <Ellipse
          cx={27}
          cy={76}
          rx={6}
          ry={13}
          fill={f('biceps_long', 'biceps_short', 'brachialis')}
          stroke={sel('arms')}
          strokeWidth={2}
        />
        <Ellipse
          cx={93}
          cy={76}
          rx={6}
          ry={13}
          fill={f('biceps_long', 'biceps_short', 'brachialis')}
          stroke={sel('arms')}
          strokeWidth={2}
        />
        <Ellipse cx={22} cy={104} rx={5} ry={13} fill={f('brachioradialis', 'forearm_flexors', 'forearm_extensors')} />
        <Ellipse cx={98} cy={104} rx={5} ry={13} fill={f('brachioradialis', 'forearm_flexors', 'forearm_extensors')} />
        <Ellipse
          cx={50}
          cy={148}
          rx={10}
          ry={28}
          fill={f('quads_outer', 'quads_middle', 'quads_inner')}
          stroke={sel('legs')}
          strokeWidth={2}
        />
        <Ellipse
          cx={70}
          cy={148}
          rx={10}
          ry={28}
          fill={f('quads_outer', 'quads_middle', 'quads_inner')}
          stroke={sel('legs')}
          strokeWidth={2}
        />
        <Ellipse cx={50} cy={202} rx={6} ry={18} fill={f('calves', 'soleus')} />
        <Ellipse cx={70} cy={202} rx={6} ry={18} fill={f('calves', 'soleus')} />
      </G>
      {/* Back */}
      <G transform="translate(140 0)">
        <Circle cx={60} cy={18} r={12} fill={FILL.neutral} />
        <Rect x={55} y={29} width={10} height={9} fill={FILL.neutral} />
        <Rect x={37} y={40} width={46} height={80} rx={16} fill={FILL.neutral} opacity={0.45} />
        <Ellipse cx={60} cy={45} rx={17} ry={8} fill={f('traps')} stroke={sel('back')} strokeWidth={2} />
        <Ellipse cx={34} cy={53} rx={10} ry={9} fill={f('rear_delts')} stroke={sel('shoulders')} strokeWidth={2} />
        <Ellipse cx={86} cy={53} rx={10} ry={9} fill={f('rear_delts')} stroke={sel('shoulders')} strokeWidth={2} />
        <Ellipse cx={48} cy={78} rx={11} ry={19} fill={f('lats')} stroke={sel('back')} strokeWidth={2} />
        <Ellipse cx={72} cy={78} rx={11} ry={19} fill={f('lats')} stroke={sel('back')} strokeWidth={2} />
        {/* Between the shoulder blades (rhomboids), over the inner edge of the lats */}
        <Ellipse cx={60} cy={66} rx={7} ry={12} fill={f('mid_back')} stroke={sel('back')} strokeWidth={2} />
        <Ellipse
          cx={27}
          cy={76}
          rx={6}
          ry={13}
          fill={f('triceps_long', 'triceps_lateral')}
          stroke={sel('arms')}
          strokeWidth={2}
        />
        <Ellipse
          cx={93}
          cy={76}
          rx={6}
          ry={13}
          fill={f('triceps_long', 'triceps_lateral')}
          stroke={sel('arms')}
          strokeWidth={2}
        />
        <Rect x={52} y={99} width={16} height={14} rx={5} fill={f('lower_back')} stroke={sel('back')} strokeWidth={2} />
        <Ellipse
          cx={50}
          cy={124}
          rx={10}
          ry={10}
          fill={f('glutes_max', 'glutes_med')}
          stroke={sel('legs')}
          strokeWidth={2}
        />
        <Ellipse
          cx={70}
          cy={124}
          rx={10}
          ry={10}
          fill={f('glutes_max', 'glutes_med')}
          stroke={sel('legs')}
          strokeWidth={2}
        />
        <Ellipse
          cx={50}
          cy={158}
          rx={9}
          ry={22}
          fill={f('hamstrings_outer', 'hamstrings_inner')}
          stroke={sel('legs')}
          strokeWidth={2}
        />
        <Ellipse
          cx={70}
          cy={158}
          rx={9}
          ry={22}
          fill={f('hamstrings_outer', 'hamstrings_inner')}
          stroke={sel('legs')}
          strokeWidth={2}
        />
        <Ellipse cx={50} cy={202} rx={7} ry={17} fill={f('calves', 'soleus')} />
        <Ellipse cx={70} cy={202} rx={7} ry={17} fill={f('calves', 'soleus')} />
      </G>
    </Svg>
  );
}
