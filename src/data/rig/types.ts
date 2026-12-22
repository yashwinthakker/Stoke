// The shape of an exercise's 3D demonstration: keyframes and the kit around the body.
import type { RigPose } from '@/components/rig/rig-pose';
import type { V3 } from '@/lib/rig-ik';

export type Kit =
  /** A barbell through both grips; `plateR` 0.225 for full plates, smaller for an EZ bar. */
  | { k: 'barbell'; plates?: boolean; plateR?: number; length?: number }
  /** A dumbbell in each hand (or only the listed hands). */
  | { k: 'dumbbells'; sides?: ('l' | 'r')[] }
  /** A kettlebell hanging from one hand, or held by both. */
  | { k: 'kettlebell'; side: 'l' | 'r' | 'both'; hang?: V3 }
  /** A medicine ball held between the hands. */
  | { k: 'ball'; r?: number }
  /** A sandbag held between the hands, or across the shoulders. */
  | { k: 'sandbag'; on: 'hands' | 'shoulders' }
  /** A straight handle through both grips, wider than the hands (lat bar, cable bar). */
  | { k: 'handle'; width: number }
  /** A block: bench, seat, pad, box. `tilt` leans its top back, away from the way the figure faces (degrees). */
  | { k: 'box'; at: V3; size: V3; tilt?: number }
  /** A cable from the handle, one hand or one ankle (kickbacks) to a fixed pulley. */
  | { k: 'cable'; from: 'handle' | 'l' | 'r' | 'ankle_l' | 'ankle_r'; to: V3 }
  /** A dumbbell held upright against the chest, both hands cupping its top end (goblet). */
  | { k: 'goblet'; along?: boolean }
  /** Machine or cable handles in each hand (or only the listed hands), with no weight on them. */
  | { k: 'grips'; sides?: ('l' | 'r')[] }
  /** A flat plate under both soles that moves with the feet (leg press); `normal` points from the plate to the body. */
  | { k: 'footPlate'; normal: V3 }
  /** A machine's roller pad across both shins, in front of (or behind) the ankles. */
  | { k: 'shinPad'; behind?: boolean }
  /** A fixed upright or rail. */
  | { k: 'post'; from: V3; to: V3 }
  /** A barbell anchored at one end on the floor, held at the other. */
  | { k: 'landmine'; pivot: V3 }
  /** A hexagonal trap bar around the lifter, handles in the hands. */
  | { k: 'trapbar' }
  /** An ab wheel under the hands. */
  | { k: 'wheel' }
  /** Battle ropes from each hand to an anchor. */
  | { k: 'ropes'; anchor: V3 }
  /** A jump rope from hand to hand, under the feet. */
  | { k: 'jumprope' };

export type RigMove = {
  frames: RigPose[];
  kit: Kit[];
  /** Where the camera sits and what it looks at. */
  camera: { at: V3; look: V3 };
  /** The frame shown still (Reduce Motion, thumbnails): the hardest point of the rep. */
  still: number;
  /** Seconds from one keyframe to the next. */
  pace?: number;
};
