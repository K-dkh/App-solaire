import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { AlertBanner, BackHeader, InputField, PrimaryButton, Screen } from '../../components/ui';
import { useInstallation } from '../../context/InstallationContext';
import { formatNumber, parseFrenchNumber } from '../../domain/calculations';
import { formatConsumptionInput, MONTHS, parseConsumption, validateConsumption } from '../../domain/consumption';
import { ApiError, fetchConsumption, saveConsumption } from '../../services/api';
import type { Consumption } from '../../services/api';
import { colors } from '../../theme';

function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Le serveur est injoignable. Vérifiez votre connexion et réessayez.';
}

/** Monthly consumption of the home (FCT-40): the 12 values in kWh, saved on the server. */
export default function ConsumptionScreen() {
  const router = useRouter();
  const { installation, save } = useInstallation();
  const remoteId = installation?.remoteId;
  const [loaded, setLoaded] = useState<Consumption | null>(null);
  const [values, setValues] = useState<string[]>(() => MONTHS.map(() => ''));
  const [errors, setErrors] = useState<(string | undefined)[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (remoteId === undefined) {
      return;
    }
    let cancelled = false;
    fetchConsumption(remoteId)
      .then((consumption) => {
        if (cancelled) return;
        setLoaded(consumption);
        setValues(consumption.monthlyKwh.map(formatConsumptionInput));
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(messageOf(error));
      });
    return () => {
      cancelled = true;
    };
  }, [remoteId]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/installation'));

  if (!installation || remoteId === undefined) {
    return (
      <Screen>
        <BackHeader title="Ma consommation" onBack={goBack} />
        <AlertBanner message="Enregistrez d’abord votre installation sur le serveur (connectez-vous, puis enregistrez-la) pour saisir votre consommation." />
      </Screen>
    );
  }

  const total = values.reduce((sum, raw) => {
    const value = parseFrenchNumber(raw);
    return Number.isNaN(value) ? sum : sum + value;
  }, 0);

  const onSave = async () => {
    const found = validateConsumption(values);
    setErrors(found);
    setSubmitError(null);
    if (found.some(Boolean)) {
      return;
    }
    setSaving(true);
    try {
      await saveConsumption(remoteId, parseConsumption(values));
      // The savings of the dashboard depend on the consumption: a new version makes it ask the API again.
      await save({ ...installation, updatedAt: new Date().toISOString() });
      goBack();
    } catch (error) {
      setSubmitError(messageOf(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen footer={<PrimaryButton title="Enregistrer ma consommation" onPress={onSave} loading={saving} disabled={loaded === null} />}>
      <BackHeader title="Ma consommation" onBack={goBack} />

      {loadError ? <AlertBanner type="error" message={loadError} /> : null}
      {submitError ? <AlertBanner type="error" message={submitError} /> : null}

      {loaded === null && !loadError ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.amber} size="large" />
        </View>
      ) : null}

      {loaded !== null ? (
        <>
          <Text style={styles.text}>
            {loaded.source === 'simulee'
              ? 'Estimation pour un foyer de 2 personnes. Saisissez vos relevés mensuels (en kWh) pour obtenir des économies plus précises.'
              : 'Vos relevés mensuels, en kWh. Ils servent à calculer vos économies.'}
          </Text>
          <Text style={styles.total}>Total annuel : {formatNumber(total, 0)} kWh</Text>
          {MONTHS.map((month, index) => (
            <InputField
              key={month}
              label={`${month} (kWh)`}
              value={values[index]}
              onChangeText={(text) => {
                setValues((current) => current.map((value, i) => (i === index ? text : value)));
                setErrors((current) => current.map((error, i) => (i === index ? undefined : error)));
              }}
              keyboardType="decimal-pad"
              error={errors[index]}
            />
          ))}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', paddingVertical: 24 },
  text: { fontSize: 14, color: colors.slate, lineHeight: 20 },
  total: { fontSize: 15, fontWeight: '600', color: colors.dark },
});
