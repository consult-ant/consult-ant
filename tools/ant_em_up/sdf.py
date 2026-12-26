"""Small sculpting kit: shapes are signed distance functions, f(P) -> distance, where P is an (n, 3) array.

Blender space: z up, the character faces -y, and their left is +x. Units are roughly metres.
"""
from concurrent.futures import ThreadPoolExecutor
import os
import numpy as np
import openvdb

F = np.float32
BIG = F(1e3)


POOL = ThreadPoolExecutor(max(2, (os.cpu_count() or 4) - 4))


def spread(f, size=6000):      # work out a costly shape on several threads
    def g(P):
        if len(P) <= size:
            return f(P)
        return np.concatenate(list(POOL.map(f, np.array_split(P, len(P) // size + 1))))
    return g


def V(*a):
    return np.array(a, dtype=F)


# ---------- combining ----------
def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * F(0.25)


def smax(a, b, k):
    return -smin(-a, -b, k)


def union(*fs, k=0.0):
    def f(P):
        d = fs[0](P)
        for g in fs[1:]:
            d = smin(d, g(P), k)
        return d
    return f


def cut(a, b, k=0.0):          # a with b taken away
    return lambda P: smax(a(P), -b(P), k)


def both(a, b, k=0.0):         # only where a and b overlap
    return lambda P: smax(a(P), b(P), k)


def grow(f, r):
    return lambda P: f(P) - F(r)


def shell(f, t):               # a skin of thickness t, centred on the surface of f
    return lambda P: np.abs(f(P)) - F(t / 2)


def sym(f):                    # mirror the +x half to both sides
    def g(P):
        Q = P.copy()
        Q[:, 0] = np.abs(Q[:, 0])
        return f(Q)
    return g


def within(f, lo, hi, pad=0.03):
    """Skip points well outside a box: they get the distance to the box, which is never too large."""
    lo, hi = np.array(lo, F) - F(pad), np.array(hi, F) + F(pad)

    def g(P):
        q = np.maximum(np.maximum(lo - P, P - hi), 0)
        out = np.sqrt((q * q).sum(1)) + F(pad * 0.5)
        m = out <= F(pad * 0.5) + F(1e-9)
        if m.any():
            out[m] = f(P[m])
        return out
    return g


# ---------- shapes ----------
def ball(c, r):
    c = V(*c)
    return lambda P: np.sqrt(((P - c) ** 2).sum(1)) - F(r)


def egg(c, r, rot=None):       # an ellipsoid
    c, r = V(*c), V(*r)
    R = rotm(rot) if rot is not None else None

    def f(P):
        q = P - c
        if R is not None:
            q = q @ R
        a = np.sqrt(((q / r) ** 2).sum(1))
        b = np.sqrt(((q / (r * r)) ** 2).sum(1))
        return a * (a - 1) / np.maximum(b, F(1e-6))
    return f


def limb(a, b, ra, rb):        # a capsule whose ends have different radii
    a, b = V(*a), V(*b)
    ab = b - a
    L = F((ab ** 2).sum())

    def f(P):
        q = P - a
        t = np.clip((q @ ab) / L, 0, 1)
        return np.sqrt(((q - t[:, None] * ab) ** 2).sum(1)) - (F(ra) + F(rb - ra) * t)
    return f


def chain(pts, rs, k=0.01):
    return union(*[limb(pts[i], pts[i + 1], rs[i], rs[i + 1]) for i in range(len(pts) - 1)], k=k)


def box(c, h, r=0.0, rot=None):
    c, h = V(*c), V(*h) - F(r)
    R = rotm(rot) if rot is not None else None

    def f(P):
        q = P - c
        if R is not None:
            q = q @ R
        q = np.abs(q) - h
        return np.sqrt((np.maximum(q, 0) ** 2).sum(1)) + np.minimum(q.max(1), 0) - F(r)
    return f


def plane(p, n):               # solid on the side the normal points away from
    p, n = V(*p), V(*n)
    n = n / np.linalg.norm(n)
    return lambda P: (P - p) @ n


def slab(p, n, half):
    g = plane(p, n)
    return lambda P: np.abs(g(P)) - F(half)


def ring(c, n, R, r, squash=(1, 1)):   # a torus, optionally oval
    c, n = V(*c), V(*n)
    n = n / np.linalg.norm(n)
    u = np.cross(n, V(0, 1, 0) if abs(n[1]) < 0.9 else V(1, 0, 0))
    u /= np.linalg.norm(u)
    w = np.cross(n, u)

    def f(P):
        q = P - c
        x, y, z = (q @ u) / F(squash[0]), (q @ w) / F(squash[1]), q @ n
        return np.sqrt((np.sqrt(x * x + y * y) - F(R)) ** 2 + z * z) - F(r)
    return f


def rotm(deg):
    x, y, z = np.radians(np.array(deg, float))
    cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    return (np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])).astype(F)


def move(f, p=(0, 0, 0), M=None, s=1.0):   # place a shape: scale, then turn by the matrix M, then shift
    p = V(*p)

    def g(P):
        q = P - p
        if M is not None:
            q = q @ M
        return f(q / F(s)) * F(s)
    return g


def frame(y, z):               # a turning matrix whose third axis follows z and whose second leans to y
    z = np.array(z, float); z /= np.linalg.norm(z)
    y = np.array(y, float); y = y - z * (y @ z); y /= np.linalg.norm(y)
    return np.stack([np.cross(y, z), y, z], 1).astype(F)


# ---------- meshing ----------
def grad(f, P, e):
    g = np.empty_like(P)
    for i in range(3):
        o = np.zeros(3, F)
        o[i] = e
        g[:, i] = f(P + o) - f(P - o)
    return g / F(2 * e)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9)


def mesh(f, lo, hi, vox, relax=3):
    """Surface of f inside a box as (points, quads). Only blocks near the surface are worked out in full."""
    lo, hi, B = np.array(lo, F), np.array(hi, F), 4
    nb = np.ceil((hi - lo) / (vox * B)).astype(int) + 1
    ii = np.stack(np.meshgrid(*[np.arange(n) for n in nb], indexing='ij'), -1).reshape(-1, 3)
    mid = lo + (ii * B + (B - 1) / 2).astype(F) * F(vox)
    dm = f(mid)
    near = np.abs(dm) < vox * B * 1.45
    arr = np.repeat(np.repeat(np.repeat(np.where(dm < 0, -3 * vox, 3 * vox).reshape(nb).astype(F), B, 0), B, 1), B, 2)
    off = np.stack(np.meshgrid(*[np.arange(B)] * 3, indexing='ij'), -1).reshape(-1, 3)
    act = ii[near]
    idx = (act[:, None, :] * B + off[None]).reshape(-1, 3)
    vals = np.concatenate([f(lo + c.astype(F) * F(vox)) for c in np.array_split(idx, max(1, len(idx) // 200000))]) if len(idx) else np.zeros(0, F)
    arr[idx[:, 0], idx[:, 1], idx[:, 2]] = np.clip(vals, -3 * vox, 3 * vox)
    g = openvdb.FloatGrid(3 * vox)
    g.copyFromArray(arr)
    pts, quads = g.convertToQuads(isovalue=0.0)
    P, Q = lo + pts.astype(F) * F(vox), quads.astype(np.int64)
    if not len(P):
        raise RuntimeError('nothing to mesh')
    P = snap(f, P, vox, 2)
    edges = np.concatenate([Q[:, [i, (i + 1) % 4]] for i in range(4)])
    for _ in range(relax):     # even out the quads, then pull them back onto the surface
        s, n = np.zeros_like(P), np.zeros(len(P), F)
        for a, b in ((0, 1), (1, 0)):
            np.add.at(s, edges[:, a], P[edges[:, b]])
            np.add.at(n, edges[:, a], 1)
        P = snap(f, P + (s / n[:, None] - P) * F(0.5), vox, 1)
    N = unit(grad(f, P, vox * 0.5))
    a, b, c = P[Q[:, 0]], P[Q[:, 1]], P[Q[:, 2]]
    if (np.cross(b - a, c - a) * N[Q[:, 0]]).sum() < 0:
        Q = Q[:, ::-1]
    return P, Q


def snap(f, P, vox, times=3):
    for _ in range(times):
        d, g, e = f(P), np.empty_like(P), vox * 0.4
        for i in range(3):
            o = np.zeros(3, F)
            o[i] = e
            g[:, i] = (f(P + o) - d) / F(e)
        step = d[:, None] * g / np.maximum((g * g).sum(1), 0.2)[:, None]
        P = P - np.clip(step, -0.7 * vox, 0.7 * vox)
    return P
