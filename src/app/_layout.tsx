import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { SessionProvider, useSession } from '@/lib/session';
import { ProfileProvider } from '@/lib/profile';
import { WhoopProvider } from '@/lib/whoop';

import {
  BarlowSemiCondensed_600SemiBold,
  colors,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@/theme/tokens';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    BarlowSemiCondensed_600SemiBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  if (!loaded && !error) return null;

  return (
    <SessionProvider>
      <ProfileProvider>
        <WhoopProvider>
          <App />
        </WhoopProvider>
      </ProfileProvider>
    </SessionProvider>
  );
}

function App() {
  const { ready } = useSession();

  // Keep the splash screen up until the account is ready.
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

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
        <Stack.Screen name="plan" />
        <Stack.Screen name="review" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="history" />
        <Stack.Screen name="share" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="targets" />
      </Stack>
    </>
  );
}
