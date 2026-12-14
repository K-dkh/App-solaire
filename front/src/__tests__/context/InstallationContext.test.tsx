import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { AuthProvider, useAuth } from '../../context/AuthContext';
import { InstallationProvider, useInstallation } from '../../context/InstallationContext';
import { ApiError, deleteRemoteInstallation, fetchRemoteInstallation } from '../../services/api';
import { loadInstallation, saveInstallation } from '../../storage/installationStorage';
import { makeInstallation } from '../helpers/fixtures';

// The real storage module is used, on top of the in-memory AsyncStorage mock (jest.setup.js).
// The server is simulated: each test decides what the API answers.
jest.mock('../../services/api', () => ({
  ...jest.requireActual<typeof import('../../services/api')>('../../services/api'),
  fetchRemoteInstallation: jest.fn(),
  deleteRemoteInstallation: jest.fn(),
}));
const fetchRemote = jest.mocked(fetchRemoteInstallation);
const deleteRemote = jest.mocked(deleteRemoteInstallation);

const SESSION_KEY = 'app-solaire/session/v1';

function Providers({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <InstallationProvider>{children}</InstallationProvider>
    </AuthProvider>
  );
}

async function renderInstallationHook() {
  const hook = await renderHook(() => ({ ...useInstallation(), auth: useAuth() }), { wrapper: Providers });
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
  return hook;
}

const logIn = () => AsyncStorage.setItem(SESSION_KEY, JSON.stringify({ email: 'kerene@exemple.fr', token: 'jwt-123' }));

describe('InstallationContext', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    fetchRemote.mockReset();
    deleteRemote.mockReset();
    await AsyncStorage.clear();
  });

  it('is loading until the local storage has been read', async () => {
    // The storage answers only when the test decides it, to observe the loading state.
    let answer!: (value: string | null) => void;
    jest.spyOn(AsyncStorage, 'getItem').mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );

    const { result } = await renderHook(() => useInstallation(), { wrapper: Providers });
    expect(result.current.isLoading).toBe(true);

    await act(async () => answer(null));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
  });

  it('starts without installation on a new device', async () => {
    const { result } = await renderInstallationHook();

    expect(result.current.installation).toBeNull();
    expect(fetchRemote).not.toHaveBeenCalled();
  });

  it('TC-07-05: gives back the installation saved during a previous session', async () => {
    const saved = makeInstallation();
    await saveInstallation(saved);

    const { result } = await renderInstallationHook();

    expect(result.current.installation).toEqual(saved);
    // Not logged in: the server is not asked.
    expect(fetchRemote).not.toHaveBeenCalled();
  });

  it('saves an installation on the device and shares it with every screen', async () => {
    const { result } = await renderInstallationHook();
    const installation = makeInstallation();

    await act(() => result.current.save(installation));

    expect(result.current.installation).toEqual(installation);
    await expect(loadInstallation()).resolves.toEqual(installation);
  });

  it('removes the installation from the device', async () => {
    await saveInstallation(makeInstallation());
    const { result } = await renderInstallationHook();

    await act(() => result.current.remove());

    expect(result.current.installation).toBeNull();
    await expect(loadInstallation()).resolves.toBeNull();
    expect(deleteRemote).not.toHaveBeenCalled();
  });

  it('keeps the previous installation when saving fails', async () => {
    const previous = makeInstallation();
    await saveInstallation(previous);
    const { result } = await renderInstallationHook();
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk full'));

    await expect(act(() => result.current.save(makeInstallation({ costEur: 1 })))).rejects.toThrow('disk full');

    expect(result.current.installation).toEqual(previous);
  });

  it('cannot be used outside InstallationProvider', async () => {
    // React logs the error thrown during rendering: silence it to keep the test output readable.
    jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(renderHook(() => useInstallation())).rejects.toThrow(
      'useInstallation must be used inside InstallationProvider',
    );
  });

  describe('server as the source of truth (FCT-12)', () => {
    it('shows the installation of the server and keeps a copy on the device', async () => {
      await logIn();
      const onServer = makeInstallation({ remoteId: 42, address: '', costEur: 12000 });
      fetchRemote.mockResolvedValueOnce(onServer);

      const { result } = await renderInstallationHook();

      await waitFor(() => expect(result.current.installation).toEqual(onServer));
      await expect(loadInstallation()).resolves.toEqual(onServer);
    });

    it('asks the server with the copy of the device, to keep its address', async () => {
      await logIn();
      const local = makeInstallation({ remoteId: 42 });
      await saveInstallation(local);
      fetchRemote.mockResolvedValueOnce(local);

      const { result } = await renderInstallationHook();

      await waitFor(() => expect(fetchRemote).toHaveBeenCalledWith(local));
      expect(result.current.installation).toEqual(local);
    });

    it('shows the copy of the device when the server cannot be reached', async () => {
      await logIn();
      const local = makeInstallation({ remoteId: 42 });
      await saveInstallation(local);
      fetchRemote.mockRejectedValueOnce(new TypeError('Network request failed'));

      const { result } = await renderInstallationHook();

      await waitFor(() => expect(fetchRemote).toHaveBeenCalledTimes(1));
      expect(result.current.installation).toEqual(local);
    });

    it('forgets an installation that no longer exists on the server', async () => {
      await logIn();
      await saveInstallation(makeInstallation({ remoteId: 42 }));
      fetchRemote.mockResolvedValueOnce(null);

      const { result } = await renderInstallationHook();

      await waitFor(() => expect(result.current.installation).toBeNull());
      await expect(loadInstallation()).resolves.toBeNull();
    });

    it('keeps an installation that was never sent to the server', async () => {
      await logIn();
      const local = makeInstallation();
      await saveInstallation(local);
      fetchRemote.mockResolvedValueOnce(null);

      const { result } = await renderInstallationHook();

      await waitFor(() => expect(fetchRemote).toHaveBeenCalledTimes(1));
      expect(result.current.installation).toEqual(local);
    });

    it('forgets the installation of the device when the user logs out', async () => {
      await logIn();
      const local = makeInstallation({ remoteId: 42 });
      await saveInstallation(local);
      fetchRemote.mockResolvedValue(local);
      const { result } = await renderInstallationHook();
      await waitFor(() => expect(fetchRemote).toHaveBeenCalledTimes(1));

      await act(() => result.current.auth.logout());

      await waitFor(() => expect(result.current.installation).toBeNull());
      await expect(loadInstallation()).resolves.toBeNull();
    });

    it('deletes the installation on the server, then on the device', async () => {
      await logIn();
      const local = makeInstallation({ remoteId: 42 });
      await saveInstallation(local);
      fetchRemote.mockResolvedValueOnce(local);
      deleteRemote.mockResolvedValueOnce();
      const { result } = await renderInstallationHook();

      await act(() => result.current.remove());

      expect(deleteRemote).toHaveBeenCalledWith(42);
      expect(result.current.installation).toBeNull();
      await expect(loadInstallation()).resolves.toBeNull();
    });

    it('deletes the copy of the device when the server no longer knows the installation', async () => {
      await logIn();
      const local = makeInstallation({ remoteId: 42 });
      await saveInstallation(local);
      fetchRemote.mockResolvedValueOnce(local);
      deleteRemote.mockRejectedValueOnce(new ApiError(404, 'Installation introuvable'));
      const { result } = await renderInstallationHook();

      await act(() => result.current.remove());

      expect(result.current.installation).toBeNull();
    });

    it('keeps the installation when the server cannot delete it', async () => {
      await logIn();
      const local = makeInstallation({ remoteId: 42 });
      await saveInstallation(local);
      fetchRemote.mockResolvedValueOnce(local);
      deleteRemote.mockRejectedValueOnce(new TypeError('Network request failed'));
      const { result } = await renderInstallationHook();

      await expect(act(() => result.current.remove())).rejects.toThrow('Network request failed');

      expect(result.current.installation).toEqual(local);
      await expect(loadInstallation()).resolves.toEqual(local);
    });
  });
});
