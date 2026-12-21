import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { errorText, supabase } from "./supabase";

/** Load data, reload on screen focus, and expose refresh for pull-to-refresh. */
export function useQuery<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  const refresh = useCallback(async () => {
    try {
      setError(null);
      setData(await loadRef.current());
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  const key = JSON.stringify(deps);
  useFocusEffect(
    useCallback(() => {
      void refresh();
      // `key` re-runs the load when the caller's inputs (e.g. a route param) change.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refresh, key]),
  );
  return { data, error, loading, refresh };
}

/** Re-run `onChange` whenever any of the tables change (Supabase Realtime). */
export function useRealtime(channel: string, tables: string[], onChange: () => void) {
  const instanceId = useId();
  const subscription = useRef(0);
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
    // A screen can mount again before the previous channel finishes unsubscribing.
    let ch = supabase.channel(`${channel}:${instanceId}:${++subscription.current}`);
    for (const table of key.split(",")) {
      ch = ch.on("postgres_changes", { event: "*", schema: "public", table }, debounced);
    }
    ch.subscribe();
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(ch);
    };
  }, [channel, instanceId, key]);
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
