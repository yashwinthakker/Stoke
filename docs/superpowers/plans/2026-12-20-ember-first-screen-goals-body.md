# Ember, first screen, goals in your own words, and the glowing body: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle Stoke in Ember, make "connect Apple Health or WHOOP" the required first step, turn free-text goals into structured goals on the profile, and replace the blob figure with a real glowing body.

**Architecture:** One token swap restyles every screen; a few screens get Ember-specific layouts (Welcome, Today's fuel gauge). Goal maths is a pure, tested module; a metered Haiku function turns words into goals; the existing calorie engine keeps its inputs, now derived from the goals. The 3D body is a CC0 mesh baked offline into arms-down static geometry and drawn with a see-through rim-light material; the muscles we track become soft lights under the skin.

**Tech Stack:** Expo SDK 58, expo-router, React Three Fiber + three 0.187, Supabase (Postgres + Deno edge functions), Claude Haiku 5.5 via `@anthropic-ai/sdk` 1.19 structured output, Node 24 built-in test runner (type stripping), Python 3 + numpy + fontTools for offline asset prep.

**Spec:** `docs/superpowers/specs/2026-12-20-ember-first-screen-goals-design.md` and the approved canvas https://claude.ai/artifact/Guk5S3YPGZ1CeVqEz4Cgpz (Ember boards). Body reference: the CEO's HRX screenshot (translucent glowing figure, soft lights at muscles, no decorations).

## Global Constraints

- The CEO commits: never `git commit`/`git push` unless asked. Each task's last step is "stop and report", not commit.
- Live database pushes and function deploys need the CEO's OK in chat (`--yes` only after it).
- Copy: sentence case, minimal words, no all-caps labels except 11 pt muted overlines, no middle-dot strings ("A · B"), no emoji, no gradient washes or glows as decoration.
- Ember colours exactly: ground `#1F1C1A`, surface `#2A2623`, raised `#3B3531`, hairline `#36302C`, text `#F3EEE7`, muted `#A39B92`, soft `#C9C0B6`, ember `#FF6B2C`, ember text `#FF8A55`, ember tint `#3A2418`, protein `#8BD17C`, carbs `#F7B32B`, fat `#C287E8`, sleep `#8C9EFF`, good `#6ED39A`, middling `#F7B32B`, low `#FF6B5B`.
- Calorie floors unchanged: never below resting burn, 1,500 kcal (male) / 1,200 kcal (otherwise).
- AI budget: $2–3 per user per month; every AI call is metered in `ai_usage` and counts in the 60-calls/day cap.
- Prettier: `npx prettier --single-quote --print-width 120 --bracket-same-line --write <files>`; then `npx tsc --noEmit` and `npx expo lint` must be clean.
- Pure, tested modules must not import `@/…` aliases (so `node --test` can load them).
- Body asset: Quaternius Universal Base Characters (Standard), CC0; only the Superhero male/female meshes are used, textures dropped.

## Review Focus

1. Goals with no number or date ("get fit", "feel better for my wedding") must still produce a goal card and a sensible engine goal (maintain or performance), never an error. Pinned in Task 2.
2. Impossible goals ("lose 30 kg in a month", a date in the past) must give the fastest safe pace plus a one-line note, never a below-floor target. Pinned in Task 2.
3. Cancelling Apple sign-in, the Health sheet or WHOOP's page must return to a usable screen: no account stuck without a source (Setup reopens on the connect step). Pinned in Task 5.
4. A WHOOP user whose first sync hasn't arrived sees dashes, not a crash or Apple wording. Pinned in Task 7.
5. Muscle lights must sit on the right body part on both the male and female body, from front, back and side, at 375 pt width. Pinned in Task 10.

---

### Task 1: Ember tokens, numbers font, and the token swap

**Files:**
- Modify: `src/theme/tokens.ts` (colour values above; add `ember`, `emberText`, `emberTint`; keep every existing key name so screens keep compiling; map `fuel` → ember, `recoveryHigh/Mid/Low` → good/middling/low, `inkTop` → `#252120`)
- Create: `assets/fonts/ArchivoExpanded-ExtraBold.ttf`, `scripts/cut-archivo.py`
- Modify: `src/theme/tokens.ts` (`numbers` uses `ArchivoExpanded_800`), `src/app/_layout.tsx` (load it with `useFonts`)
- Modify: `src/app/(tabs)/_layout.tsx` (tab bar `#191614`, border `#2E2925`, plus button ember with ground ring)

**Interfaces:**
- Produces: `colors.ember`, `colors.emberText`, `colors.emberTint`; font family name `ArchivoExpanded_800`.

- [ ] **Step 1:** `npm i -D @fontsource-variable/archivo` (has the `wdth` axis); write `scripts/cut-archivo.py` that uses `fontTools.varLib.instancer.instantiateVariableFont(font, {"wdth": 125, "wght": 800})` on the latin `wdth` woff2 and saves the TTF above. If the axis is missing, fall back to `@expo-google-fonts/archivo` `Archivo_800ExtraBold` and note it in the task report.
- [ ] **Step 2:** Run `python3 scripts/cut-archivo.py`; expected: TTF under 200 KB exists.
- [ ] **Step 3:** Swap token values, the `numbers` font, tab bar colours; format; `npx tsc --noEmit && npx expo lint` clean.
- [ ] **Step 4:** Screenshot Today, Train, Progress, Coach, Log, Profile, a metric screen (scratchpad Playwright script `shots-tool`) and list anything unreadable (contrast) for Task 9. Stop and report.

### Task 2: Goal maths (pure, tested)

**Files:**
- Create: `src/lib/goal-math.ts`, `src/lib/goal-math.test.ts`
- Modify: `package.json` scripts: `"test": "node --test \"src/**/*.test.ts\""`

**Interfaces:**
- Produces:
  - `type UserGoal = { kind: 'weight' | 'event' | 'performance' | 'body' | 'habit' | 'health'; title: string; target?: { value: number; unit: string }; date?: string; note?: string }` (date `YYYY-MM-DD`)
  - `cleanGoals(raw: unknown, today: string): UserGoal[]` — drops malformed items, trims titles to 60 chars, keeps at most 6, drops past dates (keeps the goal), keeps `kind` within the union.
  - `engineFrom(goals: UserGoal[], weightKg: number, today: string): { goal: 'lose_fat' | 'build_muscle' | 'performance' | 'maintain'; pace: 'gentle' | 'steady' | 'aggressive' | null; note: string | null }`

- [ ] **Step 1: Write the failing tests** in `src/lib/goal-math.test.ts` (`node:test` + `node:assert/strict`):
  - `engineFrom([{kind:'weight',title:'Lose 8 kg',target:{value:-8,unit:'kg'},date:'2027-03-15'}], 82, '2026-12-20')` → `{goal:'lose_fat', pace:'steady', note:null}` (8 kg / 12.3 weeks = 0.65 kg/wk → steady band 0.4–0.7)
  - loss of 30 kg by `2027-01-20` → `{goal:'lose_fat', pace:'aggressive', note:'Fastest safe pace is about 0.75 kg a week.'}`
  - gain `+3 kg` by `2027-06-20` → `build_muscle`, `gentle` (≤0.25 kg/wk gentle, ≤0.4 steady, else aggressive with note `'Fastest lean gain is about 0.4 kg a week.'`)
  - weight goal without date → lose: `steady`, gain: `gentle`, note `null`
  - `[{kind:'performance',title:'HYROX sub-90'}]` → `{goal:'performance', pace:null, note:null}`
  - `[{kind:'habit',title:'Eat more veg'}]` and `[]` → `{goal:'maintain', pace:null, note:null}`
  - weight goal outranks event/performance when both present
  - `cleanGoals([{kind:'weight',title:'x'.repeat(90),date:'2020-01-01'},{bad:true},'str'], '2026-12-20')` → one goal, title length 60, no `date`
  - `cleanGoals` with 9 valid items → 6
- [ ] **Step 2:** `npm test` → FAIL (module missing).
- [ ] **Step 3:** Implement. Loss bands (kg/week): ≤0.4 gentle, ≤0.7 steady, else aggressive (note when >0.75). Weeks = max(1, days/7). Unknown/past date → treat as no date.
- [ ] **Step 4:** `npm test` → all pass. Stop and report.

### Task 3: Goals on the profile (database)

**Files:**
- Create: `supabase/migrations/20261220090000_goals_in_own_words.sql`
- Modify: `src/lib/profile.tsx` (`Profile` gains `goal_text: string | null; goals: UserGoal[]`)

**Interfaces:**
- Produces: columns `profiles.goal_text text`, `profiles.goals jsonb not null default '[]'` with `check (jsonb_typeof(goals) = 'array' and jsonb_array_length(goals) <= 6)`; `profiles.health_source` already exists (`'apple' | 'whoop'`).

- [ ] **Step 1:** Write the migration (additive only; existing RLS on `profiles` already covers it).
- [ ] **Step 2:** Ask the CEO, then `npx supabase db push --linked --yes`; verify with a read-only query that both columns exist.
- [ ] **Step 3:** Update the `Profile` type; tsc clean. Stop and report.

### Task 4: `goal-parse` back-office function

**Files:**
- Create: `supabase/functions/goal-parse/index.ts`
- Create: `src/lib/goals.ts` (client: `parseGoals(text: string): Promise<{ goals: UserGoal[]; note: string }>`, same error-body pattern as `parseWorkout`)

**Interfaces:**
- Consumes: `UserGoal`, `cleanGoals` rules (re-implemented server-side as the same checks; the function is Deno and can't import `src/`).
- Produces: `POST { text, today }` → `200 { goals: UserGoal[], note }` | `4xx { error }`.

- [ ] **Step 1:** Prompt and zod schema: one item per distinct aim; Hindi/Hinglish life events ("shaadi", "sangeet", "Diwali") are `event` with the person's own word kept in the title; relative dates ("in 3 months", "by March") resolved against `today`; weight in kg (convert lbs); signed `target.value` (negative = lose); never invent dates or numbers; `note` only if something is unclear. Haiku 5.5, `effort: 'low'`, cached system prompt, meter `feature: 'goal_parse'`, 60/day cap, 800-char input limit.
- [ ] **Step 2:** Server checks: kind in union, ≤6 goals, titles ≤60, dates valid and future else dropped.
- [ ] **Step 3:** Ask the CEO, deploy with `--use-api --yes`. Run 10 phrasings through it with a test account and save inputs and outputs to the task report: "lose 8 kg before my shaadi in March", "HYROX Barcelona sub-90 in Nov", "get abs", "VO2 max up and lose a bit", "bulk 4 kilos by summer", "feel fitter", "run a 5k under 25 min", "lose 30 kg in a month", "sangeet on 2 Feb, look lean", "lower my resting heart rate". Expected: sensible kinds, no invented numbers. Stop and report.

### Task 5: Welcome and the required first connect

**Files:**
- Modify: `src/components/welcome.tsx` (canvas board "Ember: First screen": logo + wordmark, headline "Food that keeps up with your training.", one line, Apple Health card, WHOOP card, fine print "You can add the other one later in Profile. Stoke only reads, and never sells your data."; dev/web guest link stays, small)
- Modify: `src/lib/session.tsx` (`chosenSource: 'apple' | 'whoop' | null` and `chooseSource(s)` in context; signing in after a card tap carries the choice)
- Modify: `src/app/setup.tsx` (first step `connect`: runs the chosen source's connect on mount; shows the two cards if none chosen, e.g. app reopened; Continue disabled until connected)
- Modify: `src/app/_layout.tsx` (`App`: onboarding also requires a connected source: `health_connected_at` or WHOOP status connected)

**Interfaces:**
- Consumes: `useSession().signInWithApple()`, `useHealth().connect()`, `useWhoop().connect()` (existing).
- Produces: `useSession().chosenSource`, `chooseSource(source)`.

- [ ] **Step 1:** Build Welcome; cancel of the Apple sheet leaves you on Welcome with nothing changed.
- [ ] **Step 2:** Connect step: success → profile `health_source` saved (`update({ health_source })`) and next step; failure or cancel → one-line reason in `colors.low`, both cards shown, can retry or switch.
- [ ] **Step 3:** Gate check: a signed-in account without a connected source always lands on the connect step (Review Focus 3). Verify in the web preview with a guest: choose Apple → web shows "Apple Health works in the iPhone app" and a way to continue only in dev builds (`__DEV__`). Stop and report.

### Task 6: Goals in your own words, then goal cards

**Files:**
- Create: `src/components/goal-cards.tsx` (`GoalCards({ goals, onChange })`: one card per goal, title in numbers font where there's a number, date in words ("by 15 March"), tap to edit title/value/date inline, remove, "Add goal")
- Modify: `src/app/setup.tsx` (steps: connect → `goals` ("What are you working towards?", text box + mic via `listen()` from `src/lib/speech.ts`, example placeholder "Lose 8 kg before my shaadi in March and get my VO2 max up") → `goalCards` (GoalCards + one line "Stoke will aim for 2,010 kcal a day, steady loss." from `engineFrom` + `baseTargets`; note from `engineFrom` shown under it) → body → training → food → [life] → targets; the old four-option goal step is removed)
- Modify: `src/lib/profile.tsx` (`save` writes `goal_text`, `goals`, and `goal`/`goal_pace` from `engineFrom`)
- Modify: `src/app/profile.tsx` (Goal card shows the goal cards; "Change goals" opens setup at `goals`)

**Interfaces:**
- Consumes: `parseGoals` (Task 4), `engineFrom`, `cleanGoals` (Task 2), `listen` (existing).

- [ ] **Step 1:** Build the two steps; "Continue" on goals is disabled until text is entered; parse errors show "Couldn't read that. Try again." and keep the text.
- [ ] **Step 2:** Zero goals after editing → Continue disabled with "Add at least one goal."
- [ ] **Step 3:** Web preview walk-through with a guest; screenshots of both steps at 375 and 440. Stop and report.

### Task 7: WHOOP users get the WHOOP dashboard

**Files:**
- Create: `src/lib/source.ts` (`useDataSource(): 'apple' | 'whoop'` from `profile.health_source`, default `'apple'`)
- Modify: `src/lib/features.ts` (delete `WHOOP_ENABLED`), `src/app/(tabs)/index.tsx`, `src/app/profile.tsx`, `src/app/metric/[key].tsx`, `src/lib/metrics.ts` (titles: WHOOP users see "Recovery" (%), "Strain" (WHOOP's 0–21, their own scale), "Sleep"; Apple users unchanged)

- [ ] **Step 1:** Replace every `WHOOP_ENABLED` use with `useDataSource()`; Profile shows both source cards so either can be added later.
- [ ] **Step 2:** WHOOP user before first sync: tiles show "–" and "Syncing WHOOP" (Review Focus 4). Verify with a guest whose `health_source` is set to `whoop` in the web preview (`DEMO` data off). Stop and report.

### Task 8: Goals reach the coach, brief and workout suggestions

**Files:**
- Modify: `supabase/functions/_shared/context.ts` (select `goal_text, goals`; profile object gains `goals` and `goals_in_their_words`)
- Modify: `supabase/functions/coach-chat/index.ts`, `daily-brief/index.ts`, `workout-suggest/index.ts` (one rule each: plan towards `profile.goals`, count down to dated goals, use their own words for events)

- [ ] **Step 1:** Edit prompts; ask the CEO, deploy the three functions plus nothing else.
- [ ] **Step 2:** With the test account from Task 4, ask the coach "what should I eat tonight?" and check the reply mentions the goal/event. Stop and report.

### Task 9: Ember screens: Today's fuel gauge and the restyle pass

**Files:**
- Create: `src/components/fuel-gauge.tsx` (`FuelGauge({ left, target, hideNumbers })`: 240° arc, track `colors.raised`, progress = left/target, saffron→ember gradient, "E"/"F" ends, big number + "kcal left of N")
- Modify: `src/app/(tabs)/index.tsx` (hero = FuelGauge + three macro bars, per the canvas board "Ember: Today"; tiles row Readiness/Sleep/Training; "Eat next" ember-tint card; Meals panel), `src/components/metrics.tsx` (colours only), any screen flagged in Task 1 Step 4

- [ ] **Step 1:** Build FuelGauge and the Today layout; demo-mode screenshots at 375/440 compared side by side with the canvas board.
- [ ] **Step 2:** Fix every Task 1 flag. Stop and report.

### Task 10: The glowing body

**Files:**
- Create: `scripts/bake-body.py` (reads `Superhero_{Male,Female}_FullBody.gltf/.bin` from the extracted pack, poses the arms down by rotating the upper-arm joints, applies linear-blend skinning, keeps only the body mesh, rescales to the current figure's frame, writes positions, normals and indices)
- Create: `src/components/body3d/body-mesh-male.ts`, `body-mesh-female.ts` (generated; base64 Float32/Uint16 arrays + bounds)
- Modify: `src/components/body3d/scene.tsx` (body = custom ShaderMaterial: rim light `pow(1 - dot(N, V), 2.2)` in `#B9C4FF`, body fill `#6C78C9` at 35% opacity, `depthWrite: false`; muscles = soft additive emissive ellipsoids from `MUSCLE_SHAPES`, colour by load: fresh `#8C9EFF` at 25%, working `#F7B32B`, loaded `#FF6B2C`; selected muscle pulses once; faint ember ring under the feet; no other decoration), `model.ts` (muscle positions re-fitted to the new body), `index.tsx` (prop `sex: 'male' | 'female'` from profile; 'other' uses male)

**Interfaces:**
- Produces: `BODY_MALE`, `BODY_FEMALE`: `{ positions: Float32Array; normals: Float32Array; indices: Uint16Array | Uint32Array; height: number }`.

- [ ] **Step 1: Write the failing check**: `scripts/bake-body.py --check` asserts for each body: max |x| ≤ 0.45 (arms down), height within 1.70–1.85, triangle count 12,000–13,500, no NaN.
- [ ] **Step 2:** Run → FAIL (no output yet). Implement the bake; run → PASS; generated files under 600 KB each.
- [ ] **Step 3:** Render front, back, left, right for both bodies in the web preview with load demo data; re-fit `MUSCLE_SHAPES` positions until every light sits on its muscle (Review Focus 5); keep tap-to-zoom and group zoom working both ways.
- [ ] **Step 4:** `npx tsc --noEmit && npx expo lint` clean. Stop and report with the eight screenshots.

### Task 11: Review, verify, docs, build

- [ ] **Step 1:** Screenshots: Welcome, connect, goals, goal cards, targets, Today (demo and day 1), a metric screen, WHOOP Today, Train with body (male, female), voice workout sheet and Check screen. Run `stoke-design-review` and `stoke-product-review` as fresh subagents; fix every MUST and SHOULD; recheck once.
- [ ] **Step 2:** `npm test`, `npx tsc --noEmit`, `npx expo lint`: all clean.
- [ ] **Step 3:** Update the role docs (engineering handbook, PRD, CEO decision log, testing checklist rows) and the project memory.
- [ ] **Step 4:** Ask the CEO before `eas build` (build 8) and before any commit.
