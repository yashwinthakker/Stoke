// POST   → starts "Connect WHOOP": returns the WHOOP sign-in page address for the app to open.
// DELETE → disconnects WHOOP: tells WHOOP to revoke access and deletes the stored tokens.
// Both need a signed-in Fuel user.
import {
  accessTokenFor,
  admin,
  corsHeaders,
  env,
  json,
  redirectUri,
  userFromRequest,
  WHOOP_API,
  WHOOP_AUTH_URL,
  WHOOP_SCOPES,
} from '../_shared/whoop.ts';

// Where WHOOP may send people back to: the app itself, Expo Go while developing,
// or the local web preview. Anything else is refused.
const ALLOWED_RETURN = [/^fuelapp:\/\//, /^exps?:\/\//, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//];

function newState(): string {
  // WHOOP requires an 8-character state. It is single-use and expires after 10 minutes.
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const userId = await userFromRequest(req);
  if (!userId) return json({ error: 'Please sign in first' }, 401);
  const db = admin();

  if (req.method === 'DELETE') {
    try {
      const token = await accessTokenFor(db, userId);
      await fetch(`${WHOOP_API}/v2/user/access`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    } catch {
      // Already expired or revoked at WHOOP: still remove our copy below.
    }
    const { error } = await db.rpc('whoop_delete_connection', { p_user_id: userId });
    if (error) return json({ error: error.message }, 500);
    return json({ disconnected: true });
  }

  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const { returnUrl } = (await req.json().catch(() => ({}))) as { returnUrl?: string };
  if (!returnUrl || !ALLOWED_RETURN.some((re) => re.test(returnUrl))) {
    return json({ error: 'Invalid return address' }, 400);
  }

  const state = newState();
  const { error } = await db.rpc('whoop_create_state', { p_state: state, p_user_id: userId, p_return_url: returnUrl });
  if (error) return json({ error: error.message }, 500);

  const url = new URL(WHOOP_AUTH_URL);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', env('WHOOP_CLIENT_ID'));
  url.searchParams.set('redirect_uri', redirectUri());
  url.searchParams.set('scope', WHOOP_SCOPES.join(' '));
  url.searchParams.set('state', state);
  return json({ url: url.toString() });
});
