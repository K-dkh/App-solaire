import { describe, expect, it } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { screen, userEvent, waitFor } from '@testing-library/react-native';

import { loadSession } from '../../services/auth';
import { loadInstallation } from '../../storage/installationStorage';
import { makeInstallation } from '../helpers/fixtures';
import { renderApp } from '../helpers/renderApp';

const user = userEvent.setup();
const SAVED = makeInstallation({ remoteId: 42 });
const field = (label: string) => screen.getByLabelText(label);

type FetchMock = Awaited<ReturnType<typeof renderApp>>['fetchMock'];
const callsTo = (fetchMock: FetchMock, method: string) =>
  fetchMock.mock.calls.filter(([url, init]) => String(url).endsWith('/utilisateurs/me') && (init?.method ?? 'GET') === method);

/** Makes the API answer `method` on the account route with `answer`, and everything else as usual. */
function override(fetchMock: FetchMock, method: string, answer: () => Promise<Response>) {
  const usual = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation((input, init) =>
    String(input).endsWith('/utilisateurs/me') && init?.method === method ? answer() : usual(input, init),
  );
}

describe('My account (FCT-04, FCT-05)', () => {
  it('asks to log in when nobody is', async () => {
    await renderApp('/compte');

    expect(await screen.findByText('Connectez-vous pour gérer votre compte.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Se connecter' }));
    expect(await screen.findByText('Connexion')).toBeOnTheScreen();
  });

  it('is opened from the profile and shows the name and the e-mail of the account', async () => {
    const { fetchMock } = await renderApp('/profil', { loggedIn: true });

    await user.press(await screen.findByText('Mon compte'));

    expect(await screen.findByLabelText('Nom')).toHaveDisplayValue('Kerene');
    expect(field('E-mail')).toHaveDisplayValue('kerene@exemple.fr');
    expect(callsTo(fetchMock, 'GET')[0][1]?.headers).toMatchObject({ Authorization: 'Bearer jwt-123' });
  });

  it('says when the profile cannot be read', async () => {
    await renderApp('/compte', { loggedIn: true, api: 'offline' });

    expect(await screen.findByText(/Le serveur est injoignable/)).toBeOnTheScreen();
    expect(screen.queryByLabelText('Nom')).not.toBeOnTheScreen();
  });

  it('checks the name and the e-mail before sending them', async () => {
    const { fetchMock } = await renderApp('/compte', { loggedIn: true });
    await user.clear(await screen.findByLabelText('Nom'));
    await user.clear(field('E-mail'));
    await user.type(field('E-mail'), 'pas-un-email');

    await user.press(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(await screen.findByText('Le nom est obligatoire.')).toBeOnTheScreen();
    expect(screen.getByText('L’e-mail n’est pas valide.')).toBeOnTheScreen();
    expect(callsTo(fetchMock, 'PUT')).toHaveLength(0);

    await user.type(field('Nom'), 'K');
    expect(screen.queryByText('Le nom est obligatoire.')).not.toBeOnTheScreen();
  });

  it('saves the changes and keeps the session in step with the new e-mail', async () => {
    const { fetchMock } = await renderApp('/compte', { loggedIn: true });
    await user.clear(await screen.findByLabelText('Nom'));
    await user.type(field('Nom'), 'Kerene Dupont');
    await user.clear(field('E-mail'));
    await user.type(field('E-mail'), 'Nouveau@Exemple.fr');

    await user.press(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(await screen.findByText('Vos informations ont été enregistrées.')).toBeOnTheScreen();
    expect(JSON.parse(String(callsTo(fetchMock, 'PUT')[0][1]?.body))).toEqual({ nom: 'Kerene Dupont', email: 'Nouveau@Exemple.fr' });
    await expect(loadSession()).resolves.toEqual({ email: 'nouveau@exemple.fr', token: 'jwt-123' });

    await user.type(field('Nom'), '!');
    expect(screen.queryByText('Vos informations ont été enregistrées.')).not.toBeOnTheScreen();
  });

  it('says when the e-mail already belongs to another account', async () => {
    const { fetchMock } = await renderApp('/compte', { loggedIn: true });
    await screen.findByLabelText('Nom');
    override(fetchMock, 'PUT', () =>
      Promise.resolve(new Response(JSON.stringify({ message: 'Cet e-mail est déjà utilisé' }), { status: 409 })),
    );

    await user.press(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(await screen.findByText('Cet e-mail est déjà utilisé')).toBeOnTheScreen();
    await expect(loadSession()).resolves.toMatchObject({ email: 'kerene@exemple.fr' });
  });

  describe('deleting the account (FCT-05)', () => {
    const openDialog = async () => {
      await user.press(await screen.findByRole('button', { name: /Supprimer mon compte/ }));
      expect(screen.getByText(/Cette action est irréversible/)).toBeOnTheScreen();
    };

    it('asks for the password and deletes the account, the session and the installation of the phone', async () => {
      const { fetchMock } = await renderApp('/compte', { installation: SAVED, loggedIn: true });
      await openDialog();
      await user.type(screen.getAllByLabelText('Mot de passe')[0], 'soleil2026');

      await user.press(screen.getByRole('button', { name: /Confirmer la suppression du compte/ }));

      await waitFor(() => expect(screen).toHavePathname('/'));
      expect(await screen.findByText('Suivez votre production solaire')).toBeOnTheScreen();
      expect(JSON.parse(String(callsTo(fetchMock, 'DELETE')[0][1]?.body))).toEqual({ motDePasse: 'soleil2026' });
      await expect(loadSession()).resolves.toBeNull();
      await expect(loadInstallation()).resolves.toBeNull();
    });

    it('asks for the password before sending anything', async () => {
      const { fetchMock } = await renderApp('/compte', { loggedIn: true });
      await openDialog();

      await user.press(screen.getByRole('button', { name: /Confirmer la suppression du compte/ }));

      expect(await screen.findByText('Saisissez votre mot de passe pour confirmer.')).toBeOnTheScreen();
      expect(callsTo(fetchMock, 'DELETE')).toHaveLength(0);
    });

    it('keeps the account when the password is wrong', async () => {
      const { fetchMock } = await renderApp('/compte', { installation: SAVED, loggedIn: true });
      await openDialog();
      override(fetchMock, 'DELETE', () =>
        Promise.resolve(new Response(JSON.stringify({ message: 'Mot de passe incorrect' }), { status: 403 })),
      );
      await user.type(screen.getAllByLabelText('Mot de passe')[0], 'mauvais');

      await user.press(screen.getByRole('button', { name: /Confirmer la suppression du compte/ }));

      expect(await screen.findByText('Mot de passe incorrect')).toBeOnTheScreen();
      await expect(loadSession()).resolves.not.toBeNull();
      await expect(loadInstallation()).resolves.not.toBeNull();
    });

    it('says when the server cannot be reached', async () => {
      const { fetchMock } = await renderApp('/compte', { loggedIn: true });
      await openDialog();
      override(fetchMock, 'DELETE', () => Promise.reject(new TypeError('Network request failed')));
      await user.type(screen.getAllByLabelText('Mot de passe')[0], 'soleil2026');

      await user.press(screen.getByRole('button', { name: /Confirmer la suppression du compte/ }));

      expect(await screen.findByText(/Le serveur est injoignable/)).toBeOnTheScreen();
      await expect(AsyncStorage.getItem('app-solaire/session/v1')).resolves.not.toBeNull();
    });

    it('can be cancelled', async () => {
      const { fetchMock } = await renderApp('/compte', { loggedIn: true });
      await openDialog();

      await user.press(screen.getByRole('button', { name: 'Annuler' }));

      expect(screen.queryByText(/Cette action est irréversible/)).not.toBeOnTheScreen();
      expect(callsTo(fetchMock, 'DELETE')).toHaveLength(0);
    });
  });

  it('goes back to the profile with the back button', async () => {
    await renderApp('/compte', { loggedIn: true });
    await screen.findByLabelText('Nom');

    await user.press(screen.getByLabelText('Retour'));

    await waitFor(() => expect(screen).toHavePathname('/profil'));
  });
});
