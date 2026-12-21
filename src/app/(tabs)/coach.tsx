// Coach: chat with a nutritionist-and-trainer who sees your targets, meals and WHOOP data.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { getMorning, type DayReview, type DaySummary, type MorningPlan } from '@/lib/briefs';
import { pushAllowed, registerPush } from '@/lib/push';
import { SessionCard, type SessionMeta } from '@/components/session-card';
import {
  isDoneMessage,
  isSessionEdit,
  namesSessionExercise,
  parseSetEdit,
  setsFromTicks,
  toggleTick,
} from '@/lib/session-chat';
import { flushTicks, pendingTicks, saveTick } from '@/lib/tick-queue';
import { historySummary, saveSession, suggestWorkout, type Plan } from '@/lib/training';
import { useTraining } from '@/lib/use-training';
import { joinAnswer, logAnything, newLogId, undoLog } from '@/lib/log-anything';
import { listen, speechAvailable, type Listening } from '@/lib/speech';
import { useProfile } from '@/lib/profile';
import { localToday } from '@/lib/whoop';
import { useHealth } from '@/lib/health';
import { useDataSource } from '@/lib/source';
import { supabase } from '@/lib/supabase';
import { fmt } from '@/data/sample-day';
import { colors, numbers, words, screenTitle } from '@/theme/tokens';
import { Overline } from '@/components/ui';

type Message = {
  id: string;
  role: 'user' | 'coach';
  kind: 'chat' | 'morning_plan' | 'day_review' | 'day_summary' | 'workout_suggestion';
  content: string;
  created_at: string;
  day?: string | null;
  /** Set on a log's confirmation: what it saved, so it can be opened or undone. */
  meta?:
    | ({
        log_id?: string;
        meal_ids?: string[];
        session_id?: string | null;
        added?: string[];
        undone?: boolean;
      } & SessionMeta)
    | null;
};

/** A question waiting for an answer ("did chest" → which exercises?), and when it was asked. */
type Pending = { text: string; at: number };
const PENDING_MINUTES = 15;

/** A log's confirmation as a card: what was saved, with Open and Undo. */
function LogCard({ m, onUndo }: { m: Message; onUndo: (logId: string) => void }) {
  const meta = m.meta!;
  const undone = !!meta.undone;
  return (
    <View style={[styles.logCard, undone && { opacity: 0.55 }]}>
      <Text style={[words(600), { fontSize: 15, color: colors.text }]}>{undone ? 'Undone' : 'Logged'}</Text>
      <Text style={[words(400), styles.coachText]} selectable>
        {m.content}
      </Text>
      {!undone ? (
        <View style={styles.logActions}>
          {meta.meal_ids?.[0] ? (
            <Pressable
              onPress={() => router.push(`/meal/${meta.meal_ids![0]}` as never)}
              style={styles.logAction}
              accessibilityRole="button">
              <Text style={[words(600), styles.logActionText]}>Open food</Text>
            </Pressable>
          ) : null}
          {meta.session_id ? (
            <Pressable
              onPress={() => router.push(`/workout/${meta.session_id}` as never)}
              style={styles.logAction}
              accessibilityRole="button">
              <Text style={[words(600), styles.logActionText]}>Open workout</Text>
            </Pressable>
          ) : null}
          {meta.added?.length ? (
            <Pressable onPress={() => router.push('/exercises')} style={styles.logAction} accessibilityRole="button">
              <Text style={[words(600), styles.logActionText]}>Check new exercise</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => onUndo(meta.log_id!)} style={styles.logAction} accessibilityRole="button">
            <Text style={[words(600), { fontSize: 14, color: colors.muted }]}>Undo</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const CHIPS = ['What should I eat next?', 'Plan my dinner', 'How did I do today?', 'Pre-workout snack'];

function stamp(iso: string): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  return d.toDateString() === new Date().toDateString()
    ? time
    : `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${time}`;
}

async function errorText(error: unknown): Promise<string> {
  const ctx = (error as { context?: Response })?.context;
  if (ctx && typeof ctx.json === 'function') {
    const body = await ctx.json().catch(() => null);
    if (body?.error) return String(body.error);
  }
  return 'The coach is unavailable right now. Try again in a minute.';
}

function parse<T>(content: string): T | null {
  try {
    return JSON.parse(content) as T;
  } catch {
    return null;
  }
}

/** A number written inline on the board, its label after it in small chalk. */
function Figure({ label, value, color = colors.text }: { label: string; value: string; color?: string }) {
  return (
    <Text style={[numbers, { fontSize: 22, color }]}>
      {value}
      <Text style={[words(500), { fontSize: 13, color: colors.muted }]}> {label}</Text>
    </Text>
  );
}

/** Hours and minutes, e.g. 7:12. */
const hm = (min: number) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`;

/** Yesterday, finished: the figures in chalk, then what went well and the one thing to fix today. */
function SummaryCard({ summary }: { summary: DaySummary | null }) {
  if (!summary) return null;
  const s = summary;
  return (
    <View style={[styles.coachBubble, { gap: 8 }]}>
      <Text style={[words(600), { fontSize: 15, color: colors.text }]}>Yesterday</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 }}>
        {s.logged ? (
          <Figure label={s.target_kcal ? `of ${fmt(s.target_kcal)} kcal` : 'kcal'} value={fmt(s.eaten_kcal)} />
        ) : null}
        {s.logged ? <Figure label="protein" value={`${s.eaten_protein_g}\u00a0g`} color={colors.protein} /> : null}
        {s.burned_kcal ? <Figure label="burned" value={fmt(s.burned_kcal)} /> : null}
        {s.balance_kcal != null && s.balance_word && s.balance_word !== 'even' ? (
          <Figure label={s.balance_word} value={fmt(s.balance_kcal)} />
        ) : null}
        {s.sleep_minutes ? <Figure label="sleep" value={hm(s.sleep_minutes)} color={colors.sleep} /> : null}
      </View>
      {s.trained.length ? (
        <Text style={[words(400), { fontSize: 14, color: colors.soft }]}>Trained: {s.trained.join(', ')}</Text>
      ) : null}
      <Text style={[words(400), styles.coachText]}>{s.went_well}</Text>
      <Text style={[words(400), styles.coachText]}>{s.fix_today}</Text>
    </View>
  );
}

/** Today's plan: the headline, today's targets inline, the session and the one food focus. */
function PlanCard({ plan }: { plan: MorningPlan | null }) {
  if (!plan) return null;
  return (
    <View style={[styles.coachBubble, { gap: 8 }]}>
      <Text style={[words(600), { fontSize: 15, color: colors.text }]}>Today</Text>
      <Text style={[words(500), styles.coachText]}>{plan.headline}</Text>
      {plan.target_kcal ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 }}>
          <Figure label="kcal" value={fmt(plan.target_kcal)} />
          <Figure label="protein" value={`${plan.target_protein_g}\u00a0g`} color={colors.protein} />
          <Figure label="carbs" value={`${plan.target_carbs_g}\u00a0g`} color={colors.carbs} />
          {plan.target_fat_g ? <Figure label="fat" value={`${plan.target_fat_g}\u00a0g`} color={colors.fat} /> : null}
        </View>
      ) : null}
      <Text style={[words(400), styles.coachText]}>{plan.training}</Text>
      <Text style={[words(400), { fontSize: 14, lineHeight: 20, color: colors.soft }]}>{plan.fuel}</Text>
      {plan.event_name && plan.event_days != null && plan.event_days >= 0 ? (
        <Text style={[words(500), { fontSize: 14, color: colors.yellow }]}>
          {plan.event_days === 0 ? `${plan.event_name} is today` : `${plan.event_days} days to ${plan.event_name}`}
        </Text>
      ) : null}
    </View>
  );
}

function ReviewCard({ review }: { review: DayReview | null }) {
  if (!review) return null;
  return (
    <View style={[styles.coachBubble, { gap: 6 }]}>
      <Overline>Day review{review.fuel_score != null ? `, score ${review.fuel_score}` : ''}</Overline>
      <Text style={[words(400), styles.coachText]}>
        {review.nutrition_fix} {review.training_watch}
      </Text>
      <Pressable onPress={() => router.push('/review')} accessibilityRole="button">
        <Text style={[words(600), { fontSize: 13, color: colors.fuel }]}>Open the full review</Text>
      </Pressable>
    </View>
  );
}

export default function CoachScreen() {
  const insets = useSafeAreaInsets();
  const { ask, say, brief, session, from } = useLocalSearchParams<{
    ask?: string;
    say?: string;
    brief?: string;
    session?: string;
    /** "push" when opened from the morning notification (counted, to see whether it's useful). */
    from?: string;
  }>();
  const source = useDataSource();
  const health = useHealth();
  // Apple Health data reaches the server only when the app syncs, so wait for this open's sync.
  const synced = source !== 'apple' || !health.connected || health.lastSyncedAt != null;
  const training = useTraining();
  const names = new Map(training.exercises.map((e) => [e.id, e.name]));
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Where each message sits in the list, so a link can open the chat at this morning's briefs.
  const ys = useRef(new Map<string, number>());
  const [jumpTo, setJumpTo] = useState<string | null>(null);
  const [askPush, setAskPush] = useState(false);
  const morningTried = useRef(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState('');
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  /** What they said before the coach asked a question about it ("did chest" → which exercises?). */
  const pending = useRef<Pending | null>(null);
  const [asking, setAsking] = useState(false);
  /** The words and log id of a log that failed or needs "log again?", so a retry reuses the id. */
  const [retry, setRetry] = useState<{ text: string; said: string; logId: string; repeat?: string } | null>(null);
  const [listening, setListening] = useState(false);
  const mic = useRef<Listening | null>(null);
  const [siriTip, setSiriTip] = useState(false);
  const { profile, update } = useProfile();

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('coach_messages')
      .select('id, role, kind, content, created_at, meta, day')
      .in('kind', ['chat', 'morning_plan', 'day_review', 'day_summary', 'workout_suggestion'])
      .order('created_at', { ascending: false })
      .limit(60);
    const rows = ((data as Message[]) ?? []).reverse();
    setMessages(rows);
    setLoaded(true);
    return rows;
  }, []);

  useFocusEffect(
    useCallback(() => {
      // Ticks waiting on the phone (no signal earlier) go first, so the card shows them saved.
      // Never wait long: the chat loads even if the queue can't be sent yet.
      Promise.race([flushTicks().catch(() => false), new Promise((r) => setTimeout(r, 1500))])
        .then(() => load())
        .then(async (rows) => {
          // Safety net: if the morning schedule hasn't written today's briefs yet, write them now.
          // After an Apple Health sync, a provisional 7:00 brief is rewritten once with last night's data.
          const today = localToday();
          const has = rows.some((m) => m.kind === 'morning_plan' && m.day === today);
          if (synced && new Date().getHours() >= 4 && !morningTried.current) {
            morningTried.current = true;
            const before = has ? JSON.stringify(rows.filter((m) => m.day === today).map((m) => m.content)) : null;
            await getMorning(source === 'apple').catch(() => {});
            const after = await load();
            if (!before || JSON.stringify(after.filter((m) => m.day === today).map((m) => m.content)) !== before) {
              rows = after;
            }
          }
          // Ticks still waiting are shown on today's session even before they're saved.
          const open = [...rows].reverse().find((m) => m.kind === 'workout_suggestion' && m.day === today);
          if (open) {
            const waiting = await pendingTicks(open.id);
            if (waiting.length) {
              const ticks = { ...(open.meta?.ticks ?? {}) };
              const sets = { ...(open.meta?.sets ?? {}) };
              for (const t of waiting) {
                if (t.on) ticks[t.key] = true;
                else delete ticks[t.key];
                if (t.set) sets[t.key] = t.set;
              }
              setMessages((all) =>
                all.map((x) => (x.id === open.id ? { ...x, meta: { ...(x.meta ?? {}), ticks, sets } } : x)),
              );
            }
          }
          if (from === 'push') {
            const ui = profile?.ui_state ?? {};
            update({ ui_state: { ...ui, push_opens: String(Number(ui.push_opens ?? 0) + 1) } }).catch(() => {});
            router.setParams({ from: undefined });
          }
          // "Open the brief" (Today's card, the morning notification): jump to this morning's briefs.
          if (brief) {
            const first = rows.find((m) => (m.kind === 'day_summary' || m.kind === 'morning_plan') && m.day === today);
            if (first) setJumpTo(first.id);
            router.setParams({ brief: undefined });
          }
        });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, brief, synced]),
  );

  // Once someone has seen a morning plan, offer the morning notification, once.
  useEffect(() => {
    if (!loaded || profile?.ui_state?.push_asked || !messages.some((m) => m.kind === 'morning_plan')) return;
    pushAllowed().then((on) => setAskPush(!on));
  }, [loaded, messages, profile]);
  const answerPush = async (yes: boolean) => {
    setAskPush(false);
    if (yes) await registerPush(true);
    update({ ui_state: { ...(profile?.ui_state ?? {}), push_asked: new Date().toISOString() } }).catch(() => {});
  };

  // Today's session: the newest workout_suggestion of today, open until it's logged.
  const today = localToday();
  const latestSession = [...messages].reverse().find((m) => m.kind === 'workout_suggestion' && m.day === today);
  const openSession = latestSession && !latestSession.meta?.session_id ? latestSession : null;

  /** A tick (or untick, or a set corrected by long-press): shown at once, saved one at a time. */
  const tick = (m: Message, key: string, set?: { reps: number; weight_kg: number | null }) => {
    const ticks = set ? { ...(m.meta?.ticks ?? {}), [key]: true as const } : toggleTick(m.meta?.ticks ?? {}, key);
    const on = !!ticks[key];
    const sets = set ? { ...(m.meta?.sets ?? {}), [key]: set } : m.meta?.sets;
    const meta = { ...(m.meta ?? {}), ticks, sets };
    setMessages((all) => all.map((x) => (x.id === m.id ? { ...x, meta } : x)));
    // Waits on the phone if there's no signal, and is sent with the next tick or before Done.
    saveTick({ message: m.id, key, on, set }).catch(() => {});
  };

  /** Long-press a set: what was actually done ("8 × 60"), so Done logs the truth. */
  const correctSet = (m: Message, key: string, reps: number, kg: number | null) => {
    const ask = `${reps}${kg ? ` × ${kg}` : ''}`;
    const apply = (text?: string) => {
      const set = text ? parseSetEdit(text) : null;
      if (set) tick(m, key, set);
    };
    if (Platform.OS === 'ios') {
      Alert.prompt('What did you do?', 'Reps, then kg: 8 × 60', apply, 'plain-text', ask, 'numbers-and-punctuation');
    } else if (typeof window !== 'undefined' && typeof window.prompt === 'function') {
      apply(window.prompt('Reps, then kg: 8 × 60', ask) ?? undefined);
    }
  };

  /** Done: the ticked sets become today's workout (once, however often it's tapped), and the card says so. */
  const finishSession = async (m: Message): Promise<boolean> => {
    const plan = parse<Plan>(m.content);
    const sets = plan ? setsFromTicks(plan, m.meta?.ticks ?? {}, m.meta?.sets ?? {}) : [];
    if (!plan || !sets.length) {
      setNote('Tick the sets you did, then say done.');
      return false;
    }
    setSaving(true);
    try {
      await flushTicks();
      const id = await saveSession({ name: plan.name, log_id: m.id }, sets);
      const meta = { ...(m.meta ?? {}), session_id: id };
      setMessages((all) => all.map((x) => (x.id === m.id ? { ...x, meta } : x)));
      const { error: e } = await supabase.from('coach_messages').update({ meta }).eq('id', m.id);
      // The workout is saved either way; the card catches up next time Coach opens.
      if (e) setNote('Logged. The card updates next time you open Coach.');
      training.reload();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return false;
    } finally {
      setSaving(false);
    }
  };

  /** Plans today's session (or opens the one already planned) and jumps to it in the chat. */
  const planSession = useCallback(async () => {
    if (latestSession) return setJumpTo(latestSession.id);
    setThinking(true);
    setError(null);
    try {
      await suggestWorkout(training.load, historySummary(training.sessions, training.byId));
      const rows = await load();
      const fresh = [...rows].reverse().find((m) => m.kind === 'workout_suggestion' && m.day === localToday());
      if (fresh) setJumpTo(fresh.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
    setThinking(false);
  }, [latestSession, training.load, training.sessions, training.byId, load, setThinking, setError]);

  // "Plan today's session" from Train opens here and plans it (once the training data is in).
  const planned = useRef(false);
  useEffect(() => {
    if (session && loaded && training.loaded && !planned.current) {
      planned.current = true;
      router.setParams({ session: undefined });
      planSession();
    }
  }, [session, loaded, training.loaded, planSession]);

  /** Logs one message; true when it was a log (handled here), false when the coach should answer. */
  const logOnce = useCallback(
    async (full: string, said: string, logId: string, force = false): Promise<boolean> => {
      try {
        const r = await logAnything(full, said, logId, force);
        if (r.kind === 'chat') return false;
        setRetry(null);
        if (r.kind === 'repeat') {
          setRetry({ text: full, said, logId, repeat: r.question });
        } else if (r.kind === 'ask') {
          pending.current = { text: full, at: Date.now() };
          setAsking(true);
        } else {
          pending.current = null;
          setAsking(false);
          // After the third log typed here, once: say Siri can do it hands-free.
          const ui = profile?.ui_state ?? {};
          const typed = Number(ui.chat_logs ?? 0) + 1;
          const patch: Record<string, string> = { ...ui, chat_logs: String(typed) };
          if (typed >= 3 && !ui.siri_tip) {
            patch.siri_tip = new Date().toISOString();
            setSiriTip(true);
          }
          update({ ui_state: patch }).catch(() => {});
        }
        await load();
        setThinking(false);
        // A question asked in the same breath ("…, enough protein?") goes to the coach next.
        if (r.kind === 'logged' && r.question) {
          await supabase.functions.invoke('coach-chat', { body: { message: r.question } });
          await load();
        }
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        setRetry({ text: full, said, logId });
        await load();
        setThinking(false);
        return true;
      }
    },
    [load, profile, update, setAsking, setError, setRetry, setThinking],
  );

  const undo = useCallback(
    async (logId: string) => {
      try {
        await undoLog(logId);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
      await load();
    },
    [load, setError],
  );

  async function toggleMic() {
    if (listening) return mic.current?.stop();
    const before = text.trim();
    const s = await listen({
      onText: (t) => setText(before ? `${before} ${t}` : t),
      onEnd: () => setListening(false),
      onError: () => setListening(false),
    });
    if (s) {
      mic.current = s;
      setListening(true);
    }
  }

  const send = useCallback(
    async (raw: string, toCoach = false) => {
      const message = raw.trim();
      if (!message || thinking) return;
      setText('');
      setError(null);
      setThinking(true);
      // Show the question straight away while the coach thinks.
      setMessages((m) => [
        ...m,
        {
          id: `local-${Date.now()}`,
          role: 'user',
          kind: 'chat',
          content: message,
          created_at: new Date().toISOString(),
        },
      ]);
      setNote(null);
      // "done" finishes today's open session; asking to change it goes straight to the coach.
      if (openSession && isDoneMessage(message)) {
        await supabase
          .from('coach_messages')
          .insert({ role: 'user', kind: 'chat', content: message, meta: { rule: 'done' } });
        await finishSession(openSession);
        await load();
        setThinking(false);
        return;
      }
      // A change that names one of the session's exercises goes straight to the coach; anything
      // else goes to the logger first ("had eggs instead of oats" is food, not a session edit).
      const sessionNames = openSession
        ? (parse<Plan>(openSession.content)?.exercises ?? []).map((e) => names.get(e.exercise_id) ?? e.exercise_id)
        : [];
      const edit = !!openSession && isSessionEdit(message) && namesSessionExercise(message, sessionNames);
      if (edit) toCoach = true;
      // Anything but a chip or a plain question while a question is waiting is checked for
      // food or training to log first. Once it's a log it never falls through to the coach.
      const waiting = pending.current;
      const fresh =
        waiting &&
        Date.now() - waiting.at < PENDING_MINUTES * 60_000 &&
        new Date(waiting.at).toDateString() === new Date().toDateString();
      if (!fresh) pending.current = null;
      if (!toCoach && !(pending.current && /\?\s*$/.test(message))) {
        const full = joinAnswer(pending.current?.text ?? null, message);
        const done = await logOnce(full, message, newLogId());
        if (done) return;
      }
      const { error: fnError } = await supabase.functions.invoke('coach-chat', {
        body: { message, ...(edit ? { routed: 'edit' } : {}) },
      });
      if (fnError) setError(await errorText(fnError));
      await load();
      setThinking(false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [thinking, load, logOnce, setError, setText, setThinking, openSession],
  );

  // "What should I eat next?" from Today opens here and asks straight away.
  const asked = useRef(false);
  useEffect(() => {
    if (ask === 'next' && loaded && !asked.current) {
      asked.current = true;
      router.setParams({ ask: undefined });
      send('What should I eat next?');
    }
  }, [ask, loaded, send]);

  // Something said to Siri that wasn't a log (already checked) goes straight to the coach.
  const said = useRef(false);
  useEffect(() => {
    if (say && loaded && !said.current) {
      said.current = true;
      router.setParams({ say: undefined });
      send(say, true);
    }
  }, [say, loaded, send]);

  return (
    <KeyboardAvoidingView
      style={styles.page}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 84 : 0}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={screenTitle} accessibilityRole="header">
          Coach
        </Text>
      </View>

      <ScrollView
        ref={list}
        style={{ flex: 1 }}
        contentContainerStyle={styles.messages}
        onContentSizeChange={() => {
          const y = jumpTo ? ys.current.get(jumpTo) : undefined;
          if (jumpTo && y != null) {
            list.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
            setJumpTo(null);
          } else if (!jumpTo) list.current?.scrollToEnd({ animated: true });
        }}
        keyboardShouldPersistTaps="handled">
        {loaded && messages.length === 0 && !thinking ? (
          <View style={[styles.coachBubble, { maxWidth: '100%' }]}>
            <Text style={[words(400), styles.coachText]}>
              Ask what to eat or how to train. Or tell me what you ate.
            </Text>
          </View>
        ) : null}

        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const gap = !prev || Date.parse(m.created_at) - Date.parse(prev.created_at) > 30 * 60 * 1000;
          return (
            <View key={m.id} style={{ gap: 10 }} onLayout={(e) => ys.current.set(m.id, e.nativeEvent.layout.y)}>
              {gap ? <Text style={[words(400), styles.stamp]}>{stamp(m.created_at)}</Text> : null}
              {m.kind === 'day_summary' ? (
                <SummaryCard summary={parse<DaySummary>(m.content)} />
              ) : m.kind === 'workout_suggestion' ? (
                parse<Plan>(m.content) ? (
                  <SessionCard
                    plan={parse<Plan>(m.content)!}
                    meta={m.meta ?? null}
                    names={names}
                    latest={m.id === latestSession?.id}
                    busy={saving}
                    onTick={(key) => tick(m, key)}
                    onCorrect={(key, reps, kg) => correctSet(m, key, reps, kg)}
                    onDone={() => finishSession(m)}
                  />
                ) : null
              ) : m.kind === 'morning_plan' ? (
                <PlanCard plan={parse<MorningPlan>(m.content)} />
              ) : m.kind === 'day_review' ? (
                <ReviewCard review={parse<DayReview>(m.content)} />
              ) : m.role === 'coach' && m.meta?.log_id ? (
                <LogCard m={m} onUndo={undo} />
              ) : (
                <View style={m.role === 'user' ? styles.userBubble : styles.coachBubble}>
                  <Text style={[words(400), m.role === 'user' ? styles.userText : styles.coachText]} selectable>
                    {m.content}
                  </Text>
                </View>
              )}
            </View>
          );
        })}

        {thinking ? (
          <View style={[styles.coachBubble, styles.thinking]}>
            <ActivityIndicator size="small" color={colors.fuel} />
            <Text style={[words(400), { fontSize: 14, color: colors.muted }]}>Looking at your day…</Text>
          </View>
        ) : null}
        {error ? <Text style={[words(500), styles.error]}>{error}</Text> : null}
        {note ? (
          <View style={styles.coachBubble}>
            <Text style={[words(400), styles.coachText]}>{note}</Text>
          </View>
        ) : null}
        {askPush ? (
          <View style={[styles.coachBubble, { gap: 8 }]}>
            <Text style={[words(400), styles.coachText]}>Want this plan as a notification each morning?</Text>
            <View style={{ flexDirection: 'row', gap: 18 }}>
              <Pressable onPress={() => answerPush(true)} style={styles.logAction} accessibilityRole="button">
                <Text style={[words(600), styles.logActionText]}>Turn on</Text>
              </Pressable>
              <Pressable onPress={() => answerPush(false)} style={styles.logAction} accessibilityRole="button">
                <Text style={[words(600), { fontSize: 14, color: colors.muted }]}>Not now</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {siriTip ? (
          <View style={[styles.coachBubble, { gap: 4 }]}>
            <Text style={[words(600), styles.coachText]}>Next time, try Siri</Text>
            <Text style={[words(400), styles.coachText]}>
              Say “Hey Siri, log food in Stoke” and tell it what you had.
            </Text>
          </View>
        ) : null}
        {retry && !thinking ? (
          <View style={styles.retryRow}>
            {retry.repeat ? (
              <Text style={[words(500), styles.coachText, { flexBasis: '100%' }]}>{retry.repeat}</Text>
            ) : null}
            <Pressable
              onPress={() => {
                setError(null);
                setThinking(true);
                logOnce(retry.text, retry.said, retry.logId, !!retry.repeat);
              }}
              style={styles.chip}
              accessibilityRole="button">
              <Text style={[words(600), { fontSize: 13, color: colors.text }]}>
                {retry.repeat ? 'Log again' : 'Try again'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => (retry.repeat ? setRetry(null) : router.push('/log'))}
              style={styles.chip}
              accessibilityRole="button">
              <Text style={[words(600), { fontSize: 13, color: colors.text }]}>
                {retry.repeat ? 'No' : 'Log it yourself'}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.composer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
          keyboardShouldPersistTaps="handled">
          {asking ? (
            <Pressable
              style={styles.chip}
              onPress={() => {
                pending.current = null;
                setAsking(false);
              }}
              accessibilityRole="button">
              <Text style={[words(500), { fontSize: 13, color: colors.muted }]}>Skip the question</Text>
            </Pressable>
          ) : null}
          <Pressable style={styles.chip} onPress={planSession} disabled={thinking} accessibilityRole="button">
            <Text style={[words(500), { fontSize: 13, color: colors.text }]}>
              {latestSession ? 'Today’s session' : 'Plan today’s session'}
            </Text>
          </Pressable>
          {CHIPS.map((c) => (
            <Pressable
              key={c}
              style={styles.chip}
              onPress={() => send(c, true)}
              disabled={thinking}
              accessibilityRole="button">
              <Text style={[words(500), { fontSize: 13, color: colors.text }]}>{c}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <View style={styles.inputRow}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Ask, or tell me what you ate"
            placeholderTextColor={colors.placeholder}
            style={[words(400), styles.input]}
            onSubmitEditing={() => send(text)}
            returnKeyType="send"
            accessibilityLabel="Ask your coach, or tell it what you ate or trained"
            maxLength={1500}
          />
          {speechAvailable() ? (
            <Pressable
              style={[styles.micButton, listening && { backgroundColor: colors.ember }]}
              onPress={toggleMic}
              accessibilityRole="button"
              accessibilityLabel={listening ? 'Stop listening' : 'Say it'}>
              <Icon name="mic" size={18} color={listening ? colors.ink : colors.emberText} strokeWidth={2.2} />
            </Pressable>
          ) : null}
          <Pressable
            style={[styles.send, (!text.trim() || thinking) && { opacity: 0.5 }]}
            onPress={() => send(text)}
            disabled={!text.trim() || thinking}
            accessibilityRole="button"
            accessibilityLabel="Send">
            <Icon name="arrow" size={20} color={colors.ink} strokeWidth={2.4} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ink },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.raised,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.rule,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messages: { paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  logCard: {
    alignSelf: 'flex-start',
    maxWidth: '88%',
    gap: 6,
    paddingVertical: 4,
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: colors.yellow,
  },
  logActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 4 },
  logAction: { minHeight: 32, justifyContent: 'center' },
  logActionText: { fontSize: 14, color: colors.emberText },
  retryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignSelf: 'flex-start', maxWidth: '88%' },
  micButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.raised,
  },
  stamp: { textAlign: 'center', fontSize: 11, color: colors.muted },
  // The coach writes straight on the board: no bubble, a 2 pt chalk rule down the left.
  coachBubble: {
    alignSelf: 'flex-start',
    maxWidth: '92%',
    borderLeftWidth: 2,
    borderLeftColor: colors.dash,
    paddingVertical: 4,
    paddingLeft: 12,
  },
  userBubble: {
    alignSelf: 'flex-end',
    maxWidth: '78%',
    backgroundColor: colors.fuel,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 4,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  coachText: { fontSize: 15, lineHeight: 22, color: colors.text },
  userText: { fontSize: 15, lineHeight: 21, color: colors.ink },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  error: { fontSize: 13, color: colors.recoveryMid, textAlign: 'center' },
  composer: { paddingTop: 8, paddingHorizontal: 16, paddingBottom: 10, gap: 10 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  inputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    fontSize: 15,
    color: colors.text,
  },
  send: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.fuel,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
