"""Mặt nạ cáo của cô bé: mặt sứ trắng, trán và tai chàm, viền mắt vàng, hoa, dây bện và tua rua. Màu theo đỉnh.  python make_mask.py mask.glb"""
import sys, numpy as np, trimesh
from skimage.measure import marching_cubes
import fast_simplification as fs
V = lambda *a: np.array(a, float); rng = np.random.default_rng(4)
def ell(P, c, r): q = (P - c) / r; k = np.linalg.norm(q, axis=-1); k2 = np.linalg.norm(q / r, axis=-1); return k * (k - 1) / np.maximum(k2, 1e-9)
def cap(P, a, b, ra, rb): ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
M = lambda P: np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
def eye(Q):      # khe mắt xếch
    c, s = np.cos(.42), np.sin(.42); d = Q - V(.0255, .006, .0); u = d[..., 0] * c + d[..., 1] * s; w = -d[..., 0] * s + d[..., 1] * c; return np.sqrt((u / .0135) ** 2 + ((w + .10 * u * u / .0135) / .0050) ** 2)
def sdf(P):
    Q = M(P); d = ell(Q, V(0, .000, -.004), V(.0600, .0590, .0360)); d = smin(d, ell(Q, V(.030, -.012, .004), V(.026, .024, .022)), .014); d = smin(d, cap(P, V(0, -.012, .018), V(0, -.027, .052), .0190, .0085), .016); d = smin(d, ell(Q, V(0, -.040, .016), V(.020, .013, .018)), .010); d = smin(d, ell(Q, V(.022, .022, .022), V(.018, .008, .010)), .010)
    ear = cap(Q, V(.036, .040, .000), V(.047, .092, -.006), .0165, .0022); ear = np.maximum(ear, -ell(Q, V(.040, .062, .0145), V(.0088, .026, .0105))); d = smin(d, ear, .008)
    d = np.maximum(d, -ell(Q, V(0, .000, -.011), V(.0565, .0555, .0345))); d = np.maximum(d, -(P[..., 2] + .012)); d = np.maximum(d, -((eye(Q) - 1) * .0045) * np.where(P[..., 2] > 0, 1, -1) - 10 * (P[..., 2] <= 0)); return d
lo, hi, h = V(-.072, -.066, -.016), V(.072, .102, .068), .00078; n = np.ceil((hi - lo) / h).astype(int); g = [lo[i] + np.arange(n[i]) * h for i in range(3)]; vol = sdf(np.stack(np.meshgrid(*g, indexing='ij'), -1)).astype(np.float32)
v, f, _, _ = marching_cubes(vol, 0, spacing=(h,) * 3); v += lo; f = f[:, ::-1]; v, f = fs.simplify(v.astype(np.float32), f.astype(np.int32), target_count=26000, agg=2); m = trimesh.Trimesh(v, f, process=False); 
if m.volume < 0: f = f[:, ::-1]
v = v.astype(float); Q = M(v); x, y, z = Q[:, 0], v[:, 1], v[:, 2]; sm = lambda a, b, t: np.clip((t - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((t - a) / (b - a), 0, 1)); W, NV, GO, RE, PK, BK = V(.93, .935, .95), V(.105, .135, .330), V(.80, .60, .27), V(.60, .115, .150), V(.80, .50, .50), V(.03, .03, .05)
C = np.tile(W, (len(v), 1)); mix = lambda c, k: C * (1 - k[:, None]) + c * k[:, None]
brow = y - (.0225 + .012 * np.clip((x - .008) / .04, 0, 1) - .020 * np.exp(-(x / .0075) ** 2)); C = mix(NV, sm(-.0006, .0010, brow)); C = mix(GO, np.exp(-((brow + .0004) / .0011) ** 2)); C = mix(PK, sm(.0, .0012, -ell(Q, V(.040, .062, .0145), V(.0098, .027, .0125))) * (y > .045)); e = eye(Q); C = mix(GO, sm(1.75, 1.55, e) * (z > .002)); C = mix(BK, sm(1.22, 1.08, e) * (z > .002)); C = mix(RE, np.exp(-((eye((Q - V(.0245, .006, 0)) * .60 + V(.0255, .006, 0)) - 1.18) / .07) ** 2) * (x > .020) * (z > .002) * .95)
for a, b in (((.030, -.017), (.050, -.010)), ((.030, -.0225), (.050, -.0205)), ((.029, -.028), (.047, -.031))): a, b = np.array(a), np.array(b); p = np.stack([x, y], 1); t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); d = np.linalg.norm(p - a - t[:, None] * (b - a), axis=1); C = mix(RE, sm(.0019, .0010, d + .0008 * t) * (z > 0))
C = mix(BK, sm(.0082, .0062, np.linalg.norm(v - V(0, -.0255, .0580), axis=1))); C = mix(RE, np.exp(-((y + .0368 + 14 * x * x - .25 * (z - .03) ** 2 * 0) / .0009) ** 2) * (x < .017) * (z > .012)); C = mix(RE, sm(.0044, .0034, np.hypot(x, y - .034)) * (z > .01)); C = mix(V(.30, .27, .27), (z < .0) * 0.0 + 0)
inner = ell(Q, V(0, 0, -.011), V(.0570, .0560, .0350)) < .0004; C[inner] = V(.42, .33, .27)
parts = [(v, f, C)]
def add(mesh, col): c = np.tile(np.array(col, float), (len(mesh.vertices), 1)); parts.append((np.asarray(mesh.vertices), np.asarray(mesh.faces), c)); return c
def tube(pts, r, col, sec=7): 
    P = np.array(pts, float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); N = np.cross(T, V(.2, .3, 1)); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; Bn = np.cross(T, N); a = np.arange(sec) / sec * 2 * np.pi; r = np.broadcast_to(r, len(P)); vv = (P[:, None] + (N[:, None] * np.cos(a)[None, :, None] + Bn[:, None] * np.sin(a)[None, :, None]) * r[:, None, None]).reshape(-1, 3); ff = []
    for i in range(len(P) - 1):
        for j in range(sec): k = (j + 1) % sec; p, q = i * sec, (i + 1) * sec; ff += [(p + j, p + k, q + k), (p + j, q + k, q + j)]
    parts.append((vv, np.array(ff), np.tile(np.array(col, float), (len(vv), 1))))
def flower(c, nrm, r, col):
    nrm = nrm / np.linalg.norm(nrm); a = np.cross(nrm, V(0, 1, .2)); a /= np.linalg.norm(a); b = np.cross(nrm, a); t0 = rng.uniform(0, 6)
    for i in range(5): t = t0 + i * 2 * np.pi / 5; d = a * np.cos(t) + b * np.sin(t); m = trimesh.creation.icosphere(subdivisions=2, radius=1); s = np.cross(nrm, d); m.vertices = c + d * r * .58 + m.vertices[:, :1] * d * r * .56 + m.vertices[:, 1:2] * s * r * .40 + m.vertices[:, 2:3] * nrm * r * .13 + nrm * (r * .22 * ((m.vertices[:, :1] + 1) / 2) ** 2); cc = add(m, col); w = np.clip(1 - np.linalg.norm(m.vertices - c, axis=1) / (r * .62), 0, 1)[:, None]; cc[:] = cc * (1 - w * .55) + V(.72, .42, .42) * w * .55
    m = trimesh.creation.icosphere(subdivisions=1, radius=r * .17); m.vertices += c + nrm * r * .12; add(m, GO)
CR, PI = (.96, .92, .86), (.90, .66, .68); 
for c, r, col in (((-.0535, .020, .010), .0150, CR), ((-.0600, .000, .004), .0135, PI), ((-.0510, -.019, .012), .0125, CR), ((-.0465, .040, .010), .0105, PI), ((-.0635, .036, -.002), .0100, CR), ((-.0610, -.034, .000), .0095, PI)): c = V(*c); flower(c, c * [1, .4, 0] + V(0, 0, .055), r, col)
for c, d in (((-.046, .031, .014), (-.6, .9, .3)), ((-.066, .012, .004), (-1, .2, .2)), ((-.058, -.028, .008), (-.8, -.7, .2)), ((-.044, -.006, .020), (-.3, -.8, .6)), ((-.068, .026, -.002), (-1, .6, .1))):
    c, d = V(*c), V(*d); d /= np.linalg.norm(d); s = np.cross(d, V(0, 0, 1)); s /= np.linalg.norm(s); m = trimesh.creation.icosphere(subdivisions=2, radius=1); m.vertices = c + d * .010 + m.vertices[:, :1] * d * .0115 + m.vertices[:, 1:2] * s * .0042 + m.vertices[:, 2:3] * np.cross(d, s) * .0012; add(m, GO)
# dây bện trắng thắt nơ và hai tua rua chàm
t = np.linspace(0, 1, 26)
for k in (0, 1): ph = k * np.pi; tube([(-.060 - .010 * u + .0022 * np.cos(u * 26 + ph), -.036 - .040 * u, .002 + .0022 * np.sin(u * 26 + ph)) for u in t], .0019, W)
for s in (-1, 1): a = np.linspace(0, 2 * np.pi, 22); tube([(-.0615 + s * (.0095 - .0095 * np.cos(q)), -.040 + .0052 * np.sin(q) * s, .006 + .003 * np.sin(q)) for q in a], .0018, W)
TN = V(.085, .125, .300)
for k, (x0, L) in enumerate(((.0560, .030), (.0610, .046))):
    top = V(x0, .000, -.004); kn = top + V(.004 + k * .004, -L, .002); tube(np.linspace(top, kn, 8), .0014, TN); m = trimesh.creation.icosphere(subdivisions=2, radius=.0062); m.vertices = m.vertices * [1, 1.15, 1] + kn; add(m, TN); tube([kn + V(0, -.004, 0), kn + V(0, -.0065, 0)], .0066, GO, 12)
    for i in range(30): a = rng.uniform(0, 6.28); r = .0050 * np.sqrt(rng.uniform()); o = V(np.cos(a) * r, 0, np.sin(a) * r); tube([kn + o + V(0, -.005, 0), kn + o * 1.35 + V(0, -.025, 0), kn + o * 1.15 + V(0, -.050 - rng.uniform(0, .006), 0)], [.0012, .0014, .0007], TN * rng.uniform(.75, 1.35), 4)
off = 0; VV, FF, CC = [], [], []
for a, b, c in parts: VV.append(a); FF.append(b + off); CC.append(c); off += len(a)
VV, FF, CC = map(np.concatenate, (VV, FF, CC)); lin = np.where(CC <= .04045, CC / 12.92, ((CC + .055) / 1.055) ** 2.4); m = trimesh.Trimesh(VV, FF, process=False, vertex_colors=np.concatenate([(lin.clip(0, 1) * 255).round(), np.full((len(CC), 1), 255)], 1).astype(np.uint8)); m.vertex_normals; m.export(sys.argv[1]); print('mặt nạ', len(VV), len(FF))
