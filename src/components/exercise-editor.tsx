// Edit an exercise of your own: its name and the muscles it works. Tap a muscle once for
// "main" (counts fully in muscle load), again for "also" (counts half), again to clear.
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { GROUPS, MUSCLES } from '@/lib/muscles';
import type { NewExercise } from '@/lib/training';
import { colors, overline, radius, words } from '@/theme/tokens';

const MAX_MAIN = 3;
const MAX_ALSO = 5;

export function ExerciseEditor({ value, onChange }: { value: NewExercise; onChange: (v: NewExercise) => void }) {
  function cycle(id: string) {
    const main = value.primary_muscles.includes(id);
    const also = value.secondary_muscles.includes(id);
    const primary = value.primary_muscles.filter((m) => m !== id);
    const secondary = value.secondary_muscles.filter((m) => m !== id);
    if (!main && !also) {
      if (primary.length < MAX_MAIN) primary.push(id);
      else if (secondary.length < MAX_ALSO) secondary.push(id);
    } else if (main && secondary.length < MAX_ALSO) {
      secondary.push(id);
    }
    onChange({ ...value, primary_muscles: primary, secondary_muscles: secondary });
  }

  return (
    <View style={{ gap: 14 }}>
      <TextInput
        value={value.name}
        onChangeText={(name) => onChange({ ...value, name })}
        maxLength={60}
        placeholder="Exercise name"
        placeholderTextColor={colors.placeholder}
        style={[words(600), styles.name]}
        accessibilityLabel="Exercise name"
      />
      <View style={styles.legend}>
        <View style={[styles.swatch, { backgroundColor: colors.fuel }]} />
        <Text style={[words(400), styles.legendText]}>Main</Text>
        <View style={[styles.swatch, { borderWidth: 1.5, borderColor: colors.fuel }]} />
        <Text style={[words(400), styles.legendText]}>Also works</Text>
      </View>
      {GROUPS.map((g) => (
        <View key={g.key} style={{ gap: 8 }}>
          <Text style={overline}>{g.label}</Text>
          <View style={styles.chips}>
            {MUSCLES.filter((m) => m.group === g.key).map((m) => {
              const main = value.primary_muscles.includes(m.id);
              const also = value.secondary_muscles.includes(m.id);
              return (
                <Pressable
                  key={m.id}
                  onPress={() => cycle(m.id)}
                  style={[styles.chip, main && styles.chipMain, also && styles.chipAlso]}
                  accessibilityRole="button"
                  accessibilityLabel={`${m.label}: ${main ? 'main' : also ? 'also works' : 'not used'}`}>
                  <Text style={[words(600), { fontSize: 14, color: main ? colors.ink : colors.text }]}>{m.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  name: {
    height: 52,
    paddingHorizontal: 16,
    borderRadius: radius.button,
    backgroundColor: colors.raised,
    fontSize: 17,
    color: colors.text,
  },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendText: { fontSize: 13, color: colors.muted, marginRight: 8 },
  swatch: { width: 14, height: 14, borderRadius: 7 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: radius.chip,
    backgroundColor: colors.raised,
    borderWidth: 1.5,
    borderColor: colors.raised,
  },
  chipMain: { backgroundColor: colors.fuel, borderColor: colors.fuel },
  chipAlso: { borderColor: colors.fuel },
});
