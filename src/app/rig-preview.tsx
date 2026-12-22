// Development only: the 3D exercise demonstrations side by side, to check them, and the thumbnail
// renderer (`?shot`, see the engineering handbook). Release builds redirect home.
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Box } from '@/components/box';
import { LineChart } from '@/components/line-chart';
import { ExerciseScene } from '@/components/rig/exercise-scene';
import { GUIDE } from '@/data/exercise-guide';
import { RIG_MOVES } from '@/data/rig-moves';
import { colors } from '@/theme/tokens';

/** `?shot`: renders each exercise's still frame in turn and posts it to the local thumbnail receiver. */
function Shooter() {
  const q = new URLSearchParams(window.location.search);
  const ids = q.get('ids')?.split(',') ?? Object.keys(RIG_MOVES);
  const female = q.get('sex') === 'female';
  const [i, setI] = useState(0);
  const id = ids[i];
  useEffect(() => {
    if (!id) return;
    const t = setTimeout(async () => {
      const canvas = document.querySelector('#shot canvas') as HTMLCanvasElement | null;
      if (canvas) {
        await fetch('http://127.0.0.1:8099/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: female ? `${id}_f` : id, data: canvas.toDataURL('image/webp', 0.82) }),
        });
      }
      setI((n) => n + 1);
    }, 2200);
    return () => clearTimeout(t);
  }, [id, female]);
  return (
    <View style={{ backgroundColor: colors.board, flex: 1, padding: 12 }}>
      {id ? (
        <View nativeID="shot" style={{ width: 320 }}>
          <ExerciseScene
            key={id}
            move={RIG_MOVES[id]}
            sex={female ? 'female' : 'male'}
            height={240}
            muscles={GUIDE[id]}
            frozen
            capture
          />
        </View>
      ) : null}
      <Text style={{ color: colors.chalk }}>{id ? `${i + 1} / ${ids.length} ${id}` : `done: ${ids.length}`}</Text>
    </View>
  );
}

/** `?chart`: the exercise history graph with no days, one day and several (sample numbers). */
function Charts() {
  const many = [
    ['2026-10-02', 60],
    ['2026-10-09', 62.5],
    ['2026-10-23', 65],
    ['2026-11-06', 62.5],
    ['2026-11-20', 67.5],
    ['2026-12-18', 70],
  ] as const;
  const sets = [[], [many[0]], many];
  return (
    <ScrollView style={{ backgroundColor: colors.board }} contentContainerStyle={{ padding: 20, gap: 12, width: 390 }}>
      {sets.map((pts, i) => (
        <Box key={i}>
          <LineChart
            points={pts.map(([day, value]) => ({ day, value }))}
            format={(v) => `${Math.round(v * 10) / 10} kg`}
            title="Sample history"
            dots
            byDate
            grid
            empty="Log it once to start your history."
          />
        </Box>
      ))}
    </ScrollView>
  );
}

export default function RigPreview() {
  if (!__DEV__) return <Redirect href="/" />;
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('chart') != null) {
    return <Charts />;
  }
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('shot') != null) {
    return <Shooter />;
  }
  const only = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('m') : null;
  const frame = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('f') : null;
  const ids = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('ids')?.split(',') : null;
  const side = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('side') != null;
  return (
    <ScrollView style={{ backgroundColor: colors.board }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {Object.entries(RIG_MOVES)
        .filter(([id]) => (!only || id === only) && (!ids || ids.includes(id)))
        .map(([id, m]) => (
          <View key={id} style={{ width: only ? 760 : 300, padding: 6 }}>
            <ExerciseScene
              move={{
                ...(frame != null ? { ...m, frames: [m.frames[Number(frame)]], still: 0 } : m),
                camera: side ? { at: [3.4, m.camera.look[1] + 0.2, m.camera.look[2]], look: m.camera.look } : m.camera,
              }}
              height={only ? 560 : 300}
              muscles={GUIDE[id]}
            />
            <Text style={{ color: colors.chalk, fontSize: 12 }}>{id}</Text>
          </View>
        ))}
    </ScrollView>
  );
}
