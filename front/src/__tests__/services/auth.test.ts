import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { confirmPasswordReset, loadSession, login, logout, register, requestPasswordReset } from '../../services/auth';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const fetchMock = jest.fn<typeof fetch>();
globalThis.fetch = fetchMock as unknown as typeof fetch;

const reply = (status: number, body?: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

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
    await expect(register('kerene@exemple.fr', 'soleil2026')).rejects.toThrow('Un compte existe déjà avec cet e-mail.');
  });

  it('says when the server is down', async () => {
    fetchMock.mockRejectedValueOnce(new Error('network'));
    await expect(requestPasswordReset('kerene@exemple.fr')).rejects.toThrow('Serveur indisponible, réessayez plus tard.');
  });

  it('rejects a wrong reset code', async () => {
    fetchMock.mockResolvedValueOnce(reply(400));
    await expect(confirmPasswordReset('kerene@exemple.fr', '123456', 'soleil2027')).rejects.toThrow(
      'Code incorrect ou expiré.',
    );
  });

  it('forgets the session on logout', async () => {
    fetchMock.mockResolvedValueOnce(reply(201, { email: 'kerene@exemple.fr', token: 'abc' }));
    await register('kerene@exemple.fr', 'soleil2026');
    await logout();
    await expect(loadSession()).resolves.toBeNull();
  });
});
