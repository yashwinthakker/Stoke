// Everything the back office needs to talk to WHOOP (API v2).
// Docs: https://developer.whoop.com/api
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const WHOOP_AUTH_URL = 'https://api.prod.whoop.com/oauth/oauth2/auth';
export const WHOOP_TOKEN_URL = 'https://api.prod.whoop.com/oauth/oauth2/token';
export const WHOOP_API = 'https://api.prod.whoop.com/developer';
export const WHOOP_SCOPES = [
  'offline', // needed to get a refresh token
  'read:profile',
  'read:recovery',
  'read:cycles',
  'read:sleep',
  'read:workout',
  'read:body_measurement',
];

export function env(name: string): string {
  // Trim: a stray space or line break from copy-pasting a key breaks sign-in.
  const value = Deno.env
    .get(name)
    ?.trim()
    .replace(/^["']|["']$/g, '');
  if (!value) throw new Error(`Missing secret ${name}. Set it with: npx supabase secrets set ${name}=...`);
  return value;
}

export const redirectUri = () => `${env('SUPABASE_URL')}/functions/v1/whoop-callback`;

/** Back-office database client. Bypasses row level security, so only use it server-side. */
export function admin(): SupabaseClient {
  return createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** The signed-in Stoke user making this request, or null. */
export async function userFromRequest(req: Request): Promise<string | null> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  // One back-office function calling another for someone (e.g. log-anything → meal-estimate).
  const asUser = req.headers.get('x-stoke-user');
  if (token && asUser && token === Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) return asUser;
  // Siri, which runs without the app and so without a sign-in: a per-phone key.
  const siriKey = req.headers.get('x-stoke-siri');
  if (siriKey) return await userFromSiriKey(siriKey);
  if (!token) return null;
  const { data, error } = await admin().auth.getUser(token);
  if (error || !data.user) return null;
  return data.user.id;
}

export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function userFromSiriKey(key: string): Promise<string | null> {
  if (!/^[a-f0-9]{64}$/.test(key)) return null;
  const db = admin();
  const { data } = await db
    .from('siri_keys')
    .select('user_id')
    .eq('key_hash', await sha256(key))
    .maybeSingle();
  if (!data) return null;
  await db.from('siri_keys').update({ last_used_at: new Date().toISOString() }).eq('user_id', data.user_id);
  return data.user_id as string;
}

/** Calls another back-office function on someone's behalf. */
export async function callFunction(name: string, userId: string, body: unknown): Promise<{ ok: boolean; data: any }> {
  const res = await fetch(`${env('SUPABASE_URL')}/functions/v1/${name}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env('SUPABASE_SERVICE_ROLE_KEY')}`,
      apikey: env('SUPABASE_SERVICE_ROLE_KEY'),
      'x-stoke-user': userId,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, data: await res.json().catch(() => null) };
}

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-stoke-siri',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// ---------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope?: string;
};

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(WHOOP_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      ...body,
      client_id: env('WHOOP_CLIENT_ID'),
      client_secret: env('WHOOP_CLIENT_SECRET'),
    }),
  });
  if (!res.ok) throw new Error(`WHOOP token request failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as TokenResponse;
}

export const exchangeCode = (code: string) =>
  tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri() });

const refreshTokens = (refreshToken: string) =>
  tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken, scope: 'offline' });

export async function saveTokens(db: SupabaseClient, userId: string, t: TokenResponse, whoopUserId: string | null) {
  const { error } = await db.rpc('whoop_save_connection', {
    p_user_id: userId,
    p_whoop_user_id: whoopUserId,
    p_access_token: t.access_token,
    p_refresh_token: t.refresh_token ?? null,
    p_expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
    p_scopes: t.scope ? t.scope.split(' ') : null,
  });
  if (error) throw new Error(`Saving WHOOP tokens failed: ${error.message}`);
}

type Connection = {
  whoop_user_id: string | null;
  access_token: string | null;
  refresh_token: string | null;
  expires_at: string | null;
};

async function readConnection(db: SupabaseClient, userId: string): Promise<Connection | null> {
  const { data, error } = await db.rpc('whoop_get_connection', { p_user_id: userId });
  if (error) throw new Error(`Reading WHOOP connection failed: ${error.message}`);
  return (data as Connection[])[0] ?? null;
}

const stillValid = (c: Connection) =>
  !!c.access_token && !!c.expires_at && Date.parse(c.expires_at) - Date.now() > 2 * 60 * 1000;

/** A working access token, refreshing it first if it is about to expire. */
export async function accessTokenFor(db: SupabaseClient, userId: string): Promise<string> {
  const c = await readConnection(db, userId);
  if (!c) throw new Error('WHOOP is not connected');
  if (stillValid(c)) return c.access_token!;
  if (!c.refresh_token) throw new Error('WHOOP sign-in expired; reconnect WHOOP');
  try {
    // WHOOP rotates refresh tokens: the old one stops working once this succeeds.
    const t = await refreshTokens(c.refresh_token);
    await saveTokens(db, userId, t, c.whoop_user_id);
    return t.access_token;
  } catch (err) {
    // Two refreshes at once: WHOOP accepts only the first. If another run already
    // saved a fresh token, use that one.
    const again = await readConnection(db, userId);
    if (again && stillValid(again)) return again.access_token!;
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Reading data
// ---------------------------------------------------------------------------

export async function whoopGet<T>(token: string, path: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(WHOOP_API + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 429 && attempt < 2) {
      const wait = Number(res.headers.get('Retry-After') ?? '2');
      await new Promise((r) => setTimeout(r, Math.min(wait, 10) * 1000));
      continue;
    }
    if (!res.ok) throw new Error(`WHOOP ${path} failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
    return (await res.json()) as T;
  }
}

async function collect<T>(token: string, path: string, start: string): Promise<T[]> {
  const out: T[] = [];
  let nextToken: string | undefined;
  for (let page = 0; page < 20; page++) {
    const params: Record<string, string> = { limit: '25', start };
    if (nextToken) params.nextToken = nextToken;
    const res = await whoopGet<{ records: T[]; next_token?: string | null }>(token, path, params);
    out.push(...res.records);
    nextToken = res.next_token ?? undefined;
    if (!nextToken) break;
  }
  return out;
}

type Scored<S> = { score_state: 'SCORED' | 'PENDING_SCORE' | 'UNSCORABLE'; score?: S };

type Cycle = Scored<{ strain: number; kilojoule: number; average_heart_rate: number; max_heart_rate: number }> & {
  id: number;
  start: string;
  end?: string | null;
  timezone_offset: string;
};

type Recovery = Scored<{ recovery_score: number; resting_heart_rate: number; hrv_rmssd_milli: number }> & {
  cycle_id: number;
  sleep_id: string;
};

type Sleep = Scored<{
  stage_summary: {
    total_light_sleep_time_milli: number;
    total_slow_wave_sleep_time_milli: number;
    total_rem_sleep_time_milli: number;
  };
  sleep_performance_percentage?: number;
}> & { id: string; cycle_id: number; start: string; end: string; timezone_offset: string; nap: boolean };

type Workout = Scored<{
  strain: number;
  kilojoule: number;
  average_heart_rate: number;
  max_heart_rate: number;
  zone_durations?: Record<string, number>;
}> & { id: string; sport_name: string; start: string; end: string };

/** The calendar date a moment falls on, in the wearer's own time zone ("+05:30", "-04:00", "Z"). */
export function localDate(iso: string, offset: string): string {
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(offset ?? '');
  const minutes = m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
  return new Date(Date.parse(iso) + minutes * 60_000).toISOString().slice(0, 10);
}

const kcal = (kj?: number) => (kj == null ? null : Math.round(kj / 4.184));
const round1 = (n?: number) => (n == null ? null : Math.round(n * 10) / 10);
const minutes = (ms?: number) => (ms == null ? null : Math.round(ms / 60_000));

/**
 * Pulls the last `days` days from WHOOP and updates daily_health and whoop_workouts.
 *
 * A WHOOP "cycle" runs from one sleep to the next, not midnight to midnight. We file
 * each cycle under the local date you woke up from its main sleep, which is the day
 * WHOOP's app shows that recovery on. A cycle without a sleep yet falls back to
 * start + 12 hours. Re-syncing overwrites rows, because WHOOP revises recent numbers.
 */
export async function syncUser(db: SupabaseClient, userId: string, days = 7) {
  const token = await accessTokenFor(db, userId);
  const start = new Date(Date.now() - days * 86_400_000).toISOString();

  const [cycles, recoveries, sleeps, workouts] = await Promise.all([
    collect<Cycle>(token, '/v2/cycle', start),
    collect<Recovery>(token, '/v2/recovery', start),
    collect<Sleep>(token, '/v2/activity/sleep', start),
    collect<Workout>(token, '/v2/activity/workout', start),
  ]);

  const byDay = new Map<string, Record<string, unknown>>();
  // Oldest first, so a later cycle on the same date wins.
  for (const c of [...cycles].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))) {
    const sleep = sleeps.find((s) => s.cycle_id === c.id && !s.nap);
    const rec = recoveries.find((r) => r.cycle_id === c.id);
    const day = sleep
      ? localDate(sleep.end, sleep.timezone_offset)
      : localDate(new Date(Date.parse(c.start) + 12 * 3_600_000).toISOString(), c.timezone_offset);
    const cs = c.score_state === 'SCORED' ? c.score : undefined;
    const rs = rec?.score_state === 'SCORED' ? rec.score : undefined;
    const ss = sleep?.score_state === 'SCORED' ? sleep.score : undefined;
    const st = ss?.stage_summary;
    byDay.set(day, {
      user_id: userId,
      day,
      recovery_pct: rs ? Math.round(rs.recovery_score) : null,
      hrv_ms: round1(rs?.hrv_rmssd_milli),
      resting_hr: rs ? Math.round(rs.resting_heart_rate) : null,
      strain: round1(cs?.strain),
      kcal_burned: kcal(cs?.kilojoule),
      sleep_minutes: st
        ? minutes(st.total_light_sleep_time_milli + st.total_slow_wave_sleep_time_milli + st.total_rem_sleep_time_milli)
        : null,
      sleep_performance_pct:
        ss?.sleep_performance_percentage != null ? Math.round(ss.sleep_performance_percentage) : null,
      is_partial_day: !c.end,
    });
  }

  if (byDay.size) {
    const { error } = await db.from('daily_health').upsert([...byDay.values()], { onConflict: 'user_id,day' });
    if (error) throw new Error(`Saving daily health failed: ${error.message}`);
    // Days WHOOP no longer has (a deleted sleep or recovery) are removed, within the synced window only.
    const days = [...byDay.keys()].sort();
    await db
      .from('daily_health')
      .delete()
      .eq('user_id', userId)
      .gte('day', days[0])
      .not('day', 'in', `(${days.join(',')})`);
  }

  const workoutRows = workouts.map((w) => {
    const s = w.score_state === 'SCORED' ? w.score : undefined;
    const z = s?.zone_durations;
    return {
      user_id: userId,
      whoop_id: w.id,
      sport: w.sport_name,
      started_at: w.start,
      ended_at: w.end,
      strain: round1(s?.strain),
      kcal: kcal(s?.kilojoule),
      avg_hr: s?.average_heart_rate ?? null,
      max_hr: s?.max_heart_rate ?? null,
      zone_minutes: z
        ? {
            z0: minutes(z.zone_zero_milli),
            z1: minutes(z.zone_one_milli),
            z2: minutes(z.zone_two_milli),
            z3: minutes(z.zone_three_milli),
            z4: minutes(z.zone_four_milli),
            z5: minutes(z.zone_five_milli),
          }
        : null,
    };
  });
  if (workoutRows.length) {
    const { error } = await db.from('whoop_workouts').upsert(workoutRows, { onConflict: 'user_id,whoop_id' });
    if (error) throw new Error(`Saving workouts failed: ${error.message}`);
  }
  // Workouts deleted in WHOOP since the start of the window are removed here too.
  {
    const keep = workoutRows.map((w) => w.whoop_id);
    let del = db.from('whoop_workouts').delete().eq('user_id', userId).gte('started_at', start);
    if (keep.length) del = del.not('whoop_id', 'in', `(${keep.map((k) => `"${k}"`).join(',')})`);
    await del;
  }

  await db.rpc('whoop_mark_synced', { p_user_id: userId, p_error: null });
  return { days: byDay.size, workouts: workoutRows.length };
}

/** Records a sync failure so the app can show it, then rethrows. */
export async function syncUserOrRecord(db: SupabaseClient, userId: string, days = 7) {
  try {
    return await syncUser(db, userId, days);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db.rpc('whoop_mark_synced', { p_user_id: userId, p_error: message.slice(0, 300) });
    throw err;
  }
}
