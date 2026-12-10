// POST { mealId } → reads a logged meal (photo and/or words) with Claude Haiku and
// saves each food with its portion and macros. The app shows the result for review.
import Anthropic from 'npm:@anthropic-ai/sdk@1.19.0';
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@1.19.0/helpers/zod';
import { z } from 'npm:zod@4';

import { admin, corsHeaders, env, json, userFromRequest } from '../_shared/whoop.ts';

const MODEL = 'claude-haiku-5-5';
// USD per million tokens for Claude Haiku 5.5 (prompts up to 100K tokens).
const PRICE = { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 };
const DAILY_AI_CALLS_PER_USER = 60; // a safety cap, far above normal use

const FoodSchema = z.object({
  name: z.string().describe('Plain food name, e.g. "Dal tadka", "Whole-wheat roti"'),
  portion: z.string().describe('Human portion, e.g. "2 rotis", "1 bowl (200 g)", "1 tbsp"'),
  grams: z.number().describe('Estimated edible weight in grams'),
  kcal: z.number(),
  protein_g: z.number(),
  carbs_g: z.number(),
  fat_g: z.number(),
  fibre_g: z.number(),
  confidence: z.enum(['high', 'medium', 'low']),
});

const MealSchema = z.object({
  is_food: z.boolean().describe('False if the input does not describe or show food or drink'),
  title: z.string().describe('Short meal title from the main items, under 40 characters, e.g. "Dal, 2 rotis, salad"'),
  items: z.array(FoodSchema),
  note: z.string().describe('One short sentence for the person only if something is unclear, otherwise empty'),
});

// Fixed instructions: identical on every call so the prompt cache can reuse them.
const SYSTEM = `You estimate the nutrition of a meal someone just logged in a food diary app.
The input is a photo, a description (typed or spoken), or both. Return every food and drink as its own item.

How to estimate:
- Identify each distinct food or drink. Split combined plates into parts (e.g. "dal, 2 rotis, salad" is three items). Keep a dish whole when it is normally eaten as one thing (e.g. a sandwich, a burrito, biryani).
- Use the portion the person states. If none is stated, use a typical single adult serving, and from a photo judge size against the plate, bowl, cutlery or hands.
- Include cooking fat and sauces you can reasonably expect (e.g. ghee on dal, oil in a stir-fry, butter on toast) inside the item, not as separate items, unless the person lists them.
- Recognise regional dishes, including Indian, Mediterranean, East Asian and fast-food items, and branded products when named.
- Use standard nutrition references. kcal should roughly equal 4 x protein + 4 x carbs + 9 x fat (+ 7 x alcohol).
- Round kcal to whole numbers and grams of macros to one decimal place.
- confidence: "high" when the food and amount are clear, "medium" when the amount is a guess, "low" when you are unsure what the food is.
- Never invent foods that are not shown or mentioned. Coffee or tea with milk counts as an item; plain water does not.
- If the input is not food or drink, set is_food to false and return no items.
- The person's recent foods may be listed. When something matches one of them, use the same name and portion style so their log stays consistent.`;

const cors = (res: Response) => res;

function mediaType(path: string): 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' {
  const ext = path.split('.').pop()?.toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  return 'image/jpeg';
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const userId = await userFromRequest(req);
  if (!userId) return json({ error: 'Please sign in first' }, 401);

  const { mealId } = (await req.json().catch(() => ({}))) as { mealId?: string };
  if (!mealId) return json({ error: 'mealId is required' }, 400);

  const db = admin();
  const { data: meal } = await db
    .from('meals')
    .select('id, user_id, photo_path, raw_input')
    .eq('id', mealId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!meal) return json({ error: 'Meal not found' }, 404);

  const fail = async (message: string, status = 502) => {
    await db.from('meals').update({ status: 'failed' }).eq('id', mealId);
    return cors(json({ error: message }, status));
  };

  // Safety cap on AI calls per person per day.
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await db
    .from('ai_usage')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', since);
  if ((count ?? 0) >= DAILY_AI_CALLS_PER_USER) {
    return fail("You've reached today's limit for AI meal reading. Add foods by hand or try again tomorrow.", 429);
  }

  let apiKey: string;
  try {
    apiKey = env('ANTHROPIC_API_KEY');
  } catch {
    return fail("AI meal reading isn't switched on yet. Add the foods by hand for now.", 503);
  }

  // The person's recent foods, so repeat meals come out the same way.
  const { data: recent } = await db
    .from('food_items')
    .select('name, portion, kcal')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(60);
  const seen = new Set<string>();
  const usual = (recent ?? [])
    .filter((f) => !seen.has(f.name.toLowerCase()) && seen.add(f.name.toLowerCase()))
    .slice(0, 15)
    .map((f) => `- ${f.name} (${f.portion ?? 'portion?'}, ${f.kcal} kcal)`)
    .join('\n');

  const content: Anthropic.ContentBlockParam[] = [];
  if (meal.photo_path) {
    const { data: file, error } = await db.storage.from('meal-photos').download(meal.photo_path);
    if (error || !file) return fail('Could not read the meal photo.');
    content.push({
      type: 'image',
      source: { type: 'base64', media_type: mediaType(meal.photo_path), data: toBase64(new Uint8Array(await file.arrayBuffer())) },
    });
  }
  const said = meal.raw_input?.trim();
  content.push({
    type: 'text',
    text: [
      usual ? `The person's recent foods:\n${usual}` : null,
      said ? `What they said about this meal: "${said}"` : 'Estimate the meal in the photo.',
    ]
      .filter(Boolean)
      .join('\n\n'),
  });
  if (!meal.photo_path && !said) return fail('Nothing to read: add a photo or describe the meal.', 400);

  const client = new Anthropic({ apiKey });
  let response;
  try {
    response = await client.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      output_config: { effort: 'low', format: zodOutputFormat(MealSchema) },
      messages: [{ role: 'user', content }],
    });
  } catch (err) {
    console.error('Claude call failed', err);
    return fail(
      err instanceof Anthropic.RateLimitError
        ? 'The AI is busy right now. Try again in a minute.'
        : 'The AI could not read this meal. Try again, or add the foods by hand.',
    );
  }

  const u = response.usage;
  const cacheRead = u.cache_read_input_tokens ?? 0;
  const cacheWrite = u.cache_creation_input_tokens ?? 0;
  await db.from('ai_usage').insert({
    user_id: userId,
    feature: 'meal_estimate',
    model: MODEL,
    input_tokens: u.input_tokens + cacheWrite,
    cached_input_tokens: cacheRead,
    output_tokens: u.output_tokens,
    cost_usd:
      (u.input_tokens * PRICE.input +
        cacheWrite * PRICE.cacheWrite +
        cacheRead * PRICE.cacheRead +
        u.output_tokens * PRICE.output) /
      1_000_000,
  });

  if (response.stop_reason === 'refusal' || !response.parsed_output) {
    return fail('The AI could not read this meal. Add the foods by hand.');
  }
  const result = response.parsed_output;
  if (!result.is_food || result.items.length === 0) {
    return fail("That doesn't look like food or drink. Try another photo or describe the meal.", 422);
  }

  const r1 = (n: number) => Math.max(0, Math.round(n * 10) / 10);
  await db.from('food_items').delete().eq('meal_id', mealId);
  const { error: insertError } = await db.from('food_items').insert(
    result.items.map((f, i) => ({
      meal_id: mealId,
      user_id: userId,
      name: f.name.slice(0, 120),
      portion: f.portion.slice(0, 80),
      grams: r1(f.grams),
      kcal: Math.max(0, Math.round(f.kcal)),
      protein_g: r1(f.protein_g),
      carbs_g: r1(f.carbs_g),
      fat_g: r1(f.fat_g),
      fibre_g: r1(f.fibre_g),
      confidence: f.confidence,
      position: i,
    })),
  );
  if (insertError) return fail(`Saving foods failed: ${insertError.message}`, 500);

  await db.from('meals').update({ status: 'ready', title: result.title.slice(0, 60) }).eq('id', mealId);
  return json({ ok: true, title: result.title, items: result.items.length, note: result.note || null });
});
