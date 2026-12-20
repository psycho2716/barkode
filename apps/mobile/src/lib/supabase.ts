import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

// Publishable values: safe to ship in the APK. Row Level Security protects the data.
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "https://lydwdeksznektmfqhvbs.supabase.co";
const supabasePublishableKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_jLYelZ3l3cDrjt7rVaokeg_bL-fCTUL";

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
