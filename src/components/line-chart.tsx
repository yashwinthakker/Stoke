// A chalk line over days: muscle load on Train, an exercise's history on its page. Touch or drag
// to read a day (see scrub.tsx). Optional dashed guide lines, e.g. "working" 35 and "loaded" 65.
// For a history it can also space days by date, mark every day with a dot, draw a light value grid,
// and still show that grid (with a note) before there is anything to plot.
import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { dayShort } from '@/components/metrics';
import { Scrub } from '@/components/scrub';
import { colors, numbers, words } from '@/theme/tokens';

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
  dots = false,
  byDate = false,
  grid = false,
  empty,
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
  /** A dot on every day, however many (a scatter with its trend line). */
  dots?: boolean;
  /** Space days by their dates rather than evenly. */
  byDate?: boolean;
  /** Light lines at the top, middle and bottom, with the top and bottom values. */
  grid?: boolean;
  /** Shown over the grid when there are no days yet. */
  empty?: string;
}) {
  if (!points.length && empty != null) return <EmptyChart height={height} note={empty} />;
  const values = points.map((p) => p.value);
  const real = values.filter((v): v is number => v != null);
  let lo = min ?? (real.length ? Math.min(...real) * 0.9 : 0);
  let hi = max ?? (real.length ? Math.max(...real) * 1.08 : 1);
  if (grid && min == null && max == null && real.length) {
    // Round the grid's ends to tidy numbers (60 and 75, not 54 and 75.6).
    const step = Math.pow(10, Math.floor(Math.log10(Math.max(1e-6, hi - lo)))) / 2;
    lo = Math.max(0, Math.floor(lo / step) * step);
    hi = Math.ceil(hi / step) * step;
    // An even number of steps, so the middle line lands on a round number too.
    if (Math.round((hi - lo) / step) % 2) hi += step;
  }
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
          const t = points.map((p) => Date.parse(p.day));
          const x = (i: number) =>
            points.length === 1
              ? width / 2
              : byDate && t[t.length - 1] > t[0]
                ? pad + ((t[i] - t[0]) * (width - pad * 2)) / (t[t.length - 1] - t[0])
                : pad + (i * (width - pad * 2)) / (points.length - 1);
          const y = (v: number) => height - pad - ((v - lo) / span) * (height - pad * 2);
          const line = points
            .map((p, i) => (p.value != null ? `${x(i).toFixed(1)},${y(p.value).toFixed(1)}` : null))
            .filter(Boolean)
            .join(' ');
          const sparse = dots || real.length <= 12;
          return (
            <Svg width={width} height={height}>
              {grid
                ? [pad, height / 2, height - pad].map((gy) => (
                    <Line key={gy} x1={0} x2={width} y1={gy} y2={gy} stroke={colors.boxLine} strokeWidth={1} />
                  ))
                : null}
              {grid && real.length ? (
                <>
                  <SvgText x={0} y={pad + 12} fontSize={11} fontFamily={numbers.fontFamily} fill={colors.chalkDim}>
                    {format(hi)}
                  </SvgText>
                  <SvgText
                    x={0}
                    y={height / 2 - 4}
                    fontSize={11}
                    fontFamily={numbers.fontFamily}
                    fill={colors.chalkDim}>
                    {format((lo + hi) / 2)}
                  </SvgText>
                  <SvgText
                    x={0}
                    y={height - pad - 4}
                    fontSize={11}
                    fontFamily={numbers.fontFamily}
                    fill={colors.chalkDim}>
                    {format(lo)}
                  </SvgText>
                </>
              ) : null}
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
                    fill={colors.chalkDim}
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
                    p.value != null ? <Circle key={i} cx={x(i)} cy={y(p.value)} r={dots ? 4 : 3} fill={color} /> : null,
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
      {points.length === 1 ? (
        <Text style={[words(400), { fontSize: 12, color: colors.muted, textAlign: 'center' }]}>
          {dayShort(points[0].day)}
        </Text>
      ) : points.length ? (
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

/** The chart's grid with nothing on it yet, and a note in the middle. */
function EmptyChart({ height, note }: { height: number; note: string }) {
  const [width, setWidth] = useState(0);
  const pad = 8;
  return (
    <View
      style={{ height }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={note}>
      {width ? (
        <Svg width={width} height={height}>
          {[pad, height / 2, height - pad].map((gy) => (
            <Line key={gy} x1={0} x2={width} y1={gy} y2={gy} stroke={colors.boxLine} strokeWidth={1} />
          ))}
        </Svg>
      ) : null}
      <View
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Text
          style={[
            words(400),
            { fontSize: 14, color: colors.chalkDim, backgroundColor: colors.box, paddingHorizontal: 10 },
          ]}>
          {note}
        </Text>
      </View>
    </View>
  );
}
