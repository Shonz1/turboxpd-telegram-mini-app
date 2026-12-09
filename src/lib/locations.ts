import { callApi } from "@/lib/api";
import type { VehicleLocation } from "@/lib/vehicles";

/** Locations matching what the user typed: `{ "action": "location-search", "data": { query } }`. */
export async function searchLocations(query: string, options?: RequestInit): Promise<VehicleLocation[]> {
  return (await callApi<VehicleLocation[] | null>("location-search", { query }, options)) ?? [];
}

/**
 * Location at the given coordinates (e.g. the device's current position):
 * `{ "action": "location-find-by-coords", "data": { lat, lng } }`. Null when nothing is found.
 */
export async function findLocationByCoords(
  lat: number,
  lng: number,
  options?: RequestInit
): Promise<VehicleLocation | null> {
  return (await callApi<VehicleLocation | null>("location-find-by-coords", { lat, lng }, options)) ?? null;
}
