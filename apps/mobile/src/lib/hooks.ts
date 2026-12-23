import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { errorText, supabase } from "./supabase";

/** Load data, reload on screen focus, and expose refresh for pull-to-refresh. */
export function useQuery<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const loadRef = useRef(load);
  const busy = useRef(false);
  const latest = useRef(0);
  useEffect(() => {
    loadRef.current = load;
  });

  const refresh = useCallback(async () => {
    busy.current = true;
    const run = ++latest.current;
    // An older load that finishes late must not overwrite a newer one.
    const current = () => run === latest.current;
    try {
      const next = await loadRef.current();
      if (!current()) return;
      setData(next);
      setError(null);
    } catch (e) {
      if (current()) setError(errorText(e));
    } finally {
      if (current()) {
        busy.current = false;
        setLoading(false);
      }
    }
  }, []);

  // Load on mount and when the caller's inputs (e.g. a route param) change. Focus alone is not enough:
  // on Android the first tab gets no focus event right after sign-in, and the screen stayed loading.
  const key = JSON.stringify(deps);
  useEffect(() => {
    void refresh();
  }, [refresh, key]);
  useFocusEffect(
    useCallback(() => {
      if (!busy.current) void refresh();
    }, [refresh]),
  );
  return { data, error, loading, refresh };
}

/** Re-run `onChange` whenever any of the tables change (Supabase Realtime). */
export function useRealtime(channel: string, tables: string[], onChange: () => void) {
  const cb = useRef(onChange);
  useEffect(() => {
    cb.current = onChange;
  });
  const key = tables.join(",");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const debounced = () => {
      clearTimeout(timer);
      timer = setTimeout(() => cb.current(), 300);
    };
    let ch = supabase.channel(channel);
    for (const table of key.split(",")) {
      ch = ch.on("postgres_changes", { event: "*", schema: "public", table }, debounced);
    }
    ch.subscribe();
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(ch);
    };
  }, [channel, key]);
}

/** The current time, ticking every minute (for "closes in 30 minutes" style rules). */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Throw Supabase errors so useQuery can show them. */
export function must<T>(res: { data: T; error: unknown }): NonNullable<T> {
  if (res.error) throw res.error;
  if (res.data === null || res.data === undefined) throw new Error("Not found");
  return res.data as NonNullable<T>;
}
