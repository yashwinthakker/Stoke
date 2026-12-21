// Push notifications through Expo's push service (it holds the Apple push key from EAS).
// Tokens live in push_tokens, one row per phone; a phone that has uninstalled is removed.
import { admin } from './whoop.ts';

type Db = ReturnType<typeof admin>;
const EXPO_PUSH = 'https://exp.host/--/api/v2/push/send';

export async function sendPush(
  db: Db,
  userId: string,
  msg: { title: string; body: string; data?: Record<string, unknown> },
): Promise<number> {
  const { data: rows } = await db.from('push_tokens').select('token').eq('user_id', userId);
  const tokens = (rows ?? []).map((r) => r.token as string);
  if (!tokens.length) return 0;
  const res = await fetch(EXPO_PUSH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(tokens.map((to) => ({ to, sound: 'default', ...msg }))),
  });
  const out = (await res.json().catch(() => null)) as { data?: { status: string; details?: { error?: string } }[] } | null;
  const tickets = out?.data ?? [];
  const gone = tokens.filter((_, i) => tickets[i]?.details?.error === 'DeviceNotRegistered');
  if (gone.length) await db.from('push_tokens').delete().in('token', gone);
  return tickets.filter((t) => t.status === 'ok').length;
}
