import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Installation } from '../domain/types';

// The server is the source of truth for the installation. This copy lets the app show it at once,
// work offline, and remember the address, which is never sent to the server (GDPR: only a position
// rounded to ~1 km is).
// AsyncStorage maps to localStorage on the web and to app storage on mobile.
// TODO: encrypt this payload with a key protected by the user's PIN (expo-secure-store on mobile).
const STORAGE_KEY = 'app-solaire/installation/v1';

export async function loadInstallation(): Promise<Installation | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Installation) : null;
  } catch (error) {
    console.warn('Could not read the installation from local storage', error);
    return null;
  }
}

export async function saveInstallation(installation: Installation): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(installation));
}

export async function deleteInstallation(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
