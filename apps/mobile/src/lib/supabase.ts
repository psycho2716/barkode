import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState } from "react-native";
import type { Database } from "@barkode/shared";

// Publishable values: safe to ship in the APK. Row Level Security protects the data.
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "https://lydwdeksznektmfqhvbs.supabase.co";
const supabasePublishableKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_jLYelZ3l3cDrjt7rVaokeg_bL-fCTUL";

/** The web dashboard, where email links (confirmation, password reset) land. */
export const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? "https://barkode-ferry.vercel.app";

export const supabase = createClient<Database>(supabaseUrl, supabasePublishableKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Refresh the session only while the app is in the foreground.
AppState.addEventListener("change", (state) => {
  if (state === "active") supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

/** Turn a Supabase/Postgres error into a sentence for the passenger. */
export function errorText(error: unknown): string {
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    if (/fetch|network/i.test(error.message)) return "No connection. Check your internet and try again.";
    return error.message;
  }
  return "Something went wrong. Try again.";
}
