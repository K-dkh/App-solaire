import { describe, expect, it } from '@jest/globals';
import { screen, userEvent, waitFor } from '@testing-library/react-native';

import { formatDay } from '../../domain/weather';
import { makeInstallation } from '../helpers/fixtures';
import { makeWeather, renderApp } from '../helpers/renderApp';

const user = userEvent.setup();
const SAVED = makeInstallation({ remoteId: 42 });
const WEATHER = makeWeather();
const TOMORROW = WEATHER.days[1];
const tomorrowButton = () => screen.findByRole('button', { name: `Corriger la météo du ${formatDay(TOMORROW.date)}` });

type FetchMock = Awaited<ReturnType<typeof renderApp>>['fetchMock'];
const weatherCalls = (fetchMock: FetchMock, method: string) =>
  fetchMock.mock.calls.filter(([url, init]) => String(url).includes('/meteo') && (init?.method ?? 'GET') === method);

describe('Weather (FCT-20, FCT-22, FCT-23)', () => {
  it('asks to log in and save the installation when there is none on the server', async () => {
    const { fetchMock } = await renderApp('/meteo', { installation: makeInstallation() });

    expect(await screen.findByText(/connectez-vous et enregistrez-la pour la voir/)).toBeOnTheScreen();
    expect(weatherCalls(fetchMock, 'GET')).toHaveLength(0);
  });

  it('shows today, the next days and the date of the last update', async () => {
    const { fetchMock } = await renderApp('/meteo', { installation: SAVED, loggedIn: true });

    expect(await screen.findByText('Aujourd’hui')).toBeOnTheScreen();
    expect(screen.getByText('4,5 kWh/m²')).toBeOnTheScreen();
    expect(screen.getByText('Nuages : 30 %')).toBeOnTheScreen();
    expect(screen.getByText('Températures : 3° / 12°')).toBeOnTheScreen();
    expect(screen.getAllByRole('button', { name: /Corriger la météo du/ })).toHaveLength(6);
    expect(screen.getByText(/Mis à jour le/)).toBeOnTheScreen();
    expect(weatherCalls(fetchMock, 'GET')[0][0]).toBe('http://localhost:8080/api/v1/installations/42/meteo');
  });

  it('warns when the weather service does not answer and the values are the last known ones', async () => {
    await renderApp('/meteo', { installation: SAVED, loggedIn: true, weather: makeWeather({ stale: true }) });

    expect(await screen.findByText('Le service météo ne répond pas : ces prévisions sont les dernières connues.')).toBeOnTheScreen();
  });

  it('says when there is no forecast', async () => {
    await renderApp('/meteo', { installation: SAVED, loggedIn: true, weather: makeWeather({ days: [] }) });

    expect(await screen.findByText('Aucune prévision disponible.')).toBeOnTheScreen();
  });

  it('says when the weather cannot be read', async () => {
    await renderApp('/meteo', { installation: SAVED, loggedIn: true, api: 'offline' });

    expect(await screen.findByText(/Le serveur est injoignable/)).toBeOnTheScreen();
  });

  it('marks the days typed by the user', async () => {
    const days = makeWeather().days.map((day, index) => (index <= 1 ? { ...day, manual: true } : day));
    await renderApp('/meteo', { installation: SAVED, loggedIn: true, weather: makeWeather({ days }) });

    expect(await screen.findByText('Valeurs saisies par vous')).toBeOnTheScreen();
    expect(screen.getByText(/· saisie manuelle/)).toBeOnTheScreen();
  });

  describe('manual entry of a day', () => {
    it('checks the values before sending them', async () => {
      const { fetchMock } = await renderApp('/meteo', { installation: SAVED, loggedIn: true });
      await user.press(await tomorrowButton());
      await user.clear(screen.getByLabelText('Ensoleillement (kWh/m²)'));
      await user.clear(screen.getByLabelText('Température max (°C)'));
      await user.type(screen.getByLabelText('Température max (°C)'), '5');
      await user.clear(screen.getByLabelText('Température min (°C)'));
      await user.type(screen.getByLabelText('Température min (°C)'), '8');

      await user.press(screen.getByRole('button', { name: 'Enregistrer' }));

      expect(await screen.findByText('L’ensoleillement est obligatoire.')).toBeOnTheScreen();
      expect(screen.getByText('La température min ne peut pas dépasser la température max.')).toBeOnTheScreen();
      expect(weatherCalls(fetchMock, 'PUT')).toHaveLength(0);

      await user.type(screen.getByLabelText('Ensoleillement (kWh/m²)'), '3');
      expect(screen.queryByText('L’ensoleillement est obligatoire.')).not.toBeOnTheScreen();
    });

    it('saves the values of the day, then shows the weather again', async () => {
      const { fetchMock } = await renderApp('/meteo', { installation: SAVED, loggedIn: true });
      await user.press(await tomorrowButton());
      expect(screen.getByLabelText('Ensoleillement (kWh/m²)')).toHaveDisplayValue('4,6');
      await user.clear(screen.getByLabelText('Ensoleillement (kWh/m²)'));
      await user.type(screen.getByLabelText('Ensoleillement (kWh/m²)'), '2,5');
      await user.clear(screen.getByLabelText('Couverture nuageuse (%)'));

      await user.press(screen.getByRole('button', { name: 'Enregistrer' }));

      await waitFor(() => expect(screen.queryByLabelText('Ensoleillement (kWh/m²)')).not.toBeOnTheScreen());
      const put = weatherCalls(fetchMock, 'PUT')[0];
      expect(put[0]).toBe(`http://localhost:8080/api/v1/installations/42/meteo/${TOMORROW.date}`);
      expect(put[1]?.headers).toMatchObject({ Authorization: 'Bearer jwt-123' });
      expect(JSON.parse(String(put[1]?.body))).toEqual({
        sunshineKwhM2: 2.5,
        cloudCoverPercent: null,
        temperatureMaxC: 13,
        temperatureMinC: 4,
      });
      expect(weatherCalls(fetchMock, 'GET')).toHaveLength(2);
    });

    it('can be cancelled', async () => {
      const { fetchMock } = await renderApp('/meteo', { installation: SAVED, loggedIn: true });
      await user.press(await tomorrowButton());

      await user.press(screen.getByRole('button', { name: 'Annuler' }));

      expect(screen.queryByLabelText('Ensoleillement (kWh/m²)')).not.toBeOnTheScreen();
      expect(weatherCalls(fetchMock, 'PUT')).toHaveLength(0);
    });

    it('also corrects today', async () => {
      await renderApp('/meteo', { installation: SAVED, loggedIn: true });

      await user.press(await screen.findByRole('button', { name: /Corriger cette journée/ }));

      expect(screen.getByText('Météo du Aujourd’hui')).toBeOnTheScreen();
      expect(screen.getByLabelText('Ensoleillement (kWh/m²)')).toHaveDisplayValue('4,5');
    });

    it('gives back the forecast of a day typed by the user', async () => {
      const days = makeWeather().days.map((day, index) => (index === 1 ? { ...day, manual: true } : day));
      const { fetchMock } = await renderApp('/meteo', { installation: SAVED, loggedIn: true, weather: makeWeather({ days }) });
      await user.press(await tomorrowButton());

      await user.press(screen.getByRole('button', { name: /Rétablir la prévision/ }));

      await waitFor(() => expect(weatherCalls(fetchMock, 'DELETE')).toHaveLength(1));
      expect(weatherCalls(fetchMock, 'DELETE')[0][0]).toBe(`http://localhost:8080/api/v1/installations/42/meteo/${TOMORROW.date}`);
      expect(screen.queryByLabelText('Ensoleillement (kWh/m²)')).not.toBeOnTheScreen();
    });

    it('does not offer to restore a day that is still the forecast', async () => {
      await renderApp('/meteo', { installation: SAVED, loggedIn: true });
      await user.press(await tomorrowButton());

      expect(screen.queryByRole('button', { name: /Rétablir la prévision/ })).not.toBeOnTheScreen();
    });

    it('shows the message of the API when it refuses the values', async () => {
      const { fetchMock } = await renderApp('/meteo', { installation: SAVED, loggedIn: true });
      await user.press(await tomorrowButton());
      const usual = fetchMock.getMockImplementation()!;
      fetchMock.mockImplementation((input, init) =>
        init?.method === 'PUT'
          ? Promise.resolve(new Response(JSON.stringify({ message: 'La date doit être comprise entre aujourd\'hui et dans 6 jours' }), { status: 400 }))
          : usual(input, init),
      );

      await user.press(screen.getByRole('button', { name: 'Enregistrer' }));

      expect(await screen.findByText(/La date doit être comprise entre/)).toBeOnTheScreen();
      expect(screen.getByLabelText('Ensoleillement (kWh/m²)')).toBeOnTheScreen();
    });

    it('says when the server cannot be reached while saving', async () => {
      const { fetchMock } = await renderApp('/meteo', { installation: SAVED, loggedIn: true });
      await user.press(await tomorrowButton());
      const usual = fetchMock.getMockImplementation()!;
      fetchMock.mockImplementation((input, init) =>
        init?.method === 'PUT' ? Promise.reject(new TypeError('Network request failed')) : usual(input, init),
      );

      await user.press(screen.getByRole('button', { name: 'Enregistrer' }));

      expect(await screen.findByText(/Le serveur est injoignable/)).toBeOnTheScreen();
    });
  });
});
