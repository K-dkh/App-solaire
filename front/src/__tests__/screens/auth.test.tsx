import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { userEvent } from '@testing-library/react-native';
import { renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { loadSession } from '../../services/auth';

// Screens of FCT-01 (sign-up), FCT-02 (login) and FCT-03 (forgotten password).
// The account API is simulated by replacing fetch: each test decides what the server answers.

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@expo/vector-icons/Feather', () => () => null);

const fetchMock = jest.fn<(url: string, init?: { body?: string }) => Promise<Response>>();
globalThis.fetch = fetchMock as unknown as typeof fetch;

const reply = (status: number, body?: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;
const serverUp = (status: number, body?: unknown) => fetchMock.mockResolvedValueOnce(reply(status, body));
const serverDown = () => fetchMock.mockRejectedValueOnce(new Error('network'));
const sentBody = (call = 0) => JSON.parse(String(fetchMock.mock.calls[call][1]?.body));

const user = userEvent.setup();
const type = (label: string, text: string) => user.type(screen.getByLabelText(label), text);
const press = (text: string) => user.press(screen.getByText(text));
const tickConsent = () => user.press(screen.getByRole('checkbox'));
const pressBack = () => user.press(screen.getByLabelText('Retour'));

async function open(url: string) {
  await renderRouter('./src/app', { initialUrl: url });
}

beforeEach(async () => {
  fetchMock.mockReset();
  await AsyncStorage.clear();
});

describe('Login (FCT-02)', () => {
  it('shows an error under each empty field and calls nothing', async () => {
    await open('/login');

    await screen.findByText('Connexion');
    await press('Se connecter');

    expect(await screen.findByText('L’e-mail est obligatoire.')).toBeTruthy();
    expect(screen.getByText('Le mot de passe est obligatoire.')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('hides the errors as soon as the user types', async () => {
    await open('/login');
    await screen.findByText('Connexion');
    await press('Se connecter');
    await screen.findByText('L’e-mail est obligatoire.');

    await type('E-mail', 'k');
    await type('Mot de passe', 'x');

    expect(screen.queryByText('L’e-mail est obligatoire.')).toBeNull();
    expect(screen.queryByText('Le mot de passe est obligatoire.')).toBeNull();
  });

  it('logs in, keeps the session and goes back to the home screen', async () => {
    serverUp(200, { token: 'abc', utilisateur: { id: 1, nom: 'Kerene', email: 'kerene@exemple.fr' } });
    await open('/login');
    await screen.findByText('Connexion');

    await type('E-mail', ' Kerene@Exemple.fr ');
    await type('Mot de passe', 'soleil2026');
    await press('Se connecter');

    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/v1/auth/connexion');
    expect(sentBody()).toEqual({ email: 'kerene@exemple.fr', motDePasse: 'soleil2026' });
    await expect(loadSession()).resolves.toEqual({ email: 'kerene@exemple.fr', token: 'abc' });
  });

  it('explains wrong credentials', async () => {
    serverUp(401);
    await open('/login');
    await screen.findByText('Connexion');

    await type('E-mail', 'kerene@exemple.fr');
    await type('Mot de passe', 'mauvais-mot');
    await press('Se connecter');

    expect(await screen.findByText('E-mail ou mot de passe incorrect.')).toBeTruthy();
    expect(screen).toHavePathname('/login');
  });

  it('says when the server is down', async () => {
    serverDown();
    await open('/login');
    await screen.findByText('Connexion');

    await type('E-mail', 'kerene@exemple.fr');
    await type('Mot de passe', 'soleil2026');
    await press('Se connecter');

    expect(await screen.findByText('Serveur indisponible, réessayez plus tard.')).toBeTruthy();
  });

  it('links to the forgotten password and the sign-up screens', async () => {
    await open('/login');
    await screen.findByText('Connexion');
    await type('E-mail', 'kerene@exemple.fr');

    await press('Mot de passe oublié ?');
    expect(await screen.findByText('Étape 1 sur 2 — Votre e-mail')).toBeTruthy();
    // The e-mail already typed is reused.
    expect(screen.getByLabelText('E-mail').props.value).toBe('kerene@exemple.fr');
  });

  it('goes to the sign-up screen', async () => {
    await open('/login');
    await screen.findByText('Connexion');

    await press('Créer un compte');

    expect(await screen.findByText('Confirmer le mot de passe')).toBeTruthy();
    expect(screen).toHavePathname('/register');
  });

  it('goes back to the home screen with the back button', async () => {
    await open('/login');
    await screen.findByText('Connexion');

    await pressBack();

    await waitFor(() => expect(screen).toHavePathname('/'));
  });
});

describe('Sign-up (FCT-01)', () => {
  it('checks the e-mail, the password length and the confirmation', async () => {
    await open('/register');
    await screen.findByText('Créer mon compte');

    await type('E-mail', 'kerene@exemple');
    await type('Mot de passe', 'court');
    await type('Confirmer le mot de passe', 'autre');
    await press('Créer mon compte');

    expect(await screen.findByText('Le nom est obligatoire.')).toBeTruthy();
    expect(screen.getByText('Vous devez accepter les conditions pour créer un compte.')).toBeTruthy();
    expect(screen.getByText('L’e-mail n’est pas valide.')).toBeTruthy();
    expect(screen.getByText('Le mot de passe doit contenir au moins 8 caractères.')).toBeTruthy();
    expect(screen.getByText('Les deux mots de passe ne sont pas identiques.')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('creates the account, then logs the user in', async () => {
    serverUp(201, { id: 1, nom: 'Kerene', email: 'kerene@exemple.fr' });
    serverUp(200, { token: 'abc', utilisateur: { id: 1, nom: 'Kerene', email: 'kerene@exemple.fr' } });
    await open('/register');
    await screen.findByText('Créer mon compte');

    await type('Nom', 'Kerene');
    await type('E-mail', 'kerene@exemple.fr');
    await type('Mot de passe', 'soleil2026');
    await type('Confirmer le mot de passe', 'soleil2026');
    await tickConsent();
    await press('Créer mon compte');

    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/v1/auth/inscription');
    expect(sentBody(0)).toEqual({
      nom: 'Kerene',
      email: 'kerene@exemple.fr',
      motDePasse: 'soleil2026',
      consentementRgpd: true,
    });
    expect(fetchMock.mock.calls[1][0]).toBe('http://localhost:8080/api/v1/auth/connexion');
    await expect(loadSession()).resolves.toEqual({ email: 'kerene@exemple.fr', token: 'abc' });
  });

  it('says when the e-mail already has an account', async () => {
    serverUp(409);
    await open('/register');
    await screen.findByText('Créer mon compte');

    await type('Nom', 'Kerene');
    await type('E-mail', 'kerene@exemple.fr');
    await type('Mot de passe', 'soleil2026');
    await type('Confirmer le mot de passe', 'soleil2026');
    await tickConsent();
    await press('Créer mon compte');

    expect(await screen.findByText('Un compte existe déjà avec cet e-mail.')).toBeTruthy();
  });

  it('goes to the login screen', async () => {
    await open('/register');
    await screen.findByText('Créer mon compte');

    await press('Se connecter');

    expect(await screen.findByText('Connexion')).toBeTruthy();
  });

  it('goes back with the back button', async () => {
    await open('/register');
    await screen.findByText('Créer mon compte');

    await pressBack();

    await waitFor(() => expect(screen).toHavePathname('/'));
  });
});

describe('Forgotten password (FCT-03)', () => {
  it('asks for a valid e-mail before sending a link', async () => {
    await open('/forgot-password');
    await screen.findByText('Recevoir un lien');

    await press('Recevoir un lien');

    expect(await screen.findByText('L’e-mail est obligatoire.')).toBeTruthy();
    await type('E-mail', 'k');
    expect(screen.queryByText('L’e-mail est obligatoire.')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the link, then changes the password with the pasted link', async () => {
    serverUp(202);
    serverUp(200);
    await open('/forgot-password');
    await screen.findByText('Recevoir un lien');

    await type('E-mail', 'kerene@exemple.fr');
    await press('Recevoir un lien');

    expect(await screen.findByText(/un lien de réinitialisation vient d’y être envoyé/)).toBeTruthy();
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/v1/auth/mot-de-passe-oublie');
    expect(sentBody(0)).toEqual({ email: 'kerene@exemple.fr' });

    await type('Lien reçu par e-mail', 'http://localhost:8081/reinitialiser-mot-de-passe?token=abc_123');
    await type('Nouveau mot de passe', 'soleil2027');
    await type('Confirmer le mot de passe', 'soleil2027');
    await press('Changer mon mot de passe');

    expect(await screen.findByText('Votre mot de passe a été modifié. Vous pouvez vous connecter.')).toBeTruthy();
    expect(fetchMock.mock.calls[1][0]).toBe('http://localhost:8080/api/v1/auth/reinitialiser-mot-de-passe');
    expect(sentBody(1)).toEqual({ token: 'abc_123', nouveauMotDePasse: 'soleil2027' });

    await press('Se connecter');
    expect(await screen.findByText('Connexion')).toBeTruthy();
  });

  it('opens on step 2 with the token when the e-mailed link is followed', async () => {
    serverUp(200);
    await open('/forgot-password?token=abc_123');

    expect(await screen.findByLabelText('Lien reçu par e-mail')).toHaveDisplayValue('abc_123');
    await type('Nouveau mot de passe', 'soleil2027');
    await type('Confirmer le mot de passe', 'soleil2027');
    await press('Changer mon mot de passe');

    expect(await screen.findByText('Votre mot de passe a été modifié. Vous pouvez vous connecter.')).toBeTruthy();
    expect(sentBody(0)).toEqual({ token: 'abc_123', nouveauMotDePasse: 'soleil2027' });
  });

  it('says when the server is down', async () => {
    serverDown();
    await open('/forgot-password');
    await screen.findByText('Recevoir un lien');

    await type('E-mail', 'kerene@exemple.fr');
    await press('Recevoir un lien');

    expect(await screen.findByText('Serveur indisponible, réessayez plus tard.')).toBeTruthy();
  });

  it('lets the user paste a link already received, and checks every field', async () => {
    await open('/forgot-password');
    await screen.findByText('Recevoir un lien');

    await press('J’ai déjà un lien');
    await screen.findByText('Changer mon mot de passe');
    await press('Changer mon mot de passe');

    expect(await screen.findByText('Collez le lien reçu par e-mail.')).toBeTruthy();
    expect(screen.getByText('Le mot de passe doit contenir au moins 8 caractères.')).toBeTruthy();

    await type('Lien reçu par e-mail', 'abc_123');
    await type('Nouveau mot de passe', 'a');
    await type('Confirmer le mot de passe', 'b');
    expect(screen.queryByText('Collez le lien reçu par e-mail.')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('explains an invalid or expired link', async () => {
    serverUp(400);
    await open('/forgot-password');
    await screen.findByText('Recevoir un lien');
    await press('J’ai déjà un lien');
    await screen.findByText('Changer mon mot de passe');

    await type('Lien reçu par e-mail', 'abc_123');
    await type('Nouveau mot de passe', 'soleil2027');
    await type('Confirmer le mot de passe', 'soleil2027');
    await press('Changer mon mot de passe');

    expect(await screen.findByText('Lien invalide ou expiré.')).toBeTruthy();
  });

  it('goes back from step 2 to step 1, then leaves the screen', async () => {
    await open('/forgot-password');
    await screen.findByText('Recevoir un lien');
    await press('J’ai déjà un lien');
    await screen.findByText('Changer mon mot de passe');

    await pressBack();
    expect(await screen.findByText('Recevoir un lien')).toBeTruthy();

    await pressBack();
    await waitFor(() => expect(screen).toHavePathname('/login'));
  });
});

describe('Profile account section (FCT-01, FCT-02)', () => {
  it('offers to log in or create an account when logged out', async () => {
    await open('/profil');

    await screen.findByText('Se connecter');
    await press('Se connecter');

    expect(await screen.findByText('Connexion')).toBeTruthy();
  });

  it('opens the sign-up screen', async () => {
    await open('/profil');
    await screen.findByText('Se connecter');

    await press('Créer un compte');

    expect(await screen.findByText('Créer mon compte')).toBeTruthy();
  });

  it('shows the logged-in e-mail and logs out', async () => {
    await AsyncStorage.setItem('app-solaire/session/v1', JSON.stringify({ email: 'kerene@exemple.fr', token: 'abc' }));
    await open('/profil');

    // The e-mail is shown under the name of the profile and on the "Mon compte" row.
    expect(await screen.findByText('Mon compte')).toBeTruthy();
    expect(screen.getAllByText('kerene@exemple.fr')).toHaveLength(2);
    await press('Se déconnecter');

    expect(await screen.findByText('Se connecter')).toBeTruthy();
    await expect(loadSession()).resolves.toBeNull();
  });
});
