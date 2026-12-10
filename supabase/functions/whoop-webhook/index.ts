// WHOOP calls this the moment a new recovery, sleep or workout is ready (webhooks, v2).
// We check WHOOP's signature, answer straight away, and re-sync that person in the background.
import { admin, env, syncUserOrRecord } from '../_shared/whoop.ts';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

type Event = { user_id: number; id: string; type: string; trace_id?: string };

async function validSignature(raw: string, timestamp: string, signature: string): Promise<boolean> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env('WHOOP_CLIENT_SECRET')),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(timestamp + raw)));
  const expected = btoa(String.fromCharCode(...mac));
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const raw = await req.text();
  const timestamp = req.headers.get('X-WHOOP-Signature-Timestamp') ?? '';
  const signature = req.headers.get('X-WHOOP-Signature') ?? '';
  if (!timestamp || !signature || !(await validSignature(raw, timestamp, signature))) {
    return new Response('Bad signature', { status: 401 });
  }
  // Refuse replays of old messages (timestamp is in milliseconds).
  if (Math.abs(Date.now() - Number(timestamp)) > 15 * 60 * 1000) {
    return new Response('Stale', { status: 401 });
  }

  let event: Event;
  try {
    event = JSON.parse(raw) as Event;
  } catch {
    return new Response('Bad body', { status: 400 });
  }

  const work = (async () => {
    const db = admin();
    const { data: userId } = await db.rpc('whoop_user_for', { p_whoop_user_id: String(event.user_id) });
    if (!userId) return;
    if (event.type === 'workout.deleted') {
      await db.from('whoop_workouts').delete().eq('user_id', userId).eq('whoop_id', event.id);
    }
    await syncUserOrRecord(db, userId as string, 3);
  })().catch((err) => console.error('Webhook sync failed', event.type, err));

  EdgeRuntime.waitUntil(work);
  return new Response('ok', { status: 200 });
});
