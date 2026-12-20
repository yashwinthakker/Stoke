// Who is using the app.
//
// People sign in with Apple (one tap, no password). Apple gives Stoke a signed token,
// and Supabase turns it into an account. While developing, and in the web preview
// where Apple sign-in doesn't exist, there is also a private guest account
// (Supabase "anonymous sign-in"); it is never offered in a store build.
import type { Session } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';
import { setSiriKey } from '../../modules/stoke-siri';

/** Guest accounts only while developing or in the web preview. */
export const GUEST_ALLOWED = __DEV__ || Platform.OS === 'web';

type SessionState = {
  session: Session | null;
  ready: boolean;
  error: string | null;
  /** True when this person still has to sign in (no account, or a guest in a store build). */
  needsSignIn: boolean;
  signInWithApple: () => Promise<void>;
  continueAsGuest: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Where this person's body data comes from, picked on the welcome screen before signing in. */
  chosenSource: DataSource | null;
  chooseSource: (source: DataSource | null) => void;
};

export type DataSource = 'apple' | 'whoop';

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chosenSource, chooseSource] = useState<DataSource | null>(null);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      if (active) setSession(s);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signInWithApple = useCallback(async () => {
    setError(null);
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!credential.identityToken) throw new Error('Apple did not return a sign-in token.');
      const { data, error: authError } = await supabase.auth.signInWithIdToken({
        provider: 'apple',
        token: credential.identityToken,
      });
      if (authError) throw authError;
      // Apple shares the name only the very first time someone signs in, so keep it.
      const first = credential.fullName?.givenName?.trim();
      if (first && data.user) {
        await supabase
          .from('profiles')
          .update({ display_name: first.slice(0, 40) })
          .eq('id', data.user.id);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'ERR_REQUEST_CANCELED') return; // they closed the Apple sheet
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const continueAsGuest = useCallback(async () => {
    setError(null);
    const { error: authError } = await supabase.auth.signInAnonymously();
    if (authError) setError(authError.message);
  }, []);

  const signOut = useCallback(async () => {
    setSiriKey(null); // Siri stops logging for this account on this phone
    await supabase.auth.signOut();
  }, []);

  const needsSignIn = !session || (!!session.user.is_anonymous && !GUEST_ALLOWED);

  return (
    <SessionContext.Provider
      value={{
        session,
        ready,
        error,
        needsSignIn,
        signInWithApple,
        continueAsGuest,
        signOut,
        chosenSource,
        chooseSource,
      }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
