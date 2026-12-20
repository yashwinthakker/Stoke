'use no memo';
/* eslint-disable react-hooks/refs -- the drag handlers read refs when a gesture happens, not while rendering. */
// The interactive 3D body: drag sideways to turn it, tap a muscle to zoom in on it.
// If 3D can't start on a device, the 2D map is shown instead.
import { Component, useMemo, useRef, type ReactNode } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';

import { MuscleMap, type Group } from '@/components/muscle-map';
import { Canvas } from './canvas';
import { muscleLabel } from '@/lib/muscles';
import { colors, words } from '@/theme/tokens';

import { LOAD_COLORS, loadState, type BodySex } from './model';
import { BodyScene, type BodyView, type SceneControl } from './scene';

export type { BodyView };

class Fallback extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function Body3D({
  load,
  selected,
  focusGroup = null,
  onSelect,
  height = 360,
  fallbackGroup = 'back',
  view = 'load',
  sex = 'male',
}: {
  load: Record<string, number>;
  selected: string | null;
  focusGroup?: string | null;
  onSelect: (id: string) => void;
  height?: number;
  fallbackGroup?: Group;
  view?: BodyView;
  /** Which body to show; anyone who chose not to say gets the male one. */
  sex?: BodySex;
}) {
  const control = useRef<SceneControl>({ dragRot: 0, dragging: false });
  const start = useRef(0);

  const pan = useMemo(
    () =>
      PanResponder.create({
        // Only a sideways drag turns the body; taps go through to the muscles.
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderGrant: () => {
          start.current = control.current.dragRot;
          control.current.dragging = true;
        },
        onPanResponderMove: (_, g) => {
          control.current.dragRot = start.current + g.dx * 0.012;
        },
        onPanResponderRelease: () => {
          control.current.dragging = false;
        },
        onPanResponderTerminate: () => {
          control.current.dragging = false;
        },
      }),
    [],
  );

  return (
    <Fallback fallback={<MuscleMap load={load} selected={fallbackGroup} />}>
      <View
        style={[styles.wrap, { height }]}
        {...pan.panHandlers}
        accessibilityLabel="3D body. Drag sideways to turn it; tap a muscle to see its load.">
        <Canvas camera={{ position: [0, 0.98, 2.75], fov: 35 }} style={StyleSheet.absoluteFill}>
          <BodyScene
            load={load}
            selected={selected}
            focusGroup={focusGroup}
            onSelect={onSelect}
            control={control}
            view={view}
            sex={sex}
          />
        </Canvas>
        {selected ? (
          // Names what was tapped, and how it's doing.
          <View style={styles.tag} pointerEvents="none" accessibilityLiveRegion="polite">
            <View style={[styles.dot, { backgroundColor: LOAD_COLORS[loadState(load[selected])] }]} />
            <Text style={[words(600), { fontSize: 14, color: colors.text }]}>
              {muscleLabel(selected)}, {view === 'anatomy' ? 'selected' : loadState(load[selected])}
            </Text>
          </View>
        ) : null}
      </View>
    </Fallback>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', overflow: 'hidden' },
  tag: {
    position: 'absolute',
    left: 16,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 999,
    backgroundColor: 'rgba(31, 28, 26, 0.85)',
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
