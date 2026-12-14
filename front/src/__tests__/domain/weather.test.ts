import { describe, expect, it } from '@jest/globals';

import { formatDay, toIsoDate, toManualWeather, toWeatherForm, validateWeather } from '../../domain/weather';
import type { WeatherForm } from '../../domain/weather';

const FORM: WeatherForm = { sunshineKwhM2: '4,5', cloudCoverPercent: '30', temperatureMaxC: '12', temperatureMinC: '3' };

describe('manual weather (FCT-23)', () => {
  it('accepts valid values, and only the sunshine is required', () => {
    expect(validateWeather(FORM)).toEqual({});
    expect(validateWeather({ sunshineKwhM2: '0', cloudCoverPercent: '', temperatureMaxC: '', temperatureMinC: '' })).toEqual({});
  });

  it('requires the sunshine and checks every limit of the API', () => {
    const errors = validateWeather({ sunshineKwhM2: '', cloudCoverPercent: '120', temperatureMaxC: '80', temperatureMinC: 'abc' });
    expect(errors).toEqual({
      sunshineKwhM2: 'L’ensoleillement est obligatoire.',
      cloudCoverPercent: 'La couverture nuageuse doit être entre 0 et 100 %.',
      temperatureMaxC: 'La température max doit être entre -60 et 60 °C.',
      temperatureMinC: 'La température min doit être un nombre.',
    });
    expect(validateWeather({ ...FORM, sunshineKwhM2: '12,5' }).sunshineKwhM2).toBe('L’ensoleillement doit être entre 0 et 12 kWh/m².');
  });

  it('refuses a minimum above the maximum', () => {
    expect(validateWeather({ ...FORM, temperatureMaxC: '5', temperatureMinC: '8' }).temperatureMinC).toBe(
      'La température min ne peut pas dépasser la température max.',
    );
  });

  it('builds the body of the API, with null for what is not typed', () => {
    expect(toManualWeather(FORM)).toEqual({ sunshineKwhM2: 4.5, cloudCoverPercent: 30, temperatureMaxC: 12, temperatureMinC: 3 });
    expect(toManualWeather({ ...FORM, cloudCoverPercent: ' ', temperatureMinC: '' })).toEqual({
      sunshineKwhM2: 4.5,
      cloudCoverPercent: null,
      temperatureMaxC: 12,
      temperatureMinC: null,
    });
  });

  it('shows the values of a day in the form, with a decimal comma', () => {
    expect(
      toWeatherForm({ date: '2026-12-15', sunshineKwhM2: 4.5, cloudCoverPercent: null, temperatureMaxC: 12, temperatureMinC: -2.5, manual: false }),
    ).toEqual({ sunshineKwhM2: '4,5', cloudCoverPercent: '', temperatureMaxC: '12', temperatureMinC: '-2,5' });
  });
});

describe('weather dates', () => {
  it('writes a local date as YYYY-MM-DD', () => {
    expect(toIsoDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('calls today "Aujourd’hui" and writes the other days with their weekday', () => {
    const today = new Date(2026, 11, 14, 15, 20);
    expect(formatDay('2026-12-14', today)).toBe('Aujourd’hui');
    expect(formatDay('2026-12-15', today)).toMatch(/mar\.? 15 déc/);
  });
});
