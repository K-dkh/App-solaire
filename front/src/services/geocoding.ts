import * as Location from 'expo-location';

import { roundCoordinates } from '../domain/calculations';
import type { Coordinates } from '../domain/types';

const TIMEOUT_MS = 5000;

// French national address API (Base Adresse Nationale): free, no key. Used when the device
// cannot geocode, which is always the case on the web (expo-location has no web geocoder).
const BAN_URL = 'https://api-adresse.data.gouv.fr/search/';

async function geocodeWithDevice(address: string): Promise<Coordinates | null> {
  try {
    const [found] = await Location.geocodeAsync(address);
    return found ? { latitude: found.latitude, longitude: found.longitude } : null;
  } catch {
    return null;
  }
}

async function geocodeWithBan(address: string): Promise<Coordinates | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${BAN_URL}?q=${encodeURIComponent(address)}&limit=1`, { signal: controller.signal });
    if (!response.ok) {
      return null;
    }
    const data = (await response.json()) as { features?: { geometry?: { coordinates?: [number, number] } }[] };
    const point = data.features?.[0]?.geometry?.coordinates;
    // GeoJSON order: [longitude, latitude].
    return point ? { latitude: point[1], longitude: point[0] } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * FCT-08: converts a typed address into coordinates rounded to ~1 km (GDPR), or null if not found.
 * Tries the phone's geocoder first, then the national address API.
 */
export async function geocodeAddress(address: string): Promise<Coordinates | null> {
  const query = address.trim();
  if (query === '') {
    return null;
  }
  const found = (await geocodeWithDevice(query)) ?? (await geocodeWithBan(query));
  return found ? roundCoordinates(found) : null;
}
