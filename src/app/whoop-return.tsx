// WHOOP sign-in sends people back here. On the phone the sign-in window closes
// itself before this shows; on the web preview this page hands the result back.
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { colors } from '@/theme/tokens';

WebBrowser.maybeCompleteAuthSession();

export default function WhoopReturn() {
  const { whoop } = useLocalSearchParams<{ whoop?: string }>();
  useEffect(() => {
    const t = setTimeout(() => router.replace('/profile'), 300);
    return () => clearTimeout(t);
  }, [whoop]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={colors.fuel} />
    </View>
  );
}
