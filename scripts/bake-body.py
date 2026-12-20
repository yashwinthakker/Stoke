"""Bake the 3D body for the Train tab from Quaternius' Universal Base Characters (CC0).

The pack's Superhero bodies stand in a T-pose and are skinned to a 65-bone skeleton. This
script poses the arms down beside the body (linear-blend skinning, so the shoulders bend
the way the rig was weighted), keeps only the body mesh (no eyes, brows or hair), scales it
to the 3D scene's frame (feet on y = 0, facing +z, 1.77 m tall) and writes positions,
normals and triangle indices as base64 into src/components/body3d/body-mesh-{male,female}.ts.

  python3 -I scripts/bake-body.py <folder with Superhero_*_FullBody.gltf> <app folder>
  python3 -I scripts/bake-body.py --check <app folder>

Licence of the source models: CC0 (Quaternius, License_Standard.txt in the pack).
"""

import base64
import json
import math
import os
import struct
import sys

import numpy as np

MASK = 1024  # muscle mask: which piece each texel of the skin belongs to
GLOW = 256  # glow map: how strongly, brightest in each muscle's middle
NONE = 254  # skin that isn't a muscle
EMPTY = 255  # texture space no part of the body uses
HEIGHT = 1.77  # the scene's figure height in metres (muscle positions are fitted to it)
ARM_DOWN_DEG = 76.0  # from the T-pose; leaves a small gap between arm and body
ARM_FORWARD_DEG = 6.0  # arms hang slightly forward of the torso, as they do at rest
BODIES = {'male': 'Superhero_Male_FullBody.gltf', 'female': 'Superhero_Female_FullBody.gltf'}

COMPONENT = {5120: ('b', 1), 5121: ('B', 1), 5122: ('h', 2), 5123: ('H', 2), 5125: ('I', 4), 5126: ('f', 4)}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read_accessor(gltf, buffers, index):
    acc = gltf['accessors'][index]
    view = gltf['bufferViews'][acc['bufferView']]
    fmt, size = COMPONENT[acc['componentType']]
    n = WIDTH[acc['type']]
    stride = view.get('byteStride', size * n)
    start = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
    data = buffers[view['buffer']]
    dtype = np.dtype('<' + fmt)
    out = np.empty((acc['count'], n), dtype=dtype)
    for i in range(acc['count']):
        o = start + i * stride
        out[i] = np.frombuffer(data, dtype=dtype, count=n, offset=o)
    if acc.get('normalized'):
        out = out.astype(np.float64) / float(np.iinfo(dtype).max)
    return out


def trs(node):
    t = np.array(node.get('translation', [0, 0, 0]), dtype=np.float64)
    x, y, z, w = node.get('rotation', [0, 0, 0, 1])
    s = np.array(node.get('scale', [1, 1, 1]), dtype=np.float64)
    r = np.array(
        [
            [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
            [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
            [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
        ]
    )
    m = np.eye(4)
    m[:3, :3] = r * s
    m[:3, 3] = t
    return m


def world_matrices(gltf):
    nodes = gltf['nodes']
    parent = {}
    for i, n in enumerate(nodes):
        for c in n.get('children', []):
            parent[c] = i
    cache = {}

    def world(i):
        if i not in cache:
            local = trs(nodes[i])
            cache[i] = world(parent[i]) @ local if i in parent else local
        return cache[i]

    return [world(i) for i in range(len(nodes))], parent


def rot(axis, deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    x, y, z = axis
    r = np.array(
        [
            [c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s],
            [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s],
            [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)],
        ]
    )
    m = np.eye(4)
    m[:3, :3] = r
    return m


def about(point, m):
    t = np.eye(4)
    t[:3, 3] = point
    back = np.eye(4)
    back[:3, 3] = -point
    return t @ m @ back


def bake(path):
    gltf = json.load(open(path))
    folder = os.path.dirname(path)
    buffers = [open(os.path.join(folder, b['uri']), 'rb').read() for b in gltf['buffers']]
    worlds, parent = world_matrices(gltf)
    names = [n.get('name', '') for n in gltf['nodes']]
    skin = gltf['skins'][0]
    joints = skin['joints']
    ibm = read_accessor(gltf, buffers, skin['inverseBindMatrices']).astype(np.float64).reshape(-1, 4, 4)
    ibm = np.transpose(ibm, (0, 2, 1))  # glTF stores matrices column-major

    def under(i, root):
        while i is not None:
            if i == root:
                return True
            i = parent.get(i)
        return False

    # Arms down: turn each upper arm (and everything below it) about the shoulder joint.
    posed = [w.copy() for w in worlds]
    for side in ('l', 'r'):
        arm = names.index('upperarm_' + side)
        shoulder = worlds[arm][:3, 3]
        sign = 1.0 if shoulder[0] > 0 else -1.0
        turn = rot((1, 0, 0), -ARM_FORWARD_DEG) @ rot((0, 0, 1), -sign * ARM_DOWN_DEG)
        pivot = about(shoulder, turn)
        for i in range(len(posed)):
            if under(i, arm):
                posed[i] = pivot @ worlds[i]
    skinning = np.array([posed[j] @ ibm[k] for k, j in enumerate(joints)])

    body = next(i for i, n in enumerate(gltf['nodes']) if 'mesh' in n and names[i].lower().startswith('superhero'))
    prim = gltf['meshes'][gltf['nodes'][body]['mesh']]['primitives'][0]
    a = prim['attributes']
    pos = read_accessor(gltf, buffers, a['POSITION']).astype(np.float64)
    nor = read_accessor(gltf, buffers, a['NORMAL']).astype(np.float64)
    jnt = read_accessor(gltf, buffers, a['JOINTS_0']).astype(np.int64)
    wgt = read_accessor(gltf, buffers, a['WEIGHTS_0']).astype(np.float64)
    wgt = wgt / np.maximum(wgt.sum(axis=1, keepdims=True), 1e-9)
    idx = read_accessor(gltf, buffers, prim['indices']).reshape(-1).astype(np.int64)
    uv = read_accessor(gltf, buffers, a['TEXCOORD_0']).astype(np.float64)

    blend = np.einsum('vk,vkij->vij', wgt, skinning[jnt])
    p4 = np.concatenate([pos, np.ones((len(pos), 1))], axis=1)
    out_pos = np.einsum('vij,vj->vi', blend, p4)[:, :3]
    out_nor = np.einsum('vij,vj->vi', blend[:, :3, :3], nor)
    out_nor /= np.maximum(np.linalg.norm(out_nor, axis=1, keepdims=True), 1e-9)

    # Into the scene's frame: feet on the floor, centred, 1.77 m tall.
    lo, hi = out_pos.min(axis=0), out_pos.max(axis=0)
    scale = HEIGHT / (hi[1] - lo[1])
    centre = np.array([(lo[0] + hi[0]) / 2, lo[1], 0.0])
    # Centre front-to-back on the torso (hips to shoulders), not the feet.
    torso = out_pos[(out_pos[:, 1] > lo[1] + 0.5 * (hi[1] - lo[1])) & (out_pos[:, 1] < lo[1] + 0.8 * (hi[1] - lo[1]))]
    centre[2] = (torso[:, 2].min() + torso[:, 2].max()) / 2
    out_pos = (out_pos - centre) * scale
    joint_pos = {names[j]: (posed[j][:3, 3] - centre) * scale for j in joints}
    main = np.array([names[joints[k]] for k in jnt[np.arange(len(jnt)), wgt.argmax(axis=1)]])
    return out_pos.astype(np.float32), out_nor.astype(np.float32), idx, joint_pos, main, uv


# ---------------------------------------------------------------------------------------
# Fitting the muscle lights to each body.
#
# src/components/body3d/model.ts lays the muscles out on a reference figure (the old
# capsule body: shoulder joint, elbow, wrist, hip, knee and ankle at the points below).
# Each piece is carried to the same place on the baked body: along its limb by the joints,
# around the limb by its angle, and then pushed out until it sits on the skin.

REF = {
    'shoulder': (0.285, 1.408), 'elbow': (0.341, 1.096), 'wrist': (0.373, 0.799),
    'hip': (0.10, 0.875), 'knee': (0.10, 0.365), 'ankle': (0.10, 0.06), 'neck': 1.54,
}
# Half width and half depth of the reference figure's cross-sections.
# The middle of the reference figure's deltoids (its shoulder joint, as the lights see it).
REF_DELT = (0.232, 1.43)
# On the female body the pectorals are lit as a band from collarbone to armpit (metres up).
CHEST_LIFT = {'upper_chest': 0.03, 'lower_chest': -0.01}
UPPER_CHEST_Y = 1.418  # the reference figure's upper chest (model.ts)
REF_SECTION = {'upper': (0.05, 0.05), 'fore': (0.042, 0.042), 'thigh': (0.075, 0.075), 'calf': (0.055, 0.055)}
EMBED = 0.2  # how much of a light's depth sits under the skin (the scene flattens lights to 60%)


def ref_torso(y):
    return (0.2125, 0.1224) if y > 1.0 else (0.184, 0.128)


def parse_shapes(model_ts):
    import re
    text = open(model_ts).read()
    shapes = []
    for m in re.finditer(r"shape\('(\w+)', '(\w+)', \[(.*?)\]\)(?:,|\n)", text, re.S):
        pieces = []
        for q in re.finditer(r'\{ pos: \[([^\]]+)\], scale: \[([^\]]+)\](?:, rot: \[([^\]]+)\])? \}', m.group(3)):
            f = lambda g: [float(v) for v in g.split(',')]
            pieces.append({'pos': f(q.group(1)), 'scale': f(q.group(2)), 'rot': f(q.group(3)) if q.group(3) else [0, 0, 0]})
        shapes.append({'id': m.group(1), 'facing': m.group(2), 'pieces': pieces, 'pair': True})
    return shapes


def along(p, a, b):
    """Where p falls along a→b (0 at a, 1 at b) and how far off the line it sits, sideways in x/y."""
    a, b, p = np.array(a), np.array(b), np.array(p)
    d = b - a
    t = float(np.dot(p - a, d) / np.dot(d, d))
    side = p - (a + t * d)
    normal = np.array([d[1], -d[0]]) / np.linalg.norm(d)  # points outward (+x) for a downward limb
    return t, float(np.dot(side, normal))


def fit_muscles(model_ts, pos, nor, joints, main, sex='male'):
    j = lambda n: joints[n]
    fingers = np.array([n.startswith(('thumb', 'index', 'middle', 'ring', 'pinky')) for n in main])
    arm = np.isin(main, ['upperarm_r', 'lowerarm_r', 'hand_r', 'upperarm_l', 'lowerarm_l', 'hand_l']) | fingers
    shoulder_cap = np.array([n.startswith('clavicle') for n in main]) | np.isin(main, ['upperarm_r', 'upperarm_l'])
    leg = np.isin(main, ['thigh_r', 'calf_r', 'foot_r', 'ball_r', 'thigh_l', 'calf_l', 'foot_l', 'ball_l'])
    right = pos[:, 0] > 0
    s = 'r' if j('upperarm_r')[0] > 0 else 'l'
    new = {
        'shoulder': j('upperarm_' + s), 'elbow': j('lowerarm_' + s), 'wrist': j('hand_' + s),
        'hip': j('thigh_' + s), 'knee': j('calf_' + s), 'ankle': j('foot_' + s),
    }
    neck_y = float(j('neck_01')[1])

    def torso_y(y):
        xs = [REF['hip'][1], REF['shoulder'][1], REF['neck']]
        ys = [float(new['hip'][1]), float(new['shoulder'][1]), neck_y]
        if y <= xs[1]:
            return ys[0] + (y - xs[0]) * (ys[1] - ys[0]) / (xs[1] - xs[0])
        return ys[1] + (y - xs[1]) * (ys[2] - ys[1]) / (xs[2] - xs[1])

    def half(mask, y, near):
        sel = mask & (np.abs(pos[:, 1] - y) < 0.02) & (np.hypot(pos[:, 0] - near[0], pos[:, 2] - near[2]) < 0.16)
        pts = pos[sel]
        if len(pts) < 4:
            return None
        return (pts[:, 0].max() - pts[:, 0].min()) / 2, (pts[:, 2].max() - pts[:, 2].min()) / 2, (pts[:, 0].max() + pts[:, 0].min()) / 2, (pts[:, 2].max() + pts[:, 2].min()) / 2

    def snap(mask, guess, outward, depth):
        """The skin point nearest to `guess` (nudged outward), pulled in along its normal."""
        probe = guess + outward * 0.04
        cand = np.where(mask)[0]
        k = cand[np.argmin(np.linalg.norm(pos[cand] - probe, axis=1))]
        return pos[k] - nor[k] * EMBED * depth

    fitted = {}
    for m in parse_shapes(model_ts):
        rows = []
        for q in m['pieces']:
            x, y, z = q['pos']
            sx, sy, sz = q['scale']
            rot_dz = 0.0
            if abs(x) > 0.2 and y < REF['shoulder'][1] + 0.06:  # arm and shoulder cap
                upper = y > REF['elbow'][1]
                a, b = ('shoulder', 'elbow') if upper else ('elbow', 'wrist')
                t, side = along((x, y), REF[a], REF[b])
                ref_half = REF_SECTION['upper' if upper else 'fore']
                na, nb = new[a], new[b]
                d2 = nb[[0, 1]] - na[[0, 1]]
                normal2 = np.array([d2[1], -d2[0]]) / np.linalg.norm(d2)
                axis = na + max(t, 0.0) * (nb - na)
                sec = half(arm & right, float(axis[1]), axis) if t > 0.1 else None
                ratio = math.sqrt(sec[0] * sec[1] / (ref_half[0] * ref_half[1])) if sec else 1.0
                ratio = min(1.3, max(0.75, ratio))
                if y > REF['shoulder'][1] - 0.03:  # the deltoid cap, around the shoulder joint itself
                    sh = new['shoulder']
                    guess = np.array([sh[0] + (x - REF_DELT[0]), sh[1] + (y - REF_DELT[1]), sh[2] + 0.03 + z])
                    outward = np.array([(x - REF_DELT[0]) + 0.02, 0, z])
                    mask = (shoulder_cap | arm) & (pos[:, 0] > sh[0] - 0.03)
                    ratio = 1.0
                else:
                    off2 = normal2 * side
                    guess = np.array([axis[0] + off2[0] * ratio, axis[1] + off2[1] * ratio, axis[2] + z * ratio])
                    outward = np.array([off2[0], 0, z])
                    mask = arm & right
                ref_angle = math.atan2(REF[a][0] - REF[b][0], REF[a][1] - REF[b][1])
                new_angle = math.atan2(float(na[0] - nb[0]), float(na[1] - nb[1]))
                rot_dz = new_angle - ref_angle
            elif y < REF['hip'][1] - 0.01:  # leg
                thigh = y > REF['knee'][1]
                a, b = ('hip', 'knee') if thigh else ('knee', 'ankle')
                t, _ = along((x, y), REF[a], REF[b])
                axis = new[a] + t * (new[b] - new[a])
                ref_half = REF_SECTION['thigh' if thigh else 'calf']
                sec = half(leg & right, float(axis[1]), axis)
                rx, rz = (sec[0] / ref_half[0], sec[1] / ref_half[1]) if sec else (1.0, 1.0)
                ratio = min(1.3, max(0.75, math.sqrt(rx * rz)))
                cx, cz = (sec[2], sec[3]) if sec else (axis[0], axis[2])
                dx, dz = (x - REF[a][0]) * rx, z * rz
                guess = np.array([cx + dx, axis[1], cz + dz])
                outward = np.array([x - REF[a][0], 0, z])
                mask = leg & right
            else:  # torso, hips and neck
                ny = torso_y(y)
                if sex == 'female' and m['id'] in CHEST_LIFT:
                    # Pectorals sit above the breast: the whole chest is one band from collarbone
                    # to armpit, the lower piece beside the upper one, towards the armpit.
                    if m['id'] == 'lower_chest':
                        ny = torso_y(UPPER_CHEST_Y) + CHEST_LIFT['lower_chest']
                        x *= 1.35
                    else:
                        ny += CHEST_LIFT['upper_chest']
                ref_half = ref_torso(y)
                sec = half(~arm & (pos[:, 0] > -0.3), ny, (0.0, ny, 0.0))
                rx, rz = (sec[0] / ref_half[0], sec[1] / ref_half[1]) if sec else (1.0, 1.0)
                ratio = min(1.3, max(0.75, math.sqrt(rx * rz)))
                cz = sec[3] if sec else 0.0
                guess = np.array([x * rx, ny, cz + z * rz])
                outward = np.array([x, 0, z])
                mask = ~arm & (pos[:, 0] >= -0.005)
            n = np.linalg.norm(outward)
            outward = outward / n if n > 1e-6 else np.array([0, 0, 1.0])
            depth = (sx * abs(outward[0]) + sz * abs(outward[2])) * ratio
            p = snap(mask, guess, outward, depth)
            rows.append([round(float(p[0]), 4), round(float(p[1]), 4), round(float(p[2]), 4), round(ratio, 3), round(rot_dz, 3)])
        fitted[m['id']] = rows
    return fitted

# ---------------------------------------------------------------------------------------
# The muscle mask, in the body's own texture space. Every texel of skin is placed in 3D
# (through the triangle it falls in), then given to its nearest muscle piece, so the scene
# can light muscles pixel by pixel: crisp edges and a seam between neighbouring pieces.
PAINT_EDGE = 1.55  # in a piece's own ellipsoid units: beyond this the skin isn't that muscle


def euler_xyz(r):
    """three.js Euler order XYZ: R = Rx · Ry · Rz."""
    x, y, z = r
    rx = np.array([[1, 0, 0], [0, math.cos(x), -math.sin(x)], [0, math.sin(x), math.cos(x)]])
    ry = np.array([[math.cos(y), 0, math.sin(y)], [0, 1, 0], [-math.sin(y), 0, math.cos(y)]])
    rz = np.array([[math.cos(z), -math.sin(z), 0], [math.sin(z), math.cos(z), 0], [0, 0, 1]])
    return rx @ ry @ rz


def rasterise(uv, idx, pos):
    """3D position of every texel the body covers (NaN where it covers none)."""
    out = np.full((MASK, MASK, 3), np.nan)
    tri = idx.reshape(-1, 3)
    for a, b, c in tri:
        p = uv[[a, b, c]] * MASK
        x0, y0 = np.floor(p.min(axis=0)).astype(int)
        x1, y1 = np.ceil(p.max(axis=0)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, MASK), min(y1, MASK)
        if x1 <= x0 or y1 <= y0:
            continue
        xs, ys = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
        v0, v1 = p[1] - p[0], p[2] - p[0]
        d = v0[0] * v1[1] - v1[0] * v0[1]
        if abs(d) < 1e-12:
            continue
        wx, wy = xs - p[0][0], ys - p[0][1]
        l1 = (wx * v1[1] - v1[0] * wy) / d
        l2 = (v0[0] * wy - wx * v0[1]) / d
        inside = (l1 >= -1e-6) & (l2 >= -1e-6) & (l1 + l2 <= 1 + 1e-6)
        if not inside.any():
            continue
        l0 = 1 - l1 - l2
        pts = l0[..., None] * pos[a] + l1[..., None] * pos[b] + l2[..., None] * pos[c]
        region = out[y0:y1, x0:x1]
        region[inside] = pts[inside]
    return out


def dilate(grid, empty, steps):
    """Spread values into empty texels a few times, so sampling at island edges never hits empty."""
    g = grid.copy()
    for _ in range(steps):
        hole = g == empty
        if not hole.any():
            break
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            shifted = np.roll(g, (dy, dx), axis=(0, 1))
            fill = hole & (shifted != empty)
            g[fill] = shifted[fill]
            hole = g == empty
    return g


def muscle_mask(model_ts, uv, idx, pos, fitted):
    shapes = parse_shapes(model_ts)
    where = rasterise(uv, idx, pos).reshape(-1, 3)
    skin = ~np.isnan(where[:, 0])
    pts = where[skin]
    best = np.full(len(pts), np.inf)
    owner = np.full(len(pts), NONE, dtype=np.int64)
    piece_muscle = []
    for m in shapes:
        for q, r in zip(m['pieces'], fitted[m['id']]):
            scale = np.array(q['scale']) * r[3]
            rot = [q['rot'][0], q['rot'][1], q['rot'][2] + r[4]]
            for side in ((1, -1) if m['pair'] else (1,)):
                c = np.array([r[0] * side, r[1], r[2]])
                R = euler_xyz([rot[0], rot[1] * side, rot[2] * side])
                d = np.linalg.norm(((pts - c) @ R) / scale, axis=1)
                better = (d < best) & (d < PAINT_EDGE)
                best[better] = d[better]
                owner[better] = len(piece_muscle)
                piece_muscle.append(m['id'])
    index = np.full(MASK * MASK, EMPTY, dtype=np.uint8)
    index[np.where(skin)[0]] = owner.astype(np.uint8)
    strength = np.zeros(MASK * MASK)
    strength[np.where(skin)[0]] = np.where(owner != NONE, np.clip(1 - best / PAINT_EDGE, 0, 1) ** 0.45, 0)
    index = dilate(index.reshape(MASK, MASK), EMPTY, 6)
    # Glow: a quarter of the size, smooth, also spread past island edges.
    k = MASK // GLOW
    glow = strength.reshape(GLOW, k, GLOW, k).mean(axis=(1, 3))
    filled = (index.reshape(GLOW, k, GLOW, k) != EMPTY).any(axis=(1, 3))
    glow8 = np.where(filled, np.round(glow * 253), 255).astype(np.uint8)
    glow8 = dilate(glow8, 255, 4)
    glow8[glow8 == 255] = 0
    return index.reshape(-1), glow8.reshape(-1), piece_muscle


def rle(values):
    out = bytearray()
    i, n = 0, len(values)
    while i < n:
        v = values[i]
        j = i
        while j < n and j - i < 255 and values[j] == v:
            j += 1
        out += bytes((int(v), j - i))
        i = j
    return bytes(out)


def b64(arr):
    return base64.b64encode(arr.tobytes()).decode('ascii')


def write(app, sex, pos, nor, idx, muscles, uv, mask):
    index_type = 'Uint16Array' if idx.max() < 65536 else 'Uint32Array'
    idx = idx.astype(np.uint16 if index_type == 'Uint16Array' else np.uint32)
    name = 'BODY_' + sex.upper()
    lines = [
        '// Generated by scripts/bake-body.py from Quaternius\' Universal Base Characters (CC0). Do not edit.',
        f'// {len(pos)} vertices, {len(idx) // 3} triangles; metres, feet on y = 0, facing +z.',
        f"export const {name} = {{",
        f"  positions: '{b64(pos)}',",
        f"  normals: '{b64(nor)}',",
        f"  indices: '{b64(idx)}',",
        f"  index: '{index_type}' as const,",
        f'  height: {float(pos[:, 1].max()):.4f},',
        '  /** Each muscle piece fitted to this body: x, y, z, size factor, extra turn about z. */',
        f'  muscles: {json.dumps(muscles, separators=(",", ":"))} as Record<string, number[][]>,',
        '  /** Texture coordinates (0-65535) and the muscle mask: which piece each texel is (RLE), and its glow. */',
        f"  uvs: '{b64(np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16))}',",
        f"  mask: '{base64.b64encode(rle(mask[0])).decode('ascii')}',",
        f"  glow: '{b64(mask[1])}',",
        f'  pieceMuscle: {json.dumps(mask[2], separators=(",", ":"))},',
        f'  maskSize: {MASK},',
        f'  glowSize: {GLOW},',
        '};',
        '',
    ]
    out = os.path.join(app, 'src', 'components', 'body3d', f'body-mesh-{sex}.ts')
    open(out, 'w').write('\n'.join(lines))
    return out


def field_of(path, key):
    text = open(path).read()
    tag = f"  {key}: '"
    return text.split(tag)[1].split("'")[0] if tag in text else None


def field_json(path, key):
    text = open(path).read()
    tag = f'  {key}: '
    return text.split(tag)[1].split(',\n')[0] if tag in text else None


def unrle(data):
    vals = np.frombuffer(data, dtype=np.uint8)
    if len(vals) < 2:
        return np.zeros(0, dtype=np.uint8)
    return np.repeat(vals[0::2], vals[1::2])


def load_generated(app, sex):
    path = os.path.join(app, 'src', 'components', 'body3d', f'body-mesh-{sex}.ts')
    text = open(path).read()
    field = lambda k: text.split(f"  {k}: '")[1].split("'")[0]
    pos = np.frombuffer(base64.b64decode(field('positions')), dtype=np.float32).reshape(-1, 3)
    nor = np.frombuffer(base64.b64decode(field('normals')), dtype=np.float32).reshape(-1, 3)
    kind = np.uint16 if "index: 'Uint16Array'" in text else np.uint32
    idx = np.frombuffer(base64.b64decode(field('indices')), dtype=kind)
    return path, pos, nor, idx


def check(app):
    failures = []
    for sex in BODIES:
        try:
            path, pos, nor, idx = load_generated(app, sex)
        except (OSError, IndexError) as e:
            failures.append(f'{sex}: no baked body ({e.__class__.__name__})')
            continue
        tris = len(idx) // 3
        uv = np.frombuffer(base64.b64decode(field_of(path, 'uvs') or ''), dtype=np.uint16).reshape(-1, 2)
        mask = unrle(base64.b64decode(field_of(path, 'mask') or ''))
        glow = np.frombuffer(base64.b64decode(field_of(path, 'glow') or ''), dtype=np.uint8)
        pieces = len(json.loads(field_json(path, 'pieceMuscle') or '[]'))
        painted = float(((mask != NONE) & (mask != EMPTY)).sum() / max(1, (mask != EMPTY).sum()))
        size_kb = os.path.getsize(path) / 1024
        facts = {
            'max |x| <= 0.45 (arms down)': float(np.abs(pos[:, 0]).max()) <= 0.45,
            'height 1.70-1.85': 1.70 <= float(pos[:, 1].max() - pos[:, 1].min()) <= 1.85,
            'feet on the floor': abs(float(pos[:, 1].min())) < 0.005,
            'triangles 12,000-13,500': 12000 <= tris <= 13500,
            'no NaN': not (np.isnan(pos).any() or np.isnan(nor).any()),
            'indices in range': int(idx.max()) < len(pos),
            'normals unit length': bool(np.allclose(np.linalg.norm(nor, axis=1), 1, atol=1e-3)),
            'file under 600 KB': size_kb < 600,
            'one texture coordinate per vertex': len(uv) == len(pos),
            'mask is 1024 x 1024': len(mask) == MASK * MASK,
            'glow map is 256 x 256': len(glow) == GLOW * GLOW,
            'mask names only real pieces': int(mask[(mask != NONE) & (mask != EMPTY)].max(initial=0)) < pieces,
            'muscles cover 30-70% of the skin': 0.30 <= painted <= 0.70,
        }
        print(f'{sex}: {len(pos)} vertices, {tris} triangles, {size_kb:.0f} KB, max |x| {np.abs(pos[:, 0]).max():.3f}')
        failures += [f'{sex}: {k}' for k, ok in facts.items() if not ok]
    for f in failures:
        print('FAIL', f)
    print('PASS' if not failures else f'{len(failures)} failed')
    return 0 if not failures else 1


if __name__ == '__main__':
    args = sys.argv[1:]
    if args and args[0] == '--check':
        sys.exit(check(args[1]))
    pack, app = args
    for sex, file in BODIES.items():
        pos, nor, idx, joints, main, uv = bake(os.path.join(pack, file))
        muscles = fit_muscles(os.path.join(app, 'src', 'components', 'body3d', 'model.ts'), pos, nor, joints, main, sex)
        mask = muscle_mask(os.path.join(app, 'src', 'components', 'body3d', 'model.ts'), uv, idx, pos, muscles)
        print('wrote', write(app, sex, pos, nor, idx, muscles, uv, mask))
    sys.exit(check(app))
