"""The insect city: everything is household junk at bug scale. Renders one layer to a see-through WebP.
blender -b --factory-startup --python tools/ant_em_up/stage.py -- far|mid|near|crowd out.webp font.ttf [samples] [threads]"""
import bpy
import math
import os
import random
import sys

args = sys.argv[sys.argv.index('--') + 1:]
which, out, font = args[0], os.path.abspath(args[1]), args[2]
samples = int(args[3]) if len(args) > 3 else 64
R = random.Random({'far': 5, 'mid': 11, 'near': 23, 'crowd': 3}[which])
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
FONT = bpy.data.fonts.load(font)
TAU = math.pi * 2


def rgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1,)


_m = {}


def mat(col, rough=0.3, metal=0.0, glow=0.0, coat=0.0, glass=0.0):
    k = (col, rough, metal, glow, coat, glass)
    if k in _m:
        return _m[k]
    m = _m[k] = bpy.data.materials.new('m')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = rgb(col)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Transmission Weight'].default_value = glass
    if glow:
        b.inputs['Emission Color'].default_value = rgb(col)
        b.inputs['Emission Strength'].default_value = glow
    return m


def mesh(verts, faces, m, smooth=True, at=(0, 0, 0), rot=(0, 0, 0), bevel=0):
    d = bpy.data.meshes.new('x')
    d.from_pydata(verts, [], faces)
    d.materials.append(m)
    if smooth:
        d.shade_smooth()
    o = bpy.data.objects.new('x', d)
    o.location = at
    o.rotation_euler = rot
    S.collection.objects.link(o)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width = bevel
        b.segments = 3
    return o


def lathe(prof, m, at=(0, 0, 0), seg=64, rot=(0, 0, 0), sq=1.0, sharp=35):
    """spin a profile of (radius, height) round the upright axis. sq < 1 flattens it front to back"""
    V = [(r * math.cos(a), r * math.sin(a) * sq, z) for r, z in prof for a in [TAU * j / seg for j in range(seg)]]
    F = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(len(prof) - 1) for j in range(seg)]
    F += [tuple(range(seg))[::-1], tuple(range((len(prof) - 1) * seg, len(prof) * seg))]
    o = mesh(V, F, m, True, at, rot)
    e = o.modifiers.new('e', 'EDGE_SPLIT')
    e.split_angle = math.radians(sharp)
    return o


def box(w, d, h, m, at=(0, 0, 0), rot=(0, 0, 0), bevel=0.05, taper=1.0):
    x, y = w / 2, d / 2
    V = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0)] + [(a * taper, b * taper, h) for a, b in [(-x, -y), (x, -y), (x, y), (-x, y)]]
    return mesh(V, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, False, at, rot, bevel)


def ball(r, m, at, scale=(1, 1, 1), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=24, radius=r, location=at, rotation=rot)
    o = bpy.context.object
    o.scale = scale
    o.data.materials.append(m)
    o.data.shade_smooth()
    return o


def tube(pts, r, m, closed=False, taper=None):
    c = bpy.data.curves.new('t', 'CURVE')
    c.dimensions = '3D'
    c.bevel_depth = r
    c.bevel_resolution = 4
    s = c.splines.new('NURBS')
    s.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        s.points[i].co = (*p, 1)
        s.points[i].radius = taper(i / (len(pts) - 1)) if taper else 1
    s.use_cyclic_u = closed
    s.use_endpoint_u = True
    s.order_u = 3
    c.materials.append(m)
    o = bpy.data.objects.new('t', c)
    S.collection.objects.link(o)
    return o


def ring(r, z, at, col, w=0.07, k=1.9, sq=1.0):
    tube([(at[0] + r * math.cos(TAU * i / 40), at[1] + r * sq * math.sin(TAU * i / 40), at[2] + z) for i in range(40)], w, mat(col, 0.4, 0, k), True)


WIN = ['#ffcf7a', '#ffb347', '#ffe9b8', '#ffd08a', '#7ff2ff', '#ff8ad0']


def windows(quads):
    """little lit panes, sorted by colour so each colour is one mesh. quads: (centre, right, up, w, h)"""
    by = {}
    for c, r, u, w, h in quads:
        col = R.choice(WIN[:4]) if R.random() < 0.8 else R.choice(WIN)
        by.setdefault((col, R.choice([0.55, 0.9, 1.3])), []).append((c, r, u, w, h))
    for (col, k), Q in by.items():
        V, F_ = [], []
        for c, r, u, w, h in Q:
            n = len(V)
            for a, b in [(-1, -1), (1, -1), (1, 1), (-1, 1)]:
                V.append(tuple(c[i] + r[i] * a * w / 2 + u[i] * b * h / 2 for i in range(3)))
            F_.append((n, n + 1, n + 2, n + 3))
        mesh(V, F_, mat(col, 0.5, 0, k), False)


def lit_round(at, r, z0, z1, rows, cols, w, h, p, sq=1.0):
    q = []
    for i in range(rows):
        z = z0 + (z1 - z0) * (i + 0.5) / rows
        rr = (r(z) if callable(r) else r) + 0.03
        for j in range(cols):
            a = -math.pi / 2 + (j - (cols - 1) / 2) * (2.7 / cols)
            if R.random() < p:
                q.append(((at[0] + rr * math.cos(a), at[1] + rr * sq * math.sin(a), at[2] + z), (-math.sin(a), math.cos(a), 0), (0, 0, 1), w, h))
    windows(q)


def lit_flat(x, y, z, wide, high, cols, rows, w, h, p):
    windows([((x + wide * ((j + 0.5) / cols - 0.5), y - 0.03, z + high * (i + 0.5) / rows), (1, 0, 0), (0, 0, 1), w, h) for i in range(rows) for j in range(cols) if R.random() < p])


def sign(text, at, size, col, back='#160a1e', stacked=False, frame=True, k=1.9, rot=0.0):
    f = bpy.data.curves.new('s', 'FONT')
    f.body = '\n'.join(text) if stacked else text
    f.font = FONT
    f.size = size
    f.align_x = 'CENTER'
    f.align_y = 'CENTER'
    f.space_line = 0.78
    f.extrude = 0.02
    f.materials.append(mat(col, 0.4, 0, k))
    o = bpy.data.objects.new('s', f)
    o.location = (at[0], at[1] - 0.2, at[2])
    o.rotation_euler = (math.pi / 2, 0, rot)
    S.collection.objects.link(o)
    bpy.context.view_layer.update()
    w, h = o.dimensions.x + size * 0.7, o.dimensions.y + size * 0.6
    box(w, 0.28, h, mat(back, 0.35, 0.2, 0, 0.5), (at[0], at[1], at[2] - h / 2), (0, rot, 0), 0.1)
    if frame:
        x, z = w / 2 - size * 0.12, h / 2 - size * 0.12
        P = [(-x, -z), (0, -z), (x, -z), (x, 0), (x, z), (0, z), (-x, z), (-x, 0)]
        tube([(at[0] + a, at[1] - 0.2, at[2] + b) for a, b in P for _ in (0, 1)], size * 0.045, mat(FRAMES.get(col, '#35e0ff'), 0.4, 0, k), True)


FRAMES = {'#ff3f9e': '#35e0ff', '#35e0ff': '#ff3f9e', '#ffb03a': '#ff3f9e', '#a8ff5a': '#ffb03a'}


# ---------- buildings ----------
def bottle(x, y, h, r, col='#0f5a3c', lamp='#ff3f9e', p=0.55):
    pr = [(r * 0.94, 0), (r, h * 0.02), (r, h * 0.56), (r * 0.93, h * 0.62), (r * 0.62, h * 0.70), (r * 0.36, h * 0.76), (r * 0.32, h * 0.92), (r * 0.42, h * 0.925), (r * 0.42, h * 0.96), (r * 0.33, h * 0.965), (r * 0.33, h)]
    lathe(pr, mat(col, 0.08, 0, 0, 1.0), (x, y, 0))
    lit_round((x, y, 0), r, h * 0.05, h * 0.54, max(3, int(h * 0.9)), 9, r * 0.13, h * 0.024, p)
    lathe([(r * 1.02, h * 0.24), (r * 1.02, h * 0.42)], mat('#c9b6a0', 0.6), (x, y, 0))
    ring(r * 0.46, h * 0.94, (x, y, 0), lamp)
    ring(r * 1.05, h * 0.575, (x, y, 0), lamp)


def can(x, y, h, r, col='#b9c2cf', band='#c8283a', p=0.6, rims=3):
    z, step = 0, h / rims
    for i in range(rims):
        c = band if i % 2 == 0 else '#2b6fb0'
        pr = [(r * 0.97, 0), (r * 1.04, 0.05 * r), (r * 1.04, 0.13 * r), (r * 0.98, 0.18 * r)]
        for k in range(9):
            zz = 0.18 * r + (step - 0.36 * r) * (k + 0.5) / 9
            pr += [(r * (1.0 if k % 2 else 0.965), zz)]
        pr += [(r * 0.98, step - 0.18 * r), (r * 1.04, step - 0.13 * r), (r * 1.04, step - 0.05 * r), (r * 0.97, step)]
        lathe(pr, mat(col, 0.22, 1.0), (x, y, z), sharp=60)
        lathe([(r * 1.012, step * 0.26), (r * 1.012, step * 0.74)], mat(c, 0.35, 0, 0, 0.6), (x, y, z))
        lit_round((x, y, z), r * 1.02, step * 0.28, step * 0.72, 3, 9, r * 0.13, step * 0.085, p)
        z += step
    tube([(x + r * 0.2, y - r * 0.2, z + 0.05), (x + r * 0.75, y - r * 0.3, z + r * 0.5), (x + r * 0.95, y - r * 0.3, z + r * 0.95)], r * 0.05, mat('#c9d2de', 0.2, 1.0))


def grater(x, y, h, w):
    box(w, w * 0.6, h, mat('#aeb8c6', 0.2, 1.0), (x, y, 0), bevel=0.12, taper=0.62)
    Q = []
    rows = int(h * 1.5)
    for i in range(rows):
        z = h * (0.05 + 0.88 * (i + 0.5) / rows)
        ww = w * (1 - 0.38 * z / h) * 0.86
        n = 6
        for j in range(n):
            if R.random() < 0.8:
                Q.append(((x + ww * ((j + 0.5 + 0.5 * (i % 2)) / (n + 0.5) - 0.5), y - (w * 0.3) * (1 - 0.38 * z / h) - 0.04, z), (1, 0, 0), (0, 0, 1), ww / n * 0.52, h / rows * 0.42))
    windows(Q)
    tube([(x - w * 0.22, y, h), (x - w * 0.24, y, h + w * 0.42), (x, y, h + w * 0.55), (x + w * 0.24, y, h + w * 0.42), (x + w * 0.22, y, h)], w * 0.055, mat('#c9202f', 0.3, 0, 0, 0.8))


def jar(x, y, h, r):
    lathe([(r * 0.9, 0), (r, h * 0.05), (r, h * 0.76), (r * 0.8, h * 0.85), (r * 0.8, h * 0.88)], mat('#ff8a14', 0.12, 0, 0.42, 1.0), (x, y, 0))
    lathe([(r * 0.86, h * 0.87), (r * 0.9, h * 0.88), (r * 0.9, h * 0.985), (r * 0.84, h)], mat('#f2c230', 0.25, 0.9), (x, y, 0))
    lathe([(r * 1.015, h * 0.22), (r * 1.015, h * 0.56)], mat('#fff2d8', 0.6), (x, y, 0))
    lit_round((x, y, 0), r * 1.03, h * 0.26, h * 0.52, 3, 8, r * 0.14, h * 0.05, 0.75)
    ring(r * 0.93, h * 0.93, (x, y, 0), '#ffb03a')


def carton(x, y, h, w, col='#e9f3ff', band='#1f8fd0'):
    b = h * 0.78
    box(w, w * 0.8, b, mat(col, 0.45, 0, 0, 0.3), (x, y, 0), bevel=0.05)
    d = w * 0.4
    mesh([(-w / 2, -d, 0), (w / 2, -d, 0), (w / 2, d, 0), (-w / 2, d, 0), (-w / 2, 0, h - b - w * 0.1), (w / 2, 0, h - b - w * 0.1)], [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5)], mat(band, 0.45, 0, 0, 0.3), False, (x, y, b), bevel=0.04)
    box(w, 0.12, w * 0.2, mat(col, 0.45), (x, y, h - w * 0.14), bevel=0.02)
    box(w * 1.01, w * 0.81, b * 0.2, mat(band, 0.45, 0, 0, 0.3), (x, y, b * 0.1), bevel=0.05)
    lit_flat(x, y - w * 0.4, b * 0.34, w * 0.86, b * 0.6, 5, 7, w * 0.1, b * 0.045, 0.6)


def hive(x, y, h, r):
    n = 9
    pr = [(r * 0.8, 0)]
    for i in range(n):
        k = i / (n - 1)
        rr = r * math.sin(math.pi * (0.28 + 0.62 * k)) * (1 if k < 0.92 else 0.7)
        for a in range(7):
            t = -math.pi / 2 + math.pi * a / 6
            pr.append((rr - h / n * 0.5 + h / n * 0.5 * math.cos(t), h * (i + 0.5) / n + h / n * 0.5 * math.sin(t)))
    pr.append((0.02, h))
    lathe(pr, mat('#d98a1c', 0.5, 0, 0, 0.5), (x, y, 0), sharp=80)
    Q = []
    for i in range(1, n - 1):
        k = i / (n - 1)
        rr = r * math.sin(math.pi * (0.28 + 0.62 * k)) + 0.03
        for j in range(9):
            a = -math.pi / 2 + (j - 4 + 0.5 * (i % 2)) * 0.3
            if R.random() < 0.62:
                Q.append(((x + rr * math.cos(a), y + rr * math.sin(a), h * (i + 0.5) / n), (-math.sin(a), math.cos(a), 0), (0, 0, 1), r * 0.12, h / n * 0.4))
    windows(Q)
    ring(r * 1.03, h * 0.36, (x, y, 0), '#ffb03a')


def mill(x, y, h, r, col='#5a2413'):
    pr = [(r, 0), (r, h * 0.08), (r * 0.72, h * 0.13), (r * 0.62, h * 0.3), (r * 0.72, h * 0.46), (r * 0.9, h * 0.56), (r * 0.72, h * 0.60), (r * 0.5, h * 0.62), (r * 0.5, h * 0.65), (r * 0.8, h * 0.70), (r * 0.86, h * 0.80), (r * 0.6, h * 0.90), (r * 0.2, h * 0.93), (r * 0.2, h * 0.96), (r * 0.12, h)]
    lathe(pr, mat(col, 0.2, 0, 0, 1.0), (x, y, 0), sharp=50)
    lit_round((x, y, 0), lambda z: r * (0.72 if z < h * 0.2 else 0.68 if z < h * 0.44 else 0.8), h * 0.14, h * 0.55, 6, 8, r * 0.13, h * 0.035, 0.65)
    ring(r * 0.56, h * 0.635, (x, y, 0), '#35e0ff')
    ball(r * 0.17, mat('#ffd35a', 0.15, 1.0), (x, y, h * 1.01))


def books(x, y, h, w):
    z, cols = 0, ['#7a1f3d', '#1f4f7a', '#2f7a4c', '#c06a1f', '#5a2f8a', '#a83232']
    i = 0
    while z < h:
        t = R.uniform(0.9, 1.7)
        ww = w * R.uniform(0.86, 1.06)
        dx = R.uniform(-0.05, 0.05) * w
        box(ww, w * 0.7, t, mat(cols[i % 6], 0.4, 0, 0, 0.6), (x + dx, y, z), bevel=0.08)
        box(ww * 0.94, 0.1, t * 0.66, mat('#f0dfbd', 0.8), (x + dx, y - w * 0.35, z + t * 0.17), bevel=0.0)
        lit_flat(x + dx, y - w * 0.35 - 0.06, z + t * 0.22, ww * 0.86, t * 0.56, 8, 1, w * 0.06, t * 0.4, 0.55)
        z += t
        i += 1


def perfume(x, y, h, w):
    box(w, w * 0.5, h * 0.62, mat('#b05cff', 0.05, 0, 0.12, 1.0), (x, y, 0), bevel=w * 0.12)
    lathe([(w * 0.16, h * 0.62), (w * 0.16, h * 0.7), (w * 0.26, h * 0.71), (w * 0.26, h * 0.86), (w * 0.2, h * 0.88)], mat('#ffd35a', 0.15, 1.0), (x, y, 0))
    ball(w * 0.16, mat('#ff6fb8', 0.1, 0, 0.3, 1), (x + w * 0.6, y, h * 0.86), (1.3, 1, 1))
    tube([(x + w * 0.2, y, h * 0.79), (x + w * 0.42, y, h * 0.80), (x + w * 0.55, y, h * 0.85)], w * 0.03, mat('#ffd35a', 0.2, 1))
    lit_flat(x, y - w * 0.26, h * 0.06, w * 0.8, h * 0.5, 6, 6, w * 0.075, h * 0.04, 0.6)


def pencil(x, y, h, r, col='#ffb03a'):
    lathe([(r, 0), (r, h * 0.84), (r * 0.98, h * 0.845), (r * 0.18, h * 0.97), (0.01, h)], mat(col, 0.3, 0, 0, 0.7), (x, y, 0), 6, sharp=10)
    lathe([(r * 0.62, h * 0.895), (r * 0.2, h * 0.968), (0.01, h * 1.001)], mat('#241018', 0.4), (x, y, 0), 24)
    lit_round((x, y, 0), r * 0.92, h * 0.06, h * 0.8, int(h * 0.9), 2, r * 0.3, h * 0.02, 0.6)


def mushroom(x, y, h, r, cap='#e2203a', dots=True, lean=0.0):
    t = lambda z: x + lean * (z / h) ** 2
    pts = [(t(h * k / 6), y, h * k / 6) for k in range(7)]
    tube(pts, r * 0.17, mat('#b99a92', 0.5, 0, 0.03, 0.3), taper=lambda k: 1.35 - 0.5 * k)
    top = (t(h), y, h - r * 0.12)
    prof = [(r * math.cos(a), r * 0.62 * math.sin(a)) for a in [math.pi / 2 * k / 14 for k in range(15)]]
    prof = [(r * 0.2, r * 0.02), (r * 0.94, -r * 0.03)] + prof[:-1] + [(0.01, r * 0.62)]
    lathe(prof, mat(cap, 0.18, 0, 0.05, 1.0), top, 64, (0, lean * 0.12, 0), sharp=70)
    lathe([(r * 0.18, -r * 0.03), (r * 0.9, -r * 0.045)], mat('#ff9a4a', 0.6, 0, 1.5), top, 64, (0, lean * 0.12, 0))
    if dots:
        for _ in range(15):
            a, e = R.uniform(-math.pi, 0), R.uniform(0.15, 1.35)
            n = (math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))
            ball(r * R.uniform(0.07, 0.13), mat('#fff6e6', 0.4, 0, 0.1, 0.5), (top[0] + n[0] * r * 0.99, top[1] + n[1] * r * 0.99, top[2] + n[2] * r * 0.615), (1, 1, 0.6))
    q = [((t(h * z) + s * r * 0.05, y - r * 0.25, h * z), (1, 0, 0), (0, 0, 1), r * 0.08, r * 0.12) for z in (0.25, 0.42, 0.6, 0.76) for s in (-1, 1) if R.random() < 0.8]
    windows(q)


def reel(x, y, h, r, col):
    lathe([(r, 0), (r, h * 0.13), (r * 0.98, h * 0.15), (r * 0.6, h * 0.17)], mat('#c98a4a', 0.45, 0, 0, 0.4), (x, y, 0))
    lathe([(r * 0.6, h * 0.83), (r * 0.98, h * 0.85), (r, h * 0.87), (r, h)], mat('#c98a4a', 0.45, 0, 0, 0.4), (x, y, 0))
    lathe([(r * (0.88 if k % 2 else 0.84), h * (0.16 + 0.68 * k / 26)) for k in range(27)], mat(col, 0.45, 0, 0, 0.3), (x, y, 0), sharp=80)
    lit_round((x, y, 0), r * 0.9, h * 0.22, h * 0.78, 3, 8, r * 0.13, h * 0.09, 0.65)


def tank(x, y, z, h, r):       # a thimble water tank on matchstick legs
    for a in (0.5, 2.6, 3.7, 5.7):
        tube([(x + r * 1.1 * math.cos(a), y + r * 1.1 * math.sin(a), z), (x + r * 0.8 * math.cos(a), y + r * 0.8 * math.sin(a), z + h)], r * 0.07, mat('#e0b377', 0.6))
        ball(r * 0.11, mat('#d8242f', 0.5), (x + r * 0.8 * math.cos(a), y + r * 0.8 * math.sin(a), z + h * 0.98))
    lathe([(r, h), (r * 1.06, h + 0.05), (r * 1.06, h + r * 0.14), (r * 0.98, h + r * 0.2), (r * 0.86, h + r * 1.5), (r * 0.7, h + r * 1.75), (r * 0.3, h + r * 1.86), (0.01, h + r * 1.88)], mat('#d9b25a', 0.22, 1.0), (x, y, z), sharp=50)
    for k in range(4):
        ring(r * (0.98 - 0.035 * k), h + r * (0.45 + 0.28 * k), (x, y, z), '#7d5f22', r * 0.03, 0)


def lanterns(a, b, n, sag):
    pts = [(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k - sag * 4 * k * (1 - k)) for k in [i / 24 for i in range(25)]]
    tube(pts, 0.025, mat('#1b0d1e', 0.6))
    for i in range(n):
        p = pts[int((i + 0.5) / n * 24)]
        ball(0.24, mat(R.choice(['#ff8a2a', '#ff4d8d', '#ffc23a']), 0.5, 0, 1.5), (p[0], p[1], p[2] - 0.34), (1, 1, 1.25))
        ball(0.09, mat('#4a7a2a', 0.5), (p[0], p[1], p[2] - 0.05), (1.6, 1.6, 0.7))


# ---------- crowd: eight bugs, cut off at the waist, each in its own square ----------
def eye(at, r, look=(0.0, -0.2), lid=None):
    ball(r, mat('#fffaf0', 0.08, 0, 0.08, 1), at)
    d = (look[0], -1, look[1])
    n = math.sqrt(sum(v * v for v in d))
    ball(r * 0.62, mat('#120812', 0.05, 0, 0, 1), tuple(at[i] + d[i] / n * r * 0.52 for i in range(3)))
    ball(r * 0.17, mat('#ffffff', 0.3, 0, 3), (at[0] - r * 0.25, at[1] - r * 0.98, at[2] + r * 0.32))
    if lid:
        ball(r * 1.07, mat(lid, 0.3, 0, 0, 0.7), (at[0], at[1] + r * 0.18, at[2] + r * 0.34), (1, 1, 0.8))


def smile(x, y, z, w, open_=True):
    if open_:
        ball(w * 1.5, mat('#3a0818', 0.6), (x, y + w * 0.1, z - w * 0.1), (1, 0.3, 0.62))
        ball(w * 0.8, mat('#ff6d7c', 0.4), (x, y - w * 0.04, z - w * 0.55), (1, 0.34, 0.4))
    else:
        tube([(x - w, y, z + w * 0.3), (x, y - 0.03, z - w * 0.15), (x + w, y, z + w * 0.3)], 0.022, mat('#180a14', 0.4))


def feeler(x, z, dx, h, m, tip=None, y=0.0):
    p = [(x, y, z), (x + dx * 0.4, y - 0.05, z + h * 0.6), (x + dx, y - 0.12, z + h)]
    tube(p, 0.024, m, taper=lambda k: 1.2 - 0.5 * k)
    ball(0.05, tip or m, p[-1])


def arms(x, z, m, up=0.55, w=0.62, hand=None):
    for s in (-1, 1):
        tube([(x + s * 0.34, -0.1, z - 0.1), (x + s * w, -0.25, z + up * 0.3), (x + s * (w - 0.06), -0.3, z + up)], 0.055, m)
        ball(0.085, hand or m, (x + s * (w - 0.06), -0.3, z + up + 0.03))


def crowd():
    M = lambda c, r=0.22: mat(c, r, 0, 0.0, 0.9)
    def at(i):
        return (i % 4) * 2.4 - 3.6, -(i // 4) * 2.4 + 1.2 - 1.2
    # 0 bee
    x, z = at(0)
    for k in range(4):
        ball(0.5, M('#ffc21f' if k % 2 else '#26121c'), (x, 0, z + 0.1 + 0.16 * k), (1.0 - 0.06 * k, 0.8, 0.34))
    ball(0.42, M('#ffcf4a'), (x, -0.05, z + 0.92))
    eye((x - 0.19, -0.36, z + 0.98), 0.15); eye((x + 0.19, -0.36, z + 0.98), 0.15)
    smile(x, -0.45, z + 0.74, 0.1); feeler(x - 0.12, z + 1.28, -0.16, 0.34, M('#26121c')); feeler(x + 0.12, z + 1.28, 0.16, 0.34, M('#26121c')); arms(x, z + 0.42, M('#26121c'))
    # 1 snail
    x, z = at(1)
    ball(0.62, M('#c0563a'), (x + 0.22, 0.2, z + 0.62), (1, 0.7, 1))
    sp = [(0.05 + 0.46 * k / 40, 0.42 * k) for k in range(41)]
    tube([(x + 0.22 + r * math.cos(a), -0.24 + 0.36 * (r / 0.55) ** 2 * 0.7, z + 0.62 + r * math.sin(a)) for r, a in sp], 0.035, M('#ffb08a'))
    ball(0.34, M('#9fc46a', 0.12), (x - 0.25, -0.2, z + 0.35), (1, 0.8, 1.5))
    for s in (-1, 1):
        tube([(x - 0.25 + s * 0.1, -0.2, z + 0.75), (x - 0.25 + s * 0.2, -0.25, z + 1.2)], 0.045, M('#9fc46a'))
        eye((x - 0.25 + s * 0.2, -0.27, z + 1.28), 0.13)
    smile(x - 0.27, -0.5, z + 0.5, 0.1)
    # 2 moth
    x, z = at(2)
    for s in (-1, 1):
        ball(0.6, M('#b48ad8', 0.7), (x + s * 0.52, 0.2, z + 0.62), (0.9, 0.1, 1.0), (0, s * 0.5, 0)); ball(0.18, M('#ffd0f0', 0.7), (x + s * 0.62, 0.1, z + 0.76), (1, 0.4, 1)); ball(0.09, M('#4a2468', 0.7), (x + s * 0.62, 0.02, z + 0.76), (1, 0.5, 1))
    ball(0.36, mat('#efe2f4', 0.9), (x, 0, z + 0.4), (1, 0.8, 1.4)); ball(0.38, mat('#f7eefa', 0.9), (x, -0.08, z + 1.0))
    eye((x - 0.17, -0.36, z + 1.05), 0.16); eye((x + 0.17, -0.36, z + 1.05), 0.16); smile(x, -0.44, z + 0.84, 0.06, False)
    for s in (-1, 1):
        feeler(x + s * 0.12, z + 1.3, s * 0.3, 0.24, M('#8a5cb0', 0.7))
        for k in range(5):
            tube([(x + s * (0.17 + 0.05 * k), -0.05, z + 1.36 + 0.035 * k), (x + s * (0.13 + 0.05 * k), -0.05, z + 1.47 + 0.03 * k)], 0.015, M('#8a5cb0', 0.7))
    # 3 caterpillar
    x, z = at(3)
    for k in range(4):
        ball(0.36 - 0.01 * k, M('#7fd04a' if k % 2 else '#58b03a'), (x + 0.07 * math.sin(k * 1.6), 0, z + 0.12 + 0.28 * k), (1, 0.9, 0.7))
    ball(0.42, M('#8ee05a'), (x, -0.05, z + 1.2)); eye((x - 0.17, -0.38, z + 1.27), 0.14); eye((x + 0.17, -0.38, z + 1.27), 0.14); smile(x, -0.47, z + 1.04, 0.1)
    ball(0.07, M('#ff9a9a'), (x - 0.31, -0.34, z + 1.08)); ball(0.07, M('#ff9a9a'), (x + 0.31, -0.34, z + 1.08))
    feeler(x - 0.12, z + 1.55, -0.1, 0.24, M('#2c5a1e'), M('#ff5a3a')); feeler(x + 0.12, z + 1.55, 0.1, 0.24, M('#2c5a1e'), M('#ff5a3a')); arms(x, z + 0.55, M('#58b03a'), 0.4, 0.56)
    # 4 stag beetle
    x, z = at(4)
    ball(0.56, M('#3a1a3f', 0.12), (x, 0.05, z + 0.42), (1.08, 0.8, 1.05)); ball(0.42, M('#4c2350', 0.12), (x, -0.08, z + 0.98), (1.15, 0.9, 0.72))
    for s in (-1, 1):
        tube([(x + s * 0.2, -0.3, z + 1.12), (x + s * 0.5, -0.4, z + 1.4), (x + s * 0.36, -0.42, z + 1.72), (x + s * 0.1, -0.42, z + 1.8)], 0.075, M('#7a3318', 0.15), taper=lambda k: 1.4 - k)
        eye((x + s * 0.27, -0.38, z + 1.0), 0.12, (0, -0.1), '#4c2350')
    smile(x, -0.46, z + 0.82, 0.1, False); arms(x, z + 0.5, M('#2a1230', 0.15), 0.5, 0.7)
    # 5 fly
    x, z = at(5)
    for s in (-1, 1):
        ball(0.42, mat('#bfeaff', 0.1, 0, 0.5, 1), (x + s * 0.5, 0.2, z + 0.62), (0.5, 0.06, 1.0), (0, s * 0.7, 0))
    ball(0.42, M('#20505a', 0.12), (x, 0, z + 0.4), (1, 0.8, 1.2)); ball(0.32, M('#2a6a70', 0.12), (x, -0.05, z + 0.98))
    for s in (-1, 1):
        ball(0.27, mat('#d8203a', 0.08, 0, 0.12, 1), (x + s * 0.25, -0.2, z + 1.06), (0.9, 0.9, 1.1)); ball(0.055, mat('#ffffff', 0.3, 0, 3), (x + s * 0.25 - 0.08, -0.45, z + 1.17))
    smile(x, -0.37, z + 0.82, 0.09); arms(x, z + 0.44, M('#1a3a40'), 0.6, 0.55)
    # 6 spider
    x, z = at(6)
    ball(0.5, mat('#5a4a8a', 0.6), (x, 0.1, z + 0.44), (1.1, 0.8, 1)); ball(0.4, mat('#6e5ca6', 0.6), (x, -0.1, z + 0.94))
    for a, b, r in [(-0.13, 0.03, 0.13), (0.13, 0.03, 0.13), (-0.3, 0.14, 0.075), (0.3, 0.14, 0.075), (-0.12, 0.25, 0.06), (0.12, 0.25, 0.06)]:
        eye((x + a, -0.44 + abs(a) * 0.35, z + 0.98 + b), r)
    smile(x, -0.47, z + 0.77, 0.08, False)
    for s in (-1, 1):
        for k in range(3):
            tube([(x + s * 0.35, 0, z + 0.55 + 0.1 * k), (x + s * (0.72 + 0.06 * k), -0.05, z + 0.85 + 0.25 * k), (x + s * (0.88 - 0.04 * k), -0.1, z + 0.5 + 0.42 * k)], 0.04, mat('#463a72', 0.6))
    # 7 woodlouse
    x, z = at(7)
    for k in range(6):
        ball(0.52 - 0.02 * abs(k - 2), M('#7d8794' if k % 2 else '#656e7c', 0.25), (x, 0.08, z + 0.1 + 0.17 * k), (1.05, 0.8, 0.36))
    ball(0.34, M('#8d98a8', 0.25), (x, -0.12, z + 1.12), (1.1, 0.9, 0.8)); eye((x - 0.15, -0.4, z + 1.18), 0.11, (0, 0), '#8d98a8'); eye((x + 0.15, -0.4, z + 1.18), 0.11, (0, 0), '#8d98a8'); smile(x, -0.44, z + 1.0, 0.07, False)
    feeler(x - 0.14, z + 1.35, -0.3, 0.2, M('#4a525e')); feeler(x + 0.14, z + 1.35, 0.3, 0.2, M('#4a525e')); arms(x, z + 0.5, M('#4a525e'), 0.45, 0.66)


# ---------- the layers ----------
W, H, lift = {'far': (96, 30, 0), 'mid': (84, 32, 0), 'near': (44, 12, 0), 'crowd': (9.6, 4.8, 0)}[which]
if which == 'far':
    x = -50
    while x < 50:
        c = 1 - math.exp(-(x / 13) ** 2) * 0.62             # lower in the middle, so the moon and the fighters have room
        h, k, y = R.uniform(9, 25) * c, R.random(), R.uniform(0, 9)
        if k < 0.2:
            bottle(x, y, h * 1.1, R.uniform(1.5, 2.3), R.choice(['#123f5a', '#3a1f5a', '#0f4a3c']), R.choice(['#ff3f9e', '#35e0ff']), 0.5)
        elif k < 0.36:
            can(x, y, h * 0.8, R.uniform(1.8, 2.6), '#8f97a8', R.choice(['#a8283a', '#2b6fb0', '#7a4aa0']), 0.5, R.choice([2, 3]))
        elif k < 0.5:
            grater(x, y, h * 0.95, R.uniform(3.2, 4.4))
        elif k < 0.62:
            carton(x, y, h * 0.85, R.uniform(3, 4), R.choice(['#b9c9e6', '#e6c9d9']), R.choice(['#7a4aa0', '#1f7fb0']))
        elif k < 0.72:
            hive(x, y, h * 0.8, R.uniform(2.4, 3.4))
        elif k < 0.84:
            pencil(x, y, h * 1.15, R.uniform(0.8, 1.2), R.choice(['#ffb03a', '#e0405a', '#3aa0d8']))
        elif k < 0.93:
            mill(x, y, h * 0.95, R.uniform(1.7, 2.4), R.choice(['#3a1a2a', '#5a2413']))
        else:
            books(x, y, h * 0.7, R.uniform(4, 5))
        x += R.uniform(1.9, 3.3)
elif which == 'mid':
    can(-39, 3, 15, 2.8, p=0.6); bottle(-33, 1, 27, 3.0, '#0f5a3c', '#ff3f9e'); grater(-26.2, 2, 20, 5.6); sign('NECTAR', (-26.2, -0.6, 21.8), 1.45, '#35e0ff')
    pencil(-21.6, 4, 24, 1.2); jar(-17.6, 0, 11.5, 3.5); sign('HONEY', (-17.6, -3.7, 4.6), 1.15, '#ffb03a', '#3a1408', frame=False)
    can(-11.8, 3, 8.5, 2.3, '#b9c2cf', '#2f7a4c', 0.6, 2); hive(-6.8, 4, 6.8, 2.2); books(-1.6, 5, 4.6, 4.6); reel(3.4, 4, 5.4, 2.2, '#35a0d8'); bottle(-14.4, 7, 14, 1.8, '#3a1f5a', '#35e0ff'); pencil(-9.4, 8, 10.5, 0.8, '#e0405a'); can(0.9, 9, 7.6, 1.9, '#b9c2cf', '#7a4aa0', rims=2); bottle(6.0, 8, 9.5, 1.4, '#0f5a3c', '#ff3f9e'); books(11.4, 8, 8.6, 3.6); can(17.4, 8, 17, 2.4, '#b9c2cf', '#c8283a', rims=3); pencil(24, 7, 21, 1.0, '#3aa0d8'); mill(30.2, 7, 18, 2.4); carton(36.4, 7, 14, 4.4, '#f6d9e6', '#a83a8a'); books(-29.6, 8, 14, 4.4); mill(-36.2, 8, 21, 2.6, '#3a1a2a')
    mill(8.6, 3, 10.5, 2.3); carton(14.2, 1, 14.5, 4.6); sign('POLLEN', (14.2, -1.4, 5.8), 1.0, '#ff3f9e'); hive(20.4, 2, 17, 3.9); perfume(27, 1, 17, 5.2); sign('HUM CLUB', (27, -1.0, 13.6), 0.86, '#a8ff5a')
    bottle(33.2, 3, 25, 2.7, '#5a2413', '#35e0ff'); grater(39, 2, 18, 5); sign('HIVE', (22.7, -2.6, 9.2), 1.2, '#ffb03a', stacked=True); sign('LATE BUGS', (-33, -3.4, 8.7), 0.72, '#a8ff5a', frame=False)
elif which == 'near':
    mushroom(-19.5, 1, 8.6, 3.0, '#e2203a', lean=0.8); mushroom(-15.6, 0, 5.6, 2.0, '#ff7a1f', lean=-0.4); reel(-12.4, 1.5, 3.3, 1.5, '#e0405a'); tank(-12.4, 1.5, 3.3, 1.9, 0.95); mushroom(-9.4, 1.8, 3.3, 1.35, '#a04ae0', lean=0.3)
    reel(-6.4, 2.6, 1.9, 1.2, '#2f9a6a'); reel(6.3, 2.6, 2.1, 1.25, '#ffb03a'); mushroom(9.2, 1.4, 4.0, 1.5, '#ff4d8d', lean=-0.3); can(12.9, 1.2, 4.6, 1.55, rims=1); tank(12.9, 1.2, 4.6, 1.7, 0.9); mushroom(16.4, 0.4, 6.4, 2.2, '#2f7fe0', lean=0.4); mushroom(20.4, 1, 9.0, 2.9, '#e2203a', lean=-0.7)
    lanterns((-19, -0.4, 7.4), (-9.4, 1.0, 3.8), 9, 1.0); lanterns((20, -0.4, 7.8), (9.2, 0.6, 4.4), 10, 1.0); lanterns((-9.4, 1.0, 3.7), (-3.0, 3, 5.4), 5, 0.7); lanterns((9.2, 0.6, 4.3), (3.0, 3, 5.6), 5, 0.7)
    sign('24H', (12.9, -0.5, 2.3), 0.8, '#ff3f9e'); sign('GRUB', (-12.4, -0.2, 1.65), 0.72, '#35e0ff')
else:
    crowd()

# ---------- light, camera, render ----------
def area(at, to, size, col, k):
    d = bpy.data.lights.new('a', 'AREA')
    d.size, d.color, d.energy = size, rgb(col)[:3], k
    o = bpy.data.objects.new('a', d)
    o.location = at
    v = [to[i] - at[i] for i in range(3)]
    o.rotation_euler = (math.atan2(math.hypot(v[0], v[1]), -v[2]), 0, math.atan2(v[1], v[0]) - math.pi / 2)
    S.collection.objects.link(o)


s2 = (W / 2) ** 2
area((-W * 0.55, -W * 0.25, H * 0.7), (0, 0, H * 0.35), W * 0.3, '#ff3f9e', s2 * (11 if which != 'crowd' else 26))
area((W * 0.55, -W * 0.25, H * 0.7), (0, 0, H * 0.35), W * 0.3, '#35c8ff', s2 * (11 if which != 'crowd' else 26))
area((0, -W * 0.6, H * 1.3), (0, 0, H * 0.3), W * 0.3, '#ffe6c8' if which == 'crowd' else '#9a7cff', s2 * (40 if which == 'crowd' else 6))
area((0, W * 0.4, H * 1.6), (0, 0, H * 0.4), W * 0.5, '#c88aff', s2 * (30 if which == 'crowd' else 22))
w = bpy.data.worlds.new('w')
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = rgb('#3a1f5a')
w.node_tree.nodes['Background'].inputs[1].default_value = 0.55 if which == 'crowd' else 0.3
S.world = w
cam = bpy.data.cameras.new('c')
cam.type = 'ORTHO'
cam.ortho_scale = W
co = bpy.data.objects.new('c', cam)
tilt = 0 if which == 'crowd' else math.radians(5)
mid = H / 2 if which != 'crowd' else -0.33
co.location = (0, -80 * math.cos(tilt), mid + 80 * math.sin(tilt))
co.rotation_euler = (math.pi / 2 - tilt, 0, 0)
cam.clip_end = 300
S.collection.objects.link(co)
S.camera = co
S.render.engine = 'CYCLES'
S.cycles.samples = samples
S.cycles.use_denoising = True
S.cycles.max_bounces = 6
S.render.threads_mode = 'FIXED'
S.render.threads = int(args[4]) if len(args) > 4 else 12
S.render.film_transparent = True
S.view_settings.view_transform = 'Standard'
px = round({'far': 2048, 'mid': 2560, 'near': 2048, 'crowd': 1024}[which] * float(os.environ.get('SCALE', 1)))      # SCALE=.4 for a quick look
S.render.resolution_x, S.render.resolution_y = px, round(px * H / W)
S.render.image_settings.file_format = 'WEBP'
S.render.image_settings.color_mode = 'RGBA'
S.render.image_settings.quality = 84
S.render.filepath = out
bpy.ops.render.render(write_still=True)
print('STAGE', which, os.path.getsize(out))
