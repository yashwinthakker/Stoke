// Tints the worked muscles on the 3D body. Each vertex is given a muscle once per body, from the bone
// that moves it most and the way its surface faces in the rest pose (a T-pose: arms along ±x, palms
// down, facing +z). Rough by design: it shows where the work is, not anatomy-class boundaries.
import '@/components/body3d/polyfill'; // before anything that loads three (see polyfill.ts)
import { BufferAttribute, Color, type MeshStandardMaterial, type SkinnedMesh } from 'three';

import { LOAD_COLORS } from '@/components/body3d/model';
import { colors } from '@/theme/tokens';

const SHOULDER_X = 0.212;
const ELBOW_X = 0.463;

/** The muscle a rest-pose vertex sits on, or null (head, hands, feet, joints). */
export function muscleAt(bone: string, p: [number, number, number], n: [number, number, number]): string | null {
  const [x, y] = p;
  const [nx, ny, nz] = n;
  const side = x >= 0 ? 1 : -1;
  const out = nx * side; // + facing away from the body's middle

  if (bone.startsWith('upperarm')) {
    const d = Math.abs(x) - SHOULDER_X;
    if (d < 0.09) return nz > 0.35 ? 'front_delts' : nz < -0.35 ? 'rear_delts' : 'side_delts';
    if (nz > 0.25) return d > 0.17 && ny > 0.2 ? 'brachialis' : ny >= 0 ? 'biceps_long' : 'biceps_short';
    if (nz < -0.25) return ny >= 0 ? 'triceps_lateral' : 'triceps_long';
    return ny >= 0 ? (d < 0.17 ? 'triceps_lateral' : 'brachialis') : 'triceps_long';
  }
  if (bone.startsWith('lowerarm')) {
    const d = Math.abs(x) - ELBOW_X;
    if (nz > 0.3) return d < 0.11 ? 'brachioradialis' : 'forearm_flexors';
    if (ny > 0.3 || nz < -0.3) return d < 0.08 && ny > 0.3 && nz > -0.1 ? 'brachioradialis' : 'forearm_extensors';
    return 'forearm_flexors';
  }
  if (bone.startsWith('thigh')) {
    if (y > 0.86 && nz < -0.2) return 'glutes_max';
    if (out < -0.35 && y > 0.68 && nz > -0.25) return 'adductors';
    if (nz > 0.25) return out > 0.35 ? 'quads_outer' : out < -0.35 ? 'quads_inner' : 'quads_middle';
    if (nz < -0.25) return out >= 0 ? 'hamstrings_outer' : 'hamstrings_inner';
    return out > 0 ? 'quads_outer' : 'adductors';
  }
  if (bone.startsWith('calf')) {
    if (nz > 0.2 && out > -0.2) return 'tibialis';
    if (nz < -0.2) return y > 0.3 ? 'calves' : 'soleus';
    return y < 0.36 ? 'soleus' : 'calves';
  }
  if (bone.startsWith('clavicle')) return nz > 0.4 ? 'upper_chest' : 'traps';
  if (bone === 'neck_01') return nz < 0.2 ? 'traps' : null;
  if (bone === 'pelvis' || bone.startsWith('spine')) {
    if (nz > 0.3) {
      if (Math.abs(x) > 0.2) return null;
      if (y >= 1.33) return 'upper_chest';
      if (y >= 1.18) return 'lower_chest';
      if (y >= 0.93) return Math.abs(x) < 0.12 ? 'abs' : 'obliques';
      return null;
    }
    if (nz < -0.3) {
      if (y > 1.38) return 'traps';
      if (y > 1.2) return Math.abs(x) < 0.13 ? 'mid_back' : 'lats';
      if (y > 1.05) return Math.abs(x) < 0.09 ? 'lower_back' : 'lats';
      if (y > 0.95) return 'lower_back';
      return 'glutes_max';
    }
    if (y > 1.36) return 'traps';
    if (y > 1.12) return nz < -0.2 ? 'lats' : 'serratus';
    if (y > 0.93) return 'obliques';
    return 'glutes_med';
  }
  return null;
}

const regions = new WeakMap<object, (string | null)[]>();
function regionsOf(mesh: SkinnedMesh): (string | null)[] {
  const g = mesh.geometry;
  const cached = regions.get(g);
  if (cached) return cached;
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const idx = g.getAttribute('skinIndex');
  const wt = g.getAttribute('skinWeight');
  const names = mesh.skeleton.bones.map((b) => b.name);
  const out: (string | null)[] = [];
  for (let i = 0; i < pos.count; i++) {
    let best = 0;
    for (let k = 1; k < 4; k++) if (wt.getComponent(i, k) > wt.getComponent(i, best)) best = k;
    out.push(
      muscleAt(
        names[idx.getComponent(i, best)] ?? '',
        [pos.getX(i), pos.getY(i), pos.getZ(i)],
        [nor.getX(i), nor.getY(i), nor.getZ(i)],
      ),
    );
  }
  regions.set(g, out);
  return out;
}

/**
 * Colours the body: main muscles in Train's loaded red, helpers in its working orange, the rest chalk.
 * The colours live on the mesh's own copy of the geometry's colour attribute.
 */
export function tintMuscles(mesh: SkinnedMesh, primary: string[], secondary: string[]): void {
  const where = regionsOf(mesh);
  const base = new Color(colors.chalkSoft);
  // Train's load colours: main muscles "loaded" red, helpers "working" orange.
  const main = new Color(LOAD_COLORS.loaded);
  const help = new Color(LOAD_COLORS.working);
  const rgb = new Float32Array(where.length * 3);
  where.forEach((m, i) => {
    const c = m && primary.includes(m) ? main : m && secondary.includes(m) ? help : base;
    rgb.set([c.r, c.g, c.b], i * 3);
  });
  // Each body gets its own geometry wrapper so two demos can show different muscles.
  if (!mesh.userData.ownGeometry) {
    mesh.geometry = mesh.geometry.clone();
    regions.set(mesh.geometry, where);
    mesh.userData.ownGeometry = true;
  }
  mesh.geometry.setAttribute('color', new BufferAttribute(rgb, 3));
  const material = mesh.material as MeshStandardMaterial;
  material.vertexColors = true;
  material.color.set('#ffffff');
  material.needsUpdate = true;
}
