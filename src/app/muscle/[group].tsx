// Every exercise for one muscle group, each with its 3D picture. Tap one for its page.
import { router, useLocalSearchParams } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { ExerciseThumb } from '@/components/exercise-thumb';
import { exercisesFor } from '@/lib/catalogue';
import { GROUPS, MUSCLES, plainMuscles, type GroupKey } from '@/lib/muscles';
import { useProfile } from '@/lib/profile';
import { useTraining } from '@/lib/use-training';
import { colors, screenTitle, words } from '@/theme/tokens';

// Muscles named in one fixed order (the body chart's), so every row reads the same way.
const ORDER = new Map(MUSCLES.map((m, i) => [m.id, i]));
const inOrder = (ids: string[]) => [...ids].sort((a, b) => (ORDER.get(a) ?? 99) - (ORDER.get(b) ?? 99));

export default function MuscleWorkouts() {
  const insets = useSafeAreaInsets();
  const { group } = useLocalSearchParams<{ group: GroupKey }>();
  const { exercises } = useTraining();
  const { profile } = useProfile();
  const name = GROUPS.find((g) => g.key === group)?.label ?? 'Muscle';
  // Stoke's catalogue plus the person's own exercises; the most focused on this group first.
  const list = exercisesFor(
    group,
    exercises.map((e) => ({ id: e.id, name: e.name, primary: e.primary_muscles })),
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
            {name}
          </Text>
        }
        renderItem={({ item: e }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: e.id } })}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={e.name}>
            <ExerciseThumb id={e.id} female={profile?.sex === 'female'} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[words(500), { fontSize: 16, color: colors.text }]}>{e.name}</Text>
              <Text style={[words(400), { fontSize: 13, color: colors.muted }]} numberOfLines={1}>
                {plainMuscles(inOrder(e.primary), 3)}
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
