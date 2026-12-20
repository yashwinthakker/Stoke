// POST { text } → turns a spoken or typed workout ("incline dumbbell press, 3 sets of 10
// at 22.5, then landmine press 3 by 8 at 20") into exercises and sets with Claude Haiku.
// Exercises are matched to Stoke's catalogue and the person's own exercises. A move that
// isn't there comes back as a proposed new exercise with its muscles, for the person to
// confirm in the app; nothing is saved here.
import { corsHeaders, json, userFromRequest } from '../_shared/whoop.ts';
import { MAX_CHARS, readWorkout } from '../_shared/workout-read.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const userId = await userFromRequest(req);
  if (!userId) return json({ error: 'Please sign in first' }, 401);

  const { text } = (await req.json().catch(() => ({}))) as { text?: string };
  const said = (text ?? '').trim().slice(0, MAX_CHARS);
  if (!said) return json({ error: 'Say or type what you did first.' }, 400);

  return readWorkout(userId, said);
});
