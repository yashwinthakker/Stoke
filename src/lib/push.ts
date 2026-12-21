// The once-a-day morning notification: permission, this phone's push token, and opening the
// chat when it's tapped. Stoke asks for permission only after someone has seen their first brief.
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

let lastToken: string | null = null;

/** Saves this phone's push token for the signed-in person; asks for permission only when `ask`. */
export async function registerPush(ask: boolean): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && ask) status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return false;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return false;
    lastToken = token;
    await supabase
      .from('push_tokens')
      .upsert({ token, user_id: auth.user.id, platform: Platform.OS, updated_at: new Date().toISOString() });
    return true;
  } catch {
    return false;
  }
}

/** On sign-out: this phone stops getting the signed-out person's notifications. */
export async function forgetPush(): Promise<void> {
  if (lastToken) await supabase.from('push_tokens').delete().eq('token', lastToken);
  lastToken = null;
}

/** Whether the system permission is granted (so the soft ask isn't shown again). */
export async function pushAllowed(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const { status } = await Notifications.getPermissionsAsync().catch(() => ({ status: 'denied' as const }));
  return status === 'granted';
}

/** Show notifications while the app is open, and open the link a tapped one carries. */
export function handleNotifications(): () => void {
  if (Platform.OS === 'web') return () => {};
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  const open = (r: Notifications.NotificationResponse | null) => {
    const url = r?.notification.request.content.data?.url;
    if (typeof url === 'string' && url.startsWith('/')) router.push(url as never);
  };
  // A tap that opened the app from closed, then any tap while it's running.
  const first = Notifications.getLastNotificationResponse();
  if (first) setTimeout(() => open(first), 600);
  const sub = Notifications.addNotificationResponseReceivedListener(open);
  return () => sub.remove();
}
