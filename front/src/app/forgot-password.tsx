import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { AlertBanner, BackHeader, InputField, PrimaryButton, Screen, StepProgress } from '../components/ui';
import {
  PASSWORD_MIN_LENGTH,
  validateEmail,
  validatePassword,
  validatePasswordConfirmation,
  validateResetToken,
} from '../domain/authValidation';
import { AuthError, confirmPasswordReset, requestPasswordReset } from '../services/auth';
import { colors } from '../theme';

type Errors = { email?: string; link?: string; password?: string; confirmation?: string };

/** Forgotten password in 2 steps (FCT-03): e-mail, then link received + new password. */
export default function ForgotPasswordScreen() {
  const router = useRouter();
  // The link e-mailed by the API opens this screen with ?token=...: go straight to step 2.
  const params = useLocalSearchParams<{ email?: string; token?: string }>();
  const [step, setStep] = useState<1 | 2>(params.token ? 2 : 1);
  const [email, setEmail] = useState(params.email ?? '');
  const [link, setLink] = useState(params.token ?? '');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  const clear = (field: keyof Errors) => setErrors((e) => ({ ...e, [field]: undefined }));

  const sendLink = async () => {
    const emailError = validateEmail(email);
    setErrors({ email: emailError });
    setFormError(null);
    if (emailError) {
      return;
    }
    setSending(true);
    try {
      await requestPasswordReset(email);
      setInfo(`Si un compte existe pour ${email.trim()}, un lien de réinitialisation vient d’y être envoyé (valable 30 minutes).`);
      setStep(2);
    } catch (error) {
      setFormError(error instanceof AuthError ? error.message : 'Une erreur est survenue.');
    } finally {
      setSending(false);
    }
  };

  const changePassword = async () => {
    const found: Errors = {
      link: validateResetToken(link),
      password: validatePassword(password),
      confirmation: validatePasswordConfirmation(password, confirmation),
    };
    setErrors(found);
    setFormError(null);
    if (Object.values(found).some(Boolean)) {
      return;
    }
    setSending(true);
    try {
      await confirmPasswordReset(link, password);
      setDone(true);
    } catch (error) {
      setFormError(error instanceof AuthError ? error.message : 'Une erreur est survenue.');
    } finally {
      setSending(false);
    }
  };

  const back = () => {
    if (step === 2 && !done) {
      setStep(1);
      setFormError(null);
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/login');
    }
  };

  if (done) {
    return (
      <Screen footer={<PrimaryButton title="Se connecter" onPress={() => router.replace('/login')} />}>
        <BackHeader title="Mot de passe oublié" onBack={back} />
        <AlertBanner message="Votre mot de passe a été modifié. Vous pouvez vous connecter." />
      </Screen>
    );
  }

  const footer =
    step === 1 ? (
      <PrimaryButton title="Recevoir un lien" onPress={sendLink} loading={sending} />
    ) : (
      <PrimaryButton title="Changer mon mot de passe" onPress={changePassword} loading={sending} />
    );

  return (
    <Screen footer={footer}>
      <BackHeader title="Mot de passe oublié" onBack={back} />
      <StepProgress step={step} total={2} label={step === 1 ? 'Votre e-mail' : 'Lien et nouveau mot de passe'} />

      {formError ? <AlertBanner type="error" message={formError} /> : null}

      {step === 1 ? (
        <>
          <Text style={styles.text}>
            Indiquez l’e-mail de votre compte : nous vous enverrons un lien pour choisir un nouveau mot de passe.
          </Text>
          <InputField
            label="E-mail"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              clear('email');
            }}
            placeholder="vous@exemple.fr"
            keyboardType="email-address"
            autoCapitalize="none"
            error={errors.email}
          />
          <Pressable
            onPress={() => {
              setErrors({});
              setFormError(null);
              setStep(2);
            }}
            style={styles.linkRight}
          >
            <Text style={styles.link}>J’ai déjà un lien</Text>
          </Pressable>
        </>
      ) : (
        <>
          {info ? <Text style={styles.text}>{info}</Text> : null}
          <InputField
            label="Lien reçu par e-mail"
            value={link}
            onChangeText={(text) => {
              setLink(text);
              clear('link');
            }}
            placeholder="Collez le lien reçu"
            autoCapitalize="none"
            hint="Vous pouvez coller le lien en entier."
            error={errors.link}
          />
          <InputField
            label="Nouveau mot de passe"
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              clear('password');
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
              clear('confirmation');
            }}
            secureTextEntry
            autoCapitalize="none"
            error={errors.confirmation}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 14, color: colors.slate, lineHeight: 20 },
  linkRight: { alignSelf: 'flex-end' },
  link: { color: colors.amber, fontWeight: '600', fontSize: 14 },
});
