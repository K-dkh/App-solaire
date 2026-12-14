import { describe, expect, it } from '@jest/globals';

import { formatConsumptionInput, MONTHS, parseConsumption, validateConsumption } from '../../domain/consumption';

describe('monthly consumption (FCT-40)', () => {
  it('has the 12 months, from January to December', () => {
    expect(MONTHS).toHaveLength(12);
    expect(MONTHS[0]).toBe('Janvier');
    expect(MONTHS[11]).toBe('Décembre');
  });

  it('accepts positive numbers and zero, typed the French way', () => {
    expect(validateConsumption(['420', '0', '1 250,5'])).toEqual([undefined, undefined, undefined]);
  });

  it('refuses an empty or non numeric month, and a negative one', () => {
    expect(validateConsumption(['', 'abc', '-3'])).toEqual([
      'Indiquez la consommation de ce mois (un nombre).',
      'Indiquez la consommation de ce mois (un nombre).',
      'La consommation ne peut pas être négative.',
    ]);
  });

  it('turns the typed values into numbers for the API', () => {
    expect(parseConsumption(['420', '1 250,5'])).toEqual([420, 1250.5]);
  });

  it('shows a value with a decimal comma', () => {
    expect(formatConsumptionInput(105.5)).toBe('105,5');
    expect(formatConsumptionInput(420)).toBe('420');
  });
});
