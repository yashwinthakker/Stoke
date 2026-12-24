# Stoke

An iPhone food and training coach. You say, type or photograph what you ate and trained, and Stoke turns it into numbers, sets your targets from your sleep and recovery, and tells you what to do today.

Built with Expo and React Native, Supabase, and Claude.

## Screens

These use demo data, not a real person's.

| Today | Coach: morning brief | Coach: today's session |
|---|---|---|
| <img src="docs/screenshots/today.webp" width="260" alt="Today: calories left, macros, training, readiness and sleep"> | <img src="docs/screenshots/coach.webp" width="260" alt="Coach: yesterday's summary, today's plan and a logged breakfast"> | <img src="docs/screenshots/session.webp" width="260" alt="Coach: a legs session with sets to tick off"> |

| Train | Exercise | Progress |
|---|---|---|
| <img src="docs/screenshots/train.webp" width="260" alt="Train: a 3D body coloured by muscle load"> | <img src="docs/screenshots/exercise.webp" width="260" alt="Back squat: 3D demonstration and history"> | <img src="docs/screenshots/progress.webp" width="260" alt="Progress: streak, fuel score and energy balance"> |

## What it does

- **Log anything in one message.** "Had 3 eggs and toast, then bench 3 by 8 at 60" becomes a meal and a workout, from the chat or from Siri.
- **Reads meals** from a photo, voice or text, and shows each food for you to check.
- **Sets targets** from your goal, written in your own words, and from Apple Health or WHOOP.
- **Writes two morning briefs:** how yesterday went, and the plan for today.
- **Coaches in chat.** "Swap bench for dumbbell press" changes today's session.
- **Shows your training** on a 3D body, with a demonstration for each exercise.

## How it is built

| Part | Where |
|---|---|
| App screens | `src/app` |
| Goal, energy, target and training maths | `src/lib` |
| 3D body and exercise demonstrations | `src/components/body3d`, `src/components/rig`, `src/data/rig` |
| Server functions, including every AI call | `supabase/functions` |
| Database, access rules and the morning schedule | `supabase/migrations` |
| Siri | `plugins/siri`, `modules/stoke-siri` |

## Choices and trade-offs

- **The AI reads, the code calculates.** Claude turns messy input into structured data. Plain, tested functions work out goals and targets, so the same input gives the same number.
- **Calorie floors sit outside the AI.** Targets never go below resting burn or a fixed minimum, whatever goal someone types.
- **A small model for frequent jobs.** Claude Haiku reads meals, workouts and chat, which keeps the cost low enough for a monthly subscription. Claude Sonnet writes only today's plan, where quality matters most.
- **Quick to log, easy to undo.** Things said in chat are saved straight away with an Undo button. The cost is that some estimates will be wrong, so meals can be opened and corrected.
- **WHOOP tokens stay on the server**, encrypted in Supabase Vault, and never reach the phone.

## Run it

```bash
npm install
npm test
npx expo start
```

The app needs its own Supabase project. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` in `.env.local`.

Stoke gives general fitness information. It is not medical advice.
