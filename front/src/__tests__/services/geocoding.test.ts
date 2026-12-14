import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import * as Location from 'expo-location';

import { geocodeAddress } from '../../services/geocoding';

jest.mock('expo-location', () => ({ geocodeAsync: jest.fn() }));
const geocode = jest.mocked(Location.geocodeAsync);
const fetchMock = jest.fn<typeof fetch>();

function banResponse(coordinates?: [number, number]): Response {
  const features = coordinates ? [{ geometry: { coordinates } }] : [];
  return new Response(JSON.stringify({ features }), { status: 200 });
}

describe('geocodeAddress (FCT-08)', () => {
  beforeEach(() => {
    geocode.mockReset();
    fetchMock.mockReset();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  it('uses the geocoder of the phone and rounds to ~1 km', async () => {
    geocode.mockResolvedValueOnce([{ latitude: 43.9493, longitude: 4.8055, accuracy: 0 }] as Location.LocationGeocodedLocation[]);

    await expect(geocodeAddress('12 rue des Lilas, Avignon')).resolves.toEqual({ latitude: 43.95, longitude: 4.81 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('falls back to the national address API when the device cannot geocode (web)', async () => {
    geocode.mockRejectedValueOnce(new Error('geocodeAsync is not available on web'));
    fetchMock.mockResolvedValueOnce(banResponse([4.8055, 43.9493]));

    await expect(geocodeAddress('12 rue des Lilas, Avignon')).resolves.toEqual({ latitude: 43.95, longitude: 4.81 });
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'https://api-adresse.data.gouv.fr/search/?q=12%20rue%20des%20Lilas%2C%20Avignon&limit=1',
    );
  });

  it('returns null when the address is not found', async () => {
    geocode.mockResolvedValueOnce([]);
    fetchMock.mockResolvedValueOnce(banResponse());

    await expect(geocodeAddress('nulle part')).resolves.toBeNull();
  });

  it('returns null when the address API fails or cannot be reached', async () => {
    geocode.mockResolvedValue([]);
    fetchMock.mockResolvedValueOnce(new Response('error', { status: 500 }));
    await expect(geocodeAddress('Avignon')).resolves.toBeNull();

    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(geocodeAddress('Avignon')).resolves.toBeNull();
  });

  it('does not look up an empty address', async () => {
    await expect(geocodeAddress('   ')).resolves.toBeNull();
    expect(geocode).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
