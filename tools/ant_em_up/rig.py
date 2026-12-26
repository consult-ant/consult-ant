"""Turns sculpted parts into a skinned Blender character and exports it as a .glb."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import os
import tempfile
import time
import numpy as np
import bpy
from mathutils import Vector
import sdf as S


class Part:
    """One piece of a character.

    bones: a bone name (moves rigidly), a list of names (blends smoothly between them) or {name: share}
    f:     the shape, or a ready-made (points, quads) sheet such as a wing
    tint:  f(P, N) -> 0..1, mixes the material's two colours
    mirror: also build the other side, swapping _L for _R in bone names
    node:  parts sharing a node name become one object, so the game can show or hide it (hand shapes, wings)
    """

    def __init__(self, name, f, lo, hi, vox, mat, bones, tint=None, mirror=False, node='body', keep=1.0, uv=None, sharp=6.0, relax=2, ao=1.0):
        self.__dict__.update(name=name, f=f, lo=lo, hi=hi, vox=vox, mat=mat, bones=bones, tint=tint, mirror=mirror, node=node, keep=keep, uv=uv, sharp=sharp, relax=relax, ao=ao)


def flip(name):
    return name[:-2] + ('_R' if name.endswith('_L') else '_L') if name[-2:] in ('_L', '_R') else name


def weights(P, bones, segs, sharp):
    if isinstance(bones, dict):
        return list(bones), np.tile(np.array(list(bones.values()), np.float32), (len(P), 1))
    if isinstance(bones, str):
        return [bones], np.ones((len(P), 1), np.float32)
    d = []
    for b in bones:
        a, c = (np.array(v, float) for v in segs[b])
        ab = c - a
        t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
        d.append(np.linalg.norm(P - a - t[:, None] * ab, axis=1))
    d = np.stack(d, 1)
    w = (d.min(1, keepdims=True) / np.maximum(d, 1e-5)) ** sharp
    w[w < 0.02] = 0
    if w.shape[1] > 4:
        w[w < np.sort(w, 1)[:, [-4]]] = 0
    return list(bones), w / w.sum(1, keepdims=True)


def ao_at(solid, P, N):        # how enclosed each point is: 1 in the open, towards 0 in creases
    o = np.zeros(len(P), np.float32)
    for h, k in ((0.012, 0.9), (0.03, 0.75), (0.065, 0.6), (0.13, 0.45)):
        o += k * np.clip((h - solid(P + N * np.float32(h))) / h, 0, 1)
    return np.clip(1 - o * 0.62, 0, 1)


CACHE = os.path.join(tempfile.gettempdir(), 'ant_em_up_parts')


def sculpt(p, detail):
    """Mesh one part, or reuse the last result if its shape is unchanged. Set FRESH=1 to redo everything."""
    if isinstance(p.f, tuple):
        return p.f
    lo, hi = np.array(p.lo, np.float32), np.array(p.hi, np.float32)
    probe = lo + np.random.default_rng(1).random((24000, 3), np.float32) * (hi - lo)
    key = hashlib.sha1(np.round(p.f(probe), 6).tobytes() + repr((p.vox, p.relax, lo.tolist(), hi.tolist())).encode() + open(S.__file__, 'rb').read()).hexdigest()
    path = os.path.join(CACHE, key + '.npz')
    if os.path.exists(path) and not os.environ.get('FRESH'):
        z = np.load(path)
        return z['P'], z['Q']
    P, Q = S.mesh(p.f, p.lo, p.hi, p.vox, p.relax)
    os.makedirs(CACHE, exist_ok=True)
    np.savez(path, P=P, Q=Q)
    return P, Q


def decimate(name, P, Q, ratio):
    me = bpy.data.meshes.new(name)
    me.from_pydata(P.tolist(), [], Q.tolist())
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    m = ob.modifiers.new('d', 'DECIMATE')
    m.ratio = ratio
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg).to_mesh()
    ev.calc_loop_triangles()
    p = np.empty(len(ev.vertices) * 3, np.float32)
    ev.vertices.foreach_get('co', p)
    t = np.empty(len(ev.loop_triangles) * 3, np.int32)
    ev.loop_triangles.foreach_get('vertices', t)
    bpy.data.objects.remove(ob)
    return p.reshape(-1, 3), t.reshape(-1, 3)


def build(name, skeleton, parts, out, only=None, detail=0.42):
    t0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if only:
        parts = [p for p in parts if p.name in only]
    segs = {b: (h, t) for b, (_, h, t) in skeleton.items()}
    for b in list(segs):
        if b.endswith('_L'):
            segs.setdefault(flip(b), tuple((-v[0], v[1], v[2]) for v in segs[b]))
    with ThreadPoolExecutor(min(12, os.cpu_count() or 4)) as ex:
        raw = list(ex.map(lambda p: sculpt(p, detail), parts))
    raw = [decimate(p.name, *r, 1.0 if isinstance(p.f, tuple) else min(1, p.keep * detail)) for p, r in zip(parts, raw)]
    print(f'  sculpted in {time.time() - t0:.1f}s')

    def solid(P):              # everything except the hidden hand shapes, for the soft shadows in creases
        d = np.full(len(P), 1e3, np.float32)
        M = P * np.array([-1, 1, 1], np.float32)
        for p in parts:
            if p.node in ('body', 'fist_L') and not isinstance(p.f, tuple):
                f = S.within(p.f, p.lo, p.hi, 0.14)
                d = np.minimum(d, f(P))
                if p.mirror:
                    d = np.minimum(d, f(M))
        return d

    def finish(a):
        p, (P, T) = a
        if isinstance(p.f, tuple):
            c = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
            N = np.zeros_like(P)
            for i in range(3):
                np.add.at(N, T[:, i], c)
            N = S.unit(N)
        else:
            N = S.unit(S.grad(p.f, P, p.vox * 0.55))
        return (P, T, N, 1 - (1 - ao_at(solid, P, N)) * p.ao) + (np.clip(p.tint(P, N), 0, 1) if p.tint else np.zeros(len(P)),)
    with ThreadPoolExecutor(min(12, os.cpu_count() or 4)) as ex:
        done = list(ex.map(finish, zip(parts, raw)))

    # skeleton
    arm = bpy.data.armatures.new(name)
    rig = bpy.data.objects.new(name, arm)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    full = dict(skeleton)
    for b, (par, h, t) in skeleton.items():
        if b.endswith('_L'):
            full[flip(b)] = (flip(par), (-h[0], h[1], h[2]), (-t[0], t[1], t[2]))
    for b, (par, h, t) in full.items():
        e = arm.edit_bones.new(b)
        e.head, e.tail, e.roll = Vector(h), Vector(t), 0
    for b, (par, h, t) in full.items():
        if par:
            arm.edit_bones[b].parent = arm.edit_bones[par]
    bpy.ops.object.mode_set(mode='OBJECT')

    # objects: one per node name, one material slot per material
    nodes, total, report = {}, 0, []
    for p, d in zip(parts, done):
        nodes.setdefault(p.node, []).append((p, d, False))
        if p.mirror:
            nodes.setdefault(flip(p.node), []).append((p, d, True))
    for node, items in nodes.items():
        mats = sorted({p.mat for p, _, _ in items})
        vs, ns, ts, ms, cs, uvs, groups, n = [], [], [], [], [], [], {}, 0
        for p, (P, T, N, ao, tint), mir in items:
            if mir:
                m = np.array([-1, 1, 1], np.float32)
                P, N, T = P * m, N * m, T[:, ::-1]
            names, W = weights(P * (np.array([-1, 1, 1]) if mir else 1), p.bones, segs, p.sharp)
            for j, b in enumerate(names):
                groups.setdefault(flip(b) if mir else b, []).append((n + np.nonzero(W[:, j] > 0)[0], W[W[:, j] > 0, j]))
            vs.append(P); ns.append(N); ts.append(T + n); ms.append(np.full(len(T), mats.index(p.mat)))
            cs.append(np.stack([ao, tint, np.zeros(len(P)), np.ones(len(P))], 1))
            uvs.append(p.uv(P * (np.array([-1, 1, 1], np.float32) if mir else 1)) + np.array([2.0 * mir, 0]) if p.uv else np.zeros((len(P), 2)))   # the mirrored side is marked by u + 2
            n += len(P); total += len(T); report.append(f'{p.name}{"(R)" if mir else ""}:{len(T)}')
        P, N, T, C, U = (np.concatenate(a) for a in (vs, ns, ts, cs, uvs))
        me = bpy.data.meshes.new(node)
        me.from_pydata(P.tolist(), [], T.tolist())
        for m in mats:
            me.materials.append(bpy.data.materials.get(m) or bpy.data.materials.new(m))
        me.polygons.foreach_set('material_index', np.concatenate(ms).astype(np.int32))
        me.polygons.foreach_set('use_smooth', np.ones(len(T), bool))
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        ca.data.foreach_set('color', C.astype(np.float32).ravel())
        me.color_attributes.active_color = ca
        uv = me.uv_layers.new(name='UVMap')
        uv.data.foreach_set('uv', U[T.ravel()].astype(np.float32).ravel())
        me.normals_split_custom_set_from_vertices(N.tolist())
        ob = bpy.data.objects.new(node, me)
        bpy.context.collection.objects.link(ob)
        ob.parent = rig
        for b, g in groups.items():
            vg = ob.vertex_groups.new(name=b)
            for ids, w in g:
                for q in np.unique(np.round(w, 2)):
                    if q > 0:
                        vg.add(ids[np.round(w, 2) == q].tolist(), float(q), 'REPLACE')
        ob.modifiers.new('rig', 'ARMATURE').object = rig
    os.makedirs(os.path.dirname(out), exist_ok=True)
    squeeze = dict(export_meshopt_compression_enable=True) if detail < 1 else {}
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', **squeeze, export_animations=False, export_skins=True, export_morph=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_yup=True, export_materials='EXPORT', export_def_bones=False, export_apply=False)
    print(f'BUILT {name}: {total} triangles, {os.path.getsize(out) / 1e6:.2f} MB, {time.time() - t0:.1f}s\n  ' + ' '.join(report))
