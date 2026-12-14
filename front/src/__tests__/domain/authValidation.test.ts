import { describe, expect, it } from '@jest/globals';

import {
  normalizeEmail,
  validateConsent,
  validateEmail,
  validateName,
  validatePassword,
  validatePasswordConfirmation,
  validateResetToken,
  extractResetToken,
} from '../../domain/authValidation';

describe('account form validation (FCT-01, FCT-02, FCT-03)', () => {
  it('accepts a valid e-mail and normalizes it', () => {
    expect(validateEmail('  Kerene@Exemple.fr ')).toBeUndefined();
    expect(normalizeEmail('  Kerene@Exemple.fr ')).toBe('kerene@exemple.fr');
  });

  it('rejects an empty or malformed e-mail', () => {
    expect(validateEmail('')).toBe('L’e-mail est obligatoire.');
    expect(validateEmail('kerene@exemple')).toBe('L’e-mail n’est pas valide.');
  });

  it('requires at least 8 characters for the password', () => {
    expect(validatePassword('1234567')).toBeDefined();
    expect(validatePassword('12345678')).toBeUndefined();
  });

  it('checks that both passwords are identical', () => {
    expect(validatePasswordConfirmation('soleil2026', 'soleil2026')).toBeUndefined();
    expect(validatePasswordConfirmation('soleil2026', 'soleil2025')).toBeDefined();
  });

  it('takes the token from a pasted link or from the bare token', () => {
    expect(extractResetToken(' http://localhost:8081/reinitialiser-mot-de-passe?token=aB-_9&x=1 ')).toBe('aB-_9');
    expect(extractResetToken('aB-_9xyz')).toBe('aB-_9xyz');
  });

  it('asks for the link when nothing is pasted', () => {
    expect(validateResetToken('   ')).toBe('Collez le lien reçu par e-mail.');
    expect(validateResetToken('aB-_9xyz')).toBeUndefined();
  });
});

describe('sign-up name and consent (FCT-01)', () => {
  it('requires a name of at most 100 characters', () => {
    expect(validateName('  ')).toBe('Le nom est obligatoire.');
    expect(validateName('a'.repeat(101))).toBe('Le nom ne doit pas dépasser 100 caractères.');
    expect(validateName('Kerene')).toBeUndefined();
  });

  it('requires the GDPR consent', () => {
    expect(validateConsent(false)).toBe('Vous devez accepter les conditions pour créer un compte.');
    expect(validateConsent(true)).toBeUndefined();
  });
});
