import { Link, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { ComingSoon } from '@/components/coming-soon';
import { Card, Overline } from '@/components/ui';
import { useProfile } from '@/lib/profile';
import { useSession } from '@/lib/session';
import { GOALS } from '@/lib/targets';
import { supabase } from '@/lib/supabase';
import { useWhoop } from '@/lib/whoop';
import { colors, words } from '@/theme/tokens';

function timeAgo(iso: string | null): string {
  if (!iso) return 'never';
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(iso).toLocaleDateString();
}

function Button({
  label,
  onPress,
  kind = 'primary',
  busy,
  disabled,
  half,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  busy?: boolean;
  disabled?: boolean;
  half?: boolean;
}) {
  const primary = kind === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      style={({ pressed }) => [
        styles.button,
        half && styles.half,
        primary ? styles.buttonPrimary : styles.buttonSecondary,
        (pressed || disabled) && { opacity: 0.6 },
      ]}>
      {busy ? (
        <ActivityIndicator color={primary ? colors.ink : colors.text} />
      ) : (
        <Text
          style={[
            words(600),
            styles.buttonText,
            { color: primary ? colors.ink : kind === 'danger' ? colors.recoveryLow : colors.text },
          ]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

function StatusLine({ color, text }: { color: string; text: string }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={text}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[words(500), styles.text]}>{text}</Text>
    </View>
  );
}

function WhoopCard() {
  const { loading, status, busy, message, connect, sync, disconnect } = useWhoop();
  const connected = !!status?.connected;

  return (
    <Card style={{ gap: 12 }}>
      <Overline>WHOOP</Overline>
      {loading ? (
        <StatusLine color={colors.muted} text="Checking…" />
      ) : connected ? (
        <>
          <StatusLine
            color={status?.lastError ? colors.recoveryMid : colors.fuel}
            text={`Connected · synced ${timeAgo(status?.lastSyncedAt ?? null)}`}
          />
          {status?.lastError ? <Text style={[words(400), styles.note]}>Last sync problem: {status.lastError}</Text> : null}
          <View style={styles.buttons}>
            <Button label="Sync now" onPress={sync} busy={busy === 'syncing'} disabled={!!busy} half />
            <Button
              label="Disconnect"
              kind="danger"
              half
              onPress={disconnect}
              busy={busy === 'disconnecting'}
              disabled={!!busy}
            />
          </View>
        </>
      ) : (
        <>
          <Text style={[words(400), styles.note]}>
            Connect WHOOP so Stoke can use your recovery, strain, sleep and calories burned. Stoke only reads your data;
            it never changes anything in WHOOP.
          </Text>
          <Button label="Connect WHOOP" onPress={connect} busy={busy === 'connecting'} disabled={!!busy} />
        </>
      )}
      {message ? <Text style={[words(500), styles.note, { color: colors.recoveryMid }]}>{message}</Text> : null}
    </Card>
  );
}

function GoalCard() {
  const { profile, targets, loading, setHideNumbers } = useProfile();
  const goal = GOALS.find((g) => g.key === profile?.goal);
  return (
    <Card style={{ gap: 10 }}>
      <Overline>Goal and targets</Overline>
      {loading ? (
        <StatusLine color={colors.muted} text="Checking…" />
      ) : goal && targets ? (
        <>
          <Text style={[words(600), styles.text]}>{goal.label}</Text>
          <Text style={[words(400), styles.note]}>
            {targets.kcal.toLocaleString('en-US')} kcal · P {targets.protein} g · C {targets.carbs} g · F {targets.fat} g a day,
            plus a strain bonus on hard days.{' '}
            {profile?.targets_manual ? 'You set these by hand.' : 'Updated automatically as WHOOP learns your burn.'}
          </Text>
        </>
      ) : (
        <Text style={[words(400), styles.note]}>Set your goal to get daily calorie and macro targets.</Text>
      )}
      <View style={styles.buttons}>
        <Link href="/setup" asChild>
          <Button label={goal ? 'Change goal' : 'Set your goal'} kind={goal ? 'secondary' : 'primary'} half onPress={() => {}} />
        </Link>
        {goal && targets ? (
          <Link href="/targets" asChild>
            <Button label="Adjust targets" kind="secondary" half onPress={() => {}} />
          </Link>
        ) : null}
      </View>
      <View style={styles.toggleRow}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[words(500), styles.text]}>Hide calorie numbers</Text>
          <Text style={[words(400), styles.note]}>Today shows progress without counting calories.</Text>
        </View>
        <Switch
          value={!!profile?.hide_numbers}
          onValueChange={setHideNumbers}
          trackColor={{ true: colors.fuel, false: colors.line }}
          accessibilityLabel="Hide calorie numbers"
        />
      </View>
    </Card>
  );
}

function AccountCard() {
  const { session, error } = useSession();
  const guest = session?.user.is_anonymous;
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function deleteAccount() {
    setDeleting(true);
    setDeleteError(null);
    const { error: fnError } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (fnError) {
      setDeleteError('Deleting failed. Check your connection and try again.');
      setDeleting(false);
      return;
    }
    // Start over with a fresh, empty guest account.
    await supabase.auth.signOut();
    await supabase.auth.signInAnonymously();
    router.replace('/');
  }

  function askToDelete() {
    const message = 'This permanently deletes your meals, photos, workouts, coach chats, goal and WHOOP connection. It cannot be undone.';
    if (Platform.OS === 'web') return setConfirming(true);
    Alert.alert('Delete account and all data?', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete everything', style: 'destructive', onPress: deleteAccount },
    ]);
  }

  return (
    <Card style={{ gap: 8 }}>
      <Overline>Account</Overline>
      <StatusLine
        color={session ? colors.fuel : colors.recoveryLow}
        text={session ? (guest ? 'Guest account on this phone' : session.user.email ?? 'Signed in') : `Not signed in${error ? `: ${error}` : ''}`}
      />
      {guest ? (
        <Text style={[words(400), styles.note]}>
          Sign in with Apple arrives with the App Store build. Your guest data will move across then.
        </Text>
      ) : null}
      {confirming ? (
        <Text style={[words(500), styles.note, { color: colors.recoveryMid }]}>
          This permanently deletes your meals, photos, workouts, coach chats, goal and WHOOP connection. Tap again to confirm.
        </Text>
      ) : null}
      <Button
        label={confirming ? 'Yes, delete everything' : 'Delete account and data'}
        kind="danger"
        busy={deleting}
        onPress={confirming ? deleteAccount : askToDelete}
      />
      {deleteError ? <Text style={[words(500), styles.note, { color: colors.recoveryMid }]}>{deleteError}</Text> : null}
    </Card>
  );
}

type Backend = { state: 'checking' } | { state: 'ok'; exercises: number } | { state: 'error'; message: string };

function BackOfficeCard() {
  const [backend, setBackend] = useState<Backend>({ state: 'checking' });

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('exercises')
      .select('id', { count: 'exact', head: true })
      .then(({ count, error }) => {
        if (cancelled) return;
        setBackend(error ? { state: 'error', message: error.message } : { state: 'ok', exercises: count ?? 0 });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Card style={{ gap: 8 }}>
      <Overline>Back office</Overline>
      <StatusLine
        color={backend.state === 'ok' ? colors.fuel : backend.state === 'error' ? colors.recoveryLow : colors.muted}
        text={
          backend.state === 'checking'
            ? 'Checking…'
            : backend.state === 'ok'
              ? `Connected · ${backend.exercises} exercises in the catalogue`
              : `Not connected: ${backend.message}`
        }
      />
    </Card>
  );
}

export default function ProfileScreen() {
  return (
    <ComingSoon
      title="Profile"
      phase="Coming with the App Store build"
      description="Sign in with Apple, notification and Siri settings arrive with the App Store build."
      dismiss="back">
      <GoalCard />
      <WhoopCard />
      <AccountCard />
      <BackOfficeCard />
    </ComingSoon>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  text: { flex: 1, fontSize: 15, color: colors.text },
  note: { fontSize: 13, lineHeight: 19, color: colors.muted },
  buttons: { flexDirection: 'row', gap: 10 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4 },
  button: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  half: { flex: 1 },
  buttonPrimary: { backgroundColor: colors.fuel },
  buttonSecondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  buttonText: { fontSize: 15 },
});
