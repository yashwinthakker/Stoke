// A chalk line over days: muscle load on Train, an exercise's history on its page. Touch or drag
// to read a day (see scrub.tsx). Optional dashed guide lines, e.g. "working" 35 and "loaded" 65.
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { dayShort } from '@/components/metrics';
import { Scrub } from '@/components/scrub';
import { colors, words } from '@/theme/tokens';

export type LinePoint = { day: string; value: number | null; note?: string };

export function LineChart({
  points,
  color = colors.yellow,
  height = 140,
  format,
  title,
  guides = [],
  min,
  max,
}: {
  points: LinePoint[];
  color?: string;
  height?: number;
  format: (v: number) => string;
  title: string;
  /** Dashed lines across the chart, each labelled at its right end. */
  guides?: { value: number; color: string; label?: string }[];
  min?: number;
  max?: number;
}) {
  const values = points.map((p) => p.value);
  const real = values.filter((v): v is number => v != null);
  const lo = min ?? (real.length ? Math.min(...real) * 0.9 : 0);
  const hi = max ?? (real.length ? Math.max(...real) * 1.08 : 1);
  const span = Math.max(1e-6, hi - lo);
  const pad = 8;
  return (
    <View style={{ gap: 4 }}>
      <Scrub
        values={values}
        kind="points"
        label={title}
        describe={(i) =>
          `${dayShort(points[i].day)}: ${points[i].value != null ? format(points[i].value!) : '–'}${
            points[i].note ? `, ${points[i].note}` : ''
          }`
        }>
        {(pick, width) => {
          // One day alone sits in the middle.
          const x = (i: number) =>
            points.length === 1 ? width / 2 : pad + (i * (width - pad * 2)) / (points.length - 1);
          const y = (v: number) => height - pad - ((v - lo) / span) * (height - pad * 2);
          const line = points
            .map((p, i) => (p.value != null ? `${x(i).toFixed(1)},${y(p.value).toFixed(1)}` : null))
            .filter(Boolean)
            .join(' ');
          const sparse = real.length <= 12;
          return (
            <Svg width={width} height={height}>
              {guides.map((g) => (
                <Line
                  key={g.value}
                  x1={pad}
                  x2={width - pad}
                  y1={y(g.value)}
                  y2={y(g.value)}
                  stroke={g.color}
                  strokeDasharray="4 4"
                  strokeWidth={1}
                />
              ))}
              {guides.map((g) =>
                g.label ? (
                  <SvgText
                    key={`l${g.value}`}
                    x={width - pad}
                    y={y(g.value) - 4}
                    fontSize={11}
                    fill={colors.chalkFaint}
                    textAnchor="end">
                    {g.label}
                  </SvgText>
                ) : null,
              )}
              {real.length > 1 ? (
                <Polyline
                  points={line}
                  fill="none"
                  stroke={color}
                  strokeWidth={2.2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  opacity={pick == null ? 1 : 0.6}
                />
              ) : null}
              {sparse
                ? points.map((p, i) =>
                    p.value != null ? <Circle key={i} cx={x(i)} cy={y(p.value)} r={3} fill={color} /> : null,
                  )
                : null}
              {pick != null && points[pick]?.value != null ? (
                <>
                  <Line x1={x(pick)} x2={x(pick)} y1={pad} y2={height - pad} stroke={colors.chalkDim} strokeWidth={1} />
                  <Circle
                    cx={x(pick)}
                    cy={y(points[pick].value!)}
                    r={5}
                    fill={color}
                    stroke={colors.board}
                    strokeWidth={2}
                  />
                </>
              ) : null}
            </Svg>
          );
        }}
      </Scrub>
      {points.length ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={[words(400), { fontSize: 12, color: colors.muted }]}>{dayShort(points[0].day)}</Text>
          <Text style={[words(400), { fontSize: 12, color: colors.muted }]}>
            {dayShort(points[points.length - 1].day)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
