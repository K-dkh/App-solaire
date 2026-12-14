import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AlertBanner, BackHeader, InputField, PrimaryButton, Screen } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { validateEmail } from '../domain/authValidation';
import { AuthError } from '../services/auth';
import { colors } from '../theme';

/** Login screen (FCT-02), as in the Figma mock-up. */
export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const onSubmit = async () => {
    const found = {
      email: validateEmail(email),
      password: password === '' ? 'Le mot de passe est obligatoire.' : undefined,
    };
    setErrors(found);
    setFormError(null);
    if (found.email || found.password) {
      return;
    }
    setSending(true);
    try {
      await login(email, password);
      router.dismissTo('/');
    } catch (error) {
      setFormError(error instanceof AuthError ? error.message : 'Une erreur est survenue.');
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen footer={<PrimaryButton title="Se connecter" onPress={onSubmit} loading={sending} />}>
      <BackHeader title="" onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <View style={styles.logoBlock}>
        <View style={styles.logo}>
          <Feather name="sun" size={32} color={colors.amber} />
        </View>
        <Text style={styles.title}>Connexion</Text>
        <Text style={styles.subtitle}>Retrouvez votre suivi solaire</Text>
      </View>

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
        error={errors.password}
      />

      <Pressable onPress={() => router.push({ pathname: '/forgot-password', params: { email } })} style={styles.linkRight}>
        <Text style={styles.link}>Mot de passe oublié ?</Text>
      </Pressable>

      <View style={styles.signup}>
        <Text style={styles.muted}>Pas encore de compte ?</Text>
        <Pressable onPress={() => router.replace('/register')}>
          <Text style={styles.link}> Créer un compte</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  logoBlock: { alignItems: 'center', marginBottom: 8 },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: colors.amberLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: { fontSize: 26, fontWeight: '700', color: colors.dark },
  subtitle: { fontSize: 14, color: colors.slate, marginTop: 4 },
  linkRight: { alignSelf: 'flex-end' },
  link: { color: colors.amber, fontWeight: '600', fontSize: 14 },
  signup: { flexDirection: 'row', justifyContent: 'center', marginTop: 8 },
  muted: { color: colors.slate, fontSize: 14 },
});
