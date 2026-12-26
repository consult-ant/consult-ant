"""Insect anatomy shared by both fighters: jointed legs, claws, feet, compound eyes, mandibles and antennae.

Every leg is made of stiff plates that meet at ball joints, so nothing has to bend like skin.
"""
import numpy as np
import sdf as S
from sdf import V, F

t3 = lambda a: tuple(float(x) for x in a)
unit = lambda a: np.array(a, float) / np.linalg.norm(a)


def spline(pts, n):            # a smooth curve through every point
    p = np.array(pts, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for u in np.linspace(0, len(pts) - 1, n):
        i = min(int(u), len(pts) - 2)
        f = u - i
        a, b, c, d = p[i:i + 4]
        out.append(0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
    return np.array(out)


def curve(pts, rs, n=10, k=0.004):   # a tapering tube along a smooth curve
    p = spline(pts, n)
    r = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(rs)), rs)
    return S.chain([t3(q) for q in p], [float(x) for x in r], k)


def box_of(*pts, pad=0.1):
    p = np.array(pts, float)
    return p.min(0) - pad, p.max(0) + pad


def hand_frame(d):             # hand space to world: its -z runs along the forearm and its +x is the back of the hand
    z = -unit(d)
    x = unit(np.cross((0, 1, 0), z))
    return np.stack([x, np.cross(z, x), z], 1).astype(np.float32)


# ---------- plates ----------
def plate(a, b, rs):   # one stiff leg segment: radii spread evenly from a to b
    a, b = np.array(a, float), np.array(b, float)
    t = np.linspace(0, 1, 11)
    r = spline([(u, v, 0) for u, v in zip(np.linspace(0, 1, len(rs)), rs)], 11)[:, 1]
    return S.chain([t3(a + (b - a) * u) for u in t], [float(v) for v in r], 0.006)


def thorns(a, b, side, at, size, r=0.010):   # the row of spines along a shin
    a, b, side = np.array(a, float), np.array(b, float), np.array(side, float)
    d = unit(b - a)
    out = []
    for t, base in at:
        p = a + (b - a) * t + side * base * 0.7
        q = p + side * size + d * size * 0.75
        out.append(S.limb(t3(p), t3(q), r, 0.0016))
    return S.union(*out)


def along(a, b):               # tint helper: 0 at a, 1 at b
    a, b = V(*a), V(*b)
    return lambda P: ((P - a) @ (b - a)) / F(((b - a) ** 2).sum())


def step(x, lo, hi):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def tiers(u, edges, lift):     # overlapping plates: each swells towards its back edge, then drops to the next
    out = np.zeros(len(u), F)
    for a, b in zip(edges[:-1], edges[1:]):
        t = np.clip((u - a) / (b - a), 0, 1)
        out += np.where((u >= a) & (u < b), step(t, 0.0, 0.75) * step(1 - t, 0.0, 0.10), 0)
    return (out * lift).astype(F)


# ---------- claws ----------
def digit(y, z, curl, l, r, spread, claw, x=0.0, toward=(0.0, 0.0)):
    p, a = np.array([x, y, z]), 0.0
    segs, hook = [], []
    for c, k in zip(curl[:-1], l):
        a += np.radians(c)
        q = p + np.array([-np.sin(a), spread * np.cos(a), -np.cos(a)]) * k
        segs.append((p, q))
        p = q
    parts = [S.limb(t3(p0 + (p1 - p0) * 0.10), t3(p1 - (p1 - p0) * 0.10), r * (1.02 - 0.07 * i), r * (1.10 - 0.07 * i)) for i, (p0, p1) in enumerate(segs)]
    pts = [p]
    for i in range(5):
        a += np.radians(curl[-1] if i else curl[-1] * 0.5)
        p = p + np.array([-np.sin(a), spread * np.cos(a) * 0.6, -np.cos(a)]) * claw / 5
        pts.append(p)
    hook = S.chain([t3(q) for q in pts], [r * 0.86, r * 0.80, r * 0.66, r * 0.47, r * 0.26, 0.0016], 0.002)
    return S.union(*parts, k=0.0022), hook


HANDS = {                      # curl per joint, spread of the three claws, thumb curl
    'fist': dict(c=[(80, 86, 24)] * 3, s=(0.0, 0.0, 0.0)),
    'open': dict(c=[(4, 10, 9), (-4, 8, 8), (6, 12, 10)], s=(-0.42, 0.02, 0.44)),
    'claw': dict(c=[(20, 34, 14), (14, 32, 14), (22, 36, 14)], s=(-0.26, 0.0, 0.28)),
}


def hand(shape, k=1.0):
    """Three chunky claws and a thumb claw. Returns the plates and the hooks. k is thickness."""
    H = HANDS[shape]
    r = 0.0188 * k
    ys = (-0.0335 * k, 0.0, 0.0335 * k)
    fs = [digit(y, -0.074, c, (0.046, 0.037), r, s, 0.056) for y, c, s in zip(ys, H['c'], H['s'])]
    palm = S.union(S.egg((0.002, 0, -0.046), (0.031 * k, 0.051 * k, 0.045)), S.limb((0, 0, 0.012), (0, 0, -0.03), 0.026 * k, 0.030 * k), k=0.02)
    if shape == 'fist':
        th = S.chain([(-0.008, -0.040 * k, -0.030), (-0.030 * k, -0.058 * k, -0.060), (-0.060 * k, -0.040 * k, -0.084)], [r, r * 1.02, r * 0.92], 0.003)
        nail = S.chain([(-0.060 * k, -0.040 * k, -0.084), (-0.068 * k, -0.020 * k, -0.090), (-0.066 * k, 0.004, -0.092)], [r * 0.80, r * 0.55, 0.002], 0.002)
    else:
        o = shape == 'open'
        a, b, c = (-0.008, -0.040 * k, -0.022), (-0.020, -0.078 * k, -0.044) if o else (-0.036, -0.070 * k, -0.042), (-0.026, -0.106 * k, -0.076) if o else (-0.064, -0.074 * k, -0.074)
        d, e = (-0.034, -0.116 * k, -0.104) if o else (-0.084, -0.066 * k, -0.098), (-0.052, -0.114 * k, -0.130) if o else (-0.100, -0.050 * k, -0.112)
        th, nail = S.chain([a, b, c], [r, r * 1.02, r * 0.92], 0.003), S.chain([c, d, e], [r * 0.80, r * 0.55, 0.0016], 0.002)
    knuckles = S.union(*[S.ball((0.010 * k, y, -0.074), r * 1.12) for y in ys], k=0.003)
    return S.union(S.union(palm, knuckles, k=0.008), *[f[0] for f in fs], th, k=0.0035), S.union(*[f[1] for f in fs], nail)


def small_hand(k=1.0):         # the middle pair of legs end in a simple two-claw pincer
    pad = S.union(S.egg((0, 0, -0.028), (0.024 * k, 0.030 * k, 0.032)), S.limb((0, 0, 0.01), (0, 0, -0.02), 0.018 * k, 0.020 * k), k=0.01)
    a = S.chain([(0, -0.012 * k, -0.046), (-0.004, -0.030 * k, -0.074), (-0.018, -0.026 * k, -0.104)], [0.0140 * k, 0.0100 * k, 0.0016], 0.002)
    b = S.chain([(0, 0.012 * k, -0.046), (-0.004, 0.028 * k, -0.072), (-0.018, 0.022 * k, -0.098)], [0.0140 * k, 0.0100 * k, 0.0016], 0.002)
    return pad, S.union(a, b)


def foot(an, k=1.0):
    """A tarsus: four beads flat on the ground, two hooks in front and a spur behind."""
    x, y = float(an[0]), float(an[1])
    beads = S.union(S.ball((x, y, float(an[2])), 0.043 * k), S.egg((x, y - 0.020 * k, 0.050 * k), (0.052 * k, 0.060 * k, 0.048 * k)),
                    S.egg((x + 0.003, y - 0.098 * k, 0.043 * k), (0.051 * k, 0.043 * k, 0.041 * k)), S.egg((x + 0.005, y - 0.160 * k, 0.037 * k), (0.046 * k, 0.035 * k, 0.035 * k)), k=0.004)
    beads = S.both(beads, S.plane((0, 0, 0.004), (0, 0, -1)), 0.012)
    hooks = [S.chain([(x + 0.005 + s * 0.020 * k, y - 0.172 * k, 0.034 * k), (x + 0.005 + s * 0.044 * k, y - 0.216 * k, 0.046 * k), (x + 0.005 + s * 0.052 * k, y - 0.256 * k, 0.030 * k), (x + 0.005 + s * 0.046 * k, y - 0.276 * k, 0.005)], [0.0210 * k, 0.0185 * k, 0.0115 * k, 0.0022], 0.004) for s in (1, -1)]
    spur = S.chain([(x, y + 0.030 * k, 0.046 * k), (x, y + 0.066 * k, 0.040 * k), (x, y + 0.090 * k, 0.006)], [0.018 * k, 0.013 * k, 0.002], 0.003)
    return beads, S.union(*hooks, spur)


# ---------- faces ----------
class Eye:
    """A big compound eye. The picture on it is drawn by the game: u runs away from the nose, v runs up, both -1..1."""

    def __init__(self, c, n, tilt, r):
        self.c, self.r = np.array(c, float), r
        t = np.radians(tilt)
        self.M = S.frame(V(0, 0, 1) * np.cos(t) + np.cross(n, (0, 0, 1)) * np.sin(t), n)

    def f(self, more=0.0):
        return S.move(S.egg((0, 0, 0), tuple(v + more for v in self.r)), t3(self.c), self.M)

    def uv(self, P):
        q = (P - self.c.astype(F)) @ self.M
        return np.stack([q[:, 0] / self.r[0] * 0.5 + 0.5, q[:, 1] / self.r[1] * 0.5 + 0.5], 1)

    def box(self, pad=0.02):
        m = max(self.r) + pad
        return self.c - m, self.c + m


def mouth_uv(cy, cz, R, w, h): # the muzzle unrolled from a cylinder, so the drawn mouth wraps round it
    def g(P):
        th = np.arctan2(P[:, 0], -(P[:, 1] - cy)) * R
        return np.stack([th / w + 0.5, np.where(P[:, 1] < cy, (P[:, 2] - cz) / h + 0.5, 5.0)], 1)
    return g


def beads(pts, rs, n, k=0.002):   # an antenna's string of short segments
    p = spline(pts, n)
    r = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(rs)), rs)
    d = np.gradient(p, axis=0)
    out = [S.limb(t3(q - v * 0.30), t3(q + v * 0.34), float(a * 0.80), float(a * 1.06)) for q, v, a in zip(p, d, r)]
    return S.union(*out, S.chain([t3(q) for q in p], [float(a * 0.72) for a in r], 0.002), k=k)
