// The coach's question (or what it noticed), on its own screen so Today stays about food.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CoachQuestion } from '@/components/coach-question';
import { Icon } from '@/components/icon';
import { ScreenFade } from '@/components/metrics';
import { colors, space, words } from '@/theme/tokens';

export default function QuestionScreen() {
  const insets = useSafeAreaInsets();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <View style={{ flex: 1 }}>
      <ScreenFade />
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <Text style={[words(600), styles.kicker]}>Coach</Text>
        <Pressable onPress={close} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
          <Icon name="close" size={20} color={colors.text} strokeWidth={2.2} />
        </Pressable>
      </View>
      <View style={styles.body}>
        <CoachQuestion started onDone={close} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.xl,
    paddingBottom: 8,
  },
  kicker: { fontSize: 15, color: colors.muted },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { paddingHorizontal: space.xl, paddingTop: 16 },
});
