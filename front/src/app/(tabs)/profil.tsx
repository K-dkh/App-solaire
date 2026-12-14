import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Share, StyleSheet, Text, View } from 'react-native';

import { AlertBanner, Card, ListRow, Screen, SectionTitle } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useInstallation } from '../../context/InstallationContext';
import { ApiError, exportPersonalData } from '../../services/api';
import { colors } from '../../theme';

// Profile: account (FCT-01, FCT-02), installation and data options.
// The app is not locked behind the login yet: it will be once the account API is ready.
/** Hands the text to the share sheet of the phone, or downloads it as a file in a browser. */
async function shareData(text: string) {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mes-donnees-app-solaire.json';
    link.click();
    URL.revokeObjectURL(url);
    return;
  }
  await Share.share({ title: 'Mes données App-solaire', message: text });
}

export default function ProfileScreen() {
  const router = useRouter();
  const { installation } = useInstallation();
  const { session, logout } = useAuth();
  const [exportError, setExportError] = useState<string | null>(null);

  /** FCT-06: the data of the account, handed to the share sheet of the phone (mail, notes, files...). */
  const onExport = async () => {
    setExportError(null);
    let data;
    try {
      data = await exportPersonalData();
    } catch (error) {
      setExportError(
        error instanceof ApiError ? error.message : 'Le serveur est injoignable. Vérifiez votre connexion et réessayez.',
      );
      return;
    }
    try {
      await shareData(JSON.stringify(data, null, 2));
    } catch {
      setExportError('Le partage n’est pas disponible sur cet appareil.');
    }
  };

  return (
    <Screen>
      <View style={styles.avatarBlock}>
        <View style={styles.avatar}>
          <Feather name="user" size={32} color={colors.amber} />
        </View>
        <Text style={styles.name}>{installation?.name ?? 'Mon profil'}</Text>
        <Text style={styles.sub}>{session ? session.email : 'Non connecté'}</Text>
      </View>

      <SectionTitle>Compte</SectionTitle>
      <Card style={styles.list}>
        {session ? (
          <>
            <ListRow icon="user" label="Mon compte" sublabel={session.email} onPress={() => router.push('/compte')} />
            <ListRow icon="log-out" color={colors.red} label="Se déconnecter" onPress={() => void logout()} />
          </>
        ) : (
          <>
            <ListRow icon="log-in" color={colors.amber} label="Se connecter" onPress={() => router.push('/login')} />
            <ListRow icon="user-plus" label="Créer un compte" onPress={() => router.push('/register')} />
          </>
        )}
      </Card>

      <SectionTitle>Installation</SectionTitle>
      <Card style={styles.list}>
        <ListRow
          icon="zap"
          color={colors.amber}
          label="Mon installation"
          sublabel={installation ? installation.address || 'Position GPS' : 'Aucune installation'}
          onPress={() => router.push(installation ? '/installation' : '/installation/setup')}
        />
      </Card>

      {exportError ? <AlertBanner type="error" message={exportError} /> : null}
      <SectionTitle>Données</SectionTitle>
      <Card style={styles.list}>
        <ListRow
          icon="download"
          label="Exporter mes données"
          sublabel={session ? 'Compte, installation, consommation et météo saisie' : 'Connectez-vous pour exporter vos données'}
          onPress={session ? () => void onExport() : undefined}
        />
        <ListRow icon="lock" label="Confidentialité" sublabel="Votre adresse reste sur votre appareil" />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  avatarBlock: { alignItems: 'center', paddingBottom: 6 },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.amberLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  name: { fontSize: 18, fontWeight: '700', color: colors.dark },
  sub: { fontSize: 14, color: colors.slate },
  list: { overflow: 'hidden' },
});
