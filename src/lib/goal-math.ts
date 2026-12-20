// Goals in a person's own words, after the AI has structured them, and how they set the
// calorie engine. Pure and import-free so `npm test` can run it directly.
//
// The engine still works from one main goal and a pace (see targets.ts). A weight goal
// decides it; otherwise performance goals mean "perform better"; otherwise maintenance.
// Pace comes from how fast the weight goal asks for, held to safe limits.

export type GoalKind = 'weight' | 'event' | 'performance' | 'body' | 'habit' | 'health';

export type UserGoal = {
  kind: GoalKind;
  title: string;
  /** Signed for weight: negative = lose. */
  target?: { value: number; unit: string };
  /** YYYY-MM-DD, always in the future. */
  date?: string;
  note?: string;
  /** Where the card came from, for learning how well the AI reads goals. */
  source?: GoalSource;
};

export type GoalSource = 'ai' | 'edited' | 'hand';
const SOURCES: GoalSource[] = ['ai', 'edited', 'hand'];

export type EngineGoal = 'lose_fat' | 'build_muscle' | 'performance' | 'maintain';
export type EnginePace = 'gentle' | 'steady' | 'aggressive';

const KINDS: GoalKind[] = ['weight', 'event', 'performance', 'body', 'habit', 'health'];
const MAX_GOALS = 6;
const MAX_TITLE = 60;

// kg per week each pace delivers; keep in step with PACES in targets.ts.
const RATE: Record<'lose_fat' | 'build_muscle', Record<EnginePace, number>> = {
  lose_fat: { gentle: 0.25, steady: 0.5, aggressive: 0.75 },
  build_muscle: { gentle: 0.15, steady: 0.25, aggressive: 0.4 },
};
const ORDER: EnginePace[] = ['gentle', 'steady', 'aggressive'];
const HEALTHY_BMI = 18.5;
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const UP = /\b(gain|gaining|bulk|bulking|put on|add|build|bigger|size)\b/i;
const LEAN = /\b(abs|six.?pack|lean|leaner|tone|toned|slim|shred|shredded|cut|lose|trim)\b/i;

const dayWords = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
// Down to the half kilo, so the promise is never more than the plan delivers.
const roundHalf = (x: number) => Math.max(0.5, Math.floor(x * 2) / 2);

const isDay = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

function daysBetween(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
}

/** Keeps only well-formed goals: known kinds, short titles, real numbers, future dates; six at most. */
export function cleanGoals(raw: unknown, today: string): UserGoal[] {
  if (!Array.isArray(raw)) return [];
  const out: UserGoal[] = [];
  for (const item of raw) {
    if (out.length >= MAX_GOALS) break;
    if (!item || typeof item !== 'object') continue;
    const g = item as Record<string, unknown>;
    if (!KINDS.includes(g.kind as GoalKind) || typeof g.title !== 'string' || !g.title.trim()) continue;
    const goal: UserGoal = { kind: g.kind as GoalKind, title: g.title.trim().slice(0, MAX_TITLE) };
    const t = g.target as Record<string, unknown> | undefined;
    if (t && typeof t.value === 'number' && Number.isFinite(t.value) && typeof t.unit === 'string') {
      goal.target = { value: t.value, unit: t.unit.slice(0, 12) };
    }
    if (isDay(g.date) && daysBetween(today, g.date) > 0) goal.date = g.date;
    if (typeof g.note === 'string' && g.note.trim()) goal.note = g.note.trim().slice(0, 120);
    if (SOURCES.includes(g.source as GoalSource)) goal.source = g.source as GoalSource;
    out.push(goal);
  }
  return out;
}

export type Engine = {
  goal: EngineGoal;
  pace: EnginePace | null;
  note: string | null;
  /** For a dated weight goal: kilos a week it needs, never past the safe pace. */
  perWeek?: number;
};

/** Signed kg for a weight goal: its target, or a direction read from the words when no number was said. */
function weightDirection(g: UserGoal): { kg: number | null; up: boolean } {
  const kg = g.target && /kg/i.test(g.target.unit) ? g.target.value : null;
  return { kg, up: kg != null ? kg > 0 : UP.test(g.title) };
}

/** The calorie engine's main goal and pace for these goals, with a note when the ask isn't realistic. */
export function engineFrom(
  goals: UserGoal[],
  weightKg: number,
  today: string,
  opts: { heightCm?: number } = {},
): Engine {
  const weights = goals.filter((g) => g.kind === 'weight');
  if (weights.length) {
    const main = weights[0];
    const { kg, up } = weightDirection(main);
    const goal: EngineGoal = up ? 'build_muscle' : 'lose_fat';
    const mixed = weights.some((g) => weightDirection(g).up !== up);
    const mixedNote = mixed && goal === 'lose_fat' ? 'Stoke will lose fat first.' : null;

    // Never plan below a healthy weight.
    if (!up && kg != null && opts.heightCm && weightKg > 0) {
      const m = opts.heightCm / 100;
      if ((weightKg + kg) / (m * m) < HEALTHY_BMI) {
        return { goal, pace: 'gentle', note: "Stoke won't plan below a healthy weight." };
      }
    }
    const days = main.date ? daysBetween(today, main.date) : 0;
    if (kg == null || days <= 0) return { goal, pace: up ? 'gentle' : 'steady', note: mixedNote };

    // The slowest pace that gets there in time; if none does, the fastest safe one and what it reaches.
    const weeks = Math.max(1, days / 7);
    const need = Math.abs(kg) / weeks;
    const rates = RATE[goal];
    const pace = ORDER.find((p) => rates[p] >= need - 1e-9) ?? 'aggressive';
    let note = mixedNote;
    if (need > rates.aggressive + 1e-9) {
      note = `About ${roundHalf(rates.aggressive * weeks)} kg by ${dayWords(main.date!)} at a ${up ? 'lean' : 'safe'} pace.`;
    }
    return { goal, pace, note, perWeek: Math.round(Math.min(need, rates.aggressive) * 20) / 20 };
  }
  if (goals.some((g) => g.kind === 'performance')) return { goal: 'performance', pace: null, note: null };
  if (goals.some((g) => g.kind === 'body' && LEAN.test(g.title)))
    return { goal: 'lose_fat', pace: 'steady', note: null };
  return { goal: 'maintain', pace: null, note: null };
}

/** The person's own pick from "Lose fat / Maintain / Build" wins over what the goals suggest. */
export function applyAim(engine: Engine, aim: EngineGoal | null): Engine {
  if (!aim || aim === engine.goal) return engine;
  const pace = aim === 'lose_fat' ? 'steady' : aim === 'build_muscle' ? 'gentle' : null;
  return { goal: aim, pace, note: null };
}

/** A goal someone typed by hand on the cards screen, sorted into a kind. */
export function goalFromText(title: string): UserGoal {
  const t = title.trim();
  const kgSaid = /(\d+(?:\.\d+)?)\s*(?:kg|kgs|kilo|kilos|kilograms)\b/i.test(t);
  const kind: GoalKind =
    kgSaid || /\b(lose|gain|bulk|weigh|weight)\b/i.test(t)
      ? 'weight'
      : /\b(run|race|marathon|hyrox|\d+\s?k\b|vo2|deadlift|squat|bench|pull.?ups?|swim|cycle|ride|pb|under \d+)/i.test(
            t,
          )
        ? 'performance'
        : /\b(sleep|heart|hrv|cholesterol|blood|sugar|pressure|resting)\b/i.test(t)
          ? 'health'
          : LEAN.test(t) || /\b(fit|fitter|strong|stronger|look|feel)\b/i.test(t)
            ? 'body'
            : 'habit';
  return retitle({ kind, title: t, source: 'hand' }, t);
}

/** The first dated event card, which the planner and daily brief read as the race or event. */
export function eventFromGoals(goals: UserGoal[]): { name: string | null; date: string | null } {
  const e = goals.find((g) => g.kind === 'event' && g.date);
  return e ? { name: e.title, date: e.date! } : { name: null, date: null };
}

/** A goal card's new title. For weight goals a "6 kg" in the title becomes the target ("gain"/"bulk" means up). */
export function retitle(goal: UserGoal, title: string): UserGoal {
  const next: UserGoal = { ...goal, title };
  if (goal.source === 'ai') next.source = 'edited';
  if (goal.kind !== 'weight') return next;
  const m = title.match(/(\d+(?:\.\d+)?)\s*(?:kg|kgs|kilo|kilos|kilograms)\b/i);
  if (!m) return next;
  const up = /\b(gain|bulk|put on|add|build)\b/i.test(title);
  next.target = { value: (up ? 1 : -1) * Number(m[1]), unit: 'kg' };
  return next;
}

/** Starting cards for someone who set up before goals existed: their old goal, target weight and event. */
export function legacyGoals(
  p: {
    goal: EngineGoal | null;
    weightKg?: number | null;
    targetWeightKg?: number | null;
    eventName?: string | null;
    eventDate?: string | null;
  },
  today: string,
): UserGoal[] {
  const out: UserGoal[] = [];
  if (p.goal === 'lose_fat' || p.goal === 'build_muscle') {
    const diff = p.weightKg && p.targetWeightKg ? Math.round((p.targetWeightKg - p.weightKg) * 10) / 10 : null;
    const losing = p.goal === 'lose_fat';
    if (diff && diff < 0 === losing) {
      out.push({
        kind: 'weight',
        title: `${losing ? 'Lose' : 'Gain'} ${Math.abs(diff)} kg`,
        target: { value: diff, unit: 'kg' },
        source: 'hand',
      });
    } else out.push({ kind: 'weight', title: losing ? 'Lose fat' : 'Build muscle', source: 'hand' });
  } else if (p.goal === 'performance') out.push({ kind: 'performance', title: 'Perform better', source: 'hand' });
  else if (p.goal === 'maintain') out.push({ kind: 'habit', title: 'Eat healthier', source: 'hand' });
  if (p.eventName && p.eventDate && isDay(p.eventDate) && daysBetween(today, p.eventDate) > 0) {
    out.push({ kind: 'event', title: p.eventName.slice(0, MAX_TITLE), date: p.eventDate, source: 'hand' });
  }
  return out;
}

/** Kilos a week the plan aims for at this pace (null when weight isn't meant to change). */
export function paceRate(goal: EngineGoal, pace: EnginePace | null): number | null {
  return (goal === 'lose_fat' || goal === 'build_muscle') && pace ? RATE[goal][pace] : null;
}

export type PaceOption = { pace: EnginePace; rate: number; kg: number | null };

/** The three paces for a fat-loss or build goal, with what each reaches by the goal's date (never past the goal). */
export function paceOptions(goal: EngineGoal, kgGoal: number | null, date: string | null, today: string): PaceOption[] {
  if (goal !== 'lose_fat' && goal !== 'build_muscle') return [];
  const weeks = date ? daysBetween(today, date) / 7 : 0;
  return ORDER.map((pace) => {
    const rate = RATE[goal][pace];
    const kg = kgGoal != null && weeks > 0 ? Math.min(Math.abs(kgGoal), Math.round(rate * weeks)) : null;
    return { pace, rate, kg };
  });
}
