// 2D front and back body map from the approved design. Each shape is coloured by
// its own muscle's load; the selected group gets a white outline.
import Svg, { Circle, Ellipse, G, Rect } from 'react-native-svg';

export type Group = 'back' | 'legs' | 'chest' | 'shoulders' | 'arms';

export const GROUPS: { key: Group; label: string; muscles: string[] }[] = [
  { key: 'back', label: 'Back', muscles: ['upper_back', 'lats', 'lower_back'] },
  { key: 'legs', label: 'Legs', muscles: ['quads', 'glutes', 'hamstrings', 'calves'] },
  { key: 'chest', label: 'Chest', muscles: ['chest'] },
  { key: 'shoulders', label: 'Shoulders', muscles: ['front_delts', 'side_delts', 'rear_delts'] },
  { key: 'arms', label: 'Arms', muscles: ['biceps', 'triceps', 'forearms'] },
];

export const FILL = { fresh: '#1E5A3E', working: '#B07A1F', loaded: '#E0483F', neutral: '#262A31' };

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
}: {
  load: Record<string, number>;
  selected: Group;
  width?: number;
}) {
  const f = (m: string) => fillFor(load[m]);
  const sel = (g: Group) => (g === selected ? '#F5F7FA' : 'none');
  const max = (...ms: string[]) => Math.max(...ms.map((m) => load[m] ?? 0));
  const shoulderFront = fillFor(max('front_delts', 'side_delts'));
  const height = (width * 196) / 334;
  const summary = GROUPS.map((g) => `${g.label} ${Math.max(...g.muscles.map((m) => load[m] ?? 0))}`).join(', ');

  return (
    <Svg width={width} height={height} viewBox="0 0 260 240" accessibilityRole="image" accessibilityLabel={`Body map, load index by group: ${summary}`}>
      {/* Front */}
      <G>
        <Circle cx={60} cy={18} r={12} fill={FILL.neutral} />
        <Rect x={55} y={29} width={10} height={9} fill={FILL.neutral} />
        <Ellipse cx={34} cy={52} rx={10} ry={9} fill={shoulderFront} stroke={sel('shoulders')} strokeWidth={2} />
        <Ellipse cx={86} cy={52} rx={10} ry={9} fill={shoulderFront} stroke={sel('shoulders')} strokeWidth={2} />
        <Ellipse cx={49} cy={62} rx={11} ry={10} fill={f('chest')} stroke={sel('chest')} strokeWidth={2} />
        <Ellipse cx={71} cy={62} rx={11} ry={10} fill={f('chest')} stroke={sel('chest')} strokeWidth={2} />
        <Rect x={50} y={75} width={20} height={36} rx={6} fill={f('core')} />
        <Ellipse cx={27} cy={76} rx={6} ry={13} fill={f('biceps')} stroke={sel('arms')} strokeWidth={2} />
        <Ellipse cx={93} cy={76} rx={6} ry={13} fill={f('biceps')} stroke={sel('arms')} strokeWidth={2} />
        <Ellipse cx={22} cy={104} rx={5} ry={13} fill={f('forearms')} />
        <Ellipse cx={98} cy={104} rx={5} ry={13} fill={f('forearms')} />
        <Ellipse cx={50} cy={148} rx={10} ry={28} fill={f('quads')} stroke={sel('legs')} strokeWidth={2} />
        <Ellipse cx={70} cy={148} rx={10} ry={28} fill={f('quads')} stroke={sel('legs')} strokeWidth={2} />
        <Ellipse cx={50} cy={202} rx={6} ry={18} fill={f('calves')} />
        <Ellipse cx={70} cy={202} rx={6} ry={18} fill={f('calves')} />
      </G>
      {/* Back */}
      <G transform="translate(140 0)">
        <Circle cx={60} cy={18} r={12} fill={FILL.neutral} />
        <Rect x={55} y={29} width={10} height={9} fill={FILL.neutral} />
        <Ellipse cx={60} cy={45} rx={17} ry={8} fill={f('upper_back')} stroke={sel('back')} strokeWidth={2} />
        <Ellipse cx={34} cy={53} rx={10} ry={9} fill={f('rear_delts')} stroke={sel('shoulders')} strokeWidth={2} />
        <Ellipse cx={86} cy={53} rx={10} ry={9} fill={f('rear_delts')} stroke={sel('shoulders')} strokeWidth={2} />
        <Ellipse cx={48} cy={78} rx={11} ry={19} fill={f('lats')} stroke={sel('back')} strokeWidth={2} />
        <Ellipse cx={72} cy={78} rx={11} ry={19} fill={f('lats')} stroke={sel('back')} strokeWidth={2} />
        <Ellipse cx={27} cy={76} rx={6} ry={13} fill={f('triceps')} stroke={sel('arms')} strokeWidth={2} />
        <Ellipse cx={93} cy={76} rx={6} ry={13} fill={f('triceps')} stroke={sel('arms')} strokeWidth={2} />
        <Rect x={52} y={99} width={16} height={14} rx={5} fill={f('lower_back')} stroke={sel('back')} strokeWidth={2} />
        <Ellipse cx={50} cy={124} rx={10} ry={10} fill={f('glutes')} stroke={sel('legs')} strokeWidth={2} />
        <Ellipse cx={70} cy={124} rx={10} ry={10} fill={f('glutes')} stroke={sel('legs')} strokeWidth={2} />
        <Ellipse cx={50} cy={158} rx={9} ry={22} fill={f('hamstrings')} stroke={sel('legs')} strokeWidth={2} />
        <Ellipse cx={70} cy={158} rx={9} ry={22} fill={f('hamstrings')} stroke={sel('legs')} strokeWidth={2} />
        <Ellipse cx={50} cy={202} rx={7} ry={17} fill={f('calves')} />
        <Ellipse cx={70} cy={202} rx={7} ry={17} fill={f('calves')} />
      </G>
    </Svg>
  );
}
