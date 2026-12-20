// First screen for anyone not signed in. Step one is choosing where your body data lives
// (Apple Health or WHOOP); nothing in Stoke works without one. Then Sign in with Apple
// (Apple's own button, as its guidelines ask), and setup connects the chosen source.
import * as AppleAuthentication from 'expo-apple-authentication';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FuelGauge } from '@/components/fuel-gauge';
import { Icon } from '@/components/icon';
import { LogoMark } from '@/components/logo';
import { GUEST_ALLOWED, useSession, type DataSource } from '@/lib/session';
import { colors, radius, words } from '@/theme/tokens';

const SOURCES: { key: DataSource; name: string; detail: string }[] = [
  { key: 'apple', name: 'Apple Health', detail: 'Apple Watch, Garmin, Oura and more' },
  { key: 'whoop', name: 'WHOOP', detail: 'Recovery, strain and sleep from your band' },
];

/** Plain marks of our own (a heart, a pulse line), not either company's logo. */
function SourceMark({ source }: { source: DataSource }) {
  return source === 'apple' ? (
    <View style={[styles.mark, { backgroundColor: colors.emberTint }]}>
      <Icon name="heart" size={24} color={colors.emberText} strokeWidth={2.4} />
    </View>
  ) : (
    <View style={[styles.mark, { backgroundColor: '#0A0A0A' }]}>
      <Icon name="pulse" size={24} color={colors.text} strokeWidth={2.2} />
    </View>
  );
}

export function SourceCard({
  source,
  onPress,
  selected,
}: {
  source: DataSource;
  onPress: () => void;
  selected?: boolean;
}) {
  const s = SOURCES.find((x) => x.key === source)!;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, selected && styles.cardOn, pressed && { opacity: 0.8 }]}
      accessibilityRole="button"
      accessibilityLabel={`${s.name}. ${s.detail}`}>
      <SourceMark source={source} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[words(600), { fontSize: 17, color: colors.text }]}>{s.name}</Text>
        <Text style={[words(400), { fontSize: 14, color: colors.muted }]}>{s.detail}</Text>
      </View>
      <Icon name="chevron" size={16} color={colors.muted} strokeWidth={2.4} />
    </Pressable>
  );
}

/** The example gauge fills to about two thirds once, unless the phone asks for less motion. */
function useFill(to: number) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    let frame = 0;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (cancelled) return;
      if (still) return setNow(to);
      const start = Date.now();
      const step = () => {
        const t = Math.min(1, (Date.now() - start) / 1100);
        setNow(to * (1 - Math.pow(1 - t, 3)));
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [to]);
  return now;
}

export function Welcome() {
  const insets = useSafeAreaInsets();
  const { signInWithApple, continueAsGuest, error, chosenSource, chooseSource } = useSession();
  const [appleReady, setAppleReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const eaten = useFill(1380);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    AppleAuthentication.isAvailableAsync()
      .then(setAppleReady)
      .catch(() => setAppleReady(false));
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    await fn();
    setBusy(false);
  };
  const chosen = SOURCES.find((s) => s.key === chosenSource);

  return (
    <View style={[styles.page, { paddingTop: insets.top + 32, paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
      <View style={styles.brand} accessible accessibilityRole="header" accessibilityLabel="Stoke">
        <LogoMark size={40} />
        <Text style={[words(700), styles.wordmark]}>Stoke</Text>
      </View>

      <View style={{ gap: 12, marginTop: 28 }}>
        <Text style={[words(700), styles.headline]}>Food that keeps up with your training.</Text>
        {chosen ? <Text style={[words(400), styles.lead]}>{`Sign in, then connect ${chosen.name}.`}</Text> : null}
      </View>

      {/* The hero: today's fuel, filling once from E towards F. */}
      <View style={styles.hero} accessible accessibilityLabel="Example: 2,180 calories today, 160 added for training">
        <FuelGauge left={2180 - eaten} target={2180} size={230} value="2,180" caption="+160 for training" />
      </View>

      {!chosen ? (
        <View style={{ gap: 12 }}>
          {SOURCES.map((s) => (
            <SourceCard key={s.key} source={s.key} onPress={() => chooseSource(s.key)} />
          ))}
          <Text style={[words(400), styles.small]}>Stoke only reads your data and never sells it.</Text>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <SourceCard source={chosen.key} onPress={() => chooseSource(null)} selected />
          {busy ? <ActivityIndicator color={colors.ember} /> : null}
          {appleReady ? (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
              cornerRadius={radius.button}
              style={styles.apple}
              onPress={() => run(signInWithApple)}
            />
          ) : null}
          {GUEST_ALLOWED ? (
            <Pressable
              onPress={() => run(continueAsGuest)}
              style={appleReady ? styles.guestLink : styles.guestButton}
              accessibilityRole="button">
              <Text
                style={[words(600), { fontSize: appleReady ? 14 : 17, color: appleReady ? colors.muted : colors.ink }]}>
                {appleReady ? 'Continue as guest (testing only)' : 'Continue as guest'}
              </Text>
            </Pressable>
          ) : null}
          {!appleReady && !GUEST_ALLOWED ? (
            <Text style={[words(400), styles.small]}>Sign in with Apple isn&apos;t available on this device.</Text>
          ) : null}
          {error ? <Text style={[words(500), styles.error]}>{error}</Text> : null}
          <Pressable onPress={() => chooseSource(null)} style={styles.back} accessibilityRole="button">
            <Text style={[words(600), { fontSize: 15, color: colors.muted }]}>
              {`Use ${chosen.key === 'apple' ? 'WHOOP' : 'Apple Health'} instead`}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ink, paddingHorizontal: 20 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 200 },
  wordmark: { fontSize: 24, letterSpacing: -0.6, color: colors.text },
  headline: { fontSize: 38, lineHeight: 42, letterSpacing: -1, color: colors.text },
  lead: { fontSize: 17, lineHeight: 24, color: colors.soft },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 18,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.raised,
  },
  cardOn: { borderColor: colors.ember },
  mark: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  apple: { height: 54, width: '100%' },
  guestButton: {
    height: 54,
    borderRadius: radius.button,
    backgroundColor: colors.ember,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guestLink: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  back: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
  small: { fontSize: 13, lineHeight: 18, color: colors.muted, textAlign: 'center', paddingHorizontal: 12 },
  error: { fontSize: 13, color: colors.low, textAlign: 'center' },
});
