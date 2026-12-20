// POST { mealId } → reads a logged meal (photo and/or words) with Claude Haiku and
// saves each food with its portion and macros. The app shows the result for review.
import { corsHeaders, json, userFromRequest } from '../_shared/whoop.ts';
import { estimateMeal } from '../_shared/meal-read.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const userId = await userFromRequest(req);
  if (!userId) return json({ error: 'Please sign in first' }, 401);

  const { mealId } = (await req.json().catch(() => ({}))) as { mealId?: string };
  if (!mealId) return json({ error: 'mealId is required' }, 400);

  return estimateMeal(userId, mealId);
});
