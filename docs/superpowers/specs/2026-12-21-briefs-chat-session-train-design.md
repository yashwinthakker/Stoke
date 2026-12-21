# Two morning briefs, the session in the chat, exercise pages, Train by muscle

Date: 21 Dec 2026. Source: `docs/prompts/2026-12-21-brief-coach-session-train.md`. Product decisions are
in that prompt and are not reopened here. This page records how each part is built.

## Approaches considered

- **Briefs: written on the phone vs on the server.** The phone can't wake itself at 7am or when
  WHOOP scores recovery. The server can, through WHOOP's webhook and a schedule, so the server
  writes them. Chosen: server. The phone only reads them (and asks for them on open as a safety net).
- **Ticks: a draft workout vs state on the session message.** A draft `gym_sessions` row would
  show in history and the muscle load before "Done". Chosen: ticks live in the session message's
  `meta.ticks`; "Done" writes the real workout once.
- **Session edits: a separate endpoint vs a tool in the coach chat.** Chosen: a tool
  (`update_session`) in `coach-chat`, so "my shoulder hurts, skip overhead work" is handled
  wherever it's said, with one Haiku call.
- **Stick figures: hand-drawn SVG per exercise vs a small rig engine.** 57 exercises are too many to
  draw one by one and keep consistent. Chosen: a bone graph solved from a root joint (feet, hands
  or hips), with absolute bone angles per keyframe and eased interpolation. Each exercise is a
  short list of keyframes plus equipment.

## Parts

1. **Briefs.**
   - The new `coach_messages.kind` is `day_summary` (yesterday).
   - `_shared/morning.ts` `writeMorning(db, userId)` makes sure yesterday's summary and today's
     plan exist, in that order, and never writes twice.
   - Pure rules are in `_shared/brief-plan.ts` (tested):
     - when a brief is due
     - yesterday's figures
     - the push wording
   - Callers:
     - `daily-brief` (`kind: 'morning'`, from the phone)
     - `whoop-webhook` on `recovery.updated`
     - a new service-only `morning-briefs` function that a pg_cron job calls every 15 minutes:
       Apple users at 7:00 local, and WHOOP users at 10:00 local as a fallback
   - Push: `push_tokens` table, `profiles.brief_push`, and `_shared/push.ts` through Expo's push API.
2. **Session in the chat.**
   - `workout_suggestion` messages render as a checklist in Coach.
   - Ticks are saved in `meta.ticks` (a column grant plus an update policy on the person's own
     rows).
   - Done (button, or saying "done") saves the workout and marks the message
     `meta.session_id`.
   - `coach-chat` gets the `update_session` tool when today's session exists. It writes a new
     `workout_suggestion` with `meta.changes` and the ticks carried over.
   - `plan.tsx` is removed; links go to `/coach?session=1`.
3. **Exercise page `/exercise/[id]`.**
   - Charts: best set, estimated 1RM and volume (or reps for bodyweight), from
     `src/lib/exercise-history.ts` (tested).
   - The stick figure comes from `src/lib/stick-rig.ts` (tested solver) and
     `src/data/exercise-moves.ts` (keyframes, equipment, cues).
4. **Interactive charts.** `src/lib/scrub.ts` (tested) for the index under a finger;
   `src/components/scrub.tsx` adds the marker and readout plus VoiceOver adjustable actions. It's
   used by `TrendChart`, the load chart, the exercise chart and Progress's week bars.
5. **Goal and target changes.** A new `change-note` function writes a deterministic old → new line
   plus a short Haiku analysis as a coach chat message. The checks are shared with the targets
   screen: `target-check` moves to `_shared` and the app re-exports it.
6. **Train.**
   - The muscle (or group) load chart and "See {group} workouts" (`/muscle/[group]`, a list with
     stick thumbnails).
   - Past workouts by day.
   - The other text is cut.
7. **Today.**
   - The brief card opens `/coach?brief=1`.
   - The burn row is gone from My numbers.

## Needs your OK before it goes live

- The migration (new kind, ticks grant, push tokens, brief_push).
- Switching on pg_cron and pg_net, and the 15-minute schedule.
- Deploying the functions.
- The commit and the build.
- Push needs an Apple push key on EAS. If the build doesn't make one, run `npx eas-cli credentials` once.
