import { jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { renderRouter } from 'expo-router/testing-library';

import type { HistoryDay, ProductionHistory } from '../../domain/production';
import type { Installation } from '../../domain/types';
import { toIsoDate } from '../../domain/weather';
import type { WeatherDay } from '../../domain/weather';
import type { CalculationResult } from '../../services/api';
import { saveInstallation } from '../../storage/installationStorage';

export const API_RESULT: CalculationResult = {
  yieldPct: 21.05,
  annualProductionKwh: 4800,
  annualSavingsEur: 1050,
  paybackYears: 8.5,
  // 87.50 € saved every month: 1050 € a year.
  monthly: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, productionKwh: 400, savingsEur: 87.5 })),
};

interface RenderAppOptions {
  /** Installation already saved on the device before the app starts. */
  installation?: Installation;
  /** Answer of the API, or "offline" when it cannot be reached. */
  api?: CalculationResult | 'offline' | 'expired';
  /** The user is logged in: the dashboard can then ask the API (JWT saved on the device). */
  loggedIn?: boolean;
  /** Answer of the consumption route (an estimate by default). */
  /** Answer of the weather route (a forecast of 7 days by default). */
  weather?: ReturnType<typeof makeWeather>;
  /** Answer of the history route. */
  history?: ProductionHistory;
  consumption?: typeof SIMULATED_CONSUMPTION | { source: string; monthlyKwh: number[]; annualKwh: number };
}

/** Estimated consumption the API answers while the user has typed nothing (January to December, kWh). */
export const SIMULATED_CONSUMPTION = {
  source: 'simulee',
  monthlyKwh: [420, 380, 360, 320, 300, 280, 280, 280, 300, 320, 360, 400],
  annualKwh: 4000,
};

/** The account of the logged-in user, as the API answers it. */
export const PROFILE = { id: 1, nom: 'Kerene', email: 'kerene@exemple.fr', creeLe: '2026-11-01T10:00:00Z', role: 'CLIENT' };

/** The personal data export, as the API answers it. */
export const EXPORT = {
  exportedAt: '2026-12-14T15:00:00Z',
  account: { id: 1, email: 'kerene@exemple.fr', nom: 'Kerene', role: 'CLIENT', gdprConsent: true },
  installations: [],
};

/** A forecast of 7 days starting today, as the API answers it. */
export function makeWeather(overrides: Partial<{ stale: boolean; days: WeatherDay[] }> = {}) {
  const days: WeatherDay[] = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() + index);
    return {
      date: toIsoDate(date),
      sunshineKwhM2: 4.5 + index / 10,
      cloudCoverPercent: 30 + index,
      temperatureMaxC: 12 + index,
      temperatureMinC: 3 + index,
      manual: false,
    };
  });
  return { installationId: 42, updatedAt: new Date().toISOString(), stale: false, days, ...overrides };
}

/**
 * A history of 365 days (from 2025-12-01 to 2026-11-30), as the API answers it.
 * Each day produces 1 to 10 kWh, in a cycle of 7 days: the best day of the year is a "+6" day, e.g. 2025-12-07.
 */
export function makeHistory(): ProductionHistory {
  const daily: HistoryDay[] = Array.from({ length: 365 }, (_, index) => {
    const date = new Date(Date.UTC(2025, 11, 1 + index)).toISOString().slice(0, 10);
    const productionKwh = 1 + (index % 7) * 1.5;
    return { date, sunshineKwhM2: productionKwh / 2, productionKwh };
  });
  const totals = new Map<string, number>();
  for (const day of daily) {
    totals.set(day.date.slice(0, 7), (totals.get(day.date.slice(0, 7)) ?? 0) + day.productionKwh);
  }
  return {
    installationId: 42,
    from: daily[0].date,
    to: daily[364].date,
    totalProductionKwh: daily.reduce((sum, day) => sum + day.productionKwh, 0),
    monthly: [...totals].map(([month, productionKwh]) => ({ month, productionKwh })),
    daily,
  };
}

/** What the API stores of an installation: no address, a position rounded to ~1 km. */
function toServerInstallation(installation: Installation) {
  return {
    id: installation.remoteId,
    name: installation.name,
    latitude: installation.coordinates?.latitude,
    longitude: installation.coordinates?.longitude,
    panelType: installation.panelType,
    panelCount: installation.panelCount,
    peakPowerWc: installation.peakPowerWc,
    surfaceM2: installation.surfaceM2,
    orientation: installation.orientation,
    tiltDeg: installation.tiltDeg,
    createdAt: installation.createdAt,
  };
}

/** The answer of GET /installations/{id}/tableau-de-bord that gives these figures. */
function toDashboardReply(result: CalculationResult) {
  const years = result.paybackYears;
  return {
    installationId: 42,
    name: 'Ma maison',
    panelEfficiencyPercent: result.yieldPct,
    annualProductionKwh: result.annualProductionKwh,
    annualSavingsEur: result.annualSavingsEur,
    payback:
      years === null
        ? result.paybackLabel
          ? { calculable: false, annees: null, mois: null, libelle: result.paybackLabel }
          : null
        : {
            calculable: true,
            annees: Math.floor(years),
            mois: Math.round((years % 1) * 12),
            libelle: result.paybackLabel ?? '',
          },
    monthly: result.monthly ?? [],
    missing: [],
  };
}

/**
 * Starts the whole app (real routes of src/app) at the given URL.
 * The device storage is emptied first and the API is replaced by a mock of fetch.
 */
export async function renderApp(
  initialUrl: string,
  { installation, api = API_RESULT, loggedIn = false, consumption = SIMULATED_CONSUMPTION, weather = makeWeather(), history = makeHistory() }: RenderAppOptions = {},
) {
  await AsyncStorage.clear();
  if (loggedIn) {
    await AsyncStorage.setItem('app-solaire/session/v1', JSON.stringify({ email: 'kerene@exemple.fr', token: 'jwt-123' }));
  }
  if (installation) {
    await saveInstallation(installation);
  }

  // The mock answers like the API: the list of installations and their finances (the server copy is the
  // saved installation, when it has a server id), the dashboard figures (dashboard route and stateless
  // calculation route) and the deletion.
  const json = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
  const fetchMock = jest.fn<typeof fetch>((input, init) => {
    if (api === 'offline') {
      return Promise.reject(new TypeError('Network request failed'));
    }
    if (api === 'expired') {
      return Promise.resolve(new Response(null, { status: 401 }));
    }
    const url = String(input);
    if (url.endsWith('/historique')) {
      return json(history);
    }
    if (url.endsWith('/meteo')) {
      return json(weather);
    }
    if (url.includes('/meteo/') && init?.method === 'PUT') {
      return json({ ...JSON.parse(String(init.body)), date: url.split('/meteo/')[1], manual: true });
    }
    if (url.endsWith('/consommation')) {
      if (init?.method === 'PUT') {
        const monthlyKwh = (JSON.parse(String(init.body)) as { monthlyKwh: number[] }).monthlyKwh;
        return json({ source: 'saisie', monthlyKwh, annualKwh: monthlyKwh.reduce((a, b) => a + b, 0) });
      }
      return json(consumption);
    }
    if (url.endsWith('/utilisateurs/me/export')) {
      return json(EXPORT);
    }
    if (url.endsWith('/utilisateurs/me') && init?.method !== 'DELETE') {
      return json(init?.method === 'PUT' ? { ...PROFILE, ...JSON.parse(String(init.body)) } : PROFILE);
    }
    if (init?.method === 'DELETE') {
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    if (url.endsWith('/api/v1/calculations')) {
      return json(api);
    }
    if (url.endsWith('/tableau-de-bord')) {
      return json(toDashboardReply(api as CalculationResult));
    }
    if (url.endsWith('/finances') && installation?.remoteId !== undefined) {
      return json({
        installationId: installation.remoteId,
        totalCostEur: installation.costEur,
        subsidiesEur: installation.subsidiesEur,
        kwhPriceEur: installation.electricityPriceEurPerKwh,
      });
    }
    if (url.endsWith('/api/v1/installations')) {
      return json(installation?.remoteId === undefined ? [] : [toServerInstallation(installation)]);
    }
    return Promise.resolve(new Response('{}', { status: 404 }));
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;

  const result = await renderRouter('./src/app', { initialUrl });
  return { ...result, fetchMock };
}
