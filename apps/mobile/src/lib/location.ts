/**
 * The passenger's city or municipality, which decides which branches' sailings are shown. Detected from
 * GPS or picked by hand; only the chosen place is saved, on the phone. Coordinates are never stored or sent.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import { useEffect, useSyncExternalStore } from "react";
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

/** Ask the phone where it is. Any failure leaves the choice to the passenger. */
export async function detectPlace() {
  set({ status: "detecting", problem: null });
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return set({ status: "ready", problem: "Location access is off. Choose your city or municipality instead." });
    const position =
      (await Location.getLastKnownPositionAsync({ maxAge: 60 * 60_000 })) ??
      (await within(15_000, Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low })));
    const [address] = await within(15_000, Location.reverseGeocodeAsync(position.coords));
    const place = address ? matchPlace([address.region, address.subregion, address.city, address.district, address.name]) : null;
    if (!place) return set({ status: "ready", problem: "We couldn't tell which city or municipality you're in. Choose it instead." });
    await choosePlace(place, "gps");
  } catch {
    set({ status: "ready", problem: "We couldn't get your location. Choose your city or municipality instead." });
  }
}

let started = false;
async function start() {
  if (started) return;
  started = true;
  const raw = await AsyncStorage.getItem(KEY).catch(() => null);
  if (raw) return set({ place: JSON.parse(raw) as SavedPlace, status: "ready" });
  await detectPlace();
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
