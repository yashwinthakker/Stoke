// An exercise's picture in lists: its 3D demonstration at the hardest point of the rep, worked muscles
// tinted, pre-rendered (assets/exercises). Exercises without one (the person's own) get a plain tile.
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { THUMBS } from '@/data/exercise-thumbs';
import { colors } from '@/theme/tokens';

export function ExerciseThumb({ id, size = 64, female = false }: { id: string; size?: number; female?: boolean }) {
  const source = (female && THUMBS[`${id}_f`]) || THUMBS[id];
  return (
    <View style={[styles.tile, { width: size * (4 / 3), height: size }]}>
      {source ? <Image source={source} style={styles.image} contentFit="contain" accessibilityIgnoresInvertColors /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: 10, backgroundColor: colors.box, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
});
