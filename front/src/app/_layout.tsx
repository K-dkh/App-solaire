import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider } from '../context/AuthContext';
import { InstallationProvider } from '../context/InstallationContext';
import { colors } from '../theme';

// Each screen draws its own header (BackHeader), as in the Figma mock-up.
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <InstallationProvider>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="installation/setup" />
            <Stack.Screen name="installation/index" />
            <Stack.Screen name="installation/consommation" />
            <Stack.Screen name="compte" />
            <Stack.Screen name="login" />
            <Stack.Screen name="register" />
            <Stack.Screen name="forgot-password" />
          </Stack>
        </InstallationProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
