"""ANTON, the ant: a scrappy amber wood ant who fights standing up. Three body parts, four arms, two legs, a big heart-shaped
head with elbowed antennae and toothed mandibles, and a striped gaster that swings like a tail."""
import numpy as np
import sdf as S
from sdf import V, F
from rig import Part
from bug import Eye, along, beads, box_of, curve, digit, foot, hand, hand_frame, mouth_uv, plate, small_hand, step, t3, thorns, tiers, unit

HZ = 1.462                     # middle of the head
A = np.radians(46)
SH = np.array([0.146, -0.050, 1.098])
EL = SH + np.array([np.sin(A), 0.0, -np.cos(A)]) * 0.270
WR = EL + unit((np.sin(A * 0.94), -0.18, -np.cos(A * 0.94))) * 0.268
FD = unit(WR - EL)
SH2 = np.array([0.104, -0.062, 0.955])
EL2 = SH2 + unit((0.80, -0.10, -0.62)) * 0.165
WR2 = EL2 + unit((0.55, -0.55, -0.62)) * 0.165
FD2 = unit(WR2 - EL2)
HIP, KN, AN = np.array([0.096, 0.030, 0.760]), np.array([0.290, -0.150, 0.590]), np.array([0.225, 0.020, 0.090])
GA = np.array([0.0, 0.245, 0.800])                 # the gaster starts here and runs back and down
GD = unit((0, 0.86, -0.50))
GM = S.frame((0, 0.5, 0.86), t3(GD))
GR = (0.186, 0.176, 0.275)
GC = GA + GD * 0.245
HS = 1.52                      # hand size
H = lambda *p: (p[0], p[1], p[2] + HZ)
ANT = [H(0.056, -0.196, 0.128), H(0.112, -0.215, 0.262), H(0.168, -0.180, 0.405), H(0.200, -0.300, 0.452), H(0.226, -0.415, 0.408), H(0.240, -0.490, 0.330)]
MB = H(0.098, -0.190, -0.128)  # mandible hinge

SKELETON = {
    'root': (None, (0, 0, 0), (0, 0, 0.15)),
    'hips': ('root', (0, 0.02, 0.80), (0, 0.02, 0.90)),
    'spine': ('hips', (0, 0.02, 0.90), (0, 0.01, 1.02)),
    'chest': ('spine', (0, 0.01, 1.02), (0, 0.0, 1.22)),
    'neck': ('chest', (0, -0.01, 1.19), (0, 0.0, 1.32)),
    'head': ('neck', (0, 0.0, 1.32), (0, 0.0, 1.70)),
    'ant1_L': ('head', ANT[0], ANT[2]),
    'ant2_L': ('ant1_L', ANT[2], ANT[5]),
    'mand_L': ('head', MB, H(0.02, -0.36, -0.19)),
    'clav_L': ('chest', (0.04, -0.02, 1.10), t3(SH)),
    'arm_L': ('clav_L', t3(SH), t3(EL)),
    'fore_L': ('arm_L', t3(EL), t3(WR)),
    'hand_L': ('fore_L', t3(WR), t3(WR + FD * 0.12)),
    'arm2_L': ('chest', t3(SH2), t3(EL2)),
    'fore2_L': ('arm2_L', t3(EL2), t3(WR2)),
    'hand2_L': ('fore2_L', t3(WR2), t3(WR2 + FD2 * 0.08)),
    'thigh_L': ('hips', t3(HIP), t3(KN)),
    'shin_L': ('thigh_L', t3(KN), t3(AN)),
    'foot_L': ('shin_L', t3(AN), (0.228, -0.09, 0.04)),
    'toe_L': ('foot_L', (0.228, -0.09, 0.04), (0.230, -0.24, 0.03)),
    'abd1': ('hips', (0, 0.140, 0.830), t3(GA)),
    'abd2': ('abd1', t3(GA), t3(GC)),
    'abd3': ('abd2', t3(GC), t3(GA + GD * 0.52)),
}

# ---------- head: broad and heart-shaped at the back, narrowing to the jaws ----------
EYE = Eye(H(0.150, -0.112, 0.048), unit((0.74, -0.66, 0.14)), -10, (0.092, 0.116, 0.070))


def head_shape():
    f = S.egg((0, 0.020, 0.040), (0.196, 0.185, 0.168))
    f = S.union(f, S.sym(S.egg((0.094, 0.070, 0.108), (0.104, 0.112, 0.100))), k=0.05)
    f = S.union(f, S.egg((0, -0.105, -0.050), (0.146, 0.130, 0.112)), k=0.09)
    f = S.union(f, S.sym(S.egg((0.098, -0.125, -0.100), (0.056, 0.080, 0.054))), k=0.05)
    f = S.union(f, S.egg((0, -0.170, -0.085), (0.104, 0.092, 0.068)), k=0.035)                     # the plate above the jaws
    f = S.cut(f, S.chain([(0, 0.21, 0.13), (0, 0.10, 0.232), (0, 0.02, 0.232)], [0.010, 0.010, 0.002], 0.02), 0.030)
    f = S.cut(f, S.sym(S.ball((0.056, -0.205, 0.128), 0.021)), 0.012)                               # antenna sockets
    return S.cut(f, S.sym(S.move(EYE.f(0.007), (0, 0, -HZ))), 0.010)


def head_tint(P, N):           # a pale mask over the muzzle
    q = P - V(0, 0, HZ)
    m = np.sqrt((q[:, 0] / 0.118) ** 2 + ((q[:, 2] + 0.090) / 0.080) ** 2 + ((q[:, 1] + 0.235) / 0.125) ** 2)
    return 1 - step(m, 0.72, 1.12)


JAW = [MB, H(0.142, -0.250, -0.158), H(0.116, -0.335, -0.192), H(0.022, -0.385, -0.184)]


def mandible():                # broad at the hinge, hooked at the tip
    return S.union(curve(JAW, [0.034, 0.035, 0.028, 0.004], 11, 0.01), S.egg(H(0.100, -0.268, -0.165), (0.030, 0.056, 0.022), (12, 0, 10)), k=0.025)


def teeth():
    return S.union(*[S.limb(H(x, y, z), H(x - 0.052, y - dy, z - 0.004), 0.0155, 0.0020) for x, y, z, dy in ((0.084, -0.340, -0.190, 0.010), (0.082, -0.300, -0.180, 0.002), (0.074, -0.262, -0.168, -0.006))])


def scape():                   # the long first joint of the antenna
    return S.union(S.ball(ANT[0], 0.0215), curve(ANT[:3], [0.0125, 0.0135, 0.0185], 8), S.ball(ANT[2], 0.0205), k=0.006)


def whip():
    return beads(ANT[2:], [0.0150, 0.0165, 0.0185, 0.0205], 9)


# ---------- thorax ----------
def thorax():
    f = S.egg((0, 0.010, 1.115), (0.128, 0.146, 0.112), (14, 0, 0))                                 # three beads in a gentle S, not a chest and hips
    f = S.union(f, S.egg((0, 0.022, 0.962), (0.099, 0.108, 0.086), (-6, 0, 0)), k=0.010)
    f = S.union(f, S.egg((0, 0.060, 0.812), (0.104, 0.124, 0.098), (-22, 0, 0)), k=0.010)
    return f


def thorax_tint(P, N):
    return 0.55 * step(-N[:, 1], 0.35, 1.0) * (1 - step(np.abs(P[:, 0]), 0.03, 0.09))                # a little paler underneath


def spikes():                  # the pair of spines on an ant's back
    return S.sym(S.chain([(0.050, 0.130, 0.865), (0.072, 0.215, 0.925), (0.078, 0.262, 1.010)], [0.028, 0.017, 0.0020], 0.008))


def neck():
    return S.union(S.limb((0, -0.005, 1.15), (0, 0.0, 1.38), 0.050, 0.050), S.ring((0, -0.003, 1.242), (0, 0, 1), 0.049, 0.011), S.ring((0, -0.002, 1.274), (0, 0, 1), 0.049, 0.011), k=0.006)


# ---------- waist and gaster ----------
def petiole():                 # the bead that makes an ant an ant
    return S.union(S.limb((0, 0.130, 0.820), (0, 0.262, 0.796), 0.032, 0.036), S.egg((0, 0.205, 0.850), (0.050, 0.030, 0.062), (-18, 0, 0)), k=0.012)


EDGES = (-1.02, -0.52, -0.10, 0.32, 0.68, 1.02)


def gaster():
    e = S.egg((0, 0, 0), GR)

    def f(q):
        return e(q) - tiers(q[:, 2] / F(GR[2]), EDGES, 0.013)
    return S.move(f, t3(GC), GM)


def gaster_tint(P, N):         # copper by the waist, fading to near black. No stripes: those belong to wasps
    return 1 - step(((P - V(*GC)) @ GM)[:, 2] / GR[2], -1.0, -0.15)


# ---------- limbs ----------
def parts():
    HM, HM2 = hand_frame(FD), hand_frame(FD2)
    side = unit(np.cross((0, 1, 0), FD)) * -1
    g = lambda f: S.move(f, t3(WR), HM, HS)
    fbox = box_of(AN, (AN[0], AN[1] - 0.32, 0.0), pad=0.12)
    tar, hooks = foot(AN, 1.06)
    arm_end, shin_end = along(EL, WR), along(KN, AN)
    back = unit((0.35, 1.0, 0.25))
    L = [
        Part('head', S.move(head_shape(), (0, 0, HZ)), H(-0.23, -0.30, -0.20), H(0.23, 0.24, 0.26), 0.0098, 'head', 'head', uv=mouth_uv(-0.150, HZ - 0.092, 0.108, 0.196, 0.1348), tint=head_tint, keep=0.9, ao=0.55),
        Part('eye', EYE.f(), *EYE.box(), 0.0088, 'eye', 'head', uv=EYE.uv, mirror=True, keep=0.5, ao=0.25),
        Part('mandible', mandible(), H(-0.01, -0.42, -0.24), H(0.21, -0.12, -0.07), 0.0068, 'horn', 'mand_L', mirror=True, keep=0.55, tint=lambda P, N: 0.9 * step(along(MB, H(0.03, -0.385, -0.184))(P), 0.40, 1.0)),
        Part('teeth', teeth(), H(-0.02, -0.39, -0.22), H(0.13, -0.22, -0.13), 0.0046, 'claw', 'mand_L', mirror=True, keep=0.4),
        Part('scape', scape(), *box_of(*ANT[:3], pad=0.04), 0.0060, 'dark', 'ant1_L', mirror=True, keep=0.8),
        Part('whip', whip(), *box_of(*ANT[2:], pad=0.05), 0.0060, 'dark', 'ant2_L', mirror=True, keep=0.8, tint=lambda P, N: step(along(ANT[2], ANT[5])(P), 0.30, 0.95)),
        Part('neck', neck(), (-0.10, -0.10, 1.11), (0.10, 0.10, 1.42), 0.0090, 'dark', ['neck', 'head', 'chest'], keep=0.5),
        Part('thorax', thorax(), (-0.25, -0.19, 0.70), (0.25, 0.19, 1.29), 0.0100, 'amber', ['hips', 'spine', 'chest'], tint=thorax_tint, sharp=5, keep=0.7, ao=0.8),
        Part('spikes', spikes(), (-0.13, 0.08, 0.81), (0.13, 0.30, 1.05), 0.0072, 'horn', 'hips', keep=0.4, tint=lambda P, N: step(P[:, 2], 0.90, 1.00)),
        Part('petiole', petiole(), (-0.09, 0.07, 0.72), (0.09, 0.32, 0.94), 0.0080, 'amber', ['hips', 'abd1'], keep=0.5),
        Part('gaster', gaster(), *box_of(GA, GA + GD * 0.6, pad=0.24), 0.0108, 'gaster', ['abd1', 'abd2', 'abd3'], tint=gaster_tint, sharp=3, keep=0.85),
        # fighting arms
        Part('femur1', plate(SH, EL, [0.026, 0.045, 0.047, 0.034, 0.026]), *box_of(SH, EL, pad=0.09), 0.0088, 'amber', 'arm_L', mirror=True, keep=0.5),
        Part('elbow', S.union(S.ball(t3(EL), 0.031), S.ball(t3(SH), 0.047)), *box_of(SH, EL, pad=0.07), 0.0082, 'dark', 'arm_L', mirror=True, keep=0.4),
        Part('tibia1', plate(EL + FD * 0.012, WR, [0.026, 0.032, 0.041, 0.049, 0.038]), *box_of(EL, WR, pad=0.09), 0.0086, 'plate', 'fore_L', mirror=True, keep=0.5, tint=lambda P, N: 1 - step(arm_end(P), 0.0, 0.55)),
        Part('thorn1', thorns(EL, WR, side, ((0.30, 0.034), (0.50, 0.042), (0.70, 0.048)), 0.056, 0.0125), *box_of(EL, WR, pad=0.13), 0.0062, 'claw', 'fore_L', mirror=True, keep=0.35),
        # the middle pair
        Part('femur2', S.union(plate(SH2, EL2, [0.022, 0.031, 0.028, 0.021]), S.ball(t3(EL2), 0.023), S.ball(t3(SH2), 0.032)), *box_of(SH2, EL2, pad=0.06), 0.0076, 'amber', 'arm2_L', mirror=True, keep=0.45),
        Part('tibia2', plate(EL2 + FD2 * 0.01, WR2, [0.020, 0.024, 0.027, 0.021]), *box_of(EL2, WR2, pad=0.06), 0.0074, 'plate', 'fore2_L', mirror=True, keep=0.45),
        # legs
        Part('femur3', plate(HIP, KN, [0.034, 0.064, 0.070, 0.046, 0.032]), *box_of(HIP, KN, pad=0.10), 0.0098, 'amber', 'thigh_L', mirror=True, keep=0.5),
        Part('knee', S.union(S.ball(t3(KN), 0.038), S.ball(t3(HIP), 0.056)), *box_of(HIP, KN, pad=0.07), 0.0088, 'dark', 'thigh_L', mirror=True, keep=0.4),
        Part('tibia3', plate(KN + (AN - KN) * 0.02, AN, [0.032, 0.037, 0.033, 0.035, 0.042]), *box_of(KN, AN, pad=0.09), 0.0092, 'plate', 'shin_L', mirror=True, keep=0.5, tint=lambda P, N: 1 - step(shin_end(P), 0.0, 0.50)),
        Part('thorn3', thorns(KN, AN, back, ((0.24, 0.036), (0.42, 0.034), (0.60, 0.034), (0.77, 0.036)), 0.060, 0.0125), *box_of(KN, AN, pad=0.13), 0.0066, 'claw', 'shin_L', mirror=True, keep=0.35),
        Part('tarsus', tar, *fbox, 0.0084, 'plate', ['foot_L', 'toe_L'], mirror=True, keep=0.5, sharp=8),
        Part('hooks', hooks, *fbox, 0.0066, 'claw', ['foot_L', 'toe_L'], mirror=True, keep=0.4, sharp=8),
    ]
    pad, pins = small_hand(1.0)
    m2 = lambda f: S.move(f, t3(WR2), HM2, 1.25)
    L += [Part('paw2', m2(pad), *box_of(WR2, WR2 + FD2 * 0.10, pad=0.06), 0.0070, 'plate', 'hand2_L', mirror=True, keep=0.4),
          Part('pins2', m2(pins), *box_of(WR2, WR2 + FD2 * 0.12, pad=0.07), 0.0056, 'claw', 'hand2_L', mirror=True, keep=0.4)]
    for s in ('fist', 'open', 'claw'):
        p, c = hand(s)
        b = box_of(WR, WR + FD * 0.22, pad=0.17)
        L.append(Part('hand_' + s, g(p), *b, 0.0082, 'plate', 'hand_L', mirror=True, node=s + '_L', keep=0.5))
        L.append(Part('nails_' + s, g(c), *b, 0.0066, 'claw', 'hand_L', mirror=True, node=s + '_L', keep=0.4))
    return L
