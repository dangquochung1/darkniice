"""Mặt nạ cáo của cô bé: khối sứ tạc bằng SDF, hoa văn vẽ vector, hoa anh đào, dây bện và tua rua.
Chạy: python tools/hero/mask.py models/mask.glb assets/tex/mask.webp"""
import sys

import fast_simplification as fs
import numpy as np
import trimesh
from skimage.measure import marching_cubes

from canvas import Canvas
from core import norm, spline

V = lambda *a: np.array(a, float)
rng = np.random.default_rng(4)
TW, TH = 1024, 1360                       # cỡ texture
PX, X0, Y1 = 1024 / .150, -.075, .110     # điểm ảnh trên một mét, mép trái và mép trên của vùng mặt nạ
SW = 1180                                 # hàng ô màu phẳng bắt đầu từ đây
CELLS = {'inner': (20, SW + 14), 'white': (200, SW + 14), 'cord': (380, SW + 14), 'navy': (560, SW + 14), 'gold': (740, SW + 14)}
PETAL, PETAL2 = (900, SW + 6, 116, 84), (900, SW + 94, 116, 84)


# ---------------------------------------------------------------- khối
def ell(P, c, r):
    q = (P - c) / r
    k, k2 = np.linalg.norm(q, axis=-1), np.linalg.norm(q / r, axis=-1)
    return k * (k - 1) / np.maximum(k2, 1e-9)


def cap(P, a, b, ra, rb):
    ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


EC, EA, EL, EH = V(.0262, .0065), .46, .0168, .0056      # khe mắt: tâm, góc xếch, nửa dài, nửa cao


def eye(x, y):
    c, s = np.cos(EA), np.sin(EA)
    u, w = (x - EC[0]) * c + (y - EC[1]) * s, -(x - EC[0]) * s + (y - EC[1]) * c
    w = w + .16 * u * u / EL
    return np.sqrt((u / EL) ** 2 + (w / (EH * (1 - .34 * u / EL))) ** 2)


def eye_line(k=1.0, n=60, grow=0.0):
    """Đường bao khe mắt hình lá, nhọn hai đầu. k phóng theo tỉ lệ, grow nới thêm mét."""
    h = n // 2
    t = np.cos(np.linspace(0, np.pi, h))
    L, H = EL * 1.12 * k + grow * 2.2, EH * 1.06 * k + grow
    w = H * np.clip(1 - t * t, 0, 1) ** .72 * (1 - .22 * t)
    u = np.concatenate([L * t, L * t[::-1][1:-1]])
    w = np.concatenate([w, -w[::-1][1:-1]]) - .16 * u * u / EL
    c, s = np.cos(EA), np.sin(EA)
    return np.stack([EC[0] + u * c - w * s, EC[1] + u * s + w * c], 1)


EAR = (V(.0365, .036, .012), V(.0550, .1000, .0360))
INNER = (V(0, 0, -.011), V(.0565, .0555, .0345))


def sdf(P):
    Q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
    d = ell(Q, V(0, 0, -.004), V(.0600, .0590, .0360))
    d = smin(d, ell(Q, V(.030, -.012, .004), V(.026, .024, .022)), .014)
    d = smin(d, cap(P, V(0, -.012, .018), V(0, -.027, .054), .0190, .0080), .016)
    d = smin(d, ell(Q, V(0, -.041, .016), V(.020, .013, .018)), .010)
    d = smin(d, ell(Q, V(.024, .021, .022), V(.020, .0075, .010)), .010)
    ear = cap(Q, EAR[0], EAR[1], .0205, .0024)
    ear = np.maximum(ear, -ell(Q, V(.0430, .0620, .0410), V(.0105, .0300, .0140)))
    d = smin(d, ear, .009)
    e = eye(Q[..., 0], Q[..., 1])
    d = d + .0034 * np.clip((1.12 - e) / .30, 0, 1) * (P[..., 2] > .006)      # khe mắt lõm
    d = np.maximum(d, -ell(Q, *INNER))
    return np.maximum(d, -(P[..., 2] + .012))


def body(target=9000):
    lo, hi, h = V(-.078, -.068, -.016), V(.078, .110, .070), .00080
    n = np.ceil((hi - lo) / h).astype(int)
    g = [lo[i] + np.arange(n[i]) * h for i in range(3)]
    v, f, _, _ = marching_cubes(sdf(np.stack(np.meshgrid(*g, indexing='ij'), -1)).astype(np.float32), 0, spacing=(h,) * 3)
    v, f = fs.simplify((v + lo).astype(np.float32), f.astype(np.int32), target_count=target, agg=3)
    v = v.astype(float)
    if trimesh.Trimesh(v, f, process=False).volume < 0:
        f = f[:, ::-1]
    e = 4e-4
    N = norm(np.stack([sdf(v + V(*(e * (i == k) for k in range(3)))) - sdf(v - V(*(e * (i == k) for k in range(3)))) for i in range(3)], 1))
    c = v[f].mean(1)
    Q = np.stack([np.abs(c[:, 0]), c[:, 1], c[:, 2]], 1)
    inside = (np.abs(ell(Q, *INNER)) < .0009) & (N[f].mean(1)[:, 2] < .25)
    uv = np.stack([(v[:, 0] - X0) * PX / TW, (Y1 - v[:, 1]) * PX / TH], 1)
    out = []
    for m, planar in ((~inside, True), (inside, False)):
        k = np.unique(f[m])
        r = np.full(len(v), -1)
        r[k] = np.arange(len(k))
        out.append((v[k], r[f[m]], N[k], uv[k] if planar else np.tile(cell('inner'), (len(k), 1))))
    return join(out)


# ---------------------------------------------------------------- phụ kiện
def cell(name):
    x, y = CELLS[name]
    return V((x + 70) / TW, (y + 60) / TH)


def join(parts):
    off, P, F, N, U = 0, [], [], [], []
    for p, f, n, u in parts:
        P.append(p)
        F.append(np.asarray(f) + off)
        N.append(n)
        U.append(u)
        off += len(p)
    return tuple(np.concatenate(a) for a in (P, F, N, U))


def tube(pts, r, name, sec=8):
    P = np.asarray(pts, float)
    T = norm(np.gradient(P, axis=0))
    A = norm(np.cross(T, V(.2, .3, 1)))
    B = np.cross(T, A)
    a = np.arange(sec) / sec * 2 * np.pi
    r = np.broadcast_to(r, len(P))
    d = A[:, None] * np.cos(a)[None, :, None] + B[:, None] * np.sin(a)[None, :, None]
    f = [(i * sec + j, i * sec + (j + 1) % sec, (i + 1) * sec + (j + 1) % sec, (i + 1) * sec + j) for i in range(len(P) - 1) for j in range(sec)]
    f = np.array([t for q in f for t in ((q[0], q[1], q[2]), (q[0], q[2], q[3]))])
    return (P[:, None] + d * r[:, None, None]).reshape(-1, 3), f, d.reshape(-1, 3), np.tile(cell(name), (len(P) * sec, 1))


def ball(c, r, name, sub=2):
    m = trimesh.creation.icosphere(subdivisions=sub, radius=1)
    p = np.asarray(m.vertices)
    return c + p * r, np.asarray(m.faces), norm(p / r), np.tile(cell(name), (len(p), 1))


def petal(c, nrm, d, r, box, cup=.30, width=.46):
    """Một cánh hoa: tấm cong có khía ở đầu, texture vẽ sẵn mép và gân."""
    nu, nv = 7, 6
    s = np.cross(nrm, d)
    u, t = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(0, 1, nv))
    w = width * r * np.sin(np.pi * np.clip(.10 + t * .78, 0, 1)) ** .8
    ln = r * (t * (1.0 - .13 * np.exp(-(u / .28) ** 2) * t ** 3 - .16 * np.abs(u) ** 3 * t))
    P = c + d * ln[..., None] + s * (u * w)[..., None] + nrm * (r * cup * (t ** 1.6) + r * .10 * u * u)[..., None]
    i = np.arange(nu * nv).reshape(nv, nu)
    f = np.concatenate([np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:]], -1).reshape(-1, 3), np.stack([i[:-1, :-1], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 3)])
    x, y, w_, h_ = box
    U = np.stack([(x + (u * .5 + .5) * w_) / TW, (y + (1 - t) * h_) / TH], -1)
    P = P.reshape(-1, 3)
    return P, f, np.tile(norm(nrm + d * -.25), (len(P), 1)), U.reshape(-1, 2)


def flower(c, nrm, r, box):
    nrm = norm(nrm)
    a = norm(np.cross(nrm, V(0, 1, .2)))
    b = np.cross(nrm, a)
    t0 = rng.uniform(0, 6)
    out = [petal(c, nrm, a * np.cos(t0 + i * 2 * np.pi / 5) + b * np.sin(t0 + i * 2 * np.pi / 5), r, box) for i in range(5)]
    for i in range(5):
        t = t0 + (i + .5) * 2 * np.pi / 5
        d = a * np.cos(t) + b * np.sin(t)
        out.append(tube([c, c + d * r * .20 + nrm * r * .22, c + d * r * .34 + nrm * r * .34], [r * .035, r * .030, r * .055], 'gold', 5))
    return out + [ball(c + nrm * r * .06, r * .13, 'gold', 1)]


def deco():
    out = []
    for c, r, box in ((V(-.0560, .020, .014), .0165, PETAL), (V(-.0625, .000, .006), .0145, PETAL2), (V(-.0530, -.019, .016), .0140, PETAL), (V(-.0490, .040, .016), .0120, PETAL2), (V(-.0660, .036, .002), .0110, PETAL), (V(-.0630, -.034, .002), .0105, PETAL2)):
        out += flower(c, c * [1, .4, 0] + V(0, 0, .055), r, box)
    # lá vàng mảnh
    for c, d in ((V(-.050, .033, .018), V(-.6, .9, .3)), (V(-.069, .012, .006), V(-1, .2, .2)), (V(-.061, -.028, .010), V(-.8, -.7, .2)), (V(-.071, .026, 0), V(-1, .6, .1))):
        d = norm(d)
        P, f, N, _ = petal(c + d * .004, norm(np.cross(d, np.cross(V(0, 0, 1), d))), d, .021, PETAL, cup=.10, width=.17)
        out.append((P, f, N, np.tile(cell('gold'), (len(P), 1))))
    # dây bện trắng thắt nơ
    t = np.linspace(0, 1, 34)
    for k in (0, 1):
        ph = k * np.pi
        out.append(tube([(-.062 - .010 * u + .0024 * np.cos(u * 26 + ph), -.036 - .042 * u, .004 + .0024 * np.sin(u * 26 + ph)) for u in t], .0021, 'cord'))
    for s in (-1, 1):
        a = np.linspace(0, 2 * np.pi, 26)
        out.append(tube([(-.0635 + s * (.0105 - .0105 * np.cos(q)), -.040 + .0056 * np.sin(q) * s, .008 + .003 * np.sin(q)) for q in a], .0020, 'cord'))
    # hai tua rua chàm: dây, nút, khoen vàng, chùm sợi xếp ly
    for k, (x0, L) in enumerate(((.0570, .030), (.0620, .048))):
        top = V(x0, .000, -.002)
        kn = top + V(.004 + k * .004, -L, .002)
        out.append(tube(np.linspace(top, kn, 6), .0015, 'navy', 6))
        out.append(ball(kn, V(.0064, .0072, .0064), 'navy'))
        out.append(tube([kn + V(0, -.0045, 0), kn + V(0, -.0072, 0)], .0068, 'gold', 14))
        n, rows = 40, 6
        a = np.arange(n) / n * 2 * np.pi
        v = np.linspace(0, 1, rows)
        rr = (.0058 + .0030 * np.sin(v * 1.9))[:, None] * (1 + .16 * np.where(np.arange(n) % 2, 1, -1)[None] * (.3 + v[:, None]))
        yy = -.006 - .046 * v[:, None] - .004 * v[:, None] ** 4 * np.sin(a * 5 + k)[None]
        P = np.stack([rr * np.cos(a), np.broadcast_to(yy, rr.shape), rr * np.sin(a)], -1) + kn
        i = np.arange(n * rows).reshape(rows, n)
        j = np.roll(i, -1, 1)
        f = np.concatenate([np.stack([i[:-1], j[:-1], j[1:]], -1).reshape(-1, 3), np.stack([i[:-1], j[1:], i[1:]], -1).reshape(-1, 3)])[:, ::-1]
        m = trimesh.Trimesh(P.reshape(-1, 3), f, process=False)
        out.append((P.reshape(-1, 3), f, np.asarray(m.vertex_normals), np.tile(cell('navy'), (n * rows, 1))))
    return join(out)


def glow():
    """Hai mống mắt sáng nằm trong khe, chỉ hiện ở dạng H."""
    parts = []
    for s in (1, -1):
        L = eye_line(.80, 30)
        c = EC + V(.001, -.0012)
        P2 = np.concatenate([[c], L]) * [s, 1]
        z = np.array([surf(p) for p in P2]) + .0006
        P = np.column_stack([P2, z])
        n = len(L)
        f = np.array([(0, 1 + i, 1 + (i + 1) % n) for i in range(n)])
        f = f if s > 0 else f[:, ::-1]
        c0, s0 = np.cos(EA), np.sin(EA)
        q = np.concatenate([[c], L]) - EC
        uv = np.stack([(q[:, 0] * c0 + q[:, 1] * s0) / EL * .5 + .5, (-q[:, 0] * s0 + q[:, 1] * c0) / EL * .5 + .5], 1)
        parts.append((P, f, np.tile(V(0, 0, 1), (len(P), 1)), uv))
    return join(parts)


def surf(p):
    z = np.linspace(.075, 0, 600)
    d = sdf(np.stack([np.full(600, p[0]), np.full(600, p[1]), z], -1))
    return z[np.argmax(d < 0)]


# ---------------------------------------------------------------- hoa văn
def texture(path):
    c = Canvas(TW, TH, '#eef0f4')
    q = lambda p, s=1: np.stack([(np.asarray(p)[:, 0] * s - X0) * PX, (Y1 - np.asarray(p)[:, 1]) * PX], 1)
    curve = lambda pts, n=40: spline(np.asarray(pts, float), n)
    white, navy, navy2, gold, gold2, red, ink = '#f3f3f6', '#1b2450', '#2b3a78', '#c9973f', '#efce80', '#a3202f', '#0b0c14'
    c.rect(0, 0, TW, SW, color=white)
    for s in (1, -1):                      # má và cằm phớt lạnh cho khối nổi
        c.oval((s * .047 - X0) * PX, (Y1 + .020) * PX, 120, 190, color='#cfd3e2', a=.55, blur=46)
    c.oval(-X0 * PX, (Y1 + .052) * PX, 150, 60, color='#c7cbdc', a=.6, blur=30)
    # trán và tai chàm, mép cong nhọn xuống giữa hai mắt
    half = curve([(0, -.0005), (.0055, .0125), (.0150, .0232), (.0290, .0315), (.0430, .0315), (.0560, .0255), (.0760, .0190)], 60)
    brow = np.concatenate([half[::-1] * [-1, 1], half[1:]])
    c.poly(np.concatenate([q(brow), [[TW + 10, -10], [-10, -10]]]), close=True, color=navy)
    c.poly(np.concatenate([q(brow + [0, .012]), [[TW + 10, -10], [-10, -10]]]), close=True, color=navy2, a=.55, blur=26)
    c.taper(q(brow), 5 + 9 * np.sin(np.linspace(0, np.pi, len(brow))) ** .5, color=gold)
    c.taper(q(brow + [0, .0034]), 2.4 + 0 * brow[:, 0], color=gold2, a=.85)
    for s in (1, -1):
        # lòng tai hồng đất, viền vàng
        ear = curve([(.0338, .0425), (.0345, .0600), (.0420, .0800), (.0492, .0890), (.0505, .0740), (.0500, .0560), (.0455, .0425)], 60)
        c.poly(q(ear, s), close=True, color='#a24a55')
        c.poly(q((ear - [.0435, .058]) * [.62, .74] + [.0435, .055], s), close=True, color='#cf8184', a=.85, blur=7)
        c.taper(q(ear, s), 7 - 4 * np.linspace(0, 1, len(ear)), color=gold)
        for k in range(4):                 # lông tơ
            c.taper(q(curve([(.0368 + k * .0028, .0415), (.0375 + k * .0030, .0540), (.0395 + k * .0026, .0635 + .003 * (k % 2))], 16), s), 9 * np.linspace(1, .05, 16), color='#f1ecea')
        # mắt: mảng vàng xếch, viền đỏ, khe đen
        c.poly(q(np.concatenate([curve([(.0068, -.0030), (.0150, .0105), (.0290, .0210), (.0465, .0235)], 30), curve([(.0465, .0235), (.0425, .0105), (.0300, -.0030), (.0170, -.0080), (.0068, -.0030)], 30)]), s), close=True, color=gold)
        c.poly(q(np.concatenate([curve([(.0100, -.0020), (.0170, .0092), (.0290, .0175), (.0425, .0205)], 30), curve([(.0425, .0205), (.0390, .0095), (.0290, -.0010), (.0180, -.0050), (.0100, -.0020)], 30)]), s), close=True, color=gold2, a=.9)
        c.poly(q(eye_line(1.0, 80, .0024), s), close=True, color=red)
        c.poly(q(eye_line(1.0, 80, .0004), s), close=True, color=ink)
        c.taper(q(curve([(.0345, .0175), (.0440, .0262), (.0545, .0290)], 24), s), 13 * np.sin(np.linspace(.25, np.pi, 24)), color=red)
        c.taper(q(curve([(.0070, -.0070), (.0135, -.0155), (.0230, -.0165)], 24), s), 8 * np.sin(np.linspace(.2, np.pi, 24)), color=red)
        # ba vệt râu mỗi bên
        for a, b, m in (((.0295, -.0150), (.0555, -.0075), .0020), ((.0300, -.0215), (.0560, -.0200), .0010), ((.0285, -.0280), (.0520, -.0325), -.0010)):
            c.taper(q(curve([a, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + m), b], 24), s), 14 * np.sin(np.linspace(.35, np.pi, 24)) ** .8, color=red)
        # miệng cong
        c.taper(q(curve([(0, -.0385), (.0070, -.0405), (.0150, -.0385), (.0225, -.0335)], 30), s), 9 - 7 * np.linspace(0, 1, 30), color=red)
        for i in range(3):
            c.oval((s * (.0085 + .0042 * i) - X0) * PX, (Y1 + .0300 - .0016 * i) * PX, 3.2, 3.2, color=ink, a=.7)
    # ấn đỏ hình ngọn lửa giữa trán
    fl = curve([(0, .0555), (.0040, .0465), (.0056, .0400), (.0030, .0345), (0, .0325)], 30)
    c.poly(q(np.concatenate([fl, fl[::-1] * [-1, 1]])), close=True, color=gold)
    c.poly(q((np.concatenate([fl, fl[::-1] * [-1, 1]]) - [0, .042]) * .66 + [0, .0415]), close=True, color=red)
    for x, y, r in ((.0125, .0420, 5), (.0185, .0445, 4), (.0235, .0480, 3)):
        for s in (1, -1):
            c.oval((s * x - X0) * PX, (Y1 - y) * PX, r, r, color=gold2)
    # mũi đen bóng
    c.poly(q(np.concatenate([curve([(-.0072, -.0215), (0, -.0195), (.0072, -.0215)], 20), curve([(.0072, -.0215), (.0040, -.0290), (0, -.0318), (-.0040, -.0290), (-.0072, -.0215)], 24)])), close=True, color=ink)
    c.oval((-.0024 - X0) * PX, (Y1 + .0228) * PX, 9, 5, color='#7c86a6', a=.9)
    # ô màu phẳng
    c.rect(0, SW, TW, TH - SW, color='#777c90')
    for n, h in (('inner', '#4d3b34'), ('white', white), ('cord', '#f1ebe0'), ('navy', '#1c2858'), ('gold', '#d8ab52')):
        c.rect(*CELLS[n], 140, 120, color=h)
    for (x, y, w, h), a, b, vein in ((PETAL, '#fbf6f1', '#e9b9bd', '#d48f98'), (PETAL2, '#f7d3d6', '#d98f9b', '#b7606f')):
        c.rect(x - 4, y - 4, w + 8, h + 8, shader=c.lin(0, y, 0, y + h, [(0, a, 1), (.5, a, 1), (1, b, 1)]))
        for k in (-1, 0, 1):
            c.taper([(x + w / 2, y + h), (x + w / 2 + k * 14, y + h * .55), (x + w / 2 + k * 26, y + h * .22)], [3.2, 2.2, .4], color=vein, a=.75)
        c.rect(x - 1, y - 1, w + 2, h + 2, color=vein, a=.8, stroke=4)
    c.save(path, alpha=False, quality=94)


if __name__ == '__main__':
    texture(sys.argv[2])
    sc = trimesh.Scene()
    for name, (P, F, N, U) in (('Mask', body()), ('Deco', deco()), ('Glow', glow())):
        U = np.clip(np.asarray(U), 0, 1)
        m = trimesh.Trimesh(P, F, vertex_normals=N, process=False, visual=trimesh.visual.TextureVisuals(uv=np.column_stack([U[:, 0], 1 - U[:, 1]]), material=trimesh.visual.material.PBRMaterial(name=name.lower())))
        sc.add_geometry(m, node_name=name, geom_name=name)
        print(name, len(P), len(F))
    sc.export(sys.argv[1])
