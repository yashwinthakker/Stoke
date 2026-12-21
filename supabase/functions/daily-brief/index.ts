// POST { kind: 'morning' | 'morning_plan' | 'day_review' | 'day_summary', refresh? }
//   morning      → { summary, plan }: yesterday's summary and today's plan (the app's safety net
//                  when it opens before the server has written them)
//   anything else → { brief } for that kind (older app builds ask for 'morning_plan')
// The writing itself lives in _shared/briefs.ts, shared with WHOOP's webhook and the morning schedule.
import { BriefError, writeBrief, writeMorning, type BriefKind } from '../_shared/briefs.ts';
import { admin, corsHeaders, json, userFromRequest } from '../_shared/whoop.ts';

const KINDS: BriefKind[] = ['morning_plan', 'day_review', 'day_summary'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const userId = await userFromRequest(req);
  if (!userId) return json({ error: 'Please sign in first' }, 401);

  const body = (await req.json().catch(() => ({}))) as { kind?: string; refresh?: boolean; fresh?: boolean };
  const db = admin();
  try {
    // fresh: the app has just synced Apple Health, so a provisional 7:00 brief may be rewritten once.
    if (body.kind === 'morning') return json(await writeMorning(db, userId, { source: 'app', fresh: !!body.fresh }));
    const kind = body.kind as BriefKind;
    if (!KINDS.includes(kind)) return json({ error: 'Unknown kind' }, 400);
    return json(await writeBrief(db, userId, kind, { refresh: body.refresh, source: 'app' }));
  } catch (err) {
    if (err instanceof BriefError) return json({ error: err.message }, err.status);
    console.error('daily-brief failed', err);
    return json({ error: 'The coach is unavailable right now. Try again in a minute.' }, 502);
  }
});
