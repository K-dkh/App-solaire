import Feather from '@expo/vector-icons/Feather';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  AlertBanner,
  BackHeader,
  Card,
  DestructiveButton,
  InputField,
  PrimaryButton,
  Screen,
  SecondaryButton,
} from '../../components/ui';
import { useInstallation } from '../../context/InstallationContext';
import { formatNumber } from '../../domain/calculations';
import { formatDay, toManualWeather, toWeatherForm, validateWeather } from '../../domain/weather';
import type { WeatherDay, WeatherForm, WeatherFormErrors } from '../../domain/weather';
import { ApiError, clearManualWeather, fetchWeather, saveManualWeather } from '../../services/api';
import type { Weather } from '../../services/api';
import { colors } from '../../theme';

function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Le serveur est injoignable. Vérifiez votre connexion et réessayez.';
}

const temperatures = (day: WeatherDay) =>
  day.temperatureMinC === null && day.temperatureMaxC === null
    ? null
    : `${day.temperatureMinC === null ? '—' : `${formatNumber(day.temperatureMinC, 0)}°`} / ${
        day.temperatureMaxC === null ? '—' : `${formatNumber(day.temperatureMaxC, 0)}°`
      }`;

/** Weather of the installation: today, the next days and a manual correction for a day (FCT-20 to FCT-23). */
export default function WeatherScreen() {
  const { installation } = useInstallation();
  const remoteId = installation?.remoteId;
  const [weather, setWeather] = useState<Weather | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<WeatherDay | null>(null);
  const [form, setForm] = useState<WeatherForm | null>(null);
  const [errors, setErrors] = useState<WeatherFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (remoteId === undefined) {
      return;
    }
    try {
      setWeather(await fetchWeather(remoteId));
      setLoadError(null);
    } catch (error) {
      setLoadError(messageOf(error));
    }
  }, [remoteId]);

  // The tab stays mounted: read the weather again each time the user comes back to it.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!installation || remoteId === undefined) {
    return (
      <Screen>
        <BackHeader title="Météo" />
        <AlertBanner message="La météo est donnée pour l’emplacement de votre installation : connectez-vous et enregistrez-la pour la voir." />
      </Screen>
    );
  }

  const open = (day: WeatherDay) => {
    setEditing(day);
    setForm(toWeatherForm(day));
    setErrors({});
    setSubmitError(null);
  };

  const close = () => {
    setEditing(null);
    setForm(null);
  };

  const change = (field: keyof WeatherForm, text: string) => {
    setForm((current) => (current ? { ...current, [field]: text } : current));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  /** Runs a change on the server, then shows the weather as the server now has it. */
  const apply = async (action: () => Promise<unknown>) => {
    setSaving(true);
    setSubmitError(null);
    try {
      await action();
      close();
      await load();
    } catch (error) {
      setSubmitError(messageOf(error));
    } finally {
      setSaving(false);
    }
  };

  const onSave = async () => {
    if (!editing || !form) return;
    const found = validateWeather(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      return;
    }
    await apply(() => saveManualWeather(remoteId, editing.date, toManualWeather(form)));
  };

  const today = weather?.days[0];
  const next = weather?.days.slice(1) ?? [];

  return (
    <Screen>
      <BackHeader title="Météo" />

      {loadError ? <AlertBanner type="error" message={loadError} /> : null}
      {weather?.stale ? (
        <AlertBanner message="Le service météo ne répond pas : ces prévisions sont les dernières connues." />
      ) : null}

      {weather === null && !loadError ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.amber} size="large" />
        </View>
      ) : null}

      {weather !== null && today === undefined ? <Text style={styles.muted}>Aucune prévision disponible.</Text> : null}

      {today ? (
        <Card style={styles.today}>
          <Text style={styles.todayLabel}>{formatDay(today.date)}</Text>
          <Text style={styles.todayValue}>{formatNumber(today.sunshineKwhM2, 1)} kWh/m²</Text>
          <Text style={styles.muted}>Ensoleillement</Text>
          <View style={styles.todayRow}>
            {today.cloudCoverPercent !== null ? (
              <Text style={styles.detail}>Nuages : {formatNumber(today.cloudCoverPercent, 0)} %</Text>
            ) : null}
            {temperatures(today) ? <Text style={styles.detail}>Températures : {temperatures(today)}</Text> : null}
          </View>
          {today.manual ? <Text style={styles.manual}>Valeurs saisies par vous</Text> : null}
          <SecondaryButton title="Corriger cette journée" icon="edit-2" onPress={() => open(today)} />
        </Card>
      ) : null}

      {next.length > 0 ? (
        <Card style={styles.list}>
          {next.map((day) => (
            <Pressable
              key={day.date}
              onPress={() => open(day)}
              accessibilityRole="button"
              accessibilityLabel={`Corriger la météo du ${formatDay(day.date)}`}
              style={styles.row}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{formatDay(day.date)}</Text>
                <Text style={styles.muted}>
                  {formatNumber(day.sunshineKwhM2, 1)} kWh/m²
                  {temperatures(day) ? ` · ${temperatures(day)}` : ''}
                  {day.manual ? ' · saisie manuelle' : ''}
                </Text>
              </View>
              <Feather name="chevron-right" size={16} color={colors.slate} />
            </Pressable>
          ))}
        </Card>
      ) : null}

      {weather !== null ? (
        <Text style={styles.updated}>
          Mis à jour le {new Date(weather.updatedAt).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}
        </Text>
      ) : null}

      {editing && form ? (
        <Card style={styles.editor}>
          <Text style={styles.rowTitle}>Météo du {formatDay(editing.date)}</Text>
          <Text style={styles.muted}>
            Vos valeurs remplacent la prévision pour cette journée. L’ensoleillement est obligatoire.
          </Text>
          {submitError ? <AlertBanner type="error" message={submitError} /> : null}
          <InputField
            label="Ensoleillement (kWh/m²)"
            value={form.sunshineKwhM2}
            onChangeText={(text) => change('sunshineKwhM2', text)}
            keyboardType="decimal-pad"
            error={errors.sunshineKwhM2}
          />
          <InputField
            label="Couverture nuageuse (%)"
            value={form.cloudCoverPercent}
            onChangeText={(text) => change('cloudCoverPercent', text)}
            keyboardType="decimal-pad"
            error={errors.cloudCoverPercent}
          />
          <InputField
            label="Température max (°C)"
            value={form.temperatureMaxC}
            onChangeText={(text) => change('temperatureMaxC', text)}
            keyboardType="numbers-and-punctuation"
            error={errors.temperatureMaxC}
          />
          <InputField
            label="Température min (°C)"
            value={form.temperatureMinC}
            onChangeText={(text) => change('temperatureMinC', text)}
            keyboardType="numbers-and-punctuation"
            error={errors.temperatureMinC}
          />
          <PrimaryButton title="Enregistrer" onPress={onSave} loading={saving} />
          {editing.manual ? (
            <DestructiveButton
              title="Rétablir la prévision"
              icon="rotate-ccw"
              onPress={() => apply(() => clearManualWeather(remoteId, editing.date))}
            />
          ) : null}
          <SecondaryButton title="Annuler" onPress={close} />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', paddingVertical: 24 },
  muted: { fontSize: 12, color: colors.slate, marginTop: 2 },
  today: { padding: 20, alignItems: 'center', gap: 4 },
  todayLabel: { fontSize: 13, color: colors.slate },
  todayValue: { fontSize: 36, fontWeight: '700', color: colors.amber },
  todayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, justifyContent: 'center', marginVertical: 8 },
  detail: { fontSize: 13, color: colors.dark },
  manual: { fontSize: 12, color: colors.green, fontWeight: '600', marginBottom: 6 },
  list: { overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', padding: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rowTitle: { fontSize: 14, fontWeight: '600', color: colors.dark },
  updated: { fontSize: 12, color: colors.slate, textAlign: 'center' },
  editor: { padding: 16, gap: 10 },
});
