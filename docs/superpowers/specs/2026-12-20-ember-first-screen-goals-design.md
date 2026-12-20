# Ember look, first screen and goals in your own words

Date: 20 Dec 2026 · Owner: Yashwin (CEO) · Status: awaiting approval

## Why

Stoke looks AI-made today (near-black plus one acid-green accent, all-caps labels, middle-dot
detail strings). The CEO picked the **Ember** direction on the design canvas
(https://claude.ai/artifact/Guk5S3YPGZ1CeVqEz4Cgpz). Separately, the CEO wants the very first step
to be connecting a data source (WHOOP or Apple Health, no way around it), and wants people to
describe their goal in their own words ("lose 8 kg before my shaadi", "HYROX in March", "raise my
VO2 max") instead of picking from four fixed options. Those goals must live on the profile and
drive targets, the daily brief and coaching.

## Goals

1. Ember everywhere: warm charcoal ground, borderless cards, one ember accent, food colours for
   macros, wide athletic numbers, sentence-case labels, no middle-dot strings.
2. First screen: two cards, Apple Health and WHOOP. Nothing else in the app until one is
   connected.
3. WHOOP users see the WHOOP dashboard that exists today but is switched off (WHOOP Recovery,
   Strain, Sleep); Apple Health users keep today's flow.
4. Goals in free text (typed or spoken), turned by AI into editable goal cards saved on the
   profile and used by targets, the daily brief, the coach and workout suggestions.

## Non-goals (later projects, in the agreed order)

- Train redesign (group exercise lists, stick-figure thumbnails, exercise pages, day history,
  load graph, real 3D model) — project 3.
- AI memory from chats and the richer daily brief — project 4.
- Voice call with the coach, and the better speech-to-text provider — project 5.
- Imperial units, per-step analytics, Supabase Pro.

## Anti-goals

- No AI-trope decoration: gradient washes, glows, all-caps eyebrows, middle dots, emoji.
- No step a person can't pass without a device: Apple Health exists on every iPhone, so the
  Apple path always works, even without a Watch.
- AI never sets an unsafe target: the existing floors (resting burn, 1,500/1,200 kcal) stay, and
  a goal like "lose 10 kg in 2 weeks" becomes the fastest safe pace with a note.

## Approaches considered

**Rollout of the look**
- A. Swap the design tokens (colours, radii, label style) once, so every screen changes, then
  fix screens that look wrong. **Picked**: fastest, keeps one source of truth.
- B. Redesign screen by screen with local styles. Rejected: slow and drifts.

**Structuring free-text goals**
- A. One Claude Haiku call with a fixed schema, then editable cards. **Picked**: ~$0.001 per
  person, reliable, the person corrects anything.
- B. Local keyword rules. Rejected: can't handle "shaadi", dates, mixed goals.
- C. A back-and-forth AI conversation. Rejected for now; belongs with the voice call (project 5).

**Order of sign-in and connecting**
- A. Choose source → Sign in with Apple → connect. **Picked**: WHOOP tokens and Health data need
  an account to belong to; one sheet each.
- B. Connect before any account. Rejected: WHOOP's sign-in must be tied to a Stoke user.

## The design

### Ember tokens (replace `src/theme/tokens.ts` colours)
- Ground `#1F1C1A`, surface (cards) `#2A2623`, raised `#3B3531`, hairline `#36302C`,
  text `#F3EEE7`, muted `#A39B92`, soft `#C9C0B6`.
- Ember (brand, primary buttons, fuel gauge) `#FF6B2C`, ember text `#FF8A55`, ember tint `#3A2418`.
- Protein `#8BD17C`, carbs `#F7B32B`, fat `#C287E8`, sleep `#8C9EFF`, training `#FF8A55`.
- Status: good `#6ED39A`, middling `#F7B32B`, low `#FF6B5B`.
- Cards: no borders, radius 18–24. Labels sentence case. Numbers in Archivo at an expanded width
  (an expanded static instance cut from the OFL variable font and bundled), words in SF Pro.
- Signature: Today's fuel gauge (arc E→F, saffron→ember). The only bold element per screen.

### First run
1. **Welcome**: logo, "Food that keeps up with your training.", one line, two cards (Apple
   Health; WHOOP), one fine-print line. No other way in.
2. Tapping a card: Sign in with Apple, then connect that source (Apple's Health sheet, or WHOOP's
   sign-in page). Cancel or fail → back to Welcome with a one-line reason.
3. **"What are you working towards?"**: big text box and a mic (current iPhone speech), one
   example as placeholder.
4. **Your goals**: AI result as editable cards, for example "Lose 8 kg · by 15 Mar" (written
   without the dot in the UI), "Event: shaadi · 15 Mar", "Raise VO2 max". Tap to edit, swipe to
   remove, "Add goal". Below: what Stoke will aim for ("2,010 kcal a day, steady loss").
5. **About you** (pre-filled from Health or WHOOP), **Training**, **Food**: today's short screens,
   restyled.
6. **Targets** → Today.

### Data
- `profiles.goal_text` (what they said), `profiles.goals` (jsonb list: kind, title, target value
  and unit, date, notes), `profiles.health_source` already exists (`apple` | `whoop`).
- The existing `goal` / `goal_pace` stay as the calorie engine's inputs, set from the main goal
  (weight change → lose_fat / build_muscle with a safe pace from the date; otherwise performance
  or maintain).
- New back-office function `goal-parse` (Haiku, metered, counts in the daily cap).
- Coach chat, daily brief and workout suggestions read `goals` and `goal_text`.

### WHOOP path
- `WHOOP_ENABLED` becomes "this person's source is WHOOP". WHOOP users get the WHOOP cards
  (Recovery %, Strain, Sleep) where Apple users get Readiness, Training, Sleep. Profile lets either
  user add the other source later.
- Check before beta: whether WHOOP allows connecting accounts other than the developer's.

## Left to the builder
- Exact copy for errors and empty states (minimal, sentence case).
- Goal schema field names; the safe-pace formula from a target and date.
- How the expanded Archivo instance is produced and bundled.
- Screens not listed above get the token swap only, then a pass for anything that breaks.

## Checks before TestFlight
- Design and product reviewers on screenshots of Welcome, goals, goal cards, Today, a metric
  screen, and the WHOOP Today.
- Typecheck, lint, goal-parse tests on 10 real phrasings ("shaadi in Feb, lose 6", "HYROX Barcelona
  sub-90", "get abs", "VO2 max up, lose a bit").
