// WHOOP sends the browser here after the person approves (or declines) access.
// We swap the one-time code for tokens, store them encrypted, pull the last 30 days
// of data, and send the person back to the app.
import { admin, exchangeCode, saveTokens, syncUserOrRecord, whoopGet } from '../_shared/whoop.ts';

function backTo(returnUrl: string, status: string): Response {
  const url = returnUrl + (returnUrl.includes('?') ? '&' : '?') + 'whoop=' + status;
  return new Response(null, { status: 302, headers: { Location: url } });
}

function page(message: string, status = 400): Response {
  const html = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<body style="font-family:-apple-system,system-ui,sans-serif;background:#08090B;color:#F5F7FA;padding:48px 24px;text-align:center">
<h2>Stoke</h2><p style="color:#9AA3AF">${message}</p></body>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

Deno.serve(async (req) => {
  const params = new URL(req.url).searchParams;
  const state = params.get('state');
  if (!state) return page('This link is missing information. Go back to Stoke and tap Connect WHOOP again.');

  const db = admin();
  const { data, error } = await db.rpc('whoop_take_state', { p_state: state });
  const found = (data as { user_id: string; return_url: string }[] | null)?.[0];
  if (error || !found) return page('This sign-in link has expired. Go back to Stoke and tap Connect WHOOP again.');

  if (params.get('error')) return backTo(found.return_url, 'denied');
  const code = params.get('code');
  if (!code) return backTo(found.return_url, 'error');

  try {
    const tokens = await exchangeCode(code);
    const profile = await whoopGet<{ user_id: number }>(tokens.access_token, '/v2/user/profile/basic');
    await saveTokens(db, found.user_id, tokens, String(profile.user_id));
  } catch (err) {
    console.error('WHOOP connect failed', err);
    return backTo(found.return_url, 'error');
  }

  try {
    await syncUserOrRecord(db, found.user_id, 30); // a month of history on first connect
  } catch (err) {
    // Connected, but the first sync failed; the app shows the error and can retry.
    console.error('First WHOOP sync failed', err);
  }
  return backTo(found.return_url, 'connected');
});
