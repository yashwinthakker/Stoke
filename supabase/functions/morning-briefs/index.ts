// Called every 15 minutes by the database's schedule (pg_cron). Writes the two morning briefs for
// everyone whose moment has come (see morningDue: Apple Health at 7:00 local, WHOOP at 10:00 if
// WHOOP's webhook hasn't already done it on waking) and sends each one push. Skips anyone who
// hasn't opened the app in 3 days (morning_candidates). Only the schedule may call it: the
// request must carry a service key (see isServiceKey).
import { morningDue } from '../_shared/brief-plan.ts';
import { writeMorning } from '../_shared/briefs.ts';
import { admin, json } from '../_shared/whoop.ts';

const BUDGET_MS = 110_000; // stop well inside the function's time limit; the next run picks up the rest
const AT_ONCE = 8;

type Candidate = {
  id: string;
  health_source: string | null;
  local_hour: number;
  written: boolean;
  recovery_today: boolean;
};

/**
 * The caller must hold a service key: the older service_role key or a newer sb_secret_ key both
 * work. A key that isn't the one in this function's environment is checked by asking Supabase Auth
 * for one user with it, which only a service key may do.
 */
async function isServiceKey(header: string | null): Promise<boolean> {
  const token = (header ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return false;
  if (token === Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) return true;
  const url = Deno.env.get('SUPABASE_URL');
  if (!url) return false;
  const res = await fetch(`${url}/auth/v1/admin/users?page=1&per_page=1`, {
    headers: { apikey: token, Authorization: `Bearer ${token}` },
  }).catch(() => null);
  return !!res?.ok;
}

Deno.serve(async (req) => {
  if (!(await isServiceKey(req.headers.get('Authorization')))) return json({ error: 'Not allowed' }, 401);

  const started = Date.now();
  const db = admin();
  const { data, error } = await db.rpc('morning_candidates');
  if (error) {
    console.error('ALERT morning-briefs: could not list people', error);
    return json({ error: error.message }, 500);
  }
  const due = ((data ?? []) as Candidate[]).filter((p) =>
    morningDue({ hour: p.local_hour, source: p.health_source, written: p.written, recoveryToday: p.recovery_today }),
  );

  let done = 0;
  let failed = 0;
  for (let i = 0; i < due.length && Date.now() - started < BUDGET_MS; i += AT_ONCE) {
    const batch = due.slice(i, i + AT_ONCE);
    const results = await Promise.allSettled(
      batch.map((p) =>
        writeMorning(db, p.id, { notify: true, source: 'job', provisional: p.health_source !== 'whoop' }),
      ),
    );
    results.forEach((r, j) => {
      if (r.status === 'fulfilled') done++;
      else {
        failed++;
        console.error('morning failed', batch[j].id, r.reason);
      }
    });
  }
  // Something is wrong if a run had people due and wrote none of them.
  if (due.length && !done) console.error(`ALERT morning-briefs: ${due.length} due, none written (${failed} failed)`);
  return json({ due: due.length, written: done, failed });
});
