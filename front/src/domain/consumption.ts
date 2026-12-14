import { parseFrenchNumber } from './calculations';

// Monthly electricity consumption of the home, in kWh (used for the savings of the dashboard).

export const MONTHS = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
] as const;

/** Error of each month typed by the user (undefined when the month is valid). */
export function validateConsumption(values: string[]): (string | undefined)[] {
  return values.map((raw) => {
    const value = parseFrenchNumber(raw);
    if (Number.isNaN(value)) {
      return 'Indiquez la consommation de ce mois (un nombre).';
    }
    if (value < 0) {
      return 'La consommation ne peut pas être négative.';
    }
    return undefined;
  });
}

/** The 12 values as numbers, for the API. Only call it on values that passed validateConsumption. */
export function parseConsumption(values: string[]): number[] {
  return values.map(parseFrenchNumber);
}

/** A kWh value as typed in a field: "105.5" -> "105,5". */
export function formatConsumptionInput(kwh: number): string {
  return String(kwh).replace('.', ',');
}
