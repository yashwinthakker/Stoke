// The app's single connection to the Supabase back office.
//
// The URL and publishable key come from .env.local (git-ignored). The
// publishable key is meant to ship inside the app: on its own it can only do
// what row level security allows, which is reading and writing the signed-in
// user's own rows. The secret key never goes in the app.
import 'expo-sqlite/localStorage/install';

import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

if (!url || !key) {
  throw new Error(
    'Missing Supabase settings. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY to app/.env.local.',
  );
}

export const supabase = createClient(url, key, {
  auth: {
    storage: localStorage, // keeps the user signed in between app launches
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Only refresh the sign-in while the app is on screen, as Supabase recommends for phones.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

export type Exercise = {
  id: string;
  name: string;
  primary_muscles: string[];
  secondary_muscles: string[];
  equipment: string | null;
  is_bodyweight: boolean;
};
