// Who is using the app.
//
// For now everyone gets a private guest account the first time they open the
// app (Supabase "anonymous sign-in"). It behaves like a normal account and stays
// on this phone. Sign in with Apple replaces it once the Apple Developer account
// exists; the guest's data can then be carried over to the Apple account.
import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { supabase } from '@/lib/supabase';

type SessionState = { session: Session | null; ready: boolean; error: string | null };

const SessionContext = createContext<SessionState>({ session: null, ready: false, error: null });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ session: null, ready: false, error: null });

  useEffect(() => {
    let active = true;

    (async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        if (active) setState({ session: data.session, ready: true, error: null });
        return;
      }
      const { data: created, error } = await supabase.auth.signInAnonymously();
      if (active) setState({ session: created.session, ready: true, error: error?.message ?? null });
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setState((s) => ({ ...s, session }));
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return <SessionContext.Provider value={state}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);
