// POST → permanently deletes the signed-in person's account and all their data:
// WHOOP access is revoked at WHOOP, meal photos are removed from storage, and the
// account is deleted, which removes every row they own (and their Vault tokens) by cascade.
import { accessTokenFor, admin, corsHeaders, json, userFromRequest, WHOOP_API } from '../_shared/whoop.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const userId = await userFromRequest(req);
  if (!userId) return json({ error: 'Please sign in first' }, 401);
  const db = admin();

  // 1. Revoke WHOOP access (best effort: already revoked or expired is fine).
  try {
    const token = await accessTokenFor(db, userId);
    await fetch(`${WHOOP_API}/v2/user/access`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  } catch {
    // Not connected, or the token no longer works.
  }

  // 2. Remove meal photos (stored as <user id>/<file>).
  const bucket = db.storage.from('meal-photos');
  for (let round = 0; round < 50; round++) {
    const { data: files, error } = await bucket.list(userId, { limit: 100 });
    if (error) return json({ error: `Could not remove photos: ${error.message}` }, 500);
    if (!files?.length) break;
    const { error: rmError } = await bucket.remove(files.map((f) => `${userId}/${f.name}`));
    if (rmError) return json({ error: `Could not remove photos: ${rmError.message}` }, 500);
  }

  // 3. Delete the account; everything else goes with it.
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) return json({ error: `Could not delete the account: ${error.message}` }, 500);
  return json({ deleted: true });
});
