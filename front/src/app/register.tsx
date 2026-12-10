import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AlertBanner, BackHeader, InputField, PrimaryButton, Screen } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import {
  PASSWORD_MIN_LENGTH,
  validateEmail,
  validatePassword,
  validatePasswordConfirmation,
} from '../domain/authValidation';
import { AuthError } from '../services/auth';
import { colors } from '../theme';

type Errors = { email?: string; password?: string; confirmation?: string };

/** Sign-up screen (FCT-01), as in the Figma mock-up. */
export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const onSubmit = async () => {
    const found: Errors = {
      email: validateEmail(email),
      password: validatePassword(password),
      confirmation: validatePasswordConfirmation(password, confirmation),
    };
    setErrors(found);
    setFormError(null);
    if (found.email || found.password || found.confirmation) {
      return;
    }
    setSending(true);
    try {
      await register(email, password);
      router.dismissTo('/');
    } catch (error) {
      setFormError(error instanceof AuthError ? error.message : 'Une erreur est survenue.');
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen footer={<PrimaryButton title="Créer mon compte" onPress={onSubmit} loading={sending} />}>
      <BackHeader title="Créer un compte" onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />

      {formError ? <AlertBanner type="error" message={formError} /> : null}

      <InputField
        label="E-mail"
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          setErrors((e) => ({ ...e, email: undefined }));
        }}
        placeholder="vous@exemple.fr"
        keyboardType="email-address"
        autoCapitalize="none"
        error={errors.email}
      />
      <InputField
        label="Mot de passe"
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          setErrors((e) => ({ ...e, password: undefined }));
        }}
        secureTextEntry
        autoCapitalize="none"
        hint={`Au moins ${PASSWORD_MIN_LENGTH} caractères.`}
        error={errors.password}
      />
      <InputField
        label="Confirmer le mot de passe"
        value={confirmation}
        onChangeText={(text) => {
          setConfirmation(text);
          setErrors((e) => ({ ...e, confirmation: undefined }));
        }}
        secureTextEntry
        autoCapitalize="none"
        error={errors.confirmation}
      />

      <View style={styles.login}>
        <Text style={styles.muted}>Déjà un compte ?</Text>
        <Pressable onPress={() => router.replace('/login')}>
          <Text style={styles.link}> Se connecter</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  login: { flexDirection: 'row', justifyContent: 'center', marginTop: 8 },
  muted: { color: colors.slate, fontSize: 14 },
  link: { color: colors.amber, fontWeight: '600', fontSize: 14 },
});
