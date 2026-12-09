import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ComingSoon } from '@/components/coming-soon';
import { Card, Overline } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors, words } from '@/theme/tokens';

type Status = { state: 'checking' } | { state: 'ok'; exercises: number } | { state: 'error'; message: string };

export default function ProfileScreen() {
  const [status, setStatus] = useState<Status>({ state: 'checking' });

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('exercises')
      .select('id', { count: 'exact', head: true })
      .then(({ count, error }) => {
        if (cancelled) return;
        setStatus(error ? { state: 'error', message: error.message } : { state: 'ok', exercises: count ?? 0 });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const dot = status.state === 'ok' ? colors.fuel : status.state === 'error' ? colors.recoveryLow : colors.muted;
  const line =
    status.state === 'checking'
      ? 'Checking…'
      : status.state === 'ok'
        ? `Connected · ${status.exercises} exercises in the catalogue`
        : `Not connected: ${status.message}`;

  return (
    <ComingSoon
      title="Profile"
      phase="Build phase 2 to 3"
      description="Goals, targets, the WHOOP connection, Siri and privacy settings arrive as each piece is built."
      dismiss="back">
      <Card style={{ gap: 8 }}>
        <Overline>Back office</Overline>
        <View style={styles.row} accessible accessibilityLabel={`Back office: ${line}`}>
          <View style={[styles.dot, { backgroundColor: dot }]} />
          <Text style={[words(500), styles.text]}>{line}</Text>
        </View>
      </Card>
    </ComingSoon>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  text: { flex: 1, fontSize: 15, color: colors.text },
});
