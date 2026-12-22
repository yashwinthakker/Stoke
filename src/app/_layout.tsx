import {
  BigShouldersDisplay_800ExtraBold,
  BigShouldersDisplay_900Black,
} from '@expo-google-fonts/big-shoulders-display';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';

import { Setup } from '@/app/setup';
import { Welcome } from '@/components/welcome';
import { HealthProvider, useHealth } from '@/lib/health';
import { handleNotifications, registerPush } from '@/lib/push';
import { ProfileProvider, useProfile } from '@/lib/profile';
import { SessionProvider, useSession } from '@/lib/session';
import { useWhoop, WhoopProvider } from '@/lib/whoop';
import { makeSiriKey } from '@/lib/log-anything';
import { hasSiriKey, setSiriKey, siriAvailable } from '../../modules/stoke-siri';

import {
  colors,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  HERO_FONT,
  NUMBERS_FONT,
} from '@/theme/tokens';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    [NUMBERS_FONT]: BigShouldersDisplay_800ExtraBold,
    [HERO_FONT]: BigShouldersDisplay_900Black,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  if (!loaded && !error) return null;

  return (
    <SessionProvider>
      <Gate />
    </SessionProvider>
  );
}

/** Not signed in → welcome. Signed in → this person's data, keyed so a new account starts clean. */
function Gate() {
  const { ready, session, needsSignIn } = useSession();

  // Keep the splash screen (the logo) up until we know whether someone is signed in.
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  // Development only (web preview): the 3D exercise preview, without signing in. Removed before release.
  if (__DEV__ && typeof window !== 'undefined' && window.location?.pathname === '/rig-preview') {
    // Development only, loaded on demand: it pulls in the whole 3D stack, which must never load at launch.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const RigPreview = require('@/app/rig-preview').default;
    return <RigPreview />;
  }
  if (needsSignIn || !session) {
    return (
      <>
        <StatusBar style="light" />
        <Welcome />
      </>
    );
  }
  return (
    <ProfileProvider key={session.user.id}>
      <WhoopProvider>
        <HealthProvider>
          <App />
        </HealthProvider>
      </WhoopProvider>
    </ProfileProvider>
  );
}

/** Once someone is set up on an iPhone build, give this phone a key so Siri can log for them. */
function useSiriKey(ready: boolean) {
  useEffect(() => {
    if (!ready || !siriAvailable() || hasSiriKey()) return;
    makeSiriKey()
      .then(setSiriKey)
      .catch(() => {}); // tried again next launch
  }, [ready]);
}

/** Once set up: keep this phone's push token fresh (never asks; Coach asks after the first brief). */
function usePush(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    registerPush(false).catch(() => {});
    return handleNotifications();
  }, [ready]);
}

/** First time → setup (Apple Health, goal, about you...). After that → the app. */
function App() {
  const { profile, loading } = useProfile();
  const whoop = useWhoop();
  const health = useHealth();

  useSiriKey(!!profile?.onboarded_at);
  usePush(!!profile?.onboarded_at);
  if (loading) return <View style={{ flex: 1, backgroundColor: colors.ink }} />;
  if (!profile?.onboarded_at) {
    return (
      <>
        <StatusBar style="light" />
        <Setup firstRun />
      </>
    );
  }
  // Nothing works without a data source, so a signed-in person without one connects first.
  // (The web preview and Expo Go can't connect Apple Health, so they skip this while developing.)
  // Only a definite "never connected" locks the app: a failed check never does, and someone who
  // connected WHOOP before (and was disconnected) gets a reconnect card on Today instead.
  // Connected means the source they chose: WHOOP (a connection on record, even if it needs
  // reconnecting) or Apple Health.
  const connected = profile.health_source === 'whoop' ? !!whoop.status : !!profile.health_connected_at;
  const known = profile.health_source === 'whoop' ? whoop.checked : true;
  if (!connected && known && !(__DEV__ && !health.available)) {
    return (
      <>
        <StatusBar style="light" />
        <Setup onlyConnect />
      </>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ink } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="log" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="profile" />
        <Stack.Screen name="whoop-return" />
        <Stack.Screen name="meal/[id]" />
        <Stack.Screen name="setup" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="workout/[id]" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="exercise/[id]" />
        <Stack.Screen name="muscle/[group]" />
        <Stack.Screen name="review" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="history" />
        <Stack.Screen name="share" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="targets" />
        <Stack.Screen name="exercises" />
        <Stack.Screen name="metric/[key]" />
        <Stack.Screen name="question" options={{ presentation: 'modal' }} />
      </Stack>
    </>
  );
}
