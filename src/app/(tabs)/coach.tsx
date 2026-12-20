// Coach: chat with a nutritionist-and-trainer who sees your targets, meals and WHOOP data.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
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
import type { DayReview, MorningPlan } from '@/lib/briefs';
import { joinAnswer, logAnything, newLogId, undoLog } from '@/lib/log-anything';
import { listen, speechAvailable, type Listening } from '@/lib/speech';
import { useProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';
import { fmt } from '@/data/sample-day';
import { colors, numbers, words } from '@/theme/tokens';
import { Overline } from '@/components/ui';

type Message = {
  id: string;
  role: 'user' | 'coach';
  kind: 'chat' | 'morning_plan' | 'day_review';
  content: string;
  created_at: string;
  /** Set on a log's confirmation: what it saved, so it can be opened or undone. */
  meta?: {
    log_id?: string;
    meal_ids?: string[];
    session_id?: string | null;
    added?: string[];
    undone?: boolean;
  } | null;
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

function Tile({ label, value, color = colors.text }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.tile}>
      <Text style={[words(400), { fontSize: 11, color: colors.muted }]}>{label}</Text>
      <Text style={[numbers, { fontSize: 18, color }]}>{value}</Text>
    </View>
  );
}

function PlanCard({ plan }: { plan: MorningPlan | null }) {
  if (!plan) return null;
  return (
    <View style={[styles.coachBubble, { gap: 8 }]}>
      <Overline>Today&apos;s plan</Overline>
      <Text style={[words(400), styles.coachText]}>{plan.headline}</Text>
      {plan.target_kcal ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Tile label="Calories" value={fmt(plan.target_kcal)} />
          <Tile label="Protein" value={`${plan.target_protein_g} g`} color={colors.protein} />
          <Tile label="Carbs" value={`${plan.target_carbs_g} g`} color={colors.carbs} />
        </View>
      ) : null}
      <Text style={[words(400), { fontSize: 14, lineHeight: 20, color: colors.soft }]}>
        {plan.fuel} {plan.training}
      </Text>
      <Pressable onPress={() => router.push('/plan')} accessibilityRole="button">
        <Text style={[words(600), { fontSize: 13, color: colors.fuel }]}>Today&apos;s session is ready ›</Text>
      </Pressable>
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
        <Text style={[words(600), { fontSize: 13, color: colors.fuel }]}>Open the full review ›</Text>
      </Pressable>
    </View>
  );
}

export default function CoachScreen() {
  const insets = useSafeAreaInsets();
  const { ask, say } = useLocalSearchParams<{ ask?: string; say?: string }>();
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
      .select('id, role, kind, content, created_at, meta')
      .in('kind', ['chat', 'morning_plan', 'day_review'])
      .order('created_at', { ascending: false })
      .limit(60);
    setMessages(((data as Message[]) ?? []).reverse());
    setLoaded(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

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
    [load, profile, update],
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
    [load],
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
      const { error: fnError } = await supabase.functions.invoke('coach-chat', { body: { message } });
      if (fnError) setError(await errorText(fnError));
      await load();
      setThinking(false);
    },
    [thinking, load, logOnce],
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
        <Text style={[words(600), { fontSize: 20, color: colors.text }]} accessibilityRole="header">
          Coach
        </Text>
      </View>

      <ScrollView
        ref={list}
        style={{ flex: 1 }}
        contentContainerStyle={styles.messages}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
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
            <View key={m.id} style={{ gap: 10 }}>
              {gap ? <Text style={[words(400), styles.stamp]}>{stamp(m.created_at)}</Text> : null}
              {m.kind === 'morning_plan' ? (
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
    backgroundColor: colors.fuelDeep,
    borderWidth: 1,
    borderColor: colors.fuelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messages: { paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  logCard: {
    alignSelf: 'flex-start',
    maxWidth: '88%',
    gap: 6,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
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
  coachBubble: {
    alignSelf: 'flex-start',
    maxWidth: '86%',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderBottomRightRadius: 18,
    borderBottomLeftRadius: 4,
    paddingVertical: 12,
    paddingHorizontal: 14,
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
  tile: { flex: 1, backgroundColor: colors.raised, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10 },
  send: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.fuel,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
