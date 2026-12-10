import { createContext, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return undefined;
    }

    let active = true;
    const loadProfile = async (user) => {
      if (!user) {
        if (active) setProfile(null);
        return;
      }
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, app_role, created_at')
        .eq('id', user.id)
        .maybeSingle();
      if (!active) return;
      if (error) console.error('Profile loading failed:', error.message);
      setProfile(data ?? null);
    };

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadProfile(data.session?.user ?? null);
      if (active) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      // Defer the profile request to avoid doing Supabase calls inside the auth callback.
      queueMicrotask(() => loadProfile(nextSession?.user ?? null));
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setProfile(null);
  };

  return (
    <AuthContext.Provider value={{ session, user: session?.user ?? null, profile, loading, signOut, refreshProfile: async () => {
      if (!session?.user) return;
      const { data } = await supabase.from('profiles').select('id, full_name, app_role, created_at').eq('id', session.user.id).maybeSingle();
      setProfile(data ?? null);
    } }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
