// Logging anything in one message ("3 eggs and toast, then bench 3 by 8 at 60"): the small
// decisions between reading it and saving it, used by log-anything. Pure, so `npm test` runs it (src/lib/log-plan.test.ts).

type Item = { heard: string; sets: { reps: number | null; weight_kg: number | null }[] };

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** A question to ask before saving a workout, or null when it's complete enough to save. */
export function workoutQuestion(items: Item[], _missed: string[]): string | null {
  if (!items.length) return 'Which exercises did you do, with sets and reps?';
  const unclear = items.filter((i) => !i.sets.some((s) => s.reps));
  return unclear.length ? `How many sets and reps of ${list(unclear.map((i) => i.heard))}?` : null;
}

/** Their answer to a question, added to what they said first, so the reader sees the whole story. */
export function joinAnswer(before: string | null, answer: string): string {
  const a = answer.trim();
  const b = before?.trim();
  return b ? `${b}\n${a}` : a;
}

export function foodLine(said: string, totals: { kcal: number; protein: number } | null): string {
  return totals
    ? `Food: ${said}, ${Math.round(totals.kcal)} kcal, ${Math.round(totals.protein)} g protein`
    : `Food: ${said}`;
}

export function workoutLine(exercises: { name: string; sets: number }[]): string {
  return `Workout: ${exercises.map((e) => `${e.name} ${e.sets} ${e.sets === 1 ? 'set' : 'sets'}`).join(', ')}`;
}

/** Minutes ahead of UTC for a time zone at a moment (330 for India); 0 if the zone is unknown. */
export function offsetMinutes(timeZone: string, at: Date): number {
  try {
    const name = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
      .formatToParts(at)
      .find((p) => p.type === 'timeZoneName')?.value;
    const m = name?.match(/GMT([+-])(\d{2}):?(\d{2})?/);
    if (!m) return 0;
    return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0));
  } catch {
    return 0;
  }
}

/** The person's calendar day (YYYY-MM-DD), `shift` days from now. */
export function localDay(now: Date, offset: number, shift = 0): string {
  return new Date(now.getTime() + offset * 60_000 + shift * 86_400_000).toISOString().slice(0, 10);
}

const SLOT_HOUR: Record<string, number> = { breakfast: 8, lunch: 13, snack: 16, dinner: 20 };

/** When a meal said as "lunch" (or "yesterday's dinner") was eaten, in UTC; never later than now. */
export function slotTime(day: string, slot: string | null, offset: number, now: Date): string {
  const hour = slot ? SLOT_HOUR[slot] : undefined;
  if (hour == null) return now.toISOString();
  const at = new Date(Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`) - offset * 60_000);
  return at > now ? now.toISOString() : at.toISOString();
}

const thousands = (n: number) => Math.round(n).toLocaleString('en-US');

/** The confirmation: a few lines for the chat, one sentence for Siri to say. */
export function logReply(r: {
  foods: { said: string; kcal: number | null; protein: number | null }[];
  workout: { name: string; sets: number }[];
  added: string[];
  missed: string[];
  left: { kcal: number; protein: number } | null;
}): { chat: string; say: string } {
  const lines = r.foods.map((f) =>
    foodLine(f.said, f.kcal != null && f.protein != null ? { kcal: f.kcal, protein: f.protein } : null),
  );
  if (r.workout.length) lines.push(workoutLine(r.workout));
  if (r.added.length) lines.push(`New exercise: ${list(r.added)}. Check its muscles in Your exercises.`);
  if (r.missed.length) lines.push(`Didn't catch: ${list(r.missed)}.`);
  if (r.left)
    lines.push(
      `${thousands(Math.max(0, r.left.kcal))} kcal and ${thousands(Math.max(0, r.left.protein))} g protein to go.`,
    );

  const spoken = [
    ...r.foods.map((f) => (f.kcal != null ? `${f.said}, ${Math.round(f.kcal)} calories` : f.said)),
    ...(r.workout.length
      ? [r.workout.map((w) => `${w.name}, ${w.sets} ${w.sets === 1 ? 'set' : 'sets'}`).join(', ')]
      : []),
  ];
  const say = `Logged ${spoken.join(', and ')}.${r.left ? ` ${thousands(Math.max(0, r.left.protein))} grams of protein to go.` : ''}`;
  return { chat: lines.join('\n'), say };
}
