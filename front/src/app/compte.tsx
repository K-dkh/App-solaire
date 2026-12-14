import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';

import {
  AlertBanner,
  BackHeader,
  Card,
  DestructiveButton,
  InputField,
  PrimaryButton,
  Screen,
  SecondaryButton,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { validateEmail, validateName } from '../domain/authValidation';
import { ApiError, deleteAccount, fetchProfile, updateProfile } from '../services/api';
import { colors, MARGIN } from '../theme';

function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Le serveur est injoignable. Vérifiez votre connexion et réessayez.';
}

/** My account (FCT-04): name and e-mail, and the permanent deletion of the account (FCT-05). */
export default function AccountScreen() {
  const router = useRouter();
  const { session, updateEmail, logout } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [password, setPassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const loggedIn = session !== null;

  useEffect(() => {
    if (!loggedIn) {
      return;
    }
    let cancelled = false;
    fetchProfile()
      .then((profile) => {
        if (cancelled) return;
        setName(profile.nom);
        setEmail(profile.email);
        setLoaded(true);
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(messageOf(error));
      });
    return () => {
      cancelled = true;
    };
  }, [loggedIn]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/profil'));

  if (!loggedIn) {
    return (
      <Screen footer={<PrimaryButton title="Se connecter" onPress={() => router.replace('/login')} />}>
        <BackHeader title="Mon compte" onBack={goBack} />
        <AlertBanner message="Connectez-vous pour gérer votre compte." />
      </Screen>
    );
  }

  const onSave = async () => {
    const found = { name: validateName(name), email: validateEmail(email) };
    setErrors(found);
    setFormError(null);
    setSaved(false);
    if (found.name || found.email) {
      return;
    }
    setSaving(true);
    try {
      const profile = await updateProfile(name, email);
      await updateEmail(profile.email);
      setName(profile.nom);
      setEmail(profile.email);
      setSaved(true);
    } catch (error) {
      setFormError(messageOf(error));
    } finally {
      setSaving(false);
    }
  };

  const closeDialog = () => {
    setConfirmDelete(false);
    setPassword('');
    setDeleteError(null);
  };

  const onDelete = async () => {
    if (password === '') {
      setDeleteError('Saisissez votre mot de passe pour confirmer.');
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount(password);
      closeDialog();
      // The account no longer exists: forget the session (and the installation kept on this phone).
      await logout();
      router.replace('/');
    } catch (error) {
      setDeleteError(messageOf(error));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Screen footer={loaded ? <PrimaryButton title="Enregistrer" onPress={onSave} loading={saving} /> : undefined}>
      <BackHeader title="Mon compte" onBack={goBack} />

      {loadError ? <AlertBanner type="error" message={loadError} /> : null}
      {formError ? <AlertBanner type="error" message={formError} /> : null}
      {!loaded && !loadError ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.amber} size="large" />
        </View>
      ) : null}

      {loaded ? (
        <>
          {saved ? <Text style={styles.saved}>Vos informations ont été enregistrées.</Text> : null}
          <InputField
            label="Nom"
            value={name}
            onChangeText={(text) => {
              setName(text);
              setSaved(false);
              setErrors((e) => ({ ...e, name: undefined }));
            }}
            autoCapitalize="words"
            error={errors.name}
          />
          <InputField
            label="E-mail"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              setSaved(false);
              setErrors((e) => ({ ...e, email: undefined }));
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            error={errors.email}
          />
          <DestructiveButton title="Supprimer mon compte" onPress={() => setConfirmDelete(true)} />
        </>
      ) : null}

      <Modal visible={confirmDelete} transparent animationType="fade" onRequestClose={closeDialog}>
        <View style={styles.overlay}>
          <Card style={styles.dialog}>
            <Text style={styles.dialogTitle}>Supprimer mon compte</Text>
            <Text style={styles.dialogText}>
              Cette action est irréversible : votre compte, votre installation et toutes vos données seront supprimés du
              serveur. Saisissez votre mot de passe pour confirmer.
            </Text>
            {deleteError ? <AlertBanner type="error" message={deleteError} /> : null}
            <InputField
              label="Mot de passe"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                setDeleteError(null);
              }}
              secureTextEntry
              autoCapitalize="none"
            />
            <DestructiveButton title="Confirmer la suppression du compte" onPress={onDelete} />
            <SecondaryButton title="Annuler" onPress={closeDialog} />
          </Card>
        </View>
      </Modal>
      {deleting ? <ActivityIndicator color={colors.amber} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', paddingVertical: 24 },
  saved: { fontSize: 14, color: colors.green, fontWeight: '600' },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: MARGIN,
  },
  dialog: { padding: 24, width: '100%', maxWidth: 420, gap: 10 },
  dialogTitle: { fontSize: 18, fontWeight: '700', color: colors.dark },
  dialogText: { fontSize: 14, color: colors.slate, lineHeight: 21, marginBottom: 6 },
});
