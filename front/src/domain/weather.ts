import { parseFrenchNumber } from './calculations';

// Weather of the installation (FCT-20, FCT-22) and manual entry for a day (FCT-23).

export interface WeatherDay {
  /** ISO date, e.g. "2026-12-14". */
  date: string;
  sunshineKwhM2: number;
  cloudCoverPercent: number | null;
  temperatureMaxC: number | null;
  temperatureMinC: number | null;
  /** The user typed these values: they replace the forecast for that day. */
  manual: boolean;
}

/** The values the user types for a day, as text. Only the sunshine is required. */
export interface WeatherForm {
  sunshineKwhM2: string;
  cloudCoverPercent: string;
  temperatureMaxC: string;
  temperatureMinC: string;
}

export type WeatherFormErrors = Partial<Record<keyof WeatherForm, string>>;

/** Body of PUT /installations/{id}/meteo/{date}. */
export interface ManualWeather {
  sunshineKwhM2: number;
  cloudCoverPercent: number | null;
  temperatureMaxC: number | null;
  temperatureMinC: number | null;
}

const isBlank = (raw: string) => raw.trim() === '';

function checkRange(raw: string, label: string, min: number, max: number, unit: string, optional: boolean): string | undefined {
  if (isBlank(raw)) {
    return optional ? undefined : `${label} est obligatoire.`;
  }
  const value = parseFrenchNumber(raw);
  if (Number.isNaN(value)) {
    return `${label} doit être un nombre.`;
  }
  if (value < min || value > max) {
    return `${label} doit être entre ${min} et ${max} ${unit}.`;
  }
  return undefined;
}

/** Same limits as the API (FCT-23). Returns an empty object when valid. */
export function validateWeather(form: WeatherForm): WeatherFormErrors {
  const errors: WeatherFormErrors = {};
  const sunshine = checkRange(form.sunshineKwhM2, 'L’ensoleillement', 0, 12, 'kWh/m²', false);
  const cloud = checkRange(form.cloudCoverPercent, 'La couverture nuageuse', 0, 100, '%', true);
  const max = checkRange(form.temperatureMaxC, 'La température max', -60, 60, '°C', true);
  const min = checkRange(form.temperatureMinC, 'La température min', -60, 60, '°C', true);
  if (sunshine) errors.sunshineKwhM2 = sunshine;
  if (cloud) errors.cloudCoverPercent = cloud;
  if (max) errors.temperatureMaxC = max;
  if (min) errors.temperatureMinC = min;
  if (!max && !min && !isBlank(form.temperatureMaxC) && !isBlank(form.temperatureMinC)) {
    if (parseFrenchNumber(form.temperatureMinC) > parseFrenchNumber(form.temperatureMaxC)) {
      errors.temperatureMinC = 'La température min ne peut pas dépasser la température max.';
    }
  }
  return errors;
}

/** The body for the API. Only call it on a form that passed validateWeather. */
export function toManualWeather(form: WeatherForm): ManualWeather {
  const optional = (raw: string) => (isBlank(raw) ? null : parseFrenchNumber(raw));
  return {
    sunshineKwhM2: parseFrenchNumber(form.sunshineKwhM2),
    cloudCoverPercent: optional(form.cloudCoverPercent),
    temperatureMaxC: optional(form.temperatureMaxC),
    temperatureMinC: optional(form.temperatureMinC),
  };
}

const typed = (value: number | null) => (value === null ? '' : String(value).replace('.', ','));

/** The form of a day, to edit its values. */
export function toWeatherForm(day: WeatherDay): WeatherForm {
  return {
    sunshineKwhM2: typed(day.sunshineKwhM2),
    cloudCoverPercent: typed(day.cloudCoverPercent),
    temperatureMaxC: typed(day.temperatureMaxC),
    temperatureMinC: typed(day.temperatureMinC),
  };
}

/** Local date as "YYYY-MM-DD". */
export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** "Aujourd’hui" for today, otherwise e.g. "mar. 15 déc.". */
export function formatDay(isoDate: string, today: Date = new Date()): string {
  if (isoDate === toIsoDate(today)) {
    return 'Aujourd’hui';
  }
  return new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).format(
    new Date(`${isoDate}T12:00:00`),
  );
}
