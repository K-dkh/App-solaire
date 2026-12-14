// Validation of the account forms (FCT-01, FCT-02, FCT-03).

export const PASSWORD_MIN_LENGTH = 8;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export const NAME_MAX_LENGTH = 100;

export function validateName(name: string): string | undefined {
  if (name.trim() === '') {
    return 'Le nom est obligatoire.';
  }
  if (name.trim().length > NAME_MAX_LENGTH) {
    return `Le nom ne doit pas dépasser ${NAME_MAX_LENGTH} caractères.`;
  }
  return undefined;
}

export function validateConsent(accepted: boolean): string | undefined {
  return accepted ? undefined : 'Vous devez accepter les conditions pour créer un compte.';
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

/**
 * The e-mail contains a link ending with "?token=...". The user may paste the whole link
 * or only the token: both give the token.
 */
export function extractResetToken(input: string): string {
  const text = input.trim();
  const match = /[?&]token=([^&#\s]+)/.exec(text);
  return match ? decodeURIComponent(match[1]) : text;
}

export function validateResetToken(input: string): string | undefined {
  return extractResetToken(input) === '' ? 'Collez le lien reçu par e-mail.' : undefined;
}
