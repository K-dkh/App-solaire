import { describe, expect, it } from '@jest/globals';

import { dayBars, DAYS_SHOWN, describeDay, describeMonth, monthBars, summarize } from '../../domain/production';
import { makeHistory } from '../helpers/renderApp';

describe('production history (FCT-32, FCT-33)', () => {
  const history = makeHistory();

  it('writes a day and a month in French', () => {
    expect(describeDay('2026-11-30')).toMatch(/^lun\. 30 nov/);
    expect(describeMonth('2026-03')).toBe('mars 2026');
    expect(describeMonth('2026-03', true)).toBe('mars');
  });

  it('shows the last 30 days, the oldest first', () => {
    const bars = dayBars(history);

    expect(bars).toHaveLength(DAYS_SHOWN);
    expect(bars[0]).toMatchObject({ key: '2026-11-01', label: '1' });
    expect(bars[29]).toMatchObject({ key: '2026-11-30', label: '30', value: 1 });
  });

  it('shows the 12 months of the history', () => {
    const bars = monthBars(history);

    expect(bars).toHaveLength(12);
    expect(bars[0]).toMatchObject({ key: '2025-12', description: 'décembre 2025' });
    expect(bars[11].key).toBe('2026-11');
    expect(bars.reduce((sum, bar) => sum + bar.value, 0)).toBeCloseTo(history.totalProductionKwh);
  });

  it('summarizes the year: total, average per day, best month and best day', () => {
    const summary = summarize(history);

    expect(summary.totalKwh).toBe(history.totalProductionKwh);
    expect(summary.averagePerDayKwh).toBeCloseTo(history.totalProductionKwh / 365);
    expect(summary.bestDay).toMatchObject({ date: '2025-12-07', productionKwh: 10 });
    expect(summary.bestMonth?.productionKwh).toBe(Math.max(...history.monthly.map((month) => month.productionKwh)));
  });

  it('has nothing to summarize without any day', () => {
    expect(summarize({ ...history, totalProductionKwh: 0, monthly: [], daily: [] })).toEqual({
      totalKwh: 0,
      averagePerDayKwh: 0,
      bestMonth: null,
      bestDay: null,
    });
  });
});
