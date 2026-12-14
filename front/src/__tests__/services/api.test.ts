import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import {
  API_URL,
  ApiError,
  createInstallation,
  deleteAccount,
  deleteRemoteInstallation,
  exportPersonalData,
  clearManualWeather,
  fetchConsumption,
  fetchProductionHistory,
  fetchProfile,
  fetchRemoteInstallation,
  fetchWeather,
  fetchCalculations,
  saveConsumption,
  saveFinances,
  saveManualWeather,
  toCalculationRequest,
  toFinancesRequest,
  toInstallationRequest,
  updateInstallation,
  updateProfile,
} from '../../services/api';
import { login, logout, onSessionExpired } from '../../services/auth';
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

describe('toCalculationRequest', () => {
  it('sends the installation parameters with the orientation as an azimuth', () => {
    expect(toCalculationRequest(makeInstallation({ orientation: 'SE' }))).toEqual({
      latitude: 43.95,
      longitude: 4.81,
      panelType: 'monocrystalline',
      panelCount: 10,
      peakPowerWc: 4000,
      surfaceM2: 19,
      azimuthDeg: 135,
      tiltDeg: 30,
      costEur: 9000,
      subsidiesEur: 1000,
      electricityPriceEurPerKwh: 0.25,
    });
  });

  it('never sends personal data: no id, name or address (ADR-006)', () => {
    const request = toCalculationRequest(makeInstallation());
    expect(request).not.toHaveProperty('id');
    expect(request).not.toHaveProperty('name');
    expect(request).not.toHaveProperty('address');
  });

  it('sends null coordinates when the position is unknown', () => {
    const request = toCalculationRequest(makeInstallation({ coordinates: null }));
    expect(request.latitude).toBeNull();
    expect(request.longitude).toBeNull();
  });
});

describe('fetchCalculations (FCT-23, FCT-24, FCT-31, FCT-44)', () => {
  const saved = makeInstallation({ remoteId: 42 });
  const local = makeInstallation();
  const MONTHLY = [{ month: 1, productionKwh: 250, savingsEur: 55 }];
  const DASHBOARD = {
    installationId: 42,
    name: 'Ma maison',
    panelEfficiencyPercent: 21.05,
    annualProductionKwh: 4800,
    annualSavingsEur: 1050,
    payback: { calculable: true, annees: 8, mois: 6, libelle: '8 ans et 6 mois' },
    monthly: MONTHLY,
    missing: [],
  };
  const STATELESS = {
    yieldPct: 21.05,
    annualProductionKwh: 6127.51,
    annualSavingsEur: 842.1,
    paybackYears: 10.58,
    paybackLabel: '10 ans et 7 mois',
    monthly: MONTHLY,
  };

  beforeEach(async () => {
    await logout();
    fetchMock.mockResolvedValueOnce(jsonResponse({ token: 'jwt-123', utilisateur: { email: 'kerene@exemple.fr' } }));
    await login('kerene@exemple.fr', 'soleil2026');
    fetchMock.mockReset();
  });

  describe('installation saved on the server, user logged in: dashboard route', () => {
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
        paybackLabel: '8 ans et 6 mois',
        monthly: MONTHLY,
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
        paybackLabel: null,
        monthly: [],
      });
    });

    it('has no payback when the API says it cannot be calculated, but keeps its label', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ ...DASHBOARD, payback: { calculable: false, annees: null, mois: null, libelle: 'Non calculable' } }),
      );

      await expect(fetchCalculations(saved)).resolves.toMatchObject({ paybackYears: null, paybackLabel: 'Non calculable' });
    });

    it('counts whole years when the API gives no months', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ ...DASHBOARD, payback: { calculable: true, annees: 7, mois: null, libelle: '7 ans' } }));

      await expect(fetchCalculations(saved)).resolves.toMatchObject({ paybackYears: 7 });
    });

    it('falls back to the stateless calculation when the dashboard route fails', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'Installation introuvable' }, 404));
      fetchMock.mockResolvedValueOnce(jsonResponse(STATELESS));

      await expect(fetchCalculations(saved)).resolves.toEqual(STATELESS);
      expect(fetchMock.mock.calls[1][0]).toBe('http://localhost:8080/api/v1/calculations');
    });
  });

  describe('otherwise: stateless calculation route (ADR-006)', () => {
    it('posts the parameters as JSON, without a token, for an installation not on the server yet', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(STATELESS));

      await expect(fetchCalculations(local)).resolves.toEqual(STATELESS);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('http://localhost:8080/api/v1/calculations');
      expect(init?.method).toBe('POST');
      expect(init?.headers).toEqual({ 'Content-Type': 'application/json' });
      expect(JSON.parse(init?.body as string)).toEqual(toCalculationRequest(local));
    });

    it('is used when the user is not logged in', async () => {
      await logout();
      fetchMock.mockResolvedValueOnce(jsonResponse(STATELESS));

      await expect(fetchCalculations(saved)).resolves.toEqual(STATELESS);
      expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/v1/calculations');
    });

    it('replaces the results the API does not give with null', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ yieldPct: 21.05 }));

      await expect(fetchCalculations(local)).resolves.toEqual({
        yieldPct: 21.05,
        annualProductionKwh: null,
        annualSavingsEur: null,
        paybackYears: null,
        paybackLabel: null,
        monthly: [],
      });
    });

    it('fails with the HTTP status when the API answers with an error', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'Bad request' }, 400));

      await expect(fetchCalculations(local)).rejects.toThrow('API responded with status 400');
    });
  });

  it('fails when the API cannot be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    await expect(fetchCalculations(saved)).rejects.toThrow('Network request failed');
    expect(fetchMock).toHaveBeenCalledTimes(2);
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

      const promise = fetchCalculations(local);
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
      message: 'Connectez-vous pour continuer.',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks to log in again when the token is refused, and tells the app that the session expired', async () => {
    await logIn();
    const expired = jest.fn();
    const stop = onSessionExpired(expired);
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'Unauthorized' }, 401));

    await expect(createInstallation(installation)).rejects.toMatchObject({
      status: 401,
      message: 'Votre session a expiré, reconnectez-vous.',
    });

    stop();
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it('does not say the session expired for other errors, nor when nobody is logged in', async () => {
    const expired = jest.fn();
    const stop = onSessionExpired(expired);
    await expect(createInstallation(installation)).rejects.toMatchObject({ status: 401 });
    await logIn();
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'Données invalides' }, 400));
    await expect(createInstallation(installation)).rejects.toMatchObject({ status: 400 });
    stop();

    expect(expired).not.toHaveBeenCalled();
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

describe('installation of the server (FCT-12)', () => {
  const REMOTE = {
    id: 42,
    name: 'Ma maison',
    latitude: 43.95,
    longitude: 4.81,
    panelType: 'monocrystalline',
    panelCount: 10,
    peakPowerWc: 4000,
    surfaceM2: 19,
    orientation: 'S',
    tiltDeg: 30,
    createdAt: '2026-11-09T10:00:00.000Z',
  };
  const FINANCES = { installationId: 42, totalCostEur: 9000, subsidiesEur: 1000, kwhPriceEur: 0.25 };

  beforeEach(async () => {
    await logout();
    fetchMock.mockResolvedValueOnce(jsonResponse({ token: 'jwt-123', utilisateur: { email: 'kerene@exemple.fr' } }));
    await login('kerene@exemple.fr', 'soleil2026');
    fetchMock.mockReset();
  });

  it('returns null when the user has no installation on the server', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]));

    await expect(fetchRemoteInstallation(null)).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('builds the installation from the list and the finances, with the JWT of the user', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([REMOTE])).mockResolvedValueOnce(jsonResponse(FINANCES));

    const installation = await fetchRemoteInstallation(null);

    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/v1/installations');
    expect(fetchMock.mock.calls[1][0]).toBe('http://localhost:8080/api/v1/installations/42/finances');
    expect(fetchMock.mock.calls[1][1]?.headers).toMatchObject({ Authorization: 'Bearer jwt-123' });
    expect(installation).toEqual({
      id: 'remote-42',
      remoteId: 42,
      name: 'Ma maison',
      address: '',
      coordinates: { latitude: 43.95, longitude: 4.81 },
      panelType: 'monocrystalline',
      panelCount: 10,
      peakPowerWc: 4000,
      surfaceM2: 19,
      orientation: 'S',
      tiltDeg: 30,
      costEur: 9000,
      subsidiesEur: 1000,
      electricityPriceEurPerKwh: 0.25,
      createdAt: '2026-11-09T10:00:00.000Z',
      updatedAt: '2026-11-09T10:00:00.000Z',
    });
  });

  it('takes the latest installation when the device does not know any', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse([{ ...REMOTE, id: 7 }, { ...REMOTE, id: 51 }, { ...REMOTE, id: 9 }]))
      .mockResolvedValueOnce(jsonResponse(FINANCES));

    await expect(fetchRemoteInstallation(null)).resolves.toMatchObject({ remoteId: 51 });
    expect(fetchMock.mock.calls[1][0]).toBe('http://localhost:8080/api/v1/installations/51/finances');
  });

  it('keeps the installation of the device when the server has the same one', async () => {
    const local = makeInstallation({ remoteId: 42 });
    fetchMock.mockResolvedValueOnce(jsonResponse([REMOTE, { ...REMOTE, id: 60 }])).mockResolvedValueOnce(jsonResponse(FINANCES));

    await expect(fetchRemoteInstallation(local)).resolves.toBe(local);
  });

  it('takes the changes made elsewhere, and keeps the address and the id of the device', async () => {
    const local = makeInstallation({ remoteId: 42 });
    fetchMock
      .mockResolvedValueOnce(jsonResponse([{ ...REMOTE, panelCount: 12 }]))
      .mockResolvedValueOnce(jsonResponse({ ...FINANCES, totalCostEur: 11000 }));

    const installation = await fetchRemoteInstallation(local);

    expect(installation).toMatchObject({
      id: local.id,
      address: local.address,
      panelCount: 12,
      costEur: 11000,
      createdAt: local.createdAt,
    });
    expect(installation?.updatedAt).not.toBe(local.updatedAt);
  });

  it('notices a moved position', async () => {
    const local = makeInstallation({ remoteId: 42 });
    fetchMock.mockResolvedValueOnce(jsonResponse([{ ...REMOTE, latitude: 44.1 }])).mockResolvedValueOnce(jsonResponse(FINANCES));

    await expect(fetchRemoteInstallation(local)).resolves.toMatchObject({ coordinates: { latitude: 44.1, longitude: 4.81 } });
  });

  it('counts the finances not entered yet as 0', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse([REMOTE]))
      .mockResolvedValueOnce(jsonResponse({ installationId: 42, totalCostEur: null, subsidiesEur: null, kwhPriceEur: null }));

    await expect(fetchRemoteInstallation(null)).resolves.toMatchObject({
      costEur: 0,
      subsidiesEur: 0,
      electricityPriceEurPerKwh: 0,
    });
  });

  it('fails when the user is not logged in, without calling the API', async () => {
    await logout();

    await expect(fetchRemoteInstallation(null)).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('deletes the installation on the server', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(deleteRemoteInstallation(42)).resolves.toBeUndefined();

    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/v1/installations/42');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('DELETE');
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer jwt-123' });
  });
});

describe('monthly consumption (FCT-40)', () => {
  const CONSUMPTION = { installationId: 42, source: 'simulee', monthlyKwh: Array(12).fill(100), annualKwh: 1200 };

  beforeEach(async () => {
    await logout();
    fetchMock.mockResolvedValueOnce(jsonResponse({ token: 'jwt-123', utilisateur: { email: 'kerene@exemple.fr' } }));
    await login('kerene@exemple.fr', 'soleil2026');
    fetchMock.mockReset();
  });

  it('reads the consumption of the installation with the JWT of the user', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(CONSUMPTION));

    await expect(fetchConsumption(42)).resolves.toMatchObject({ source: 'simulee', annualKwh: 1200 });

    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/v1/installations/42/consommation');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('GET');
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer jwt-123' });
  });

  it('saves the 12 monthly values', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ ...CONSUMPTION, source: 'saisie' }));

    await expect(saveConsumption(42, Array(12).fill(100))).resolves.toMatchObject({ source: 'saisie' });

    expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ monthlyKwh: Array(12).fill(100) });
  });
});

describe('weather (FCT-20 to FCT-23)', () => {
  beforeEach(async () => {
    await logout();
    fetchMock.mockResolvedValueOnce(jsonResponse({ token: 'jwt-123', utilisateur: { email: 'kerene@exemple.fr' } }));
    await login('kerene@exemple.fr', 'soleil2026');
    fetchMock.mockReset();
  });

  it('reads the weather of the installation with the JWT of the user', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ installationId: 42, updatedAt: '2026-12-14T10:00:00Z', stale: false, days: [] }));

    await expect(fetchWeather(42)).resolves.toMatchObject({ stale: false, days: [] });

    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/v1/installations/42/meteo');
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer jwt-123' });
  });

  it('saves the values typed for a day', async () => {
    const body = { sunshineKwhM2: 4.5, cloudCoverPercent: null, temperatureMaxC: 12, temperatureMinC: null };
    fetchMock.mockResolvedValueOnce(jsonResponse({ ...body, date: '2026-12-15', manual: true }));

    await expect(saveManualWeather(42, '2026-12-15', body)).resolves.toMatchObject({ manual: true });

    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/v1/installations/42/meteo/2026-12-15');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual(body);
  });

  it('gives back the automatic forecast of a day', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(clearManualWeather(42, '2026-12-15')).resolves.toBeUndefined();

    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/v1/installations/42/meteo/2026-12-15');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('DELETE');
  });
});

describe('account (FCT-04, FCT-05, FCT-06)', () => {
  const PROFILE = { id: 1, nom: 'Kerene', email: 'kerene@exemple.fr', creeLe: '2026-11-01T10:00:00Z', role: 'CLIENT' };

  beforeEach(async () => {
    await logout();
    fetchMock.mockResolvedValueOnce(jsonResponse({ token: 'jwt-123', utilisateur: { email: 'kerene@exemple.fr' } }));
    await login('kerene@exemple.fr', 'soleil2026');
    fetchMock.mockReset();
  });

  it('reads the profile with the JWT of the user', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(PROFILE));

    await expect(fetchProfile()).resolves.toEqual(PROFILE);

    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/v1/utilisateurs/me');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('GET');
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer jwt-123' });
  });

  it('changes the name and the e-mail, without the spaces around them', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(PROFILE));

    await updateProfile(' Kerene ', ' kerene@exemple.fr ');

    expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ nom: 'Kerene', email: 'kerene@exemple.fr' });
  });

  it('says when the e-mail already belongs to another account', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'Cet e-mail est déjà utilisé' }, 409));

    await expect(updateProfile('Kerene', 'autre@exemple.fr')).rejects.toMatchObject({
      status: 409,
      message: 'Cet e-mail est déjà utilisé',
    });
  });

  it('deletes the account, confirmed by the password', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(deleteAccount('soleil2026')).resolves.toBeUndefined();

    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/v1/utilisateurs/me');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('DELETE');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ motDePasse: 'soleil2026' });
  });

  it('says when the password is wrong', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'Mot de passe incorrect' }, 403));

    await expect(deleteAccount('mauvais')).rejects.toMatchObject({ status: 403, message: 'Mot de passe incorrect' });
  });

  it('exports the personal data', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ account: { id: 1 }, installations: [] }));

    await expect(exportPersonalData()).resolves.toEqual({ account: { id: 1 }, installations: [] });

    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/v1/utilisateurs/me/export');
  });
});

describe('production history (FCT-32)', () => {
  it('reads the history of the installation with the JWT of the user', async () => {
    await logout();
    fetchMock.mockResolvedValueOnce(jsonResponse({ token: 'jwt-123', utilisateur: { email: 'kerene@exemple.fr' } }));
    await login('kerene@exemple.fr', 'soleil2026');
    fetchMock.mockReset();
    const history = { installationId: 42, totalProductionKwh: 3000, monthly: [], daily: [] };
    fetchMock.mockResolvedValueOnce(jsonResponse(history));

    await expect(fetchProductionHistory(42)).resolves.toEqual(history);

    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/v1/installations/42/historique');
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer jwt-123' });
  });
});
