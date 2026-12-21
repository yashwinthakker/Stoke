# Prompt: two morning briefs in the chat, session in the chat, exercise pages, Train by muscle

Paste everything below the line into a new Claude Code session opened in the `app` folder.

---

This is Stoke (Expo SDK 58 + Supabase), my paid iPhone food-and-training coach. Read `AGENTS.md`,
the brand guidelines doc (Chalkboard), and `.claude/skills/stoke-design-review` and
`stoke-product-review` before anything else. These changes are "project 3: Train redesign" and
"project 4: richer daily brief" from `docs/superpowers/specs/2026-12-20-ember-first-screen-goals-design.md`.

The product decisions below are made. Don't reopen them. Brainstorm only how to build them, and
anything this prompt leaves open.

## Skills to use, in this order

1. `superpowers:brainstorming`: only for the how. Write the spec to `docs/superpowers/specs/`.
2. `superpowers:writing-plans`, then `superpowers:executing-plans` with
   `superpowers:test-driven-development` for every pure function: chart point picking, estimated
   1RM and volume, brief assembly and timing, session edits, history per exercise, stick-figure
   keyframe interpolation.
3. `frontend-design:frontend-design`, `mobile-app-design:ios-screens` and `mobile-app-design:ios-flows`
   for the new screens. If the "React Native App Design" plugin is installed, use `rn-screens` and
   `rn-flows` as well.
4. `dataviz` before writing any chart code.
5. `claude-api` before changing any edge function that calls Claude. Coach edits to the session
   use tool use. Keep Haiku 5.5 and stay inside the $2–3 per user per month AI budget; say what
   the two daily briefs add per user per month.
6. `stoke-design-review` and `stoke-product-review` on screenshots before the TestFlight build.
   Build every finding, even a full makeover.

## 1. Two morning briefs in the Coach chat, with a card on Today

Today the brief is written lazily the first time Today opens (mine arrived at 7:10pm). It shows
only as a small "Today's plan" row on Today and a card at the top of Coach. Replace that with two
coach messages, posted together each morning, yesterday first:

- **Yesterday** (the summary of the finished day):
  - eaten vs target, with protein
  - calories burned and the final deficit or surplus; the burn is only complete once the day is over
  - training done
  - sleep last night
  - one thing that went well, and one to fix today
- **Today** (the plan):
  - recovery or readiness, in one line (none for people with no heart-rate data; that rule is
    already in `daily-brief`)
  - today's targets (kcal and macros, including any training extra)
  - today's session, or rest
  - one food focus
  - the days to my next event, if I have one

**When they're written and delivered** (decided):

- **WHOOP users:** when WHOOP scores the night's recovery, i.e. when they wake. `whoop-webhook`
  already receives `recovery.updated`. Write both briefs then and send a push notification: "Your
  plan for today is ready".
- **Apple Health users:** Apple data can't reach the server on its own. Use a scheduled job
  (pg_cron, every 15 minutes) that writes both briefs at 7:00 in each person's own timezone
  (`profiles.timezone`), then sends the same push.
- **Safety nets:**
  - If the person opens the app before either of those, write the briefs on open, as now.
  - Never write before 4am local.
  - Never write twice for the same day; keep the existing reuse logic.
- **Notifications:**
  - Ask permission after the first brief is shown, not during setup.
  - One push a day at most.
  - Add an off switch in Profile.
  - Use Expo push (`expo-notifications`) with tokens stored per user.
- **The evening "Review your day"** stays as an on-demand screen. It's no longer the main summary.

**On Today:** one card showing the Today brief's headline, with a quiet "Yesterday" line under it.
Tapping it opens the Coach chat scrolled to those two messages. There's no separate screen.

## 2. Today's session lives in the chat, and I change it by chatting

- **The session as a checklist message in the chat:**
  - each exercise with sets × reps × weight
  - I tick sets off there, and ticks save to the server as I go, so nothing is lost
  - a "Done" button (or me saying "done") logs the workout
- **Changes by chat:** for example "swap bench for dumbbell press", "make it 45 minutes", "my
  shoulder hurts, skip overhead work". The coach edits the session with a tool call and posts the
  new version, showing what changed. Ticks already made carry over.
- **Tapping an exercise name opens its exercise page** (section 3).
- **`src/app/plan.tsx` goes away:**
  - Anything that linked to it (Train's "Plan today's session", the old "Open today's session",
    notifications) opens the chat at today's session message instead.
  - If no session exists yet, "Plan today's session" asks the coach for one in the chat.
- **The Coach header card goes away.** The two briefs and the session are messages in the thread.
  A small "Today's session" chip at the top of Coach jumps to it.

## 3. Exercise page

Opened from the session, from Train's muscle lists, and from past workouts.

- **Top: an interactive history chart** with a three-way switch:
  - **Best set:** the heaviest weight lifted for the day.
  - **Estimated 1RM:** an estimate of the most you could lift for one rep, from your best set
    (Epley: weight × (1 + reps / 30)). Show it with a one-line explanation the first time.
  - **Volume:** sets × reps × weight, added up.
  - For bodyweight moves, the chart is reps (best set and total) instead.
  - Touching or dragging shows that day's sets.
- **Then: a stick-figure animation of the exercise,** looping, drawn in chalk on the board. It
  respects Reduce Motion, which shows a still of the key position instead.
- **Then: a short description:** the muscles it works, three or four form cues, one common
  mistake. Minimal words.

**Stick figures are ours, drawn in code** (decided):

- Build a small set of movement rigs as SVG skeletons with joint-angle keyframes and
  interpolation: squat, hinge, lunge, horizontal push, vertical push, horizontal pull, vertical
  pull, carry, core and curl. Each exercise picks a rig and its own keyframes and equipment (bar,
  dumbbells, cable, bench).
- **At launch:** every exercise in Stoke's built-in list. Exercises people added themselves use
  their closest rig.
- Show a side or three-quarter view that makes the movement clear. Muscles worked are tinted in
  the status colours.
- Never trace or copy another app's figures.

## 4. Every chart is interactive

Charts don't respond to touch today (`TrendChart` in `src/components/metrics.tsx`, metric pages,
Train's load chart, Progress). On all of them, touching or dragging shows a marker and that day's
value and date. This needs to work with VoiceOver too, with a value per day.

## 5. Goal and target changes show up in the chat, with analysis

When I change my goals (setup's goals step) or adjust targets (`targets.tsx`), the coach posts a
message in the chat. It says what changed (old → new) and gives a short analysis: what it means
for my pace, my targets, and anything that looks off. It uses the same checks as the targets coach
check (`src/lib/target-check.ts`). One message per change, saved like other coach messages.

## 6. Train, by muscle

- **Tapping a muscle** (for example chest) shows an interactive chart of that muscle's load index
  over time.
- **Below the chart, "See chest workouts"** opens a screen listing every chest exercise with its
  stick-figure thumbnail. Tapping one opens the exercise page.
- **Past workouts on Train:** a list by day. Tapping one opens that workout.
- **Cut the other text on Train.** Keep only what these need.

## 7. Fix: "Burned yesterday" on Today

"My numbers" at the bottom of Today shows "Burned yesterday" because the burn is only complete
for past days (`src/app/(tabs)/index.tsx`, the `burn` row). Today's running burn is already in
the energy rows at the top, so this row reads as a mistake. Remove the burn row from "My numbers";
yesterday's final burn now lives in the Yesterday brief.

## Rules

- Chalkboard brand as in the brand guidelines doc:
  - ruled rows, not cards
  - one dashed frame per screen
  - Big Shoulders numbers, SF Pro words
  - no AI-looking decoration
  - minimal words
- Everything is stored server-side against my account (Supabase), so it survives updates and
  other devices.
- Tests, `npx tsc --noEmit` and `npx expo lint` stay clean.
- Explain each step briefly when it's done: what, why, and what's what.
- Update the role docs after each change: the PRD, the handbook, the testing checklist (a new
  section), the CEO briefing, and the brand guidelines if the look changes.
- Ask before:
  - applying migrations
  - deploying functions
  - scheduling the cron job
  - committing
  - building
