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
};

const CHIPS = ['What should I eat next?', 'Plan my dinner', 'How did I do today?', 'Pre-workout snack'];

function stamp(iso: string): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · ${time}`;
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
      <Overline color={colors.fuel}>Today&apos;s plan</Overline>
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
      <Overline color={colors.fuel}>Day review{review.fuel_score != null ? ` · score ${review.fuel_score}` : ''}</Overline>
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
  const { ask } = useLocalSearchParams<{ ask?: string }>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState('');
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('coach_messages')
      .select('id, role, kind, content, created_at')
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

  const send = useCallback(
    async (raw: string) => {
      const message = raw.trim();
      if (!message || thinking) return;
      setText('');
      setError(null);
      setThinking(true);
      // Show the question straight away while the coach thinks.
      setMessages((m) => [
        ...m,
        { id: `local-${Date.now()}`, role: 'user', kind: 'chat', content: message, created_at: new Date().toISOString() },
      ]);
      const { error: fnError } = await supabase.functions.invoke('coach-chat', { body: { message } });
      if (fnError) setError(await errorText(fnError));
      await load();
      setThinking(false);
    },
    [thinking, load],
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

  return (
    <KeyboardAvoidingView
      style={styles.page}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 84 : 0}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={styles.avatar}>
          <Icon name="flash" size={20} color={colors.fuel} />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={[words(600), { fontSize: 20, color: colors.text }]} accessibilityRole="header">
            Coach
          </Text>
          <Text style={[words(400), { fontSize: 12, color: colors.muted }]}>Knows your WHOOP data and everything you log</Text>
        </View>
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
              Hi! I&apos;m your nutritionist and trainer in one. I can see your targets, what you&apos;ve logged today and your
              WHOOP recovery, strain and sleep. Ask me what to eat, how to train today, or how your day went.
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
      </ScrollView>

      <View style={styles.composer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
          {CHIPS.map((c) => (
            <Pressable key={c} style={styles.chip} onPress={() => send(c)} disabled={thinking} accessibilityRole="button">
              <Text style={[words(500), { fontSize: 13, color: colors.text }]}>{c}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <View style={styles.inputRow}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Ask your coach…"
            placeholderTextColor="#5C6470"
            style={[words(400), styles.input]}
            onSubmitEditing={() => send(text)}
            returnKeyType="send"
            accessibilityLabel="Ask your coach"
            maxLength={1500}
          />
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
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.fuel, alignItems: 'center', justifyContent: 'center' },
});
