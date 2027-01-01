"""Tạc bốn thực thể của dạng H theo tranh: sói bóng tối, đầu thú mực, đầu độc nhãn, thân quỷ sừng nai.
Màu đỉnh: r bóng kẽ, g phần xương và răng, b độ tan (phần chân đế hòa vào khói).
Chạy: python tools/make_beasts.py models            (chỉ định thêm tên để dựng riêng: wolf maw cyclops stag)
"""
import os
import sys

import fast_simplification as fs
import numpy as np
import trimesh
from skimage.measure import marching_cubes

V = lambda *a: np.array(a, float)
rng = np.random.default_rng(11)


# ---------------------------------------------------------------- khối cơ bản
def ell(P, c, r):
    q = (P - c) / r
    k, k2 = np.linalg.norm(q, axis=-1), np.linalg.norm(q / r, axis=-1)
    return k * (k - 1) / np.maximum(k2, 1e-6)


def cap(P, a, b, ra, rb):
    ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def chain(P, pts, rad, k=.05):
    d = None
    for i in range(len(pts) - 1):
        e = cap(P, V(*pts[i]), V(*pts[i + 1]), rad[i], rad[i + 1])
        d = e if d is None else smin(d, e, k)
    return d


def curve(pts, n):
    """Catmull-Rom qua các điểm (kèm bán kính ở cột cuối nếu có)."""
    p = np.asarray(pts, float)
    p = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    out = []
    for t in np.linspace(0, len(pts) - 1 - 1e-6, n):
        i, f = int(t), t - int(t)
        a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
        out.append(.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
    return np.array(out)


_ph, _fr = rng.uniform(0, 6.28, (26, 3)), rng.normal(0, 1, (26, 3))
_fr /= np.linalg.norm(_fr, axis=1, keepdims=True)


def lumps(P, f0, amp, stretch=(1, 1, 1)):
    Q, s = P * np.asarray(stretch), 0
    for i in range(26):
        s = s + np.sin((Q @ _fr[i]) * f0 * (1 + i * .2) + _ph[i, 0]) * amp / (1 + i * .25)
    return s * .30


def tufts(P, f, amp, flow):
    """Lông bết thành túm chảy theo hướng flow: sóng răng cưa vuông góc với hướng chảy."""
    flow = V(*flow) / np.linalg.norm(flow)
    a = np.cross(flow, V(.3, .2, 1.))
    a /= np.linalg.norm(a)
    b = np.cross(flow, a)
    u, v, w = P @ a, P @ b, P @ flow
    s = np.sin(u * f + 1.7 * np.sin(w * f * .35) + 1.3 * np.sin(v * f * .5)) + .6 * np.sin(v * f * 1.7 + 2 * np.sin(w * f * .5 + 1)) + .5 * np.sin(u * f * 2.3 + w * f * .6)
    return amp * s


def build(name, fn, lo, hi, h, tris, paint=None, aos=(.06, .14, .28), shade=None):
    lo, hi = V(*lo), V(*hi)
    n = np.ceil((hi - lo) / h).astype(int)
    xs = [lo[i] + np.arange(n[i]) * h for i in range(3)]
    YZ = np.stack(np.meshgrid(xs[1], xs[2], indexing='ij'), -1)
    vol = np.empty(n, np.float32)
    for i, x in enumerate(xs[0]):
        vol[i] = fn(np.concatenate([np.full(YZ.shape[:2] + (1,), x), YZ], -1))
    v, f, _, _ = marching_cubes(vol, 0, spacing=(h,) * 3)
    m = trimesh.Trimesh(v + lo, f, process=False)
    parts = m.split(only_watertight=False)
    if len(parts) > 1:                                    # bỏ mảnh vụn rời
        big = max(len(q.faces) for q in parts)
        m = trimesh.util.concatenate([q for q in parts if len(q.faces) > big * .012])
    v, f = fs.simplify(np.asarray(m.vertices, np.float32), np.asarray(m.faces, np.int32), target_count=tris, agg=3)
    v = v.astype(float)
    if trimesh.Trimesh(v, f, process=False).volume < 0:
        f = f[:, ::-1]
    e = h * .7
    N = np.stack([fn(v + V(*(e * (i == k) for k in range(3)))) - fn(v - V(*(e * (i == k) for k in range(3)))) for i in range(3)], 1)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    S = float((hi - lo).max()) / 3.2
    ao = np.ones(len(v))
    for t in aos:
        ao -= .30 * np.clip((t * S - fn(v + N * t * S)) / (t * S), 0, 1)
    if shade:                                             # chỗ khuất sâu tô tối hẳn
        ao = ao * shade(v, N)
    g, b = (paint(v, N) if paint else (np.zeros(len(v)), np.zeros(len(v))))
    return name, v, f, N, np.stack([ao.clip(0, 1), np.clip(g, 0, 1), np.clip(b, 0, 1), np.ones(len(v))], 1)


def merge(name, parts):
    off, P, F, N, C = 0, [], [], [], []
    for _, p, f, n, c in parts:
        P.append(p), F.append(np.asarray(f) + off), N.append(n), C.append(c)
        off += len(p)
    return (name, *(np.concatenate(a) for a in (P, F, N, C)))


def save(path, parts):
    sc = trimesh.Scene()
    for name, v, f, n, c in parts:
        m = trimesh.Trimesh(v, f, vertex_normals=n, process=False, vertex_colors=(c * 255).round().astype(np.uint8))
        sc.add_geometry(m, node_name=name, geom_name=name)
        print(' ', name, len(v), 'đỉnh', len(f), 'tam giác')
    sc.export(path)


# ---------------------------------------------------------------- răng
def tooth(base, tip, w, d, bend=0.0, up=V(0, 0, 1), blunt=.55, seed=0):
    """Một chiếc răng: khối thuôn từ lợi tới đầu, mặt ngoài hơi phồng, cạnh sứt nhẹ."""
    r = np.random.default_rng(seed)
    ax = tip - base
    L = np.linalg.norm(ax)
    ax = ax / L
    out = up - ax * (up @ ax)
    out /= np.linalg.norm(out)
    side = np.cross(ax, out)
    nr, ns = 7, 12
    P, F = [], []
    ex, end, slant = (6.0, .22, r.uniform(-.10, .10)) if blunt > .7 else (3.2, .55, 0)            # răng cửa thì vuông, răng nanh thì tròn
    for i in range(nr):
        t = i / (nr - 1)
        k = 1 - (1 - blunt) * t ** 1.4 if t < .86 else (1 - (1 - blunt)) * (1 - ((t - .86) / .14) ** 2 * end)
        c = base + ax * L * t + out * bend * L * t * t
        for j in range(ns):
            a = j / ns * 2 * np.pi
            q = 1 / (abs(np.cos(a)) ** ex + abs(np.sin(a)) ** ex) ** (1 / ex)
            wob = 1 + r.normal(0, .035)
            P.append(c + side * np.cos(a) * q * w * k * wob + out * np.sin(a) * q * d * k * wob + ax * np.cos(a) * slant * w * t)
    for i in range(nr - 1):
        for j in range(ns):
            a, b = i * ns + j, i * ns + (j + 1) % ns
            F += [(a, b, b + ns), (a, b + ns, a + ns)]
    P.append(base + ax * L * 1.0 + out * bend * L)
    F += [((nr - 1) * ns + j, (nr - 1) * ns + (j + 1) % ns, len(P) - 1) for j in range(ns)]
    P, F = np.array(P), np.array(F)
    m = trimesh.Trimesh(P, F, process=False)
    if (m.face_normals[0] @ (m.triangles_center[0] - base)) < 0:
        F = F[:, ::-1]
        m = trimesh.Trimesh(P, F, process=False)
    t = np.clip(((P - base) @ ax) / L, 0, 1)
    c = np.stack([.35 + .65 * np.clip(t * 2.2, 0, 1), np.ones(len(P)), np.zeros(len(P)), np.ones(len(P))], 1)
    return 'tooth', P, F, np.asarray(m.vertex_normals), c


# ================================================================ sói (ảnh 5)
WOLF_HEAD = (0, 1.060, .900)


def wolf():
    def head(P):                                                                                  # gốc ở giữa sọ, mõm hướng +z
        Q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
        d = ell(Q, V(0, .040, -.030), V(.136, .136, .170))
        d = smin(d, cap(Q, V(0, .040, .080), V(0, -.010, .200), .086, .056), .060)              # trán dốc xuống sống mũi
        d = smin(d, cap(Q, V(0, -.034, .170), V(0, -.078, .392), .062, .036), .045)             # mõm thon
        d = smin(d, cap(Q, V(0, .000, .200), V(0, -.052, .392), .026, .019), .030)              # sống mũi
        d = smin(d, ell(Q, V(0, -.060, .426), V(.030, .021, .020)), .012)                       # mũi
        d = smin(d, cap(Q, V(0, -.098, .110), V(0, -.128, .350), .052, .022), .026)             # hàm dưới
        lip = -.106 + (.392 - P[..., 2]) * .16 - .010 * np.cos(P[..., 0] * 30)
        d = np.maximum(d, -(np.abs(P[..., 1] - lip) - .0034 + 9 * np.clip(.150 - P[..., 2], 0, 1)))
        d = smin(d, cap(Q, V(.024, .040, .160), V(.092, .070, .096), .024, .026), .030)         # gờ mày
        d = smin(d, ell(Q, V(.118, -.045, -.030), V(.088, .125, .110)), .070)                   # má
        for a, b, r in ((V(.128, -.010, .000), V(.240, -.080, -.090), .064), (V(.112, -.080, .000), V(.196, -.205, -.070), .070)):
            d = smin(d, cap(Q, a, b, r, .008), .050)                                             # má lông xù thành chùm nhọn
        d = smax(d, -ell(Q, V(.078, .026, .164), V(.040, .0165, .042)), .012)                   # hốc mắt xếch
        ear = cap(Q, V(.100, .098, -.050), V(.160, .286, -.064), .088, .003)
        ear = np.maximum(ear, np.abs((Q - V(.12, .20, -.055)) @ (V(.16, .06, 1) / 1.0145)) - .032)
        ear = smax(ear, -cap(Q, V(.108, .126, .004), V(.154, .256, -.020), .052, .002), .012)
        return smin(d, ear, .030)

    def body(P):
        d = cap(P, V(0, .98, .66), V(0, .96, .20), .200, .290)                                  # cổ
        d = smin(d, ell(P, V(0, .88, .44), V(.300, .400, .300)), .12)                            # bờm ngực phủ xuống
        d = smin(d, ell(P, V(0, 1.16, .16), V(.240, .290, .360)), .16)                           # vai gồ cao hơn đầu
        d = smin(d, cap(P, V(0, .98, .02), V(0, .92, -.80), .285, .205), .15)
        d = smin(d, ell(P, V(0, .86, -.84), V(.205, .250, .230)), .12)
        for leg, r in (([(-.150, .80, .34), (-.165, .50, .42), (-.140, .26, .56), (-.135, .070, .640)], (.118, .066, .044, .042)),
                       ([(.155, .80, .24), (.160, .50, .08), (.155, .27, .06), (.155, .070, .080)], (.118, .066, .044, .042)),
                       ([(-.145, .78, -.80), (-.165, .48, -.64), (-.155, .26, -.90), (-.150, .065, -.88)], (.125, .070, .040, .038)),
                       ([(.145, .78, -.86), (.165, .48, -.80), (.155, .26, -1.06), (.150, .065, -1.06)], (.125, .070, .040, .038))):
            d = smin(d, chain(P, leg, r, .05), .07)
            x, _, z = leg[-1]
            d = smin(d, ell(P, V(x, .042, z + .050), V(.068, .044, .096)), .030)
            for s in (-.042, -.014, .014, .042):
                d = smin(d, ell(P, V(x + s, .034, z + .126), V(.0175, .032, .036)), .010)
                d = smin(d, cap(P, V(x + s, .030, z + .150), V(x + s, .006, z + .182), .0075, .0015), .006)     # vuốt
        return d

    th = -.12
    R = np.array([[1, 0, 0], [0, np.cos(th), -np.sin(th)], [0, np.sin(th), np.cos(th)]])

    def fn(P):
        H = (P - V(*WOLF_HEAD)) @ R.T / 1.16                                                       # đầu cúi thấp hơn vai như đang rình
        d = smin(head(H), body(P), .070)
        ruff = np.clip(1.15 - np.linalg.norm((P - V(0, .98, .46)) / V(.50, .52, .46), axis=-1), 0, 1)
        skin = np.clip((H[..., 2] - .060) / .10, 0, 1) * np.clip((.17 - np.abs(H[..., 0])) / .06, 0, 1) * np.clip((H[..., 1] + .20) / .06, 0, 1)
        legs = np.clip((.60 - P[..., 1]) / .12, 0, 1)
        return d + (tufts(P, 21, .019, (0, -.9, -.35)) * ruff + tufts(P, 40, .0085, (0, -.85, -.5)) * (.65 + .6 * ruff) * (1 - .55 * legs) + lumps(P, 12, .011)) * (1 - skin)
    paint = lambda v, n: (np.zeros(len(v)), np.clip((-.25 - v[:, 2]) / .8, 0, 1))
    return [build('wolf', fn, (-.56, -.02, -1.36), (.56, 1.62, 1.52), .0112, 17000, paint)]


# ================================================================ đầu thú mực (ảnh 7)
def maw():
    def up(P):
        Q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
        d = ell(Q, V(0, .10, .00), V(.60, .56, .70))
        d = smin(d, ell(Q, V(0, .14, .55), V(.46, .36, .58)), .22)
        d = smin(d, ell(Q, V(0, .07, 1.05), V(.31, .235, .50)), .18)
        d = smin(d, ell(Q, V(0, .015, 1.45), V(.20, .165, .24)), .10)
        d = smin(d, cap(Q, V(.20, .36, .42), V(.36, .30, .02), .12, .16), .12)                  # gờ mày
        for a, b, r in ((V(.30, .42, -.10), V(.52, .92, -.62), .13), (V(.12, .52, -.05), V(.20, 1.10, -.52), .11), (V(.46, .22, -.20), V(.86, .46, -.72), .12)):
            d = smin(d, cap(Q, a, b, r, .012), .09)                                             # gai bờm hất ngược
        d = smax(d, -ell(Q, V(0, -.42, .85), V(.40, .40, 1.05)), .06)                           # vòm miệng
        return smax(d, -(P[..., 1] + .16 + .10 * np.clip(P[..., 2], 0, 1)), .05)

    def low(P):
        Q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
        d = ell(Q, V(0, -.26, .05), V(.50, .24, .56))
        d = smin(d, ell(Q, V(0, -.30, .60), V(.355, .165, .60)), .14)
        d = smin(d, ell(Q, V(0, -.27, 1.10), V(.225, .125, .36)), .10)
        for a, b, r in ((V(.22, -.42, .35), V(.36, -.78, .02), .09), (V(.10, -.42, .72), V(.14, -.72, .44), .07)):
            d = smin(d, cap(Q, a, b, r, .010), .07)
        return smax(d, P[..., 1] + .235 - .10 * np.clip(P[..., 2] - .2, 0, 1), .04)
    rough = lambda fn: (lambda P: fn(P) + tufts(P, 17, .017, (0, .25, -1)) + lumps(P, 6, .020))
    base = lambda v, n: (np.zeros(len(v)), np.clip((.05 - v[:, 2]) / .55, 0, 1))
    U = [build('up', rough(up), (-.98, -.62, -.92), (.98, 1.22, 1.78), .0215, 7600, base)]
    D = [build('low', rough(low), (-.66, -.92, -.62), (.66, .06, 1.56), .0190, 4200, base)]
    # răng lởm chởm: dài ngắn xen nhau, chìa ra ngoài
    for s in (-1, 1):
        for i, t in enumerate(np.linspace(.02, .98, 11)):
            z = .22 + 1.24 * t
            x = s * (np.interp(z, [.2, .6, 1.05, 1.45], [.47, .40, .265, .10]))
            L = rng.uniform(.20, .30) * (1.55 if i in (2, 7, 9) else 1)
            U.append(tooth(V(x, -.055 - .03 * t, z), V(x * 1.04 + s * .02, -.10 - L, z + rng.uniform(-.05, .03)), .052, .046, 0, V(s, 0, .4), .10, i + 40 * (s + 1)))
        for i, t in enumerate(np.linspace(.04, .97, 10)):
            z = .20 + 1.10 * t
            x = s * (np.interp(z, [.2, .6, 1.05, 1.35], [.42, .345, .225, .085]))
            L = rng.uniform(.17, .26) * (1.5 if i in (4, 8) else 1)
            D.append(tooth(V(x, -.255 + .05 * t, z), V(x * 1.05 + s * .02, -.20 + L, z + rng.uniform(-.02, .05)), .046, .042, 0, V(s, 0, .4), .10, i + 400 * (s + 2)))
    return [merge('up', U), merge('low', D)]


# ================================================================ độc nhãn (ảnh 3)
def cyclops():
    lip = lambda a: -.46 + .60 * np.clip(np.abs(a) / 1.34, 0, 1.3) ** 1.8                          # đường miệng cười, hai khóe vểnh lên
    gap = lambda a: .225 * np.clip(1 - np.clip(np.abs(a) / 1.34, 0, 1) ** 2.4, 0, 1)                 # nửa khoảng hở giữa hai môi
    EYE = V(0, .285, .60)

    def shell(P):
        d = ell(P, V(0, 0, 0), V(1.02, 1.0, .96))
        d = smin(d, ell(P, V(0, .52, -.10), V(.86, .62, .82)), .2)
        d = smin(d, ell(P, V(0, -.44, .12), V(.84, .52, .80)), .2)
        ring = np.sqrt((np.hypot(P[..., 0] / 1.06, P[..., 1] - EYE[1]) - .585) ** 2 + (P[..., 2] - .735) ** 2) - .118    # vành mắt dày
        d = smin(d, ring, .10)
        return smax(d, -(np.linalg.norm(P - V(0, .285, .86), axis=-1) - .545), .03)                  # hốc mắt

    def lips(P, s):
        a = np.arctan2(P[..., 0], P[..., 2])
        y = lip(a)
        rr = np.hypot(P[..., 0], P[..., 2])
        front = np.clip((1.34 - np.abs(a)) / .12, 0, 1)
        y = y + s * gap(a)
        ridge = np.sqrt((P[..., 1] - (y + s * .055)) ** 2 + (rr - .900) ** 2) - .064
        return y, front, ridge + (1 - front) * .5

    def up(P):
        y, fr, ridge = lips(P, 1)
        d = smin(shell(P), ridge, .05)
        return smax(d, -(P[..., 1] - y + .085 * np.exp(-(P[..., 0] / .5) ** 2) * np.clip((.86 - np.hypot(P[..., 0], P[..., 2])) / .1, 0, 1)), .02)      # vòm miệng kín, hơi võng để che đáy con mắt

    def low(P):
        y, fr, ridge = lips(P, -1)
        d = smin(shell(P), ridge, .05)
        d = smax(d, (P[..., 1] - y), .02)
        return smax(d, -ell(P, V(0, -.18, .02), V(.80, .62, .76)), .04)

    def swirl(fn):
        def g(P):                                                                                 # nét cọ xoáy quanh con mắt
            q = P - EYE
            r, a = np.hypot(q[..., 0], q[..., 1]), np.arctan2(q[..., 1], q[..., 0])
            w = np.clip((r - .62) / .2, 0, 1)
            return fn(P) + w * (.017 * np.sin(a * 13 + r * 17 + 2 * np.sin(a * 5)) + .012 * np.sin(a * 29 - r * 9 + 1.3 * np.sin(r * 11))) + lumps(P, 5, .016)
        return g
    base = lambda v, n: (np.zeros(len(v)), np.clip((-.35 - v[:, 2]) / .5, 0, 1))
    roof = lambda v, n: np.where((n[:, 1] < -.25) & (np.hypot(v[:, 0], v[:, 2]) < .875) & (v[:, 1] < .30), .05, 1)
    bowl = lambda v, n: np.where(ell(v, V(0, -.18, .02), V(.80, .62, .76)) < .035, .05, 1)
    U = [build('up', swirl(up), (-1.22, -.72, -1.18), (1.22, 1.30, 1.18), .0215, 10500, base, shade=roof)]
    D = [build('low', swirl(low), (-1.12, -1.16, -1.06), (1.12, .42, 1.16), .0215, 6500, base, shade=bowl)]
    a, k = -1.20, 0                                                                               # răng khối vuông vức không đều, thưa hở như tranh
    while a < 1.20:
        w = rng.uniform(.062, .088) * (1.0 - .25 * abs(a) / 1.2)
        c = a + w / .86
        d = V(np.sin(c), 0, np.cos(c))
        U.append(tooth(d * .862 + V(0, lip(c) + gap(c) + .060, 0), d * .905 + V(rng.normal(0, .010), lip(c) + rng.uniform(.026, .072), 0), w * .97, .055, .04, d, .90, k))
        a += 2 * w / .86 + rng.uniform(.004, .020)
        k += 1
    a = -1.16
    while a < 1.16:
        w = rng.uniform(.056, .078) * (1.0 - .25 * abs(a) / 1.2)
        c = a + w / .84
        d = V(np.sin(c), 0, np.cos(c))
        D.append(tooth(d * .850 + V(0, lip(c) - gap(c) - .060, 0), d * .885 + V(rng.normal(0, .010), lip(c) - rng.uniform(.020, .062), 0), w * .97, .052, .03, d, .90, 100 + k))
        a += 2 * w / .84 + rng.uniform(.004, .020)
        k += 1
    return [merge('up', U), merge('low', D)]


# ================================================================ quỷ sừng nai (ảnh 9): nửa thân trên, tay do game dựng
def stag():
    beams = []

    def branch(pts, r0, r1, n=9):
        c = curve([(*p, 0) for p in pts], n)[:, :3]
        beams.append((c, np.linspace(r0, r1, n) ** 1.0))
    for s, j in ((1, 1.0), (-1, .94)):
        o = lambda *p: tuple(np.array(p) * [s * j, 1 + (1 - j) * .4, 1] + [0, -.30, .14])
        branch([o(.15, .80, .10), o(.42, .98, .02), o(.86, 1.14, -.10), o(1.30, 1.46, -.12), o(1.58, 1.98, -.02), o(1.52, 2.58, .10)], .104, .017, 13)      # nhánh chính vươn ra ngoài
        branch([o(1.30, 1.46, -.12), o(1.66, 1.52, -.05), o(1.98, 1.78, .06), o(2.04, 2.12, .12)], .062, .007)
        branch([o(1.55, 1.86, -.04), o(1.86, 2.06, .05), o(1.98, 2.44, .12)], .050, .006)
        branch([o(1.57, 2.20, .02), o(1.36, 2.44, .10), o(1.26, 2.76, .16)], .046, .006)
        branch([o(1.02, 1.24, -.12), o(1.14, 1.62, -.04), o(1.04, 2.06, .08)], .058, .006)
        branch([o(1.10, 1.56, -.04), o(1.30, 1.78, .04), o(1.34, 2.02, .08)], .038, .005)
        branch([o(.62, 1.05, -.04), o(.90, .98, .10), o(1.18, 1.02, .22), o(1.36, 1.18, .30)], .058, .006)                                             # nhánh thấp chìa ra trước
        branch([o(.98, .98, .13), o(1.12, .86, .24), o(1.30, .84, .32)], .038, .005)
        branch([o(.13, .84, .06), o(.30, 1.24, -.04), o(.44, 1.74, -.06), o(.70, 2.26, .02), o(.76, 2.86, .12)], .084, .011, 12)                        # nhánh giữa dựng đứng
        branch([o(.40, 1.60, -.06), o(.64, 1.76, .04), o(.78, 2.04, .10)], .050, .006)
        branch([o(.62, 2.10, .00), o(.46, 2.36, .08), o(.44, 2.66, .14)], .042, .006)
        branch([o(.72, 2.42, .05), o(.94, 2.60, .12), o(1.00, 2.86, .16)], .036, .005)
        branch([o(.30, 1.24, -.04), o(.52, 1.30, .10), o(.66, 1.50, .18)], .042, .006)
        branch([o(.07, .86, .08), o(.13, 1.36, .02), o(.12, 1.96, .06), o(.22, 2.42, .12)], .036, .008, 10)                                             # nhánh trong mảnh
        branch([o(.13, 1.60, .04), o(.24, 1.80, .10), o(.25, 2.02, .14)], .020, .006)

    def antlers(P):
        d = np.full(P.shape[:-1], 9.)
        for c, r in beams:
            lo, hi = c.min(0) - .22, c.max(0) + .22
            m = np.all((P > lo) & (P < hi), -1)
            if not m.any():
                continue
            q = P[m]
            e = np.full(len(q), 9.)
            for i in range(len(c) - 1):
                e = np.minimum(e, cap(q, c[i], c[i + 1], r[i], r[i + 1]))
            d[m] = smin(d[m], e, .055)
        return d + tufts(P, 30, .0045, (0, 1, 0))

    drips = []
    for i in range(46):                                                                          # giẻ rách rủ dưới vai và quanh thân
        x = rng.uniform(-1.75, 1.75)
        y = np.interp(abs(x), [0, .8, 1.4, 1.8], [-.35, -.30, -.18, -.12]) + rng.uniform(-.08, .05)
        L = rng.uniform(.25, .75) * (1.5 if rng.random() < .25 else 1)
        z = rng.uniform(-.26, .34)
        drips.append((V(x, y, z), V(x + rng.uniform(-.07, .07), y - L, z + rng.uniform(-.05, .08)), rng.uniform(.035, .075)))

    def torso(P):
        d = chain(P, [(0, -.10, 0), (0, -1.1, .02), (0, -2.4, .0), (0, -3.6, -.05)], (.78, .86, .74, .66), .25)
        d = smin(d, ell(P, V(0, -.62, .08), V(1.14, .92, .60)), .25)
        for s in (-1, 1):
            d = smin(d, cap(P, V(s * .25, .00, 0), V(s * 1.25, -.05, .02), .44, .33), .22)
            d = smin(d, cap(P, V(s * 1.15, -.04, .02), V(s * 1.95, -.02, .05), .33, .27), .15)
            for a, b, r in ((V(s * .95, .22, -.05), V(s * 1.02, .62, -.16), .07), (V(s * 1.30, .18, 0), V(s * 1.42, .52, -.08), .06), (V(s * 1.62, .16, .02), V(s * 1.70, .44, -.02), .05), (V(s * .66, .30, -.14), V(s * .66, .66, -.30), .07)):
                d = smin(d, cap(P, a, b, r, .006), .07)                                          # gai xương chọc lên khỏi vai
        for a, b, r in drips:
            d = smin(d, cap(P, a, b, r, .006), .06)
        d = smin(d, cap(P, V(0, .05, .04), V(0, .36, .24), .38, .26), .18)                          # cổ
        return d

    def head(P):                                                                                  # đầu rụt ngang vai, mắt nằm đúng đường vai như trong tranh
        Q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
        d = ell(Q, V(0, .40, .34), V(.270, .235, .290))
        d = smin(d, cap(Q, V(0, .30, .50), V(0, .06, .62), .165, .070), .10)
        d = smin(d, cap(Q, V(.05, .400, .570), V(.21, .372, .470), .050, .056), .05)                 # gờ mày
        for a, b, r in ((V(.12, .12, .44), V(.17, -.34, .50), .090), (V(.00, .02, .56), V(.00, -.44, .56), .090), (V(.22, .22, .32), V(.36, -.16, .40), .090)):
            d = smin(d, cap(Q, a, b, r, .010), .06)                                              # râu lông dưới hàm
        return smax(d, -ell(Q, V(.122, .288, .628), V(.060, .028, .056)), .014)

    def fn(P):
        b = smin(torso(P), head(P), .09)
        b = b + tufts(P, 11, .026, (0, 1, .05)) * (.35 + .65 * np.clip((.35 - P[..., 1]) / .4, 0, 1)) + lumps(P, 4.5, .034) * (1 - .8 * np.clip((P[..., 1] - .3) / .2, 0, 1))
        return smin(b, antlers(P), .035)
    paint = lambda v, n: (np.zeros(len(v)), np.clip((-1.7 - v[:, 1]) / 1.6, 0, 1))
    return [build('stag', fn, (-2.26, -3.95, -.98), (2.26, 3.05, 1.02), .0265, 21000, paint)]


if __name__ == '__main__':
    out, want = sys.argv[1], sys.argv[2:] or ['wolf', 'maw', 'cyclops', 'stag']
    for w in want:
        print(w)
        save(os.path.join(out, w + '.glb'), {'wolf': wolf, 'maw': maw, 'cyclops': cyclops, 'stag': stag}[w]())
