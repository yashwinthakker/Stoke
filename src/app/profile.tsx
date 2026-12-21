import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { ComingSoon } from '@/components/coming-soon';
import { Icon } from '@/components/icon';
import { registerPush } from '@/lib/push';
import { Card, Overline } from '@/components/ui';
import { useHealth } from '@/lib/health';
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
  if (mins < 60) return `${mins} min ago`;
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

/** Which source Stoke uses. Picking one that isn't connected yet connects it first. */
function SourceSwitch() {
  const { profile, update } = useProfile();
  const health = useHealth();
  const whoop = useWhoop();
  const current = profile?.health_source === 'whoop' ? 'whoop' : 'apple';
  const pick = async (to: 'apple' | 'whoop') => {
    if (to === current) return;
    if (to === 'whoop') {
      if (whoop.status?.connected) await update({ health_source: 'whoop' });
      else await whoop.connect(); // switches to WHOOP once connected
    } else if (health.connected) await update({ health_source: 'apple' });
    else await health.connect(); // switches to Apple Health once allowed
  };
  const busy = whoop.busy === 'connecting' || health.busy === 'connecting';
  return (
    <Card style={{ gap: 10 }}>
      <Overline>Data from</Overline>
      <View style={styles.sourceRow} accessibilityRole="radiogroup">
        {(['apple', 'whoop'] as const).map((k) => {
          const on = current === k;
          return (
            <Pressable
              key={k}
              onPress={() => pick(k)}
              disabled={busy}
              style={[styles.sourceOption, on && styles.sourceOn]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}>
              <Text style={[words(600), { fontSize: 15, color: on ? colors.ink : colors.text }]}>
                {k === 'apple' ? 'Apple Health' : 'WHOOP'}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[words(400), styles.note]}>Stoke shows and uses only this one.</Text>
    </Card>
  );
}

function HealthCard() {
  const { available, connected, busy, lastSyncedAt, message, connect, sync } = useHealth();
  return (
    <Card style={{ gap: 12 }}>
      <Overline>Apple Health</Overline>
      {!available ? (
        <Text style={[words(400), styles.note]}>
          Apple Health works in the Stoke app itself (TestFlight or the App Store), not in Expo Go or the web preview.
        </Text>
      ) : connected ? (
        <>
          <StatusLine
            color={message ? colors.recoveryMid : colors.fuel}
            text={`Connected, synced ${lastSyncedAt ? timeAgo(new Date(lastSyncedAt).toISOString()) : 'when the app opens'}`}
          />
          <Button label="Sync now" onPress={sync} busy={busy === 'syncing'} disabled={!!busy} />
          <Text style={[words(400), styles.note]}>
            To change what Stoke can read, open the Health app, tap your picture, then Apps, then Stoke. Stoke only
            reads; it never changes anything in Apple Health.
          </Text>
        </>
      ) : (
        <>
          <Text style={[words(400), styles.note]}>
            Connect Apple Health so Stoke can use your sleep, workouts, heart rate variability and calories burned, from
            Apple Watch or any app that saves to Health.
          </Text>
          <Button label="Connect Apple Health" onPress={connect} busy={busy === 'connecting'} disabled={!!busy} />
        </>
      )}
      {message ? <Text style={[words(500), styles.note, { color: colors.recoveryMid }]}>{message}</Text> : null}
    </Card>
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
            text={`Connected, synced ${timeAgo(status?.lastSyncedAt ?? null)}`}
          />
          {status?.lastError ? (
            <Text style={[words(400), styles.note]}>Last sync problem: {status.lastError}</Text>
          ) : null}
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
          {profile?.goals?.length ? (
            <View style={{ gap: 4 }}>
              {profile.goals.map((g, i) => (
                <Text key={i} style={[words(600), styles.text]}>
                  {g.title}
                </Text>
              ))}
            </View>
          ) : (
            <Text style={[words(600), styles.text]}>{goal.label}</Text>
          )}
          <Text style={[words(400), styles.note]}>
            {targets.kcal.toLocaleString('en-US')} kcal, P {targets.protein} g, C {targets.carbs} g, F {targets.fat} g a
            day, plus extra on hard days.{' '}
            {profile?.targets_manual
              ? 'You set these by hand.'
              : 'Updated automatically as Apple Health learns your burn.'}
          </Text>
        </>
      ) : (
        <Text style={[words(400), styles.note]}>Set your goal to get daily calorie and macro targets.</Text>
      )}
      <View style={styles.buttons}>
        <Link href={{ pathname: '/setup', params: { start: 'goals', only: 'goals' } }} asChild>
          <Button
            label={goal ? 'Change goals' : 'Set your goals'}
            kind={goal ? 'secondary' : 'primary'}
            half
            onPress={() => {}}
          />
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
      <MorningSwitch />
    </Card>
  );
}

/** The once-a-day morning notification: on by default once allowed; asks for permission if needed. */
function MorningSwitch() {
  const { profile, update } = useProfile();
  const on = profile?.brief_push !== false;
  const change = async (next: boolean) => {
    if (next) await registerPush(true);
    update({ brief_push: next }).catch(() => {});
  };
  return (
    <View style={styles.toggleRow}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[words(500), styles.text]}>Morning plan notification</Text>
        <Text style={[words(400), styles.note]}>When you wake (WHOOP) or at 7:00.</Text>
      </View>
      <Switch
        value={on}
        onValueChange={change}
        trackColor={{ true: colors.fuel, false: colors.line }}
        accessibilityLabel="Morning plan notification"
      />
    </View>
  );
}

function AccountCard() {
  const { session, error, signOut } = useSession();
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
    // Back to the welcome screen.
    await supabase.auth.signOut();
  }

  function askToDelete() {
    const message =
      'This permanently deletes your meals, photos, workouts, coach chats, goal and the health data saved in Stoke. It cannot be undone. Apple Health itself is not changed.';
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
        text={
          session
            ? guest
              ? 'Guest account (testing only)'
              : `Signed in with Apple${session.user.email ? `, ${session.user.email}` : ''}`
            : `Not signed in${error ? `: ${error}` : ''}`
        }
      />
      {guest ? (
        <Text style={[words(400), styles.note]}>
          Guest accounts exist only for testing. Sign out and use Sign in with Apple for a real account.
        </Text>
      ) : null}
      <Button label="Sign out" kind="secondary" onPress={signOut} />
      {confirming ? (
        <Text style={[words(500), styles.note, { color: colors.recoveryMid }]}>
          This permanently deletes your meals, photos, workouts, coach chats, goal and the health data saved in Stoke.
          Tap again to confirm.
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
              ? `Connected, ${backend.exercises} exercises in the catalogue`
              : `Not connected: ${backend.message}`
        }
      />
    </Card>
  );
}

/** How to log by voice without opening Stoke. */
function SiriCard() {
  return (
    <Card style={{ gap: 6 }}>
      <Overline>Siri</Overline>
      <Text style={[words(600), styles.text]}>“Hey Siri, log food in Stoke”</Text>
      <Text style={[words(400), { fontSize: 14, lineHeight: 20, color: colors.muted }]}>
        Or “log a workout in Stoke”. Say what you had or did, and Siri logs it. You can also add it to the Action button
        in Settings.
      </Text>
    </Card>
  );
}

export default function ProfileScreen() {
  return (
    <ComingSoon title="Profile" phase="Settings" description="Notifications arrive in a later build." dismiss="back">
      <GoalCard />
      <Link href="/exercises" asChild>
        <Pressable style={styles.linkRow} accessibilityRole="button">
          <Text style={[words(600), styles.text]}>Your exercises</Text>
          <Icon name="chevron" size={15} color={colors.muted} strokeWidth={2.4} />
        </Pressable>
      </Link>
      <SourceSwitch />
      <SiriCard />
      <HealthCard />
      <WhoopCard />
      <AccountCard />
      <BackOfficeCard />
    </ComingSoon>
  );
}

const styles = StyleSheet.create({
  sourceRow: { flexDirection: 'row', gap: 8 },
  sourceOption: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: colors.raised,
  },
  sourceOn: { backgroundColor: colors.ember },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  text: { flex: 1, fontSize: 15, color: colors.text },
  note: { fontSize: 13, lineHeight: 19, color: colors.muted },
  buttons: { flexDirection: 'row', gap: 10 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4 },
  button: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  half: { flex: 1 },
  buttonPrimary: { backgroundColor: colors.fuel },
  buttonSecondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  buttonText: { fontSize: 15 },
});
