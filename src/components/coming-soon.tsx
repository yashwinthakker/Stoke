import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Card, Overline } from '@/components/ui';
import { colors, space, words } from '@/theme/tokens';

/**
 * Stand-in for a screen that a later build phase fills in.
 * `close` shows an X (for full-screen modals), `back` a back arrow.
 */
export function ComingSoon({
  title,
  phase,
  description,
  dismiss,
  children,
}: {
  title: string;
  phase: string;
  description: string;
  dismiss?: 'close' | 'back';
  children?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.ink }}
      contentContainerStyle={[styles.page, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.header}>
        {dismiss ? (
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel={dismiss === 'close' ? 'Close' : 'Back'}>
            <Icon name={dismiss} size={18} color={colors.text} strokeWidth={2.2} />
          </Pressable>
        ) : null}
        <Text style={[words(600), styles.title]} accessibilityRole="header">
          {title}
        </Text>
      </View>
      <Card style={{ gap: 8 }}>
        <Overline color={colors.fuel}>{phase}</Overline>
        <Text style={[words(400), styles.body]}>{description}</Text>
      </Card>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.xl, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 24, letterSpacing: -0.3, color: colors.text },
  body: { fontSize: 15, lineHeight: 22, color: colors.soft },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
