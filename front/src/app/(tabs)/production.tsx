import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { BarChart } from '../../components/BarChart';
import { AlertBanner, BackHeader, Card, ChipGroup, Screen, SecondaryButton, StatCard } from '../../components/ui';
import { useInstallation } from '../../context/InstallationContext';
import { formatNumber } from '../../domain/calculations';
import { dayBars, describeDay, describeMonth, monthBars, PERIODS, summarize } from '../../domain/production';
import type { Period, ProductionHistory } from '../../domain/production';
import { ApiError, fetchProductionHistory } from '../../services/api';
import { colors } from '../../theme';

function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Le serveur est injoignable. Vérifiez votre connexion et réessayez.';
}

/** Production of the last 12 months by day, month and year (FCT-32, FCT-33). */
export default function ProductionScreen() {
  const { installation } = useInstallation();
  const remoteId = installation?.remoteId;
  const updatedAt = installation?.updatedAt;
  const [history, setHistory] = useState<ProductionHistory | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [period, setPeriod] = useState<Period>('day');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  // The history is read again only when the installation changes (or on "Réessayer"): the API computes it from a year of weather.
  useEffect(() => {
    if (remoteId === undefined) {
      return;
    }
    let cancelled = false;
    fetchProductionHistory(remoteId)
      .then((result) => {
        if (!cancelled) {
          setHistory(result);
          setLoadError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(messageOf(error));
      });
    return () => {
      cancelled = true;
    };
  }, [remoteId, updatedAt, attempt]);

  if (!installation || remoteId === undefined) {
    return (
      <Screen>
        <BackHeader title="Production" />
        <AlertBanner message="La production est simulée pour votre installation : connectez-vous et enregistrez-la pour la voir." />
      </Screen>
    );
  }

  const retry = () => {
    setLoadError(null);
    setAttempt((count) => count + 1);
  };

  const changePeriod = (next: Period) => {
    setPeriod(next);
    setSelectedKey(null);
  };

  const bars = history ? (period === 'day' ? dayBars(history) : period === 'month' ? monthBars(history) : []) : [];
  const selected = bars.find((bar) => bar.key === selectedKey) ?? bars[bars.length - 1];
  const summary = history ? summarize(history) : null;

  return (
    <Screen>
      <BackHeader title="Production" />

      {loadError ? (
        <>
          <AlertBanner type="error" message={loadError} />
          <SecondaryButton title="Réessayer" onPress={retry} />
        </>
      ) : null}

      {history === null && !loadError ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.amber} size="large" />
          <Text style={styles.muted}>Calcul de l’historique…</Text>
        </View>
      ) : null}

      {history ? (
        <>
          <ChipGroup label="Période" options={PERIODS} value={period} onChange={changePeriod} />

          {period !== 'year' && selected ? (
            <Card style={styles.card}>
              <Text style={styles.cardLabel}>{selected.description}</Text>
              <Text style={styles.cardValue}>{formatNumber(selected.value, 1)} kWh</Text>
              <BarChart bars={bars} selectedKey={selected.key} onSelect={setSelectedKey} />
            </Card>
          ) : null}

          {period === 'year' && summary ? (
            <>
              <Card style={styles.card}>
                <Text style={styles.cardLabel}>12 derniers mois</Text>
                <Text style={styles.cardValue}>{formatNumber(summary.totalKwh, 0)} kWh</Text>
              </Card>
              <StatCard icon="sun" label="Moyenne par jour" value={formatNumber(summary.averagePerDayKwh, 1)} unit="kWh" />
              {summary.bestMonth ? (
                <StatCard
                  icon="award"
                  label={`Meilleur mois : ${describeMonth(summary.bestMonth.month)}`}
                  value={formatNumber(summary.bestMonth.productionKwh, 0)}
                  unit="kWh"
                  accent={colors.green}
                />
              ) : null}
              {summary.bestDay ? (
                <StatCard
                  icon="zap"
                  label={`Meilleur jour : ${describeDay(summary.bestDay.date)}`}
                  value={formatNumber(summary.bestDay.productionKwh, 1)}
                  unit="kWh"
                  accent={colors.green}
                />
              ) : null}
            </>
          ) : null}

          <Text style={styles.note}>
            Production simulée à partir de la météo passée et des caractéristiques de votre installation, pas une mesure de votre
            onduleur.
          </Text>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', paddingVertical: 40, gap: 12 },
  muted: { fontSize: 14, color: colors.slate },
  card: { padding: 16, gap: 4 },
  cardLabel: { fontSize: 13, color: colors.slate, textTransform: 'capitalize' },
  cardValue: { fontSize: 28, fontWeight: '700', color: colors.dark, marginBottom: 12 },
  note: { fontSize: 12, color: colors.slate, lineHeight: 17 },
});
