// The morning briefs' rules: when they're due, yesterday's figures, extra fuel and the push.
// Pure (no Deno or Supabase), so the app's `npm test` runs it (src/lib/brief-plan.test.ts).

/** Earliest local hour a brief is ever written. */
const EARLIEST = 4;
/** After this local hour the server stops; the app writes it on open instead. */
const LATEST = 14;

/**
 * Whether the server should write today's briefs now. Apple Health: 7:00 local (Apple data can't
 * reach the server by itself). WHOOP: as soon as recovery is scored, else 10:00 as a fallback.
 */
export function morningDue(p: { hour: number; source: string | null; written: boolean; recoveryToday: boolean }): boolean {
  if (p.written || p.hour < EARLIEST || p.hour >= LATEST) return false;
  if (p.source === 'whoop') return p.recoveryToday || p.hour >= 10;
  return p.hour >= 7;
}

/** Food added for an unusually active day: half the activity above the 28-day usual, 50 to 600 kcal. */
export function extraFuel(active: number | null, pastActive: number[]): number {
  if (active == null || pastActive.length < 3) return 0;
  const usual = pastActive.reduce((a, v) => a + v, 0) / pastActive.length;
  const raw = Math.round(((active - usual) * 0.5) / 10) * 10;
  return raw >= 50 ? Math.min(600, raw) : 0;
}

export type SummaryFigures = {
  day: string;
  eaten_kcal: number;
  eaten_protein_g: number;
  target_kcal: number | null;
  target_protein_g: number | null;
  burned_kcal: number | null;
  /** Burned minus eaten, only when food was logged and the burn is known. */
  balance_kcal: number | null;
  balance_word: 'deficit' | 'surplus' | 'even' | null;
  trained: string[];
  sleep_minutes: number | null;
  logged: boolean;
};

/** Yesterday's numbers, worked out here so the AI only writes the words around them. */
export function summaryFigures(p: {
  day: string;
  foods: { kcal: number; protein_g: number }[];
  targetKcal: number | null;
  targetProtein: number | null;
  burned: number | null;
  trained: string[];
  sleepMinutes: number | null;
}): SummaryFigures {
  const eaten = p.foods.reduce((a, f) => a + Number(f.kcal || 0), 0);
  const protein = p.foods.reduce((a, f) => a + Number(f.protein_g || 0), 0);
  const logged = p.foods.length > 0;
  // A balance needs most of the day's food logged; one snack would show a made-up deficit.
  const enough = logged && (!p.targetKcal || eaten >= 0.6 * p.targetKcal);
  const balance = enough && p.burned ? Math.round(p.burned - eaten) : null;
  return {
    day: p.day,
    eaten_kcal: Math.round(eaten),
    eaten_protein_g: Math.round(protein),
    target_kcal: p.targetKcal,
    target_protein_g: p.targetProtein,
    burned_kcal: p.burned ? Math.round(p.burned) : null,
    balance_kcal: balance == null ? null : Math.abs(balance),
    balance_word: balance == null ? null : Math.abs(balance) < 50 ? 'even' : balance > 0 ? 'deficit' : 'surplus',
    trained: p.trained,
    sleep_minutes: p.sleepMinutes,
    logged,
  };
}

/** The once-a-day notification: the plan's headline. */
export function pushText(headline: string): { title: string; body: string } {
  const body = headline.length > 140 ? `${headline.slice(0, 137).trimEnd()}…` : headline;
  return { title: 'Your plan for today', body };
}

/** When a local day starts, in UTC: `offsetMinutes` is how far the person's clock is ahead of UTC. */
export function localMidnightUtc(day: string, offsetMinutes: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - offsetMinutes * 60_000).toISOString();
}

/** How far a timezone's clock is ahead of UTC right now, in minutes (India: 330). */
export function tzOffsetMinutes(timeZone: string, at = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(at);
    const v = (t: string) => Number(parts.find((x) => x.type === t)?.value);
    const asUtc = Date.UTC(v('year'), v('month') - 1, v('day'), v('hour'), v('minute'), v('second'));
    return Math.round((asUtc - at.getTime()) / 60_000);
  } catch {
    return 0;
  }
}
