import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import {
  API_URL,
  ApiError,
  createInstallation,
  fetchCalculations,
  saveFinances,
  toFinancesRequest,
  toInstallationRequest,
  updateInstallation,
} from '../../services/api';
import { login, logout } from '../../services/auth';
import { makeInstallation } from '../helpers/fixtures';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// The API is never called for real: fetch is replaced by a mock (see the test strategy, section 3).
const fetchMock = jest.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

describe('API_URL', () => {
  const original = process.env.EXPO_PUBLIC_API_URL;

  afterEach(() => {
    // Assigning undefined would store the string "undefined": delete the variable instead.
    if (original === undefined) {
      delete process.env.EXPO_PUBLIC_API_URL;
    } else {
      process.env.EXPO_PUBLIC_API_URL = original;
    }
  });

  it('points to the local Spring API by default', () => {
    expect(API_URL).toBe('http://localhost:8080');
  });

  it('can be changed with EXPO_PUBLIC_API_URL', () => {
    process.env.EXPO_PUBLIC_API_URL = 'http://192.168.1.20:8080';
    // The URL is read when the module is loaded: load a fresh copy of it.
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- Jest can only reload a module with require()
      const api = require('../../services/api') as typeof import('../../services/api');
      expect(api.API_URL).toBe('http://192.168.1.20:8080');
    });
  });
});

describe('fetchCalculations (FCT-31, FCT-42, FCT-43, FCT-44)', () => {
  const saved = makeInstallation({ remoteId: 42 });
  const DASHBOARD = {
    installationId: 42,
    name: 'Ma maison',
    panelEfficiencyPercent: 21.05,
    annualProductionKwh: 4800,
    annualSavingsEur: 1050,
    payback: { calculable: true, annees: 8, mois: 6, libelle: '8 ans et 6 mois' },
    missing: [],
  };

  beforeEach(async () => {
    await logout();
    fetchMock.mockResolvedValueOnce(jsonResponse({ token: 'jwt-123', utilisateur: { email: 'kerene@exemple.fr' } }));
    await login('kerene@exemple.fr', 'soleil2026');
    fetchMock.mockReset();
  });

  it('gets the dashboard of the saved installation with the JWT of the user', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(DASHBOARD));

    await fetchCalculations(saved);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:8080/api/v1/installations/42/tableau-de-bord');
    expect(init?.method).toBe('GET');
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer jwt-123' });
    expect(init?.body).toBeUndefined();
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('turns the API answer into the figures of the screens, with the payback in years', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(DASHBOARD));

    await expect(fetchCalculations(saved)).resolves.toEqual({
      yieldPct: 21.05,
      annualProductionKwh: 4800,
      annualSavingsEur: 1050,
      paybackYears: 8.5,
    });
  });

  it('replaces the blocks the API could not compute with null', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ installationId: 42, panelEfficiencyPercent: 21.05, payback: null, missing: ['production', 'finances'] }),
    );

    await expect(fetchCalculations(saved)).resolves.toEqual({
      yieldPct: 21.05,
      annualProductionKwh: null,
      annualSavingsEur: null,
      paybackYears: null,
    });
  });

  it('has no payback when the API says it cannot be calculated', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ ...DASHBOARD, payback: { calculable: false, annees: null, mois: null, libelle: 'Non calculable' } }),
    );

    await expect(fetchCalculations(saved)).resolves.toMatchObject({ paybackYears: null });
  });

  it('counts whole years when the API gives no months', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ ...DASHBOARD, payback: { calculable: true, annees: 7, mois: null, libelle: '7 ans' } }));

    await expect(fetchCalculations(saved)).resolves.toMatchObject({ paybackYears: 7 });
  });

  it('does not call the API for an installation that is not on the server yet', async () => {
    await expect(fetchCalculations(makeInstallation())).rejects.toThrow('pas encore enregistrée sur le serveur');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not call the API when the user is not logged in', async () => {
    await logout();

    await expect(fetchCalculations(saved)).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fails with the HTTP status when the API answers with an error', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'Installation introuvable' }, 404));

    await expect(fetchCalculations(saved)).rejects.toMatchObject({ status: 404, message: 'Installation introuvable' });
  });

  it('fails when the API cannot be reached', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));

    await expect(fetchCalculations(saved)).rejects.toThrow('Network request failed');
  });

  describe('timeout', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('aborts the request after 15 seconds without an answer (the API waits for PVGIS)', async () => {
      // This fetch only settles when the request is aborted, like a server that never answers.
      fetchMock.mockImplementationOnce(
        (_url, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
          }),
      );

      const promise = fetchCalculations(saved);
      const assertion = expect(promise).rejects.toThrow('Aborted');
      await jest.advanceTimersByTimeAsync(14999);
      expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(false);
      await jest.advanceTimersByTimeAsync(1);

      await assertion;
    });

    it('cancels the timer once the API has answered', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(DASHBOARD));

      await fetchCalculations(saved);

      expect(jest.getTimerCount()).toBe(0);
    });
  });
});

describe('installation requests (FCT-07, FCT-08, FCT-10)', () => {
  const installation = makeInstallation({ costEur: 9000, subsidiesEur: 1000, electricityPriceEurPerKwh: 0.25, tiltDeg: 29.6 });

  const logIn = async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ token: 'jwt-123', utilisateur: { email: 'kerene@exemple.fr' } }));
    await login('kerene@exemple.fr', 'soleil2026');
    fetchMock.mockReset();
  };

  beforeEach(async () => {
    await logout();
  });

  it('sends the installation without its finances, which have their own route', () => {
    const body = toInstallationRequest(installation);
    expect(body).toMatchObject({ panelCount: installation.panelCount, orientation: installation.orientation, tiltDeg: 30 });
    expect(body).not.toHaveProperty('costEur');
    expect(body).not.toHaveProperty('electricityPriceEurPerKwh');
  });

  it('names the finances as the API expects them', () => {
    expect(toFinancesRequest(installation)).toEqual({ totalCostEur: 9000, subsidiesEur: 1000, kwhPriceEur: 0.25 });
  });

  it('creates the installation with the JWT of the logged-in user', async () => {
    await logIn();
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 7 }, 201));

    await expect(createInstallation(installation)).resolves.toEqual({ id: 7 });

    expect(fetchMock.mock.calls[0][0]).toBe(`${API_URL}/api/v1/installations`);
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST');
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer jwt-123' });
  });

  it('sends the changes of a saved installation on its own route', async () => {
    await logIn();
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 7 }));

    await updateInstallation(7, installation);

    expect(fetchMock.mock.calls[0][0]).toBe(`${API_URL}/api/v1/installations/7`);
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT');
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer jwt-123' });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual(toInstallationRequest(installation));
  });

  it('says when the installation no longer exists on the server', async () => {
    await logIn();
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'Installation introuvable' }, 404));

    await expect(updateInstallation(7, installation)).rejects.toMatchObject({ status: 404, message: 'Installation introuvable' });
  });

  it('saves the finances on the finances route of the installation', async () => {
    await logIn();
    fetchMock.mockResolvedValueOnce(jsonResponse({ installationId: 7 }));

    await saveFinances(7, installation);

    expect(fetchMock.mock.calls[0][0]).toBe(`${API_URL}/api/v1/installations/7/finances`);
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ totalCostEur: 9000, subsidiesEur: 1000, kwhPriceEur: 0.25 });
  });

  it('asks the user to log in, without calling the API, when there is no session', async () => {
    await expect(createInstallation(installation)).rejects.toMatchObject({
      status: 401,
      message: 'Connectez-vous pour enregistrer votre installation.',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks to log in again when the token is refused', async () => {
    await logIn();
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'Unauthorized' }, 401));
    await expect(createInstallation(installation)).rejects.toMatchObject({
      status: 401,
      message: 'Votre session a expiré, reconnectez-vous.',
    });
  });

  it('carries the message and the field errors of a 400', async () => {
    await logIn();
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'Données invalides', fieldErrors: { panelCount: 'Au moins 1' } }, 400));

    const error = await createInstallation(installation).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, message: 'Données invalides', fieldErrors: { panelCount: 'Au moins 1' } });
  });

  it('falls back to the status when the error has no readable body', async () => {
    await logIn();
    fetchMock.mockResolvedValueOnce(new Response('oops', { status: 500 }));
    await expect(createInstallation(installation)).rejects.toMatchObject({ status: 500, message: "L'API a répondu avec le statut 500" });
  });
});
