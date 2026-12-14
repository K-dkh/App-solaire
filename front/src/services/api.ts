import type { Installation } from '../domain/types';
import { loadSession } from './auth';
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

/** What the screens show on the dashboard (FCT-31, FCT-42, FCT-43, FCT-44). */
export interface CalculationResult {
  yieldPct: number | null;
  annualProductionKwh: number | null;
  annualSavingsEur: number | null;
  paybackYears: number | null;
}

/** Answer of GET /api/v1/installations/{id}/tableau-de-bord. A block is null when the API could not compute it. */
interface DashboardReply {
  panelEfficiencyPercent?: number | null;
  annualProductionKwh?: number | null;
  annualSavingsEur?: number | null;
  payback?: { calculable: boolean; annees: number | null; mois: number | null } | null;
}

/**
 * Asks the API for the dashboard figures of an installation already saved on the server.
 * Fails when the installation has no server id yet, when the user is not logged in or when the
 * API cannot be reached: the dashboard then falls back to the values computed on the device.
 */
export async function fetchCalculations(installation: Installation): Promise<CalculationResult> {
  if (installation.remoteId === undefined) {
    throw new Error("L'installation n'est pas encore enregistrée sur le serveur");
  }
  const data = await authorizedRequest<DashboardReply>(
    'GET',
    `/installations/${installation.remoteId}/tableau-de-bord`,
    undefined,
    DASHBOARD_TIMEOUT_MS,
  );
  const payback = data.payback;
  return {
    yieldPct: data.panelEfficiencyPercent ?? null,
    annualProductionKwh: data.annualProductionKwh ?? null,
    annualSavingsEur: data.annualSavingsEur ?? null,
    paybackYears: payback?.calculable && payback.annees != null ? payback.annees + (payback.mois ?? 0) / 12 : null,
  };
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
  method: 'GET' | 'POST' | 'PUT',
  path: string,
  body?: unknown,
  timeoutMs = TIMEOUT_MS,
): Promise<T> {
  const session = await loadSession();
  if (!session) {
    throw new ApiError(401, 'Connectez-vous pour enregistrer votre installation.');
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

/** FCT-13: sends the changes of an installation already saved on the server (same body as the creation). */
export async function updateInstallation(remoteId: number, installation: Installation): Promise<void> {
  await authorizedRequest('PUT', `/installations/${remoteId}`, toInstallationRequest(installation));
}

/** FCT-10: saves the cost, the subsidies and the electricity price of a saved installation. */
export async function saveFinances(remoteId: number, installation: Installation): Promise<void> {
  await authorizedRequest('PUT', `/installations/${remoteId}/finances`, toFinancesRequest(installation));
}
