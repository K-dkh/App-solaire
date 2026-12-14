import { describe, expect, it } from '@jest/globals';
import { screen, userEvent } from '@testing-library/react-native';

import { formatNumber } from '../../domain/calculations';
import { makeInstallation } from '../helpers/fixtures';
import { makeHistory, renderApp } from '../helpers/renderApp';

const user = userEvent.setup();
const SAVED = makeInstallation({ remoteId: 42 });
const history = makeHistory();
const bars = () => screen.getAllByRole('button', { name: / : .* kWh$/ });
const open = () => renderApp('/production', { installation: SAVED, loggedIn: true });

describe('Production tab (FCT-32, FCT-33)', () => {
  it('asks to save the installation first', async () => {
    await renderApp('/production');

    expect(await screen.findByText(/connectez-vous et enregistrez-la pour la voir/)).toBeOnTheScreen();
  });

  it('shows the last 30 days with the last day selected', async () => {
    const { fetchMock } = await open();

    expect(await screen.findByText(/^lun\. 30 nov/)).toBeOnTheScreen();
    expect(screen.getByText('1 kWh')).toBeOnTheScreen();
    expect(bars()).toHaveLength(30);
    expect(screen.getByText(/pas une mesure de votre\s+onduleur/)).toBeOnTheScreen();
    const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/installations/42/historique'));
    expect(call?.[1]?.headers).toMatchObject({ Authorization: 'Bearer jwt-123' });
  });

  it('shows the value of the bar that is tapped', async () => {
    await open();
    await screen.findByText(/^lun\. 30 nov/);

    await user.press(screen.getByRole('button', { name: /29 nov/ }));

    expect(await screen.findByText(/^dim\. 29 nov/)).toBeOnTheScreen();
    expect(screen.getByText('10 kWh')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /29 nov/ })).toBeSelected();
  });

  it('shows the 12 months', async () => {
    await open();
    await screen.findByText(/^lun\. 30 nov/);

    await user.press(screen.getByRole('radio', { name: 'Mois' }));

    expect(await screen.findByText('novembre 2026')).toBeOnTheScreen();
    expect(bars()).toHaveLength(12);

    await user.press(screen.getByRole('button', { name: /décembre 2025/ }));
    expect(await screen.findByText('décembre 2025')).toBeOnTheScreen();
  });

  it('shows the year: total, average per day, best month and best day', async () => {
    await open();
    await screen.findByText(/^lun\. 30 nov/);

    await user.press(screen.getByRole('radio', { name: 'Année' }));

    expect(await screen.findByText('12 derniers mois')).toBeOnTheScreen();
    expect(screen.getByText(`${formatNumber(history.totalProductionKwh, 0)} kWh`)).toBeOnTheScreen();
    expect(screen.getByText(formatNumber(history.totalProductionKwh / 365, 1))).toBeOnTheScreen();
    expect(screen.getByText(/Meilleur mois : /)).toBeOnTheScreen();
    expect(screen.getByText(/Meilleur jour : dim\. 7 déc/)).toBeOnTheScreen();
    expect(screen.queryAllByRole('button', { name: / : .* kWh$/ })).toHaveLength(0);
  });

  it('says when the server cannot be reached, and tries again', async () => {
    const { fetchMock } = await renderApp('/production', { installation: SAVED, loggedIn: true, api: 'offline' });
    expect(await screen.findByText(/Le serveur est injoignable/)).toBeOnTheScreen();
    fetchMock.mockImplementation(() => Promise.resolve(new Response(JSON.stringify(history), { status: 200 })));

    await user.press(screen.getByRole('button', { name: 'Réessayer' }));

    expect(await screen.findByText(/^lun\. 30 nov/)).toBeOnTheScreen();
    expect(screen.queryByText(/Le serveur est injoignable/)).not.toBeOnTheScreen();
  });

  it('says what the API answered when it refuses', async () => {
    const { fetchMock } = await renderApp('/production', { installation: SAVED, loggedIn: true, api: 'offline' });
    await screen.findByText(/Le serveur est injoignable/);
    fetchMock.mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify({ message: 'Installation introuvable' }), { status: 404 })),
    );

    await user.press(screen.getByRole('button', { name: 'Réessayer' }));

    expect(await screen.findByText('Installation introuvable')).toBeOnTheScreen();
  });
});
