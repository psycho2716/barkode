/**
 * The passenger's city or municipality, which decides which branches' sailings are shown. Detected from
 * the phone or picked by hand. barKode saves only the chosen place, on the phone, and never receives
 * coordinates (the phone's own geocoder turns them into a name). A detected place is refreshed on launch
 * and when the app comes back; a hand-picked one stays.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import { useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";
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

async function locate(): Promise<Place | null> {
  const position =
    (await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 })) ??
    (await within(15_000, Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low })));
  const [address] = await within(15_000, Location.reverseGeocodeAsync(position.coords));
  return address ? matchPlace(address) : null;
}

/** Ask the phone where it is. Returns false, with the reason shown, when the passenger has to choose. */
export async function detectPlace(): Promise<boolean> {
  set({ status: "detecting", problem: null });
  const failed = (problem: string) => {
    set({ status: "ready", problem });
    return false;
  };
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return failed("Location access is off. Choose your city or municipality instead.");
    const place = await locate();
    if (!place) return failed("We couldn't tell which city or municipality you're in. Choose it instead.");
    await choosePlace(place, "gps");
    return true;
  } catch {
    return failed("We couldn't get your location. Choose your city or municipality instead.");
  }
}

/** Follow a traveling passenger, without prompting; on any failure the last place stays. */
async function refreshPlace() {
  if (state.place?.source !== "gps") return;
  try {
    if (!(await Location.getForegroundPermissionsAsync()).granted) return;
    const place = await locate();
    if (place && state.place?.source === "gps") await choosePlace(place, "gps");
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
