import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { Platform, Share } from 'react-native';

import { EXPORT, renderApp } from '../helpers/renderApp';

const user = userEvent.setup();

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Profile: export of the data (FCT-06)', () => {
  it('offers the export only to a logged-in user', async () => {
    await renderApp('/profil');

    expect(await screen.findByText('Connectez-vous pour exporter vos données')).toBeOnTheScreen();
    expect(screen.getByText('Non connecté')).toBeOnTheScreen();
  });

  it('hands the data of the account to the share sheet of the phone', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    const { fetchMock } = await renderApp('/profil', { loggedIn: true });

    await user.press(await screen.findByText('Exporter mes données'));

    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/utilisateurs/me/export'))).toBe(true);
    expect(share).toHaveBeenCalledWith({ title: 'Mes données App-solaire', message: JSON.stringify(EXPORT, null, 2) });
  });

  it('says when the data cannot be exported', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    await renderApp('/profil', { loggedIn: true, api: 'offline' });

    await user.press(await screen.findByText('Exporter mes données'));

    expect(await screen.findByText(/Le serveur est injoignable/)).toBeOnTheScreen();
    expect(share).not.toHaveBeenCalled();
  });

  it('says what the API answered when it refuses the export', async () => {
    jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    const { fetchMock } = await renderApp('/profil', { loggedIn: true });
    await screen.findByText('Exporter mes données');
    const usual = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((input, init) =>
      String(input).endsWith('/export')
        ? Promise.resolve(new Response(JSON.stringify({ message: 'Export indisponible' }), { status: 500 }))
        : usual(input, init),
    );

    await user.press(screen.getByText('Exporter mes données'));

    expect(await screen.findByText('Export indisponible')).toBeOnTheScreen();
  });

  it('says when the phone cannot share the data', async () => {
    jest.spyOn(Share, 'share').mockRejectedValue(new Error('Share is not supported'));
    await renderApp('/profil', { loggedIn: true });

    await user.press(await screen.findByText('Exporter mes données'));

    expect(await screen.findByText('Le partage n’est pas disponible sur cet appareil.')).toBeOnTheScreen();
  });

  it('downloads a file instead in a browser', async () => {
    const original = Platform.OS;
    Platform.OS = 'web';
    const click = jest.fn();
    const link = { click, href: '', download: '' };
    (globalThis as { document?: unknown }).document = { createElement: () => link };
    URL.createObjectURL = jest.fn(() => 'blob:x');
    URL.revokeObjectURL = jest.fn();
    const share = jest.spyOn(Share, 'share');
    try {
      await renderApp('/profil', { loggedIn: true });

      await user.press(await screen.findByText('Exporter mes données'));

      await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
      expect(link.download).toBe('mes-donnees-app-solaire.json');
      expect(share).not.toHaveBeenCalled();
    } finally {
      Platform.OS = original;
      delete (globalThis as { document?: unknown }).document;
    }
  });
});
