// Every exercise for one muscle group, each with its stick figure. Tap one for its page.
import { router, useLocalSearchParams } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { StickFigure } from '@/components/stick-figure';
import { moveFor } from '@/data/exercise-moves';
import { tintFor } from '@/lib/exercise-tint';
import { GROUPS, muscleDef, plainMuscles, type GroupKey } from '@/lib/muscles';
import { useTraining } from '@/lib/use-training';
import { colors, screenTitle, words } from '@/theme/tokens';

export default function MuscleWorkouts() {
  const insets = useSafeAreaInsets();
  const { group } = useLocalSearchParams<{ group: GroupKey }>();
  const { exercises, load } = useTraining();
  const name = GROUPS.find((g) => g.key === group)?.label ?? 'Muscle';
  // Exercises whose main muscles are in this group; the most focused first.
  const list = exercises
    .filter((e) => e.primary_muscles.some((m) => muscleDef(m)?.group === group))
    .sort(
      (a, b) =>
        b.primary_muscles.filter((m) => muscleDef(m)?.group === group).length / b.primary_muscles.length -
          a.primary_muscles.filter((m) => muscleDef(m)?.group === group).length / a.primary_muscles.length ||
        a.name.localeCompare(b.name),
    );
  const back = () => (router.canGoBack() ? router.back() : router.replace('/train'));

  return (
    <View style={[styles.page, { paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <Pressable style={styles.round} onPress={back} accessibilityRole="button" accessibilityLabel="Back">
          <Icon name="back" size={18} color={colors.text} strokeWidth={2.2} />
        </Pressable>
      </View>
      <FlatList
        data={list}
        keyExtractor={(e) => e.id}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 40 }}
        ListHeaderComponent={
          <Text style={[screenTitle, { marginBottom: 12 }]} accessibilityRole="header">
            {name} workouts
          </Text>
        }
        renderItem={({ item: e }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: e.id } })}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={e.name}>
            <StickFigure move={moveFor(e)} thumb tint={tintFor(e, load)} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[words(500), { fontSize: 16, color: colors.text }]}>{e.name}</Text>
              <Text style={[words(400), { fontSize: 13, color: colors.muted }]} numberOfLines={1}>
                {plainMuscles(e.primary_muscles, 3)}
              </Text>
            </View>
            <Icon name="chevron" size={15} color={colors.muted} strokeWidth={2.4} />
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.board },
  header: { paddingHorizontal: 20, paddingBottom: 4 },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.rule,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.rule,
  },
});
