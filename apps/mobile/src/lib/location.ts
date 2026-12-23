/**
 * The passenger's city or municipality, which decides which branches' sailings are shown. Detected from
 * the phone or picked by hand. barKode saves only the chosen place, on the phone, and never receives
 * coordinates: the phone's own geocoder turns them into a name, or, where there is none, boundaries kept
 * in the app do. A detected place is refreshed on launch and when the app comes back; a hand-picked one
 * stays.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import { useEffect, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";
import { matchPlace, type Place } from "@barkode/shared/places";

const KEY = "barkode.place";
export interface SavedPlace extends Place { source: "gps" | "manual" }
interface State { place: SavedPlace | null; status: "loading" | "detecting" | "ready"; problem: string | null }

let state: State = { place: null, status: "loading", problem: null };
const listeners = new Set<() => void>();
function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

export async function choosePlace(place: Place, source: SavedPlace["source"] = "manual") {
  const saved: SavedPlace = { ...place, source };
  set({ place: saved, status: "ready", problem: null });
  await AsyncStorage.setItem(KEY, JSON.stringify(saved));
}

function within<T>(ms: number, work: Promise<T>): Promise<T> {
  return Promise.race([work, new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);
}

/** A reason the passenger can read, and report if it keeps happening. */
class LocateError extends Error {}

const why = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Android's own location service, without Google Play services (many Huawei phones have none, and
 * the calls above need it). Loaded only here: the module exists on the phone only.
 */
async function androidPosition() {
  const { Location: Next, LocationProvider, LocationProfile } = await import("expo-location/next");
  Next.setLocationProvider(LocationProvider.Android());
  // High accuracy asks the GPS; the default asks the network. A cold GPS fix can take the full 30 s.
  for (const profile of [LocationProfile.OTHER_NAVIGATION, LocationProfile.DEFAULT]) {
    const found = await within(35_000, Next.getPosition({ maxCachedAge: 10 * 60, timeout: 30, profile })).catch(
      (error) => {
        if (profile === LocationProfile.DEFAULT) throw error;
        return null;
      },
    );
    if (found) return found.coordinates;
  }
  throw new Error("none from Android either");
}

async function position(): Promise<{ latitude: number; longitude: number }> {
  const recent = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 }).catch(() => null);
  if (recent) return recent.coords;
  let failure = "no position";
  // Phones differ in which of these they answer, so try both before giving up.
  for (const accuracy of [Location.Accuracy.Balanced, Location.Accuracy.High]) {
    try {
      return (await within(15_000, Location.getCurrentPositionAsync({ accuracy }))).coords;
    } catch (error) {
      failure = why(error);
    }
  }
  const older = await Location.getLastKnownPositionAsync({ maxAge: 24 * 60 * 60_000 }).catch(() => null);
  if (older) return older.coords;
  if (Platform.OS === "android") {
    try {
      return await androidPosition();
    } catch (error) {
      failure = `${failure}; ${why(error)}`;
    }
  }
  throw new LocateError(`Your phone didn't give a location (${failure}).`);
}

async function locate(): Promise<Place> {
  const coords = await position();
  let address: Location.LocationGeocodedAddress | undefined;
  let failure: string | null = null;
  try {
    [address] = await within(15_000, Location.reverseGeocodeAsync(coords));
  } catch (error) {
    failure = why(error);
  }
  const named = address ? matchPlace(address) : null;
  if (named) return named;
  // Phones without Google services often have no geocoder: the app's own town boundaries answer instead.
  const { placeAt } = await import("@barkode/shared/places-geo");
  const found = placeAt(coords.latitude, coords.longitude);
  if (found) return found;
  const said = address ? [address.district, address.city, address.subregion, address.region].filter(Boolean).join(", ") : "";
  throw new LocateError(`We couldn't match your location to a town. Your phone says: ${said || failure || "nothing"}.`);
}

/** Ask the phone where it is. Returns false, with the reason shown, when the passenger has to choose. */
export async function detectPlace(): Promise<boolean> {
  set({ status: "detecting", problem: null });
  // Finding a position can take over a minute; a town picked by hand meanwhile wins.
  const before = state.place;
  const pickedMeanwhile = () => state.place !== before && state.place?.source === "manual";
  const failed = (problem: string) => {
    if (!pickedMeanwhile()) set({ status: "ready", problem: `${problem} Choose your city or municipality instead.` });
    return false;
  };
  let approximate = false;
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    approximate = permission.android?.accuracy === "coarse";
    if (!permission.granted) return failed("barKode isn't allowed to use your location. Allow it in your phone's app settings.");
    if (!(await Location.hasServicesEnabledAsync())) return failed("Location is turned off on your phone.");
    // Offers to switch on network-based location, which approximate location relies on.
    await within(30_000, Location.enableNetworkProviderAsync()).catch(() => undefined);
    const place = await locate();
    if (pickedMeanwhile()) return false;
    await choosePlace(place, "gps");
    return true;
  } catch (error) {
    const reason = error instanceof LocateError ? error.message : `We couldn't get your location (${why(error)}).`;
    return failed(approximate ? `${reason} Only approximate location is allowed: turn on precise location in your phone's app settings.` : reason);
  }
}

/** Follow a traveling passenger, without prompting; on any failure the last place stays. */
async function refreshPlace() {
  if (state.place?.source !== "gps") return;
  try {
    if (!(await Location.getForegroundPermissionsAsync()).granted) return;
    const place = await locate();
    if (state.place?.source === "gps") await choosePlace(place, "gps");
  } catch {
    // Keep what we had.
  }
}

async function savedPlace(): Promise<SavedPlace | null> {
  try {
    const place = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "null") as SavedPlace | null;
    return place?.provinceCode && place.municipalityCode ? place : null;
  } catch {
    return null;
  }
}

let started = false;
async function start() {
  if (started) return;
  started = true;
  AppState.addEventListener("change", (next) => {
    if (next === "active") void refreshPlace();
  });
  const place = await savedPlace();
  if (!place) {
    await detectPlace();
    return;
  }
  set({ place, status: "ready" });
  await refreshPlace();
}

export function usePlace(): State {
  useEffect(() => {
    void start();
  }, []);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}
