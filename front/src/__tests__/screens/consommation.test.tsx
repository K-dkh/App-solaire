import { describe, expect, it } from '@jest/globals';
import { screen, userEvent, waitFor } from '@testing-library/react-native';

import { loadInstallation } from '../../storage/installationStorage';
import { makeInstallation } from '../helpers/fixtures';
import { renderApp } from '../helpers/renderApp';

const user = userEvent.setup();
const SAVED = makeInstallation({ remoteId: 42 });
const SAVE_BUTTON = { name: 'Enregistrer ma consommation' };

type FetchMock = Awaited<ReturnType<typeof renderApp>>['fetchMock'];

/** Makes the API answer the consumption routes with `answer`, and everything else as usual. */
function overrideConsumption(fetchMock: FetchMock, answer: (init?: RequestInit) => Promise<Response>) {
  const usual = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation((input, init) => (String(input).endsWith('/consommation') ? answer(init) : usual(input, init)));
}

describe('Consumption (FCT-40)', () => {
  it('is opened from the installation sheet', async () => {
    await renderApp('/installation', { installation: SAVED, loggedIn: true });

    await user.press(await screen.findByRole('button', { name: /Ma consommation/ }));

    expect(await screen.findByText(/Estimation pour un foyer de 2 personnes/)).toBeOnTheScreen();
    expect(screen).toHavePathname('/installation/consommation');
  });

  it('shows the 12 months estimated by the API and their total', async () => {
    const { fetchMock } = await renderApp('/installation/consommation', { installation: SAVED, loggedIn: true });

    expect(await screen.findByLabelText('Janvier (kWh)')).toHaveDisplayValue('420');
    expect(screen.getByLabelText('Décembre (kWh)')).toHaveDisplayValue('400');
    expect(screen.getByText(/Total annuel : 4\s000 kWh/)).toBeOnTheScreen();
    const read = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/consommation'));
    expect(read?.[0]).toBe('http://localhost:8080/api/v1/installations/42/consommation');
    expect(read?.[1]).toMatchObject({ method: 'GET', headers: { Authorization: 'Bearer jwt-123' } });
  });

  it('refuses an empty or negative month and sends nothing', async () => {
    const { fetchMock } = await renderApp('/installation/consommation', { installation: SAVED, loggedIn: true });
    await user.clear(await screen.findByLabelText('Janvier (kWh)'));
    await user.clear(screen.getByLabelText('Février (kWh)'));
    await user.type(screen.getByLabelText('Février (kWh)'), '-5');

    await user.press(screen.getByRole('button', SAVE_BUTTON));

    expect(await screen.findByText('Indiquez la consommation de ce mois (un nombre).')).toBeOnTheScreen();
    expect(screen.getByText('La consommation ne peut pas être négative.')).toBeOnTheScreen();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);

    await user.type(screen.getByLabelText('Janvier (kWh)'), '450');
    expect(screen.queryByText('Indiquez la consommation de ce mois (un nombre).')).not.toBeOnTheScreen();
  });

  it('saves the 12 values, then goes back and makes the dashboard ask the API again', async () => {
    const { fetchMock } = await renderApp('/installation', { installation: SAVED, loggedIn: true });
    await user.press(await screen.findByRole('button', { name: /Ma consommation/ }));
    await user.clear(await screen.findByLabelText('Janvier (kWh)'));
    await user.type(screen.getByLabelText('Janvier (kWh)'), '450,5');

    await user.press(screen.getByRole('button', SAVE_BUTTON));

    await waitFor(() => expect(screen).toHavePathname('/installation'));
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(put?.[0]).toBe('http://localhost:8080/api/v1/installations/42/consommation');
    expect(put?.[1]?.headers).toMatchObject({ Authorization: 'Bearer jwt-123' });
    expect(JSON.parse(String(put?.[1]?.body)).monthlyKwh).toEqual([450.5, 380, 360, 320, 300, 280, 280, 280, 300, 320, 360, 400]);
    await expect(loadInstallation()).resolves.toMatchObject({ remoteId: 42 });
    expect((await loadInstallation())?.updatedAt).not.toBe(SAVED.updatedAt);
  });

  it('shows the values typed earlier as the user’s own', async () => {
    await renderApp('/installation/consommation', {
      installation: SAVED,
      loggedIn: true,
      consumption: { source: 'saisie', monthlyKwh: Array(12).fill(100), annualKwh: 1200 },
    });

    expect(await screen.findByText(/Vos relevés mensuels, en kWh/)).toBeOnTheScreen();
    expect(screen.queryByText(/Estimation pour un foyer/)).not.toBeOnTheScreen();
    expect(screen.getByLabelText('Mars (kWh)')).toHaveDisplayValue('100');
    expect(screen.getByText(/Total annuel : 1\s200 kWh/)).toBeOnTheScreen();
  });

  it('asks to save the installation on the server first', async () => {
    const { fetchMock } = await renderApp('/installation/consommation', { installation: makeInstallation(), loggedIn: true });

    expect(await screen.findByText(/Enregistrez d’abord votre installation sur le serveur/)).toBeOnTheScreen();
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/consommation'))).toBe(false);
  });

  it('says when the consumption cannot be read, and does not allow saving', async () => {
    await renderApp('/installation/consommation', { installation: SAVED, api: 'offline', loggedIn: true });

    expect(await screen.findByText(/Le serveur est injoignable/)).toBeOnTheScreen();
    expect(screen.queryByLabelText('Janvier (kWh)')).not.toBeOnTheScreen();
  });

  it('shows the message of the API when it refuses the values', async () => {
    const { fetchMock } = await renderApp('/installation/consommation', { installation: SAVED, loggedIn: true });
    await screen.findByLabelText('Janvier (kWh)');
    overrideConsumption(fetchMock, (init) =>
      init?.method === 'PUT'
        ? Promise.resolve(new Response(JSON.stringify({ message: 'Les consommations ne peuvent pas être négatives' }), { status: 400 }))
        : Promise.resolve(new Response('{}')),
    );

    await user.press(screen.getByRole('button', SAVE_BUTTON));

    expect(await screen.findByText('Les consommations ne peuvent pas être négatives')).toBeOnTheScreen();
    expect(screen).toHavePathname('/installation/consommation');
  });

  it('says when the server cannot be reached while saving', async () => {
    const { fetchMock } = await renderApp('/installation/consommation', { installation: SAVED, loggedIn: true });
    await screen.findByLabelText('Janvier (kWh)');
    overrideConsumption(fetchMock, () => Promise.reject(new TypeError('Network request failed')));

    await user.press(screen.getByRole('button', SAVE_BUTTON));

    expect(await screen.findByText(/Le serveur est injoignable/)).toBeOnTheScreen();
  });

  it('goes back with the back button', async () => {
    await renderApp('/installation/consommation', { installation: SAVED, loggedIn: true });
    await screen.findByLabelText('Janvier (kWh)');

    await user.press(screen.getByLabelText('Retour'));

    await waitFor(() => expect(screen).toHavePathname('/installation'));
  });
});
