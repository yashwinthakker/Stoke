# 3D exercise animations, built in-house

Date: 21 Dec 2026. Replaces the 2D stick figures (too imprecise: no hands, grip or true body
placement). The CEO chose in-house 3D over a licensed library (MuscleWiki: videos must stream on every
view, 30-day text limit, ongoing fees).

## Goal

Every exercise is shown by a 3D body doing it, with hands, grip, elbows, knees, feet and spine placed as
a coach would teach. Equipment is drawn in 3D. Plus a bigger exercise list, fuller descriptions (steps,
cues, two or three common mistakes) and a history chart that is always visible.

## Approaches considered

- **Drive the bones' own local rotations per keyframe.** Precise, but the rig's bone axes differ
  bone to bone (Unreal-style), so authoring 150 exercises that way is slow and error-prone.
- **Goal-driven poses (chosen).** Each keyframe says where the pelvis is and how it's tilted, how the
  spine bends, where each hand and foot goes (and which way the palm or toes point), how closed the
  fingers are. A two-bone IK solver places elbows and knees, with a pole hint for their direction. Each
  bone is then aimed in world space and converted to its local rotation. Hand placement on a bar is
  exact because the bar is where the hands are told to be.
- **Baked animation clips from a mocap library.** Most realistic, but there's no CC0 or licensed set
  covering gym lifts, and adding one brings back the licensing problem.

## Parts

1. **Bake** (`scripts/bake-rig.py`, CC0 Quaternius rig): the body mesh with its 65-bone skeleton,
   bind pose and skin weights, to `src/components/rig/body-rig-{male,female}.ts`.
2. **Pose engine** (`src/lib/rig-ik.ts`, pure and tested): two-bone IK, bone aiming, and easing between
   keyframes.
3. **Scene** (`src/components/rig/exercise-scene.tsx`): a SkinnedMesh in matte chalk shading on the
   board, equipment as simple 3D shapes (bar and plates, dumbbells, bench, cable stack and pulley,
   machine pads), a front or side camera, and Reduce Motion showing the key position still.
4. **Moves** (`src/data/rig-moves.ts`): keyframes per exercise, built from shared movement patterns
   (squat, hinge, lunge, horizontal and vertical push and pull, curl, extension, carry, core, HYROX).
5. **Catalogue and words:** about 150 exercises with muscles, equipment, steps, cues and two or three
   common mistakes, all written by Stoke.
6. **Exercise page:** the 3D demo first, then the history chart (always shown; empty state with "Log
   it once to start your history"), then steps, cues and mistakes.

## Phases

1. Engine plus bench press, back squat and lat pulldown, for the CEO's sign-off on the look.
2. All exercises, in batches by movement pattern, each batch checked on a contact sheet.
3. The bigger catalogue and descriptions (a migration adds the new exercises).
4. Exercise page and lists (thumbnails rendered from the key pose).

## Rules

- Stoke's own work only: the CC0 rig, our keyframes, our words.
- Chalkboard look: matte body, chalk-coloured, worked muscles tinted; equipment in chalkDim.
- Smooth at 30 fps or better on an iPhone; one 3D scene on screen at a time.
