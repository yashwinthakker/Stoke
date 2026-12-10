// POST → pulls the latest WHOOP numbers for the signed-in user (the app calls this
// when it opens and on pull-to-refresh).
import { admin, corsHeaders, json, syncUserOrRecord, userFromRequest } from '../_shared/whoop.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const userId = await userFromRequest(req);
  if (!userId) return json({ error: 'Please sign in first' }, 401);

  try {
    const result = await syncUserOrRecord(admin(), userId, 7);
    return json({ ok: true, ...result });
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : String(err) }, 502);
  }
});
