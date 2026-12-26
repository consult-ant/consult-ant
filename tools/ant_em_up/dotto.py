"""DOTTO, the ladybird: a vain heavyweight. A great spotted dome on his back, a black shoulder shield with white patches,
a plated belly, four thick arms, stubby legs, clubbed antennae and a pair of mouth feelers he grooms like a moustache."""
import numpy as np
import sdf as S
from sdf import V, F
from rig import Part
from bug import Eye, along, beads, box_of, curve, foot, hand, hand_frame, mouth_uv, plate, small_hand, spline, step, t3, thorns, tiers, unit

HZ, HY = 1.772, -0.165         # middle of the head
A = np.radians(50)
SH = np.array([0.365, -0.110, 1.420])
EL = SH + np.array([np.sin(A), -0.04, -np.cos(A)]) * 0.290
WR = EL + unit((np.sin(A * 0.90), -0.20, -np.cos(A * 0.90))) * 0.280
FD = unit(WR - EL)
SH2 = np.array([0.325, -0.215, 1.130])
EL2 = SH2 + unit((0.80, -0.25, -0.55)) * 0.180
WR2 = EL2 + unit((0.35, -0.65, -0.62)) * 0.170
FD2 = unit(WR2 - EL2)
HIP, KN, AN = np.array([0.205, -0.030, 0.640]), np.array([0.275, -0.110, 0.370]), np.array([0.268, 0.010, 0.112])
HS = 2.12
H = lambda *p: (p[0], p[1] + HY, p[2] + HZ)
ANT = [H(0.082, -0.120, 0.128), H(0.140, -0.150, 0.215), H(0.205, -0.205, 0.262), H(0.258, -0.290, 0.262)]
MB = H(0.076, -0.165, -0.142)
PB = H(0.028, -0.232, -0.036)
C, R = V(0, 0.030, 1.010), (0.405, 0.330, 0.540)      # belly
DC, DR = V(0, 0.070, 1.030), (0.560, 0.575, 0.650)   # shell

SKELETON = {
    'root': (None, (0, 0, 0), (0, 0, 0.15)),
    'hips': ('root', (0, 0, 0.66), (0, 0, 0.84)),
    'spine': ('hips', (0, 0, 0.84), (0, 0, 1.12)),
    'chest': ('spine', (0, 0, 1.12), (0, 0, 1.52)),
    'neck': ('chest', (0, -0.060, 1.48), (0, -0.120, 1.62)),
    'head': ('neck', (0, -0.120, 1.62), (0, -0.120, 1.96)),
    'ant1_L': ('head', ANT[0], ANT[1]),
    'ant2_L': ('ant1_L', ANT[1], ANT[3]),
    'mand_L': ('head', MB, H(0.012, -0.262, -0.146)),
    'palp_L': ('head', PB, H(0.150, -0.235, -0.050)),
    'clav_L': ('chest', (0.10, -0.04, 1.44), t3(SH)),
    'arm_L': ('clav_L', t3(SH), t3(EL)),
    'fore_L': ('arm_L', t3(EL), t3(WR)),
    'hand_L': ('fore_L', t3(WR), t3(WR + FD * 0.14)),
    'arm2_L': ('chest', t3(SH2), t3(EL2)),
    'fore2_L': ('arm2_L', t3(EL2), t3(WR2)),
    'hand2_L': ('fore2_L', t3(WR2), t3(WR2 + FD2 * 0.10)),
    'thigh_L': ('hips', t3(HIP), t3(KN)),
    'shin_L': ('thigh_L', t3(KN), t3(AN)),
    'foot_L': ('shin_L', t3(AN), (0.272, -0.13, 0.05)),
    'toe_L': ('foot_L', (0.272, -0.13, 0.05), (0.275, -0.32, 0.04)),
    'shell_L': ('chest', (0.060, 0.200, 1.640), (0.300, 0.480, 0.80)),
    'wing_L': ('chest', (0.070, 0.220, 1.580), (0.300, 0.340, 0.70)),
}

# ---------- head: small for his body, set low into the shoulder shield ----------
EYE = Eye(H(0.158, -0.082, 0.034), unit((0.76, -0.64, 0.10)), -8, (0.092, 0.108, 0.066))


def head_shape():
    f = S.egg((0, 0.020, 0.014), (0.205, 0.180, 0.172))
    f = S.union(f, S.egg((0, -0.100, -0.060), (0.150, 0.100, 0.100)), k=0.07)
    f = S.cut(f, S.sym(S.ball((0.082, -0.128, 0.130), 0.021)), 0.012)
    return S.cut(f, S.sym(S.move(EYE.f(0.007), (0, -HY, -HZ))), 0.010)


def lip():                     # a broad pale lip, where the mouth is drawn
    return S.egg((0, -0.150, -0.086), (0.128, 0.088, 0.074), (8, 0, 0))


def marks():                   # ladybirds have a pale mark beside each eye: here a crescent along its inner edge
    e = S.move(EYE.f(0.0), (0, -HY, -HZ))
    ring = S.cut(lambda P: e(P) - F(0.030) + F(0.16) * np.clip(np.abs(P[:, 0]) - F(0.075), 0, 1), S.grow(e, 0.007))
    return S.both(S.grow(head_shape(), 0.0045), S.both(S.sym(ring), lambda P: np.maximum(np.maximum(np.abs(P[:, 0]) - F(0.125), P[:, 1] + F(0.05)), F(-0.045) - P[:, 2])), 0.003)


def mandible():
    return curve([MB, H(0.092, -0.225, -0.158), H(0.066, -0.275, -0.162), H(0.014, -0.292, -0.152)], [0.030, 0.032, 0.024, 0.004], 9, 0.008)


def palp():                    # three joints ending in the hatchet tip real ladybirds have, combed out like a moustache
    p = spline([PB, H(0.074, -0.254, -0.056), H(0.128, -0.226, -0.050), H(0.172, -0.194, 0.000)], 12)
    return S.union(S.chain([t3(q) for q in p[:5]], [0.0150, 0.0185, 0.0205, 0.0200, 0.0165], 0.003), S.chain([t3(q) for q in p[4:8]], [0.0165, 0.0200, 0.0205, 0.0160], 0.003),
                   S.chain([t3(q) for q in p[7:]], [0.0150, 0.0180, 0.0170, 0.0120, 0.0040], 0.003), k=0.002)


def antenna():
    p = spline(ANT, 9)
    return S.union(beads(ANT, [0.0135, 0.0130, 0.0135, 0.0150], 7), S.ball(ANT[0], 0.021), S.egg(t3(p[-1]), (0.034, 0.040, 0.032)), S.ball(t3(p[-2]), 0.024), k=0.005)


# ---------- body ----------
EDGES = tuple(-1.0 + 2 * t for t in (0.0, 0.17, 0.32, 0.47, 0.62, 0.78, 1.02))


def belly():
    e = S.egg(t3(C), R)

    def f(P):
        q = P - C
        u = -(q[:, 2] - 0.06 * (q[:, 0] / 0.4) ** 2) / F(R[2])
        front = step(-q[:, 1], -0.10, 0.06)
        return e(P) - (tiers(u, EDGES, 0.020) * front).astype(F)
    hips = S.sym(S.ball(t3(HIP + V(-0.015, 0.02, 0.03)), 0.112))
    arms = S.sym(S.union(S.ball(t3(SH - V(0.035, -0.02, 0)), 0.084), S.ball(t3(SH2 - V(0.03, -0.02, 0)), 0.054)))
    return S.union(f, hips, arms, k=0.022)


def seams():                   # soft skin showing between the plates
    e = S.egg(t3(C), R)
    line = lambda P: np.min([np.abs(P[:, 2] - C[2] - F(0.06) * (P[:, 0] / F(0.4)) ** 2 + F(a * R[2] + 0.004)) for a in EDGES[1:-1]], 0) * F(0.95)
    return lambda P: np.sqrt(np.maximum(np.abs(e(P) - F(0.006)), 0) ** 2 + line(P) ** 2) - F(0.0125)


def neck():
    return S.union(S.limb((0, -0.020, 1.44), (0, HY + 0.03, 1.74), 0.130, 0.105), *[S.ring((0, -0.055 - 0.026 * i, 1.575 + 0.034 * i), (0, -0.4, 1), 0.118, 0.014) for i in range(3)], k=0.008)


# ---------- shoulder shield ----------
SHIELD = S.union(S.egg((0, 0.060, 1.500), (0.470, 0.375, 0.185)), S.egg((0, 0.120, 1.590), (0.300, 0.250, 0.140)), k=0.08)


def shield_cut(P):             # the notch his head sits in
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    return (np.sqrt((x / 1.12) ** 2 + (y + 0.150) ** 2) - (0.200 + 0.30 * np.clip(z - 1.55, -0.1, 0.3))).astype(F)


def shield():
    f = S.both(S.shell(SHIELD, 0.040), lambda P: 1.450 + 0.16 * np.clip(P[:, 1], -0.3, 0.4) - P[:, 2], 0.018)
    return S.cut(f, shield_cut, 0.020)


def patches():
    f = S.both(S.shell(SHIELD, 0.050), S.sym(S.egg((0.330, -0.150, 1.530), (0.125, 0.140, 0.100))), 0.006)
    return S.cut(S.both(f, lambda P: 1.468 + 0.16 * np.clip(P[:, 1], -0.3, 0.4) - P[:, 2], 0.012), lambda P: shield_cut(P) - F(0.016), 0.010)


# ---------- the shell ----------
DOME = S.egg(t3(DC), DR)


def rim(P):                    # negative on the part of the dome the wing cases cover: open at the front, more so by the legs
    z = P[:, 2]
    return (-0.010 + 0.55 * np.clip(0.95 - z, 0, 0.6) ** 1.3 + 0.9 * np.clip(z - 1.20, 0, 0.5) ** 1.6 - P[:, 1]).astype(F)


def half(P, g=0.005):
    return F(g) - P[:, 0]


def shell_part():
    f = S.both(S.shell(DOME, 0.032), lambda P: np.maximum(rim(P), P[:, 2] - 1.600), 0.016)
    f = S.both(f, half, 0.012)
    return S.cut(f, lambda P: np.sqrt((P[:, 0] / 0.7) ** 2 + (P[:, 2] - 0.340) ** 2) - F(0.140), 0.025)


def spots():                   # three on each wing case and one across the join makes seven
    out = []
    for d, r in (((0.0, 0.84, 0.54), 0.088), ((0.74, 0.52, 0.34), 0.098), ((0.88, 0.42, -0.24), 0.092), ((0.40, 0.88, -0.24), 0.104)):
        d = np.array(d) / np.linalg.norm(d)
        out.append(S.ball(t3(DC + d * np.array(DR)), r))
    f = S.both(S.shell(DOME, 0.040), S.union(*out), 0.003)
    return S.both(S.both(f, half, 0.005), lambda P: np.maximum(np.maximum(rim(P) + F(0.012), P[:, 2] - 1.595), -DOME(P)), 0.004)


NU, NV = 56, 26
WING_UV = np.stack(np.meshgrid(np.linspace(0, 1, NU), np.linspace(-1, 1, NV), indexing='ij'), -1).reshape(-1, 2)


def wing():                    # a flat sheet, folded away under the shell until he flies
    u, v = WING_UV[:, 0], WING_UV[:, 1]
    mid = spline([(0.070, 0.240, 1.520), (0.150, 0.350, 1.300), (0.230, 0.430, 1.000), (0.270, 0.440, 0.660), (0.262, 0.390, 0.390)], NU).repeat(NV, 0)
    w = 0.290 * np.sin(np.pi * np.clip(u * 0.86 + 0.10, 0, 1)) ** 0.62 * (0.45 + 0.75 * u) * np.where(v > 0, 1.0, 0.72)
    P = mid + np.stack([v * w, 0.026 * np.cos(v * 9 + u * 3) * u - 0.05 * v * v * u, np.zeros(len(u))], 1)
    i = np.arange((NU - 1) * NV).reshape(NU - 1, NV)[:, :-1].ravel()
    return P.astype(np.float32), np.stack([i, i + 1, i + NV + 1, i + NV], 1)


def veins(P, N):
    u, v = WING_UV[:, 0], WING_UV[:, 1]
    rays = np.min([np.abs(v - k * (0.25 + 0.75 * u)) for k in (-0.95, -0.55, -0.15, 0.25, 0.62, 0.95)], 0)
    bars = np.min([np.abs(u - k - 0.06 * np.abs(v)) for k in (0.42, 0.68)], 0) * 2.2
    return np.clip(1 - np.minimum(rays, bars) / 0.075, 0, 1)


def parts():
    HM, HM2 = hand_frame(FD), hand_frame(FD2)
    side = unit(np.cross((0, 1, 0), FD)) * -1
    back = unit((0.30, 1.0, 0.25))
    g = lambda f: S.move(f, t3(WR), HM, HS)
    m2 = lambda f: S.move(f, t3(WR2), HM2, 1.60)
    fbox = box_of(AN, (AN[0], AN[1] - 0.40, 0.0), pad=0.14)
    tar, hooks = foot(AN, 1.42)
    pad, pins = small_hand(1.05)
    leg = unit(AN - KN)
    L = [
        Part('head', S.move(head_shape(), (0, HY, HZ)), H(-0.24, -0.26, -0.20), H(0.24, 0.22, 0.21), 0.0100, 'head', 'head', keep=0.75, ao=0.5),
        Part('lip', S.move(lip(), (0, HY, HZ)), H(-0.15, -0.27, -0.18), H(0.15, -0.04, 0.02), 0.0075, 'lip', 'head', uv=mouth_uv(HY - 0.110, HZ - 0.110, 0.118, 0.226, 0.1554), keep=0.6, ao=0.5),
        Part('marks', S.move(marks(), (0, HY, HZ)), H(-0.09, -0.26, 0.01), H(0.09, -0.08, 0.13), 0.0050, 'white', 'head', keep=0.35, ao=0.5),
        Part('eye', EYE.f(), *EYE.box(), 0.0088, 'eye', 'head', uv=EYE.uv, mirror=True, keep=0.5, ao=0.25),
        Part('mandible', mandible(), *box_of(MB, H(0.0, -0.30, -0.16), H(0.10, -0.23, -0.16), pad=0.045), 0.0062, 'horn', 'mand_L', mirror=True, keep=0.5, tint=lambda P, N: step(along(MB, H(0.014, -0.292, -0.152))(P), 0.55, 1.0)),
        Part('palp', palp(), *box_of(PB, H(0.18, -0.18, -0.02), H(0.08, -0.25, -0.09), pad=0.035), 0.0056, 'palp', 'palp_L', mirror=True, keep=0.5, tint=lambda P, N: step(along(PB, H(0.176, -0.176, -0.030))(P), 0.45, 0.95)),
        Part('antenna', antenna(), *box_of(*ANT, pad=0.06), 0.0064, 'palp', ['ant1_L', 'ant2_L'], mirror=True, keep=0.55, tint=lambda P, N: step(along(ANT[0], ANT[3])(P), 0.60, 0.92)),
        Part('neck', neck(), (-0.17, -0.31, 1.30), (0.17, 0.14, 1.87), 0.0110, 'neck', ['neck', 'head', 'chest'], keep=0.3),
        Part('belly', belly(), (-0.55, -0.38, 0.42), (0.55, 0.42, 1.60), 0.0140, 'belly', ['hips', 'spine', 'chest'], sharp=4, keep=0.55, ao=0.8),
        Part('seams', S.both(seams(), S.plane((0, 0.12, 0), (0, 1, 0))), (-0.45, -0.38, 0.50), (0.45, 0.14, 1.50), 0.0100, 'skin', ['hips', 'spine', 'chest'], sharp=4, keep=0.4, ao=0.3),
        Part('shield', shield(), (-0.51, -0.36, 1.35), (0.51, 0.47, 1.77), 0.0115, 'black', 'chest', keep=0.35),
        Part('patches', patches(), (-0.51, -0.36, 1.38), (0.51, 0.08, 1.70), 0.0084, 'white', 'chest', keep=0.35),
        Part('shell', shell_part(), (-0.03, -0.08, 0.34), (0.61, 0.69, 1.66), 0.0128, 'shell', 'shell_L', mirror=True, keep=0.35),
        Part('spots', spots(), (-0.03, -0.04, 0.60), (0.63, 0.71, 1.66), 0.0100, 'black', 'shell_L', mirror=True, keep=0.4),
        Part('wing', wing(), (-0.12, 0.10, 0.30), (0.60, 0.50, 1.70), 0.0078, 'wing', 'wing_L', mirror=True, node='flight_L', tint=veins, ao=0),
        # fighting arms
        Part('femur1', plate(SH, EL, [0.054, 0.082, 0.084, 0.066, 0.048]), *box_of(SH, EL, pad=0.13), 0.0112, 'black', 'arm_L', mirror=True, keep=0.5),
        Part('elbow', S.union(S.ball(t3(EL), 0.055), S.ball(t3(SH + (EL - SH) * 0.03), 0.070)), *box_of(SH, EL, pad=0.10), 0.0105, 'skin', 'arm_L', mirror=True, keep=0.4),
        Part('tibia1', S.union(plate(EL + FD * 0.016, WR, [0.050, 0.082, 0.106, 0.102, 0.068]), S.ring(t3(WR - FD * 0.016), t3(FD), 0.066, 0.016), k=0.010), *box_of(EL, WR, pad=0.14), 0.0112, 'black', 'fore_L', mirror=True, keep=0.5),
        Part('thorn1', thorns(EL, WR, side, ((0.34, 0.092), (0.60, 0.108)), 0.056, 0.0200), *box_of(EL, WR, pad=0.18), 0.0080, 'horn', 'fore_L', mirror=True, keep=0.35, tint=lambda P, N: np.full(len(P), 0.8)),
        # the middle pair
        Part('femur2', plate(SH2, EL2, [0.044, 0.056, 0.050, 0.040]), *box_of(SH2, EL2, pad=0.08), 0.0092, 'black', 'arm2_L', mirror=True, keep=0.45),
        Part('elbow2', S.ball(t3(EL2), 0.042), *box_of(EL2, pad=0.06), 0.0090, 'skin', 'arm2_L', mirror=True, keep=0.4),
        Part('tibia2', plate(EL2 + FD2 * 0.01, WR2, [0.036, 0.048, 0.050, 0.036]), *box_of(EL2, WR2, pad=0.08), 0.0090, 'black', 'fore2_L', mirror=True, keep=0.45),
        Part('paw2', m2(pad), *box_of(WR2, WR2 + FD2 * 0.12, pad=0.08), 0.0084, 'tarsus', 'hand2_L', mirror=True, keep=0.4),
        Part('pins2', m2(pins), *box_of(WR2, WR2 + FD2 * 0.16, pad=0.09), 0.0066, 'claw', 'hand2_L', mirror=True, keep=0.4),
        # legs
        Part('femur3', plate(HIP, KN, [0.084, 0.112, 0.106, 0.074]), *box_of(HIP, KN, pad=0.13), 0.0118, 'black', 'thigh_L', mirror=True, keep=0.5),
        Part('knee', S.ball(t3(KN), 0.076), *box_of(KN, pad=0.10), 0.0110, 'skin', 'thigh_L', mirror=True, keep=0.4),
        Part('tibia3', S.union(plate(KN + (AN - KN) * 0.04, AN, [0.068, 0.092, 0.086, 0.068]), S.ring(t3(KN + (AN - KN) * 0.88), t3(leg), 0.066, 0.016), k=0.010), *box_of(KN, AN, pad=0.13), 0.0112, 'black', 'shin_L', mirror=True, keep=0.5),
        Part('thorn3', thorns(KN, AN, back, ((0.30, 0.092), (0.58, 0.088)), 0.056, 0.0200), *box_of(KN, AN, pad=0.17), 0.0080, 'horn', 'shin_L', mirror=True, keep=0.35, tint=lambda P, N: np.full(len(P), 0.8)),
        Part('tarsus', tar, *fbox, 0.0104, 'tarsus', ['foot_L', 'toe_L'], mirror=True, keep=0.5, sharp=8),
        Part('hooks', hooks, *fbox, 0.0080, 'claw', ['foot_L', 'toe_L'], mirror=True, keep=0.4, sharp=8),
    ]
    for s in ('fist', 'open', 'claw'):
        p, c = hand(s, 1.06)
        b = box_of(WR, WR + FD * 0.28, pad=0.21)
        L.append(Part('hand_' + s, g(p), *b, 0.0102, 'tarsus', 'hand_L', mirror=True, node=s + '_L', keep=0.5))
        L.append(Part('nails_' + s, g(c), *b, 0.0080, 'claw', 'hand_L', mirror=True, node=s + '_L', keep=0.4))
    return L
