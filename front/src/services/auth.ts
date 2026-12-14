import AsyncStorage from '@react-native-async-storage/async-storage';

import { normalizeEmail } from '../domain/authValidation';
import { API_URL } from './config';

// Account API client (FCT-01, FCT-02, FCT-03).
// Contract of Sheinez's Spring API (AuthController):
//   POST /api/v1/auth/inscription              { nom, email, motDePasse, consentementRgpd } -> 201 { id, nom, email, creeLe } (no token) | 409 e-mail taken
//   POST /api/v1/auth/connexion                { email, motDePasse }        -> 200 { token, utilisateur: { id, nom, email } } | 401 wrong credentials
// Still the PROPOSED contract, to align in the next commits:
//   POST /api/v1/auth/password-reset/request   { email }                    -> 204 (code sent by e-mail)
//   POST /api/v1/auth/password-reset/confirm   { email, code, newPassword } -> 204 | 400 wrong or expired code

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

/** FCT-03, step 1: the API e-mails a 6-digit code. */
export async function requestPasswordReset(email: string): Promise<void> {
  await post('/password-reset/request', { email: normalizeEmail(email) });
}

/** FCT-03, step 2: checks the code and sets the new password. */
export async function confirmPasswordReset(email: string, code: string, newPassword: string): Promise<void> {
  await post(
    '/password-reset/confirm',
    { email: normalizeEmail(email), code: code.trim(), newPassword },
    { 400: 'Code incorrect ou expiré.' },
  );
}
