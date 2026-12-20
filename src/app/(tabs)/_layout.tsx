import { Link, usePathname } from 'expo-router';
import type { ComponentProps } from 'react';
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { colors, words } from '@/theme/tokens';

type TabButtonProps = TabTriggerSlotProps & { icon: IconName; label: string };

type PressableRef = ComponentProps<typeof Pressable>['ref'];

function TabButton({ icon, label, isFocused, ref, ...props }: TabButtonProps) {
  const color = isFocused ? colors.text : colors.muted;
  return (
    <Pressable
      {...props}
      // The router types this ref as a plain View; Pressable's ref type is narrower in RN 0.88.
      ref={ref as unknown as PressableRef}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      accessibilityLabel={label}
      style={styles.tab}>
      <Icon name={icon} color={color} strokeWidth={icon === 'train' ? 2.2 : 2} />
      <Text style={[words(500), styles.tabLabel, { color }]}>{label}</Text>
    </Pressable>
  );
}

/**
 * Custom bottom bar: Today, Train, [+], Progress, Coach.
 * The + is not a tab: it opens the Log screen over everything.
 * The hidden TabList declares the tabs; the visible bar's triggers switch them by name.
 */
export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const path = usePathname();
  return (
    <Tabs style={{ flex: 1 }}>
      {/* flex: 1 keeps each screen to the space above the tab bar, so long screens scroll inside it. */}
      <TabSlot style={{ flex: 1 }} />
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <TabTrigger name="today" asChild>
          <TabButton icon="today" label="Today" />
        </TabTrigger>
        <TabTrigger name="train" asChild>
          <TabButton icon="train" label="Train" />
        </TabTrigger>
        {/* Coach logs from the chat itself, so the + steps aside there. */}
        {path === '/coach' ? (
          <View style={styles.plusSpace} />
        ) : (
          <Link href="/log" asChild>
            <Pressable accessibilityRole="button" accessibilityLabel="Log food or a workout" style={styles.plus}>
              <Icon name="plus" color={colors.ink} size={26} strokeWidth={2.6} />
            </Pressable>
          </Link>
        )}
        <TabTrigger name="progress" asChild>
          <TabButton icon="progress" label="Progress" />
        </TabTrigger>
        <TabTrigger name="coach" asChild>
          <TabButton icon="coach" label="Coach" />
        </TabTrigger>
      </View>
      <TabList style={{ display: 'none' }}>
        <TabTrigger name="today" href="/" />
        <TabTrigger name="train" href="/train" />
        <TabTrigger name="progress" href="/progress" />
        <TabTrigger name="coach" href="/coach" />
      </TabList>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-start',
    paddingTop: 10,
    backgroundColor: '#191614',
    borderTopWidth: 1,
    borderTopColor: '#2E2925',
  },
  tab: { width: 60, minHeight: 44, alignItems: 'center', gap: 3 },
  tabLabel: { fontSize: 10 },
  plusSpace: { width: 58 },
  plus: {
    // 58 px green button plus a 6 px ring in the screen colour, so it "cuts" the bar.
    width: 70,
    height: 70,
    marginTop: -30,
    borderRadius: 35,
    backgroundColor: colors.fuel,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 6,
    borderColor: '#191614',
  },
});
