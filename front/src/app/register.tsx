import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AlertBanner, BackHeader, InputField, PrimaryButton, Screen } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import {
  PASSWORD_MIN_LENGTH,
  validateConsent,
  validateEmail,
  validateName,
  validatePassword,
  validatePasswordConfirmation,
} from '../domain/authValidation';
import { AuthError } from '../services/auth';
import { colors } from '../theme';

type Errors = { name?: string; email?: string; password?: string; confirmation?: string; consent?: string };

/** Sign-up screen (FCT-01), as in the Figma mock-up. */
export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const onSubmit = async () => {
    const found: Errors = {
      name: validateName(name),
      email: validateEmail(email),
      password: validatePassword(password),
      confirmation: validatePasswordConfirmation(password, confirmation),
      consent: validateConsent(consent),
    };
    setErrors(found);
    setFormError(null);
    if (found.name || found.email || found.password || found.confirmation || found.consent) {
      return;
    }
    setSending(true);
    try {
      await register({ name, email, password, gdprConsent: consent });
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
        label="Nom"
        value={name}
        onChangeText={(text) => {
          setName(text);
          setErrors((e) => ({ ...e, name: undefined }));
        }}
        placeholder="Votre nom"
        autoCapitalize="words"
        error={errors.name}
      />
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

      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel="J’accepte le traitement de mes données (RGPD)"
        accessibilityState={{ checked: consent }}
        onPress={() => {
          setConsent((value) => !value);
          setErrors((e) => ({ ...e, consent: undefined }));
        }}
        style={styles.consent}
      >
        <Feather name={consent ? 'check-square' : 'square'} size={22} color={colors.amber} />
        <Text style={styles.consentText}>J’accepte le traitement de mes données (RGPD)</Text>
      </Pressable>
      {errors.consent ? <Text style={styles.consentError}>{errors.consent}</Text> : null}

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
  consent: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  consentText: { color: colors.slate, fontSize: 14, flex: 1 },
  consentError: { color: colors.red, fontSize: 13 },
  login: { flexDirection: 'row', justifyContent: 'center', marginTop: 8 },
  muted: { color: colors.slate, fontSize: 14 },
  link: { color: colors.amber, fontWeight: '600', fontSize: 14 },
});
