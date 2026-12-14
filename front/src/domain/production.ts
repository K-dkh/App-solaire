// FCT-32 / FCT-33: production history of the installation, shown by day, month and year.

export interface HistoryDay {
  /** ISO date. */
  date: string;
  sunshineKwhM2: number;
  productionKwh: number;
}

export interface HistoryMonth {
  /** "YYYY-MM". */
  month: string;
  productionKwh: number;
}

/** The production of the last 12 months, simulated by the API from the past weather. */
export interface ProductionHistory {
  installationId: number;
  from: string;
  to: string;
  totalProductionKwh: number;
  monthly: HistoryMonth[];
  daily: HistoryDay[];
}

export type Period = 'day' | 'month' | 'year';

export const PERIODS: { id: Period; label: string }[] = [
  { id: 'day', label: 'Jour' },
  { id: 'month', label: 'Mois' },
  { id: 'year', label: 'Année' },
];

/** A bar of a chart. */
export interface Bar {
  key: string;
  /** Short text under the bar. */
  label: string;
  value: number;
  /** What the bar stands for, e.g. "lun. 8 déc.". */
  description: string;
}

/** The chart of the days shows the last month. */
export const DAYS_SHOWN = 30;

const fromIso = (isoDate: string) => new Date(`${isoDate}T12:00:00`);

/** "lun. 8 déc." */
export function describeDay(isoDate: string): string {
  return new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).format(fromIso(isoDate));
}

/** "mars 2026" (or "mars" with `short`). */
export function describeMonth(month: string, short = false): string {
  const [year, number] = month.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', short ? { month: 'short' } : { month: 'long', year: 'numeric' }).format(
    new Date(year, number - 1, 1),
  );
}

/** The last 30 days, oldest first. */
export function dayBars(history: ProductionHistory): Bar[] {
  return history.daily.slice(-DAYS_SHOWN).map((day) => ({
    key: day.date,
    label: String(Number(day.date.slice(8, 10))),
    value: day.productionKwh,
    description: describeDay(day.date),
  }));
}

/** The 12 months of the history, oldest first. */
export function monthBars(history: ProductionHistory): Bar[] {
  return history.monthly.map((month) => ({
    key: month.month,
    label: describeMonth(month.month, true),
    value: month.productionKwh,
    description: describeMonth(month.month),
  }));
}

export interface YearSummary {
  totalKwh: number;
  averagePerDayKwh: number;
  bestMonth: HistoryMonth | null;
  bestDay: HistoryDay | null;
}

const best = <T>(items: T[], value: (item: T) => number): T | null =>
  items.reduce<T | null>((top, item) => (top === null || value(item) > value(top) ? item : top), null);

/** Totals of the whole history, the "year" view. */
export function summarize(history: ProductionHistory): YearSummary {
  return {
    totalKwh: history.totalProductionKwh,
    averagePerDayKwh: history.daily.length > 0 ? history.totalProductionKwh / history.daily.length : 0,
    bestMonth: best(history.monthly, (month) => month.productionKwh),
    bestDay: best(history.daily, (day) => day.productionKwh),
  };
}
