import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import {
  confirmPasswordReset,
  loadSession,
  login,
  logout,
  notifySessionExpired,
  onSessionExpired,
  register,
  requestPasswordReset,
  updateSessionEmail,
} from '../../services/auth';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const fetchMock = jest.fn<typeof fetch>();
globalThis.fetch = fetchMock as unknown as typeof fetch;

const reply = (status: number, body?: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

const newAccount = { name: 'Kerene', email: 'kerene@exemple.fr', password: 'soleil2026', gdprConsent: true };

describe('account API client (FCT-01, FCT-02, FCT-03)', () => {
  beforeEach(async () => {
    fetchMock.mockReset();
    await logout();
  });

  it('logs in, keeps the session and sends a normalized e-mail', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(200, { token: 'abc', utilisateur: { id: 1, nom: 'Kerene', email: 'kerene@exemple.fr' } }),
    );

    await login(' Kerene@Exemple.fr ', 'soleil2026');

    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/v1/auth/connexion');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ email: 'kerene@exemple.fr', motDePasse: 'soleil2026' });
    await expect(loadSession()).resolves.toEqual({ email: 'kerene@exemple.fr', token: 'abc' });
  });

  it('explains wrong credentials without saying which one is wrong', async () => {
    fetchMock.mockResolvedValueOnce(reply(401));
    await expect(login('kerene@exemple.fr', 'wrong-pass')).rejects.toThrow('E-mail ou mot de passe incorrect.');
    await expect(loadSession()).resolves.toBeNull();
  });

  it('says when the e-mail already has an account', async () => {
    fetchMock.mockResolvedValueOnce(reply(409));
    await expect(register(newAccount)).rejects.toThrow('Un compte existe déjà avec cet e-mail.');
  });

  it('reports invalid sign-up data', async () => {
    fetchMock.mockResolvedValueOnce(reply(400));
    await expect(register(newAccount)).rejects.toThrow('Les informations saisies ne sont pas valides.');
  });

  it('says when the server is down', async () => {
    fetchMock.mockRejectedValueOnce(new Error('network'));
    await expect(requestPasswordReset('kerene@exemple.fr')).rejects.toThrow('Serveur indisponible, réessayez plus tard.');
  });

  it('asks the API for a reset link with a normalized e-mail', async () => {
    fetchMock.mockResolvedValueOnce(reply(202));
    await requestPasswordReset(' Kerene@Exemple.fr ');
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/v1/auth/mot-de-passe-oublie');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ email: 'kerene@exemple.fr' });
  });

  it('sends the token of the pasted link with the new password', async () => {
    fetchMock.mockResolvedValueOnce(reply(200));
    await confirmPasswordReset('http://localhost:8081/reinitialiser-mot-de-passe?token=abc_123', 'soleil2027');
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/v1/auth/reinitialiser-mot-de-passe');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ token: 'abc_123', nouveauMotDePasse: 'soleil2027' });
  });

  it('rejects an invalid or expired link', async () => {
    fetchMock.mockResolvedValueOnce(reply(400));
    await expect(confirmPasswordReset('abc_123', 'soleil2027')).rejects.toThrow('Lien invalide ou expiré.');
  });

  it('forgets the session on logout', async () => {
    fetchMock.mockResolvedValueOnce(reply(201, { id: 1 }));
    fetchMock.mockResolvedValueOnce(reply(200, { token: 'abc', utilisateur: { email: 'kerene@exemple.fr' } }));
    await register(newAccount);
    await expect(loadSession()).resolves.toEqual({ email: 'kerene@exemple.fr', token: 'abc' });
    await logout();
    await expect(loadSession()).resolves.toBeNull();
  });

  it('tells the listeners that the session expired, until they stop listening', () => {
    const listener = jest.fn();
    const stop = onSessionExpired(listener);

    notifySessionExpired();
    stop();
    notifySessionExpired();

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('keeps the session when the e-mail of the account changes', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { token: 'abc', utilisateur: { email: 'kerene@exemple.fr' } }));
    await login('kerene@exemple.fr', 'soleil2026');

    await expect(updateSessionEmail(' Nouveau@Exemple.fr ')).resolves.toEqual({ email: 'nouveau@exemple.fr', token: 'abc' });

    await expect(loadSession()).resolves.toEqual({ email: 'nouveau@exemple.fr', token: 'abc' });
  });

  it('has no session to update when nobody is logged in', async () => {
    await expect(updateSessionEmail('nouveau@exemple.fr')).resolves.toBeNull();
  });
});
