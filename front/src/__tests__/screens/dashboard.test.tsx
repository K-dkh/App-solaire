import { describe, expect, it } from '@jest/globals';
import { screen, userEvent } from '@testing-library/react-native';

import { makeInstallation } from '../helpers/fixtures';
import { API_RESULT, renderApp } from '../helpers/renderApp';

const user = userEvent.setup();

// An installation already saved on the server (id 42) and a logged-in user: the dashboard can ask the API.
const SAVED = makeInstallation({ remoteId: 42 });
const dashboardCalls = (fetchMock: { mock: { calls: unknown[][] } }) =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/tableau-de-bord'));

describe('Home dashboard (FCT-44)', () => {
  describe('without installation', () => {
    it('welcomes the user and explains that the address stays on the device', async () => {
      await renderApp('/');

      expect(await screen.findByText('Suivez votre production solaire')).toBeOnTheScreen();
      expect(screen.getByText('Votre adresse reste sur votre appareil : seule une position approximative est enregistrée.')).toBeOnTheScreen();
    });

    it('does not call the API', async () => {
      const { fetchMock } = await renderApp('/');

      await screen.findByText('Suivez votre production solaire');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('offers to log in or create an account', async () => {
      await renderApp('/');

      await user.press(await screen.findByText('Se connecter ou créer un compte'));

      expect(screen).toHavePathname('/login');
    });

    it('opens the installation setup', async () => {
      await renderApp('/');

      await user.press(await screen.findByRole('button', { name: 'Décrire mon installation →' }));

      expect(await screen.findByText('Étape 1 sur 3 — Localisation')).toBeOnTheScreen();
      expect(screen).toHavePathname('/installation/setup');
    });
  });

  describe('with an installation', () => {
    it('shows the installation name, its city and its peak power', async () => {
      await renderApp('/', { installation: makeInstallation() });

      expect(await screen.findByText('Ma maison')).toBeOnTheScreen();
      expect(screen.getByText('Avignon · 4 kWc')).toBeOnTheScreen();
    });

    it('shows the results of the API with their units', async () => {
      await renderApp('/', { installation: SAVED, loggedIn: true });

      expect(await screen.findByText('4 800')).toBeOnTheScreen();
      expect(screen.getByText('kWh / an')).toBeOnTheScreen();
      expect(screen.getByText('1 050')).toBeOnTheScreen();
      expect(screen.getByText('€ / an')).toBeOnTheScreen();
      expect(screen.getByText('8,5')).toBeOnTheScreen();
      expect(screen.getByText('8 ans et 6 mois')).toBeOnTheScreen();
    });

    it('shows the net investment, subsidies deducted', async () => {
      await renderApp('/', { installation: makeInstallation({ costEur: 9000, subsidiesEur: 1000 }) });

      expect(await screen.findByText('8 000 € investis (aides déduites)')).toBeOnTheScreen();
    });

    it('asks the API for the dashboard of the saved installation, as the logged-in user', async () => {
      const { fetchMock } = await renderApp('/', { installation: SAVED, loggedIn: true });

      await screen.findByText('4 800');
      expect(dashboardCalls(fetchMock)).toHaveLength(1);
      expect(dashboardCalls(fetchMock)[0][0]).toBe('http://localhost:8080/api/v1/installations/42/tableau-de-bord');
      expect(dashboardCalls(fetchMock)[0][1]).toMatchObject({ headers: { Authorization: 'Bearer jwt-123' } });
    });

    it('computes the figures with the stateless route when the user is not logged in', async () => {
      const { fetchMock } = await renderApp('/', { installation: SAVED });

      expect(await screen.findByText('4 800')).toBeOnTheScreen();
      expect(dashboardCalls(fetchMock)).toHaveLength(0);
      const calculation = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/api/v1/calculations'));
      expect(calculation?.[1]?.headers).toEqual({ 'Content-Type': 'application/json' });
    });

    it('computes the figures with the stateless route for an installation not saved on the server', async () => {
      const { fetchMock } = await renderApp('/', { installation: makeInstallation(), loggedIn: true });

      expect(await screen.findByText('4 800')).toBeOnTheScreen();
      expect(dashboardCalls(fetchMock)).toHaveLength(0);
      expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/api/v1/calculations'))).toBe(true);
    });

    it('still shows the yield computed on the device when the API is down', async () => {
      await renderApp('/', {
        installation: makeInstallation({ peakPowerWc: 4000, surfaceM2: 19, remoteId: 42 }),
        api: 'offline',
        loggedIn: true,
      });

      expect(
        await screen.findByText('Serveur de calcul indisponible : seules les valeurs calculées sur l’appareil sont affichées.'),
      ).toBeOnTheScreen();
      expect(screen.getByText('21,1')).toBeOnTheScreen();
      expect(screen.getAllByText('—')).toHaveLength(4);
      expect(screen.getByText('Le délai de rentabilité s’affichera dès que l’API répondra.')).toBeOnTheScreen();
    });

    it('tells the user to log in again when the session has expired, and opens the login screen', async () => {
      await renderApp('/', { installation: SAVED, api: 'expired', loggedIn: true });

      const banner = await screen.findByRole('button', { name: 'Se reconnecter' });
      expect(screen.getByText(/Votre session a expiré/)).toBeOnTheScreen();
      expect(screen.queryByText(/Serveur de calcul indisponible/)).not.toBeOnTheScreen();
      expect(screen.getByText('21,1')).toBeOnTheScreen();

      await user.press(banner);

      expect(await screen.findByText('Connexion')).toBeOnTheScreen();
      expect(screen).toHavePathname('/login');
    });

    it('FCT-23: shows the savings of the period chosen by the user', async () => {
      await renderApp('/', { installation: makeInstallation() });

      expect(await screen.findByText('1 050 €')).toBeOnTheScreen();
      await user.press(screen.getByRole('radio', { name: 'Avril-sept.' }));
      expect(await screen.findByText('525 €')).toBeOnTheScreen();
      await user.press(screen.getByRole('radio', { name: 'Ce mois-ci' }));
      expect(await screen.findByText('88 €')).toBeOnTheScreen();
    });

    it('FCT-24: says when the installation is already paid back', async () => {
      await renderApp('/', {
        installation: makeInstallation(),
        api: { ...API_RESULT, paybackYears: 0, paybackLabel: 'Déjà rentabilisé' },
      });

      expect(await screen.findByText('Déjà rentabilisé')).toBeOnTheScreen();
    });

    it('FCT-24: handles zero savings without error', async () => {
      await renderApp('/', {
        installation: makeInstallation(),
        api: { ...API_RESULT, annualSavingsEur: 0, paybackYears: null, paybackLabel: 'Délai non calculable : aucune économie' },
      });

      expect(await screen.findByText('Délai non calculable : aucune économie')).toBeOnTheScreen();
    });

    it('opens the installation sheet', async () => {
      await renderApp('/', { installation: makeInstallation() });

      await user.press(await screen.findByText('Voir la fiche de mon installation →'));

      expect(await screen.findByText('Caractéristiques')).toBeOnTheScreen();
      expect(screen).toHavePathname('/installation');
    });
  });
});

describe('Tab bar', () => {
  it('offers the four tabs of the mock-up', async () => {
    await renderApp('/');

    await screen.findByText('Suivez votre production solaire');
    for (const tab of ['Accueil', 'Production', 'Météo', 'Profil']) {
      expect(screen.getByRole('button', { name: new RegExp(tab) })).toBeOnTheScreen();
    }
  });

  it('/production is the production screen: it asks to save the installation first', async () => {
    await renderApp('/production');

    expect(await screen.findByText(/connectez-vous et enregistrez-la pour la voir/)).toBeOnTheScreen();
  });

  it('/meteo is the weather screen: it asks to save the installation first', async () => {
    await renderApp('/meteo');

    expect(await screen.findByText(/connectez-vous et enregistrez-la pour la voir/)).toBeOnTheScreen();
  });
});
