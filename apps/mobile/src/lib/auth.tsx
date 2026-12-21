import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Tables } from "@barkode/shared";
import { supabase } from "./supabase";

interface AuthState {
  session: Session | null;
  profile: Tables<"profiles"> | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({ session: null, profile: null, loading: true, refreshProfile: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Tables<"profiles"> | null>(null);
  const [loading, setLoading] = useState(true);
  const currentUserId = useRef<string | null>(null);
  const userId = session?.user.id ?? null;

  const refreshProfile = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase.from("profiles").select("*").eq("id", userId).single();
    if (currentUserId.current === userId) setProfile(data);
  }, [userId]);

  useEffect(() => {
    // INITIAL_SESSION also supplies the restored session. Keep Supabase requests outside this callback.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      currentUserId.current = s?.user.id ?? null;
      setSession(s);
      setLoading(false);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (userId) void refreshProfile();
  }, [userId, refreshProfile]);

  return (
    <AuthContext.Provider value={{ session, profile: profile?.id === userId ? profile : null, loading, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
