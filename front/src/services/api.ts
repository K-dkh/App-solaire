import { ORIENTATIONS } from '../domain/panelTypes';
import type { Installation, Orientation, PanelTypeId } from '../domain/types';
import type { ProductionHistory } from '../domain/production';
import type { ManualWeather, WeatherDay } from '../domain/weather';
import { loadSession, notifySessionExpired } from './auth';
import { API_URL } from './config';

export { API_URL };

const TIMEOUT_MS = 5000;
// The dashboard asks the API for the yearly production, which the API gets from an external service (PVGIS).
const DASHBOARD_TIMEOUT_MS = 15000;

/** Error answered by the API: carries the HTTP status and the per-field messages (HTTP 400). */
export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string>;

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

/** Production and savings of one month (1 = January), used to sum a period chosen by the user (FCT-23). */
export interface CalculationMonth {
  month: number;
  productionKwh: number;
  savingsEur: number | null;
}

/** Results the dashboard expects from POST /api/v1/calculations (FCT-30, FCT-31, FCT-23, FCT-24). */
export interface CalculationResult {
  yieldPct: number | null;
  annualProductionKwh: number | null;
  annualSavingsEur: number | null;
  paybackYears: number | null;
  /** Payback written by the API, e.g. "10 ans et 7 mois" or "Déjà rentabilisé". */
  paybackLabel?: string | null;
  monthly?: CalculationMonth[];
}

/** Answer of GET /api/v1/installations/{id}/tableau-de-bord. A block is null when the API could not compute it. */
interface DashboardReply {
  panelEfficiencyPercent?: number | null;
  annualProductionKwh?: number | null;
  annualSavingsEur?: number | null;
  payback?: { calculable: boolean; annees: number | null; mois: number | null; libelle?: string | null } | null;
  monthly?: CalculationMonth[] | null;
}

/**
 * Request body of POST /api/v1/calculations. ADR-006: the API stores nothing, it only
 * computes from the parameters it receives. No name and no address are sent.
 */
export function toCalculationRequest(installation: Installation) {
  return {
    latitude: installation.coordinates?.latitude ?? null,
    longitude: installation.coordinates?.longitude ?? null,
    panelType: installation.panelType,
    panelCount: installation.panelCount,
    peakPowerWc: installation.peakPowerWc,
    surfaceM2: installation.surfaceM2,
    azimuthDeg: ORIENTATIONS.find((o) => o.id === installation.orientation)?.azimuthDeg ?? 180,
    tiltDeg: installation.tiltDeg,
    costEur: installation.costEur,
    subsidiesEur: installation.subsidiesEur,
    electricityPriceEurPerKwh: installation.electricityPriceEurPerKwh,
  };
}

/** Dashboard of an installation saved on the server: uses the consumption typed by the user (FCT-40). */
async function fetchDashboard(remoteId: number): Promise<CalculationResult> {
  const data = await authorizedRequest<DashboardReply>(
    'GET',
    `/installations/${remoteId}/tableau-de-bord`,
    undefined,
    DASHBOARD_TIMEOUT_MS,
  );
  const payback = data.payback;
  return {
    yieldPct: data.panelEfficiencyPercent ?? null,
    annualProductionKwh: data.annualProductionKwh ?? null,
    annualSavingsEur: data.annualSavingsEur ?? null,
    paybackYears: payback?.calculable && payback.annees != null ? payback.annees + (payback.mois ?? 0) / 12 : null,
    paybackLabel: payback?.libelle ?? null,
    monthly: data.monthly ?? [],
  };
}

/** Stateless calculation (ADR-006): works without an account, with a consumption estimated for 2 people. */
async function fetchStatelessCalculations(installation: Installation): Promise<CalculationResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DASHBOARD_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_URL}/api/v1/calculations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(toCalculationRequest(installation)),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`API responded with status ${response.status}`);
    }
    const data = (await response.json()) as Partial<CalculationResult>;
    return {
      yieldPct: data.yieldPct ?? null,
      annualProductionKwh: data.annualProductionKwh ?? null,
      annualSavingsEur: data.annualSavingsEur ?? null,
      paybackYears: data.paybackYears ?? null,
      paybackLabel: data.paybackLabel ?? null,
      monthly: data.monthly ?? [],
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Dashboard figures (FCT-30, FCT-31, FCT-23, FCT-24, FCT-44). An installation saved on the server
 * is read from its dashboard route; otherwise, or if that route fails (not logged in, session
 * expired, installation of another account), the stateless route computes them. Fails only when
 * the API cannot be reached: the dashboard then shows the values computed on the device.
 */
export async function fetchCalculations(installation: Installation): Promise<CalculationResult> {
  if (installation.remoteId !== undefined && (await loadSession()) !== null) {
    try {
      return await fetchDashboard(installation.remoteId);
    } catch {
      // Fall back to the stateless calculation below.
    }
  }
  return fetchStatelessCalculations(installation);
}

/** Request body of POST /api/v1/installations (FCT-07, FCT-08). The finances have their own route. */
export function toInstallationRequest(installation: Installation) {
  return {
    name: installation.name,
    latitude: installation.coordinates?.latitude ?? null,
    longitude: installation.coordinates?.longitude ?? null,
    panelType: installation.panelType,
    panelCount: installation.panelCount,
    peakPowerWc: installation.peakPowerWc,
    surfaceM2: installation.surfaceM2,
    orientation: installation.orientation,
    tiltDeg: Math.round(installation.tiltDeg),
  };
}

/** Request body of PUT /api/v1/installations/{id}/finances (FCT-10). */
export function toFinancesRequest(installation: Installation) {
  return {
    totalCostEur: installation.costEur,
    subsidiesEur: installation.subsidiesEur,
    kwhPriceEur: installation.electricityPriceEurPerKwh,
  };
}

/**
 * Calls the API as the logged-in user (Authorization: Bearer <JWT>). Throws an ApiError when the
 * user is not logged in or when the API answers with an error (400: invalid data, 401: session
 * expired, 404: unknown installation), and any other error when the API is unreachable.
 */
async function authorizedRequest<T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
  timeoutMs = TIMEOUT_MS,
): Promise<T> {
  const session = await loadSession();
  if (!session) {
    throw new ApiError(401, 'Connectez-vous pour continuer.');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${API_URL}/api/v1${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      if (response.status === 401) {
        notifySessionExpired();
      }
      const error = (await response.json().catch(() => null)) as {
        message?: string;
        fieldErrors?: Record<string, string>;
      } | null;
      throw new ApiError(
        response.status,
        response.status === 401
          ? 'Votre session a expiré, reconnectez-vous.'
          : (error?.message ?? `L'API a répondu avec le statut ${response.status}`),
        error?.fieldErrors ?? {},
      );
    }
    if (response.status === 204) {
      return undefined as T;
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/** FCT-07, FCT-08: saves the installation on the server for the logged-in user. */
export function createInstallation(installation: Installation): Promise<{ id: number }> {
  return authorizedRequest('POST', '/installations', toInstallationRequest(installation));
}

/** FCT-13: sends the changes of an installation already saved on the server (same body as the creation). */
export async function updateInstallation(remoteId: number, installation: Installation): Promise<void> {
  await authorizedRequest('PUT', `/installations/${remoteId}`, toInstallationRequest(installation));
}

/** FCT-10: saves the cost, the subsidies and the electricity price of a saved installation. */
export async function saveFinances(remoteId: number, installation: Installation): Promise<void> {
  await authorizedRequest('PUT', `/installations/${remoteId}/finances`, toFinancesRequest(installation));
}

/** Answer of GET /api/v1/installations: no address (only a position rounded to ~1 km) and no finances. */
interface InstallationReply {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  panelType: PanelTypeId;
  panelCount: number;
  peakPowerWc: number;
  surfaceM2: number;
  orientation: Orientation;
  tiltDeg: number;
  createdAt: string;
}

/** Answer of GET /api/v1/installations/{id}/finances: each value is null until the user enters it. */
interface FinancesReply {
  totalCostEur?: number | null;
  subsidiesEur?: number | null;
  kwhPriceEur?: number | null;
}

/**
 * FCT-12: reads the user's installation on the server, which is the source of truth.
 * The address is never sent to the server (GDPR): it is taken from the copy kept on the device,
 * and stays empty on a new device. The app handles one installation: the one already known on
 * this device, otherwise the latest one. Returns `local` itself when nothing changed, and null
 * when the user has no installation on the server.
 */
export async function fetchRemoteInstallation(local: Installation | null): Promise<Installation | null> {
  const list = await authorizedRequest<InstallationReply[]>('GET', '/installations');
  const remote = list.find((item) => item.id === local?.remoteId) ?? list.reduce<InstallationReply | null>(
    (latest, item) => (latest === null || item.id > latest.id ? item : latest),
    null,
  );
  if (remote === null) {
    return null;
  }
  const finances = await authorizedRequest<FinancesReply>('GET', `/installations/${remote.id}/finances`);
  const known = local?.remoteId === remote.id ? local : null;
  const merged: Installation = {
    id: known?.id ?? `remote-${remote.id}`,
    remoteId: remote.id,
    name: remote.name,
    address: known?.address ?? '',
    coordinates: { latitude: remote.latitude, longitude: remote.longitude },
    panelType: remote.panelType,
    panelCount: remote.panelCount,
    peakPowerWc: remote.peakPowerWc,
    surfaceM2: remote.surfaceM2,
    orientation: remote.orientation,
    tiltDeg: remote.tiltDeg,
    costEur: finances.totalCostEur ?? 0,
    subsidiesEur: finances.subsidiesEur ?? 0,
    electricityPriceEurPerKwh: finances.kwhPriceEur ?? 0,
    createdAt: remote.createdAt,
    updatedAt: known?.updatedAt ?? remote.createdAt,
  };
  if (known === null) {
    return merged;
  }
  // Same content as on the device: keep the device copy, so nothing is recalculated for nothing.
  const fields = [
    'name', 'panelType', 'panelCount', 'peakPowerWc', 'surfaceM2', 'orientation', 'tiltDeg',
    'costEur', 'subsidiesEur', 'electricityPriceEurPerKwh',
  ] as const;
  const unchanged =
    fields.every((field) => known[field] === merged[field]) &&
    known.coordinates?.latitude === remote.latitude &&
    known.coordinates?.longitude === remote.longitude;
  return unchanged ? known : { ...merged, updatedAt: new Date().toISOString() };
}

/** Deletes the installation and its data on the server. */
export async function deleteRemoteInstallation(remoteId: number): Promise<void> {
  await authorizedRequest('DELETE', `/installations/${remoteId}`);
}

/** Monthly consumption of the home: typed by the user ("saisie") or estimated from the household ("simulee"). */
export interface Consumption {
  source: 'saisie' | 'simulee';
  monthlyKwh: number[];
  annualKwh: number;
}

/** FCT-40: reads the monthly consumption of an installation (an estimate while the user has not typed any). */
export function fetchConsumption(remoteId: number): Promise<Consumption> {
  return authorizedRequest('GET', `/installations/${remoteId}/consommation`);
}

/** FCT-40: saves the 12 monthly values (January to December), in kWh. */
export function saveConsumption(remoteId: number, monthlyKwh: number[]): Promise<Consumption> {
  return authorizedRequest('PUT', `/installations/${remoteId}/consommation`, { monthlyKwh });
}

/** Weather of an installation: today and the next days, with the date of the last update. */
export interface Weather {
  /** ISO instant of the last update of the forecast. */
  updatedAt: string;
  /** The weather service did not answer: these are the last values the API knows. */
  stale: boolean;
  days: WeatherDay[];
}

/** FCT-20, FCT-22: weather of the day and forecast of the next 7 days. */
export function fetchWeather(remoteId: number): Promise<Weather> {
  return authorizedRequest('GET', `/installations/${remoteId}/meteo`);
}

/** FCT-23: replaces the forecast of a day (ISO date, today to +6 days) by the values typed by the user. */
export function saveManualWeather(remoteId: number, date: string, weather: ManualWeather): Promise<WeatherDay> {
  return authorizedRequest('PUT', `/installations/${remoteId}/meteo/${date}`, weather);
}

/** FCT-23: gives back the automatic forecast for a day. */
export async function clearManualWeather(remoteId: number, date: string): Promise<void> {
  await authorizedRequest('DELETE', `/installations/${remoteId}/meteo/${date}`);
}

/** FCT-32: simulated production of the last 12 months (the archive of the weather can be slow to answer). */
export function fetchProductionHistory(remoteId: number): Promise<ProductionHistory> {
  return authorizedRequest('GET', `/installations/${remoteId}/historique`, undefined, DASHBOARD_TIMEOUT_MS);
}

/** The account of the logged-in user (FCT-04). */
export interface Profile {
  id: number;
  nom: string;
  email: string;
  creeLe: string;
  role: string;
}

/** FCT-04: reads the profile. */
export function fetchProfile(): Promise<Profile> {
  return authorizedRequest('GET', '/utilisateurs/me');
}

/** FCT-04: changes the name and the e-mail (the e-mail must not belong to another account: 409). */
export function updateProfile(nom: string, email: string): Promise<Profile> {
  return authorizedRequest('PUT', '/utilisateurs/me', { nom: nom.trim(), email: email.trim() });
}

/** FCT-05: deletes the account, its installations and their data for good. The password confirms it (403 if wrong). */
export async function deleteAccount(password: string): Promise<void> {
  await authorizedRequest('DELETE', '/utilisateurs/me', { motDePasse: password });
}

/** FCT-06: every personal data of the account (GDPR right of access), as the API sends it. */
export function exportPersonalData(): Promise<unknown> {
  return authorizedRequest('GET', '/utilisateurs/me/export');
}
