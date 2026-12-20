// Meals in the app: logging, reading back, editing, favourites.
// Everything goes straight to the database; row level security keeps it private.
import * as ImageManipulator from 'expo-image-manipulator';

import { supabase } from '@/lib/supabase';
import { localToday } from '@/lib/whoop';

export type FoodItem = {
  id: string;
  meal_id: string;
  name: string;
  portion: string | null;
  grams: number | null;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fibre_g: number | null;
  confidence: 'high' | 'medium' | 'low' | null;
  position: number;
};

export type Meal = {
  id: string;
  eaten_at: string;
  day: string;
  title: string | null;
  source: 'photo' | 'voice' | 'text' | 'siri' | 'favourite' | 'manual';
  status: 'estimating' | 'ready' | 'failed';
  photo_path: string | null;
  raw_input: string | null;
  food_items: FoodItem[];
};

export type Favourite = { id: string; name: string; items: FoodDraft[]; use_count: number };

/** A food as typed or edited in the app, before it has an id. */
export type FoodDraft = Omit<FoodItem, 'id' | 'meal_id' | 'position'>;

export type Totals = { kcal: number; protein: number; carbs: number; fat: number };

export function sumItems(items: Pick<FoodItem, 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g'>[]): Totals {
  return items.reduce(
    (t, f) => ({
      kcal: t.kcal + Number(f.kcal),
      protein: t.protein + Number(f.protein_g),
      carbs: t.carbs + Number(f.carbs_g),
      fat: t.fat + Number(f.fat_g),
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

/** "Breakfast", "Lunch", "Snack" or "Dinner" from the time of day. */
export function mealSlot(iso: string): string {
  const h = new Date(iso).getHours();
  if (h < 11) return 'Breakfast';
  if (h < 16) return 'Lunch';
  if (h < 19) return 'Snack';
  return 'Dinner';
}

export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });

const MEAL_SELECT =
  'id, eaten_at, day, title, source, status, photo_path, raw_input, food_items(id, meal_id, name, portion, grams, kcal, protein_g, carbs_g, fat_g, fibre_g, confidence, position)';

function normalise(m: Meal): Meal {
  return { ...m, food_items: [...(m.food_items ?? [])].sort((a, b) => a.position - b.position) };
}

export async function mealsForDay(day = localToday()): Promise<Meal[]> {
  const { data, error } = await supabase.from('meals').select(MEAL_SELECT).eq('day', day).order('eaten_at');
  if (error) throw new Error(error.message);
  return (data as Meal[]).map(normalise);
}

export async function getMeal(id: string): Promise<Meal | null> {
  const { data, error } = await supabase.from('meals').select(MEAL_SELECT).eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? normalise(data as Meal) : null;
}

/** The day new meals go to: today, or an earlier day Today was showing when + was tapped. */
let logDay: string | null = null;
export function setLogDay(day: string | null) {
  logDay = day && day < localToday() ? day : null;
}

async function newMeal(fields: Partial<Meal>): Promise<string> {
  const now = new Date();
  // An earlier day keeps the time of day it is now, so the meal sorts sensibly in that day.
  const day = logDay ?? localToday();
  const eatenAt = logDay ? new Date(`${logDay}T${now.toTimeString().slice(0, 8)}`).toISOString() : now.toISOString();
  const { data, error } = await supabase
    .from('meals')
    .insert({ eaten_at: eatenAt, day, status: 'estimating', ...fields })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

/** Saves a meal described in words (typed or dictated); the AI reads it next. */
export const logWords = (text: string, source: 'text' | 'voice' | 'siri') =>
  newMeal({ source, raw_input: text.trim() });

/** Shrinks the photo, saves the meal, and uploads the photo to the private bucket. */
export async function logPhoto(uri: string, note?: string): Promise<string> {
  const small = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 1024 } }], {
    compress: 0.7,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  const { data: user } = await supabase.auth.getUser();
  const uid = user.user?.id;
  if (!uid) throw new Error('Not signed in');

  const id = await newMeal({ source: 'photo', raw_input: note?.trim() || null });
  const path = `${uid}/${id}.jpg`;
  const bytes = await (await fetch(small.uri)).arrayBuffer();
  const { error } = await supabase.storage.from('meal-photos').upload(path, bytes, { contentType: 'image/jpeg' });
  if (error) {
    await supabase.from('meals').delete().eq('id', id);
    throw new Error(`Photo upload failed: ${error.message}`);
  }
  await supabase.from('meals').update({ photo_path: path }).eq('id', id);
  return id;
}

/** Asks the back office to read the meal with AI. Resolves with an error message, or null on success. */
export async function estimate(mealId: string): Promise<string | null> {
  const { error } = await supabase.functions.invoke('meal-estimate', { body: { mealId } });
  if (!error) return null;
  const ctx = (error as { context?: Response }).context;
  const body = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
  return body?.error ?? 'Reading the meal failed. Add the foods by hand or try again.';
}

/** Replaces a meal's foods with the edited list and marks it done. */
export async function saveMeal(mealId: string, items: FoodDraft[], title?: string | null) {
  const { error: delError } = await supabase.from('food_items').delete().eq('meal_id', mealId);
  if (delError) throw new Error(delError.message);
  if (items.length) {
    const { error } = await supabase
      .from('food_items')
      .insert(items.map((f, i) => ({ ...f, meal_id: mealId, position: i })));
    if (error) throw new Error(error.message);
  }
  const fallbackTitle = items
    .map((f) => f.name)
    .slice(0, 3)
    .join(', ');
  const { error } = await supabase
    .from('meals')
    .update({ status: 'ready', title: (title || fallbackTitle || 'Meal').slice(0, 60) })
    .eq('id', mealId);
  if (error) throw new Error(error.message);
}

export async function deleteMeal(meal: Pick<Meal, 'id' | 'photo_path'>) {
  if (meal.photo_path) await supabase.storage.from('meal-photos').remove([meal.photo_path]);
  const { error } = await supabase.from('meals').delete().eq('id', meal.id);
  if (error) throw new Error(error.message);
}

export async function favourites(): Promise<Favourite[]> {
  const { data, error } = await supabase
    .from('favourites')
    .select('id, name, items, use_count')
    .order('use_count', { ascending: false })
    .limit(12);
  if (error) throw new Error(error.message);
  return data as Favourite[];
}

export async function saveFavourite(name: string, items: FoodDraft[]) {
  const { error } = await supabase.from('favourites').insert({ name: name.slice(0, 40), items });
  if (error) throw new Error(error.message);
}

/** Ready meals from the last `days` days, for learning habits. */
export async function recentMeals(days = 21): Promise<Meal[]> {
  const since = new Date(Date.now() - days * 86_400_000).toLocaleDateString('en-CA');
  const { data, error } = await supabase
    .from('meals')
    .select(MEAL_SELECT)
    .eq('status', 'ready')
    .gte('day', since)
    .order('eaten_at');
  if (error) throw new Error(error.message);
  return (data as Meal[]).map(normalise);
}

/** One tap: logs a meal the app learned you eat often, already filled in. */
export async function logAgain(name: string, items: FoodDraft[]): Promise<string> {
  const id = await newMeal({ source: 'favourite', status: 'ready', title: name });
  // Copy only the food fields, never the old rows' ids.
  const clean = items.map(({ name: n, portion, grams, kcal, protein_g, carbs_g, fat_g, fibre_g, confidence }) => ({
    name: n,
    portion,
    grams,
    kcal,
    protein_g,
    carbs_g,
    fat_g,
    fibre_g,
    confidence,
  }));
  await saveMeal(id, clean, name);
  return id;
}

/** One tap: logs a saved meal again, already filled in. */
export async function logFavourite(fav: Favourite): Promise<string> {
  const id = await newMeal({ source: 'favourite', status: 'ready', title: fav.name });
  await saveMeal(id, fav.items, fav.name);
  await supabase
    .from('favourites')
    .update({ use_count: fav.use_count + 1 })
    .eq('id', fav.id);
  return id;
}

export function toDraft(f: FoodItem): FoodDraft {
  const { id: _id, meal_id: _m, position: _p, ...rest } = f;
  return rest;
}

/** Days in a row (ending today, or yesterday if nothing is logged yet today) with at least one saved meal. */
export async function loggingStreak(today = localToday()): Promise<number> {
  const since = new Date(Date.now() - 400 * 86_400_000).toLocaleDateString('en-CA');
  const { data } = await supabase.from('meals').select('day').eq('status', 'ready').gte('day', since);
  const days = new Set((data ?? []).map((m) => m.day as string));
  const step = (d: string, n: number) => {
    const [y, m, dd] = d.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10);
  };
  let cursor = days.has(today) ? today : step(today, -1);
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = step(cursor, -1);
  }
  return streak;
}

/** Moves a meal to another time (and to that time's calendar day on this phone). */
export async function setMealTime(mealId: string, eatenAt: Date) {
  const { error } = await supabase
    .from('meals')
    .update({ eaten_at: eatenAt.toISOString(), day: eatenAt.toLocaleDateString('en-CA') })
    .eq('id', mealId);
  if (error) throw new Error(error.message);
}
