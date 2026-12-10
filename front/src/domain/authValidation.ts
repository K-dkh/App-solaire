// Validation of the account forms (FCT-01, FCT-02, FCT-03).

export const PASSWORD_MIN_LENGTH = 8;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateEmail(email: string): string | undefined {
  if (email.trim() === '') {
    return 'L’e-mail est obligatoire.';
  }
  if (!EMAIL_PATTERN.test(email.trim())) {
    return 'L’e-mail n’est pas valide.';
  }
  return undefined;
}

export function validatePassword(password: string): string | undefined {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères.`;
  }
  return undefined;
}

export function validatePasswordConfirmation(password: string, confirmation: string): string | undefined {
  return password === confirmation ? undefined : 'Les deux mots de passe ne sont pas identiques.';
}

export function validateResetCode(code: string): string | undefined {
  return /^\d{6}$/.test(code.trim()) ? undefined : 'Le code contient 6 chiffres.';
}
