import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatNumber } from '../domain/calculations';
import type { Bar } from '../domain/production';
import { colors } from '../theme';

const CHART_HEIGHT = 140;

interface BarChartProps {
  bars: Bar[];
  /** Key of the highlighted bar. */
  selectedKey: string;
  onSelect: (key: string) => void;
}

/** Bars drawn with plain views (no chart library): a tap on a bar selects it. */
export function BarChart({ bars, selectedKey, onSelect }: BarChartProps) {
  const max = Math.max(0, ...bars.map((bar) => bar.value));
  // With many bars only some labels are written, so that they stay readable.
  const step = bars.length > 12 ? 5 : 1;

  return (
    <View>
      <View style={styles.chart}>
        {bars.map((bar) => (
          <Pressable
            key={bar.key}
            onPress={() => onSelect(bar.key)}
            accessibilityRole="button"
            accessibilityLabel={`${bar.description} : ${formatNumber(bar.value, 1)} kWh`}
            accessibilityState={{ selected: bar.key === selectedKey }}
            style={styles.slot}
          >
            <View
              style={[
                styles.bar,
                { height: bar.value > 0 && max > 0 ? Math.max(3, (bar.value / max) * CHART_HEIGHT) : 0 },
                bar.key !== selectedKey && styles.barDim,
              ]}
            />
          </Pressable>
        ))}
      </View>
      <View style={styles.labels}>
        {bars.map((bar, index) => (
          <Text key={bar.key} style={styles.label} numberOfLines={1}>
            {index % step === 0 ? bar.label : ''}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { height: CHART_HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  slot: { flex: 1, height: CHART_HEIGHT, justifyContent: 'flex-end' },
  bar: { width: '100%', backgroundColor: colors.amber, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  barDim: { opacity: 0.45 },
  labels: { flexDirection: 'row', gap: 2, marginTop: 6 },
  label: { flex: 1, fontSize: 10, color: colors.slate, textAlign: 'center' },
});
