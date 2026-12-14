import { ORIENTATIONS } from '../domain/panelTypes';
import type { Installation } from '../domain/types';
import { loadSession } from './auth';
import { API_URL } from './config';

export { API_URL };

const TIMEOUT_MS = 5000;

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

/** Results the dashboard expects from the API (FCT-31, FCT-42, FCT-43). */
export interface CalculationResult {
  yieldPct: number | null;
  annualProductionKwh: number | null;
  annualSavingsEur: number | null;
  paybackYears: number | null;
}

/**
 * Request body sent to the API. ADR-006: the API stores nothing, it only
 * computes from the parameters it receives. No name and no address are sent.
 *
 * PROVISIONAL CONTRACT: field names and the endpoint below must be checked
 * with Sheinez against the Swagger documentation of the API (S1-03).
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

export async function fetchCalculations(installation: Installation): Promise<CalculationResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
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
    };
  } finally {
    clearTimeout(timer);
  }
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
async function authorizedRequest<T>(method: 'POST' | 'PUT', path: string, body: unknown): Promise<T> {
  const session = await loadSession();
  if (!session) {
    throw new ApiError(401, 'Connectez-vous pour enregistrer votre installation.');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${API_URL}/api/v1${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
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
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/** FCT-07, FCT-08: saves the installation on the server for the logged-in user. */
export function createInstallation(installation: Installation): Promise<{ id: number }> {
  return authorizedRequest('POST', '/installations', toInstallationRequest(installation));
}

/** FCT-10: saves the cost, the subsidies and the electricity price of a saved installation. */
export async function saveFinances(remoteId: number, installation: Installation): Promise<void> {
  await authorizedRequest('PUT', `/installations/${remoteId}/finances`, toFinancesRequest(installation));
}
