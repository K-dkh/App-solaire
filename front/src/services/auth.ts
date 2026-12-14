import AsyncStorage from '@react-native-async-storage/async-storage';

import { extractResetToken, normalizeEmail } from '../domain/authValidation';
import { API_URL } from './config';

// Account API client (FCT-01, FCT-02, FCT-03).
// Contract of Sheinez's Spring API (AuthController):
//   POST /api/v1/auth/inscription              { nom, email, motDePasse, consentementRgpd } -> 201 { id, nom, email, creeLe } (no token) | 409 e-mail taken
//   POST /api/v1/auth/connexion                { email, motDePasse }        -> 200 { token, utilisateur: { id, nom, email } } | 401 wrong credentials
//   POST /api/v1/auth/mot-de-passe-oublie      { email }                    -> 202 (link with a token sent by e-mail, same answer if the account does not exist)
//   POST /api/v1/auth/reinitialiser-mot-de-passe { token, nouveauMotDePasse } -> 200 | 400 invalid or expired link (valid 30 min, single use)

export interface Session {
  email: string;
  token: string;
}

/** An error whose message can be shown to the user as is. */
export class AuthError extends Error {}

const SESSION_KEY = 'app-solaire/session/v1';
const TIMEOUT_MS = 8000;
const SERVER_DOWN = 'Serveur indisponible, réessayez plus tard.';

async function post(path: string, body: unknown, errors: Record<number, string> = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api/v1/auth${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw new AuthError(SERVER_DOWN);
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    throw new AuthError(errors[response.status] ?? SERVER_DOWN);
  }
  return response;
}

interface SessionReply {
  token?: string;
  email?: string;
  utilisateur?: { email?: string };
}

async function startSession(response: Response, email: string): Promise<Session> {
  const data = (await response.json()) as SessionReply;
  if (!data.token) {
    throw new AuthError(SERVER_DOWN);
  }
  const session = { email: data.utilisateur?.email ?? data.email ?? email, token: data.token };
  // The token is kept so the user stays logged in between two launches (FCT-02).
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  /** The user ticked the GDPR consent box. */
  gdprConsent: boolean;
}

/** FCT-01: creates the account, then logs the user in (the API does not return a token on sign-up). */
export async function register({ name, email, password, gdprConsent }: RegisterInput): Promise<Session> {
  const key = normalizeEmail(email);
  await post(
    '/inscription',
    { nom: name.trim(), email: key, motDePasse: password, consentementRgpd: gdprConsent },
    { 400: 'Les informations saisies ne sont pas valides.', 409: 'Un compte existe déjà avec cet e-mail.' },
  );
  return login(key, password);
}

/** FCT-02: logs the user in. */
export async function login(email: string, password: string): Promise<Session> {
  const key = normalizeEmail(email);
  const response = await post('/connexion', { email: key, motDePasse: password }, { 401: 'E-mail ou mot de passe incorrect.' });
  return startSession(response, key);
}

export async function logout(): Promise<void> {
  await AsyncStorage.removeItem(SESSION_KEY);
}

/** The session saved on the device, if the user did not log out. */
export async function loadSession(): Promise<Session | null> {
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

/** The user changed the e-mail of the account: the session saved on the device shows the new one. */
export async function updateSessionEmail(email: string): Promise<Session | null> {
  const session = await loadSession();
  if (!session) {
    return null;
  }
  const updated = { ...session, email: normalizeEmail(email) };
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(updated));
  return updated;
}

type SessionExpiredListener = () => void;
const sessionExpiredListeners = new Set<SessionExpiredListener>();

/** Calls `listener` whenever the API refuses the saved token (it is valid 60 minutes). Returns a function that stops listening. */
export function onSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

/** Tells the app that the saved token was refused: the user has to log in again. */
export function notifySessionExpired(): void {
  sessionExpiredListeners.forEach((listener) => listener());
}

/** FCT-03, step 1: the API e-mails a link (valid 30 minutes) containing a one-time token. */
export async function requestPasswordReset(email: string): Promise<void> {
  await post('/mot-de-passe-oublie', { email: normalizeEmail(email) });
}

/** FCT-03, step 2: checks the token (pasted link or token) and sets the new password. */
export async function confirmPasswordReset(link: string, newPassword: string): Promise<void> {
  await post(
    '/reinitialiser-mot-de-passe',
    { token: extractResetToken(link), nouveauMotDePasse: newPassword },
    { 400: 'Lien invalide ou expiré.' },
  );
}
