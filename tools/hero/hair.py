"""Tóc bạc của cô bé: ngôi rẽ lệch hở trán chữ V, tóc bob tới hàm, bím ba lọn vắt vai trái, vài sợi hất rời như trong tranh.

Mỗi lọn là một ống dẹt thon hai đầu có sống giữa, nên viền nét và vệt sáng chạy theo từng lọn.
"""
import numpy as np
from scipy.spatial import cKDTree

import joints as R
from core import Mesh, chain_weights, circle, frames, lerp, merge, norm, outward, sheet, smoothstep, spline, tube

C = np.array([0.0, 1.372, .002])                 # tâm sọ
APEX = np.array([-.0374, 1.4570])                # đỉnh ngôi chữ V trên trán (x, y)
WHORL = np.array([-.006, 1.4905, .012])          # xoáy tóc trên đỉnh đầu


class Scalp:
    """Bán kính da đầu theo hướng, nội suy từ lưới đầu thật."""

    def __init__(self, P):
        d = P - C
        r = np.linalg.norm(d, axis=1)
        self.t, self.r = cKDTree(d / r[:, None]), r

    def radius(self, dirs):
        d, i = self.t.query(np.atleast_2d(dirs), k=8)
        w = 1 / (d + .03) ** 2
        return (self.r[i] * w).sum(1) / w.sum(1)

    def at(self, az, el, off=0.0):
        a, e = np.radians(np.asarray(az, float)), np.radians(np.asarray(el, float))
        d = np.stack(np.broadcast_arrays(np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)), -1)
        return C + d * (self.radius(d.reshape(-1, 3)).reshape(d.shape[:-1])[..., None] + np.asarray(off, float)[..., None])

    def push(self, p, off):
        p = np.atleast_2d(np.asarray(p, float))
        d = p - C
        r = np.linalg.norm(d, axis=-1, keepdims=True)
        need = self.radius(d / r)[:, None] + np.asarray(off, float).reshape(-1, 1)
        return C + d / r * np.maximum(r, need)

    def front(self, x, y, off):
        """Điểm trên mặt trước của đầu tại (x, y) nhìn thẳng, cách da `off`."""
        z = .10
        for _ in range(14):
            d = np.array([x, y, z]) - C
            r = np.linalg.norm(d)
            need = self.radius((d / r)[None])[0] + off
            q = need ** 2 - (x - C[0]) ** 2 - (y - C[1]) ** 2
            z = lerp(z, C[2] + np.sqrt(max(q, .012 ** 2)), .7)
        return np.array([x, y, z])


def lens(n_top=6, belly=.35):
    x = np.linspace(-1, 1, n_top + 1)
    top = np.stack([x, 1 - np.abs(x) ** 2.2], 1)
    xb = np.linspace(1, -1, 4)[1:-1]
    return np.concatenate([top, np.stack([xb, -belly * (1 - xb ** 2)], 1)])


SEC, SEC_S = lens(), lens(4)
_u = [0.0]


def strand(pts, w, th, up=None, n=14, taper=(.55, .35), tip=.05, root_ao=.75, twist=None, head=.45, sec=None, mid=.45, ease=1.0, loose=1.0, ln=1.0, tipw=1.9):
    """Một lọn tóc. w: bề rộng lớn nhất, th: độ dày. up=None nghĩa là sống lọn hướng ra khỏi sọ."""
    sec = SEC if sec is None else sec
    p = spline(pts, n, ease=ease)
    t = np.linspace(0, 1, n) ** ease
    u = norm((p - C) * [1, .35, 1]) if up is None else np.broadcast_to(np.asarray(up, float), p.shape)
    wide = np.where(t < mid, lerp(taper[0], 1, smoothstep(0, mid, t)), 1.0) * np.where(t > taper[1], 1 - np.clip((t - taper[1]) / (1 - taper[1]), 0, 1) ** tipw, 1.0)
    wide = np.maximum(wide, tip * (t > .5))
    thick = np.maximum(np.where(t > .5, 1 - ((t - .5) / .5) ** 2, 1.0), .10) * lerp(.7, 1, smoothstep(0, .3, t))
    tw = None if twist is None else np.radians(np.interp(t, np.linspace(0, 1, len(twist)), twist))
    m = tube('hair', p, sec, u, scale=np.stack([wide * w / 2, thick * th], 1), twist=tw)
    k = len(sec) + 1
    ring = np.concatenate([np.repeat(np.arange(n), k), [0, n - 1]])
    side = np.concatenate([np.tile(np.append(sec[:, 1], sec[0, 1]), n), [0, 0]])
    across = np.concatenate([np.tile(np.append(sec[:, 0], sec[0, 0]), n), [0, 0]])
    tt = t[ring]
    _u[0] = (_u[0] + .381966) % 1.0
    uo = _u[0]
    m.UV = np.stack([uo + (across * .5 + .5) * np.clip(w / .085, .08, .6), tt], 1)
    m.calc_normals()
    if head > 0:                                   # pha với hình cầu của đầu để mảng sáng tối liền lạc như tranh vẽ
        ball = norm(m.P - C)
        m.N = norm(lerp(m.N, np.where((side > 0)[:, None], ball, m.N), head))
    ao = np.where(side >= 0, 1.0, .35) * lerp(root_ao, 1.0, smoothstep(0, .28, tt))
    ao = np.where((side >= 0) & (np.abs(across) > .95), ao * .80, ao)
    m.data(ao=ao, line=np.clip(1.10 - tt * .50, .35, 1) * ln * smoothstep(0, .10, tt), spec=np.where(side > 0, 1.0, 0.0), extra=np.full(len(tt), uo))
    m.W = R.head_w(m.P, smoothstep(.30, .95, tt) * loose)
    return m


def cap(sc):
    """Lớp tóc ôm sát đầu, có rãnh chải; phía trước chừa trán theo ngôi chữ V."""
    nu, nv = 96, 13
    az = np.linspace(-180, 180, nu, endpoint=False)
    # đường chân tóc: đỉnh ngôi lệch phải, thái dương thấp, gáy thấp nhất
    el0 = np.interp(az, [-180, -140, -104, -88, -78, -66, -54, -46, -37, -28, -22, -17, -9, 3, 15, 28, 43, 55, 66, 78, 88, 104, 140, 180],
                    [-50, -50, -46, -38, -30, -20, -10, 0, 12, 26, 48, 40, 29, 20, 14, 10, 6, -2, -13, -25, -38, -46, -50, -50])
    td = norm(WHORL - C)
    rid = sum(a * np.sin(np.radians(az) * f + k * 1.7) for k, (f, a) in enumerate(((15, .45), (27, .35), (43, .25))))
    S = np.zeros((nv, nu, 3))
    for j in range(nu):
        a, e = np.radians(az[j]), np.radians(el0[j])
        d0 = np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)])
        ang = np.arccos(np.clip(d0 @ td, -1, 1))
        for i in range(nv):
            t = (i / (nv - 1)) ** .92
            th = t * (ang - .012)
            d = (np.sin(ang - th) * d0 + np.sin(th) * td) / np.sin(ang)
            S[i, j] = C + d * (sc.radius(d[None])[0] + (.0045 + .0055 * np.sin(np.pi * np.clip(t * 1.05, 0, 1)) ** .8 + .0014 * rid[j] * smoothstep(0, .12, t) * smoothstep(1, .8, t)) * smoothstep(-.02, .10, t) + .0006)
    m = outward(sheet('hair', S, ((0, 0), (7, 1)), closed=True), lambda P: P * 0 + C)
    t = np.repeat(np.linspace(0, 1, nv), nu + 1)
    m.calc_normals()
    m.N = norm(lerp(m.N, norm(m.P - C), .45))
    m.data(ao=np.full(len(t), .80), line=np.full(len(t), .5), spec=np.full(len(t), .6), extra=np.zeros(len(t)))
    m.W = {'head': np.ones(len(m.P))}
    return m


def build(P_head):
    sc = Scalp(P_head)
    out = [cap(sc)]
    f = sc.front
    apex = f(*APEX, .010)
    part = lambda q, off=.014: sc.push(lerp(apex, WHORL, q)[None], off)[0]          # đường ngôi: từ trán lên xoáy

    def slerp(a, b, t):
        w = np.arccos(np.clip(a @ b, -1, 1))
        return norm((np.sin((1 - t) * w) * a + np.sin(t * w) * b) / max(np.sin(w), 1e-6))

    def comb(q, az, off, y_end, w, th=.012, el=2, tipin=.92, cu=.0, fwd=.0, n=17, start=.012, ts=(.28, .60, 1), **k):
        """Lọn chải từ điểm q trên đường ngôi, trượt theo mặt sọ tới hướng az rồi buông thẳng xuống y_end."""
        a = part(q, start)
        e = np.radians(el)
        r_ = np.radians(az)
        s = np.array([np.sin(r_), 0, np.cos(r_)])
        d0, d1 = norm(a - C), norm(s * np.cos(e) + [0, np.sin(e), 0])
        pts = [a]
        for t in ts:
            d = slerp(d0, d1, t)
            pts.append(C + d * (sc.radius(d[None])[0] + lerp(start, off, smoothstep(0, .55, t))))
        L = pts[-1]
        r = np.linalg.norm((L - C) * [1, 0, 1])
        side = np.array([np.cos(r_), 0, -np.sin(r_)])
        for t, k_ in ((.50, lerp(1, tipin, .25)), (1, tipin)):
            pts.append(np.array([C[0], lerp(L[1], y_end, t), C[2]]) + s * r * k_ + side * cu * t ** 1.5 + [0, 0, fwd * t])
        kw = dict(taper=(.24, .66), mid=.40, root_ao=.80, head=.60, tipw=2.3)
        kw.update(k)
        return strand(pts, w, th, n=n, **kw)

    rng = np.random.default_rng(5)
    # ---------------- gáy: tỏa từ xoáy, hai lớp so le
    for az in np.linspace(108, 252, 9):
        out.append(comb(1, az, .010, 1.258 + rng.uniform(-.004, .004), .064, .012, cu=rng.uniform(-.004, .004), tipin=.86, start=.008))
    for az in np.linspace(100, 260, 10):
        out.append(comb(1, az, .018, 1.263 + rng.uniform(-.006, .008), .056, .012, cu=rng.uniform(-.008, .008), tipin=.90, start=.012))
    for az, w, y in ((120, .015, 1.250), (150, .018, 1.246), (185, .015, 1.249), (214, .018, 1.245), (244, .015, 1.250)):
        out.append(comb(1, az, .024, y, w, .007, cu=rng.uniform(-.012, .012), tipin=.93, sec=SEC_S, start=.016))
    # ---------------- hai bên: từ đường ngôi trượt xuống tai
    for sg in (-1, 1):
        for q, az, off, y, w in ((.10, 50, .009, 1.262, .046), (.30, 62, .010, 1.258, .052), (.52, 76, .010, 1.257, .054), (.74, 90, .010, 1.257, .054), (.90, 102, .010, 1.258, .054)):
            out.append(comb(q, sg * az, off, y, w, .012, tipin=.90, start=.008))
        for q, az, off, y, w, cu in ((.20, 57, .018, 1.252, .050, .004), (.42, 70, .019, 1.250, .054, -.003), (.64, 84, .019, 1.250, .054, .004), (.84, 97, .018, 1.254, .052, -.004)):
            out.append(comb(q, sg * az, off, y, w, .013, tipin=.93, cu=cu * sg, start=.012))
        for q, az, y, w, cu in ((.34, 64, 1.236, .016, .010), (.58, 80, 1.240, .014, -.010), (.80, 93, 1.238, .016, .008)):
            out.append(comb(q, sg * az, .026, y, w, .007, tipin=.97, cu=cu * sg, sec=SEC_S, start=.016))

    # ---------------- mái
    def sweep(pts, w, th=.012, n=17, **k):
        kw = dict(taper=(.30, .60), mid=.42, root_ao=.78, head=.55, tipw=2.0)
        kw.update(k)
        return strand(pts, w, th, n=n, **kw)

    x3 = lambda x, y, z: np.array([x, y, z], float)
    out += [
        # bên phải cô bé: một lọn lớn từ đỉnh ngôi ôm thái dương, rủ tới hàm, và một lọn mảnh phủ ngoài
        sweep([part(.02, .013), f(-.0500, 1.4340, .016), f(-.0680, 1.4030, .018), f(-.0835, 1.3680, .020), x3(-.0945, 1.3300, .106), x3(-.0930, 1.2890, .099), x3(-.0760, 1.2470, .095)], .044, .012),
        sweep([part(.09, .015), f(-.0590, 1.4400, .019), f(-.0790, 1.4080, .021), f(-.0950, 1.3680, .021), x3(-.1060, 1.3240, .090), x3(-.1045, 1.2800, .083), x3(-.0890, 1.2420, .080)], .044, .012),
        sweep([part(.03, .018), f(-.0480, 1.4400, .021), f(-.0670, 1.4100, .023), f(-.0810, 1.3740, .024), x3(-.0900, 1.3380, .116), x3(-.0890, 1.3030, .109), x3(-.0800, 1.2720, .105)], .014, .007, n=15, sec=SEC_S),
        # bên trái: ba lọn vuốt chéo qua trán, đầu nhọn dừng ở thái dương
        sweep([part(-.02, .013), f(-.0240, 1.4420, .015), f(-.0020, 1.4175, .017), f(.0190, 1.4020, .017), f(.0330, 1.3900, .015), f(.0430, 1.3770, .012)], .032, .010, taper=(.42, .42), root_ao=.72),
        sweep([part(.02, .015), f(-.0130, 1.4480, .018), f(.0160, 1.4240, .020), f(.0440, 1.4030, .020), f(.0610, 1.3860, .017), f(.0700, 1.3660, .013)], .040, .011, taper=(.40, .45), root_ao=.72),
        sweep([part(.08, .016), f(.0000, 1.4590, .020), f(.0320, 1.4340, .022), f(.0610, 1.4060, .022), f(.0800, 1.3780, .020), x3(.0915, 1.3460, .112), x3(.0935, 1.3160, .104)], .046, .012, taper=(.36, .55), root_ao=.74),
        sweep([part(.16, .015), f(.0160, 1.4650, .019), f(.0500, 1.4380, .021), f(.0790, 1.4040, .021), f(.0960, 1.3680, .020), x3(.1060, 1.3240, .090), x3(.1030, 1.2840, .083), x3(.0895, 1.2500, .080)], .046, .012),
        # lọn cong nhỏ trước tai như trong tranh
        sweep([f(.0560, 1.4080, .025), f(.0760, 1.3800, .025), x3(.0900, 1.3500, .114), x3(.0930, 1.3180, .111), x3(.0855, 1.2930, .112), x3(.0745, 1.2890, .114)], .014, .007, n=16, sec=SEC_S, taper=(.35, .45)),
        sweep([part(.12, .020), f(.0560, 1.4320, .026), f(.0870, 1.3920, .026), x3(.1010, 1.3440, .106), x3(.1020, 1.2980, .100), x3(.0930, 1.2640, .100)], .015, .007, n=15, sec=SEC_S),
    ]
    # ---------------- sợi hất rời hai bên thái dương và lọn vòng thả bên má
    fly = dict(sec=SEC_S, head=.2, taper=(.40, .30), root_ao=.85, ln=.75)
    out += [
        strand([sc.at(-50, 58, .012), sc.at(-58, 42, .020), sc.at(-66, 30, .029), x3(-.1330, 1.4120, .036), x3(-.1530, 1.4060, .042), x3(-.1690, 1.4110, .046)], .0135, .006, up=[0, .9, .3], n=15, **fly),
        strand([sc.at(-62, 48, .014), sc.at(-72, 30, .024), sc.at(-80, 12, .033), x3(-.1450, 1.3560, .022), x3(-.1500, 1.3150, .026), x3(-.1410, 1.2790, .036), x3(-.1290, 1.2620, .044)], .0100, .005, n=16, **fly),
        strand([sc.at(48, 60, .012), sc.at(56, 44, .020), sc.at(64, 32, .029), x3(.1320, 1.4170, .034), x3(.1520, 1.4120, .038), x3(.1680, 1.4200, .042)], .0135, .006, up=[0, .9, .3], n=15, **fly),
        strand([sc.at(66, 48, .014), sc.at(76, 30, .024), sc.at(85, 12, .033), x3(.1480, 1.3580, .010), x3(.1560, 1.3200, .010), x3(.1500, 1.2820, .016)], .0100, .005, n=15, **fly),
        strand([sc.at(100, 40, .016), sc.at(103, 20, .024), sc.at(104, 2, .031), x3(.1400, 1.3200, -.034), x3(.1440, 1.2820, -.036), x3(.1360, 1.2520, -.030)], .0090, .005, n=14, **fly),
        strand([sc.at(-100, 40, .016), sc.at(-103, 20, .024), sc.at(-104, 2, .031), x3(-.1400, 1.3180, -.034), x3(-.1430, 1.2800, -.036), x3(-.1330, 1.2480, -.028)], .0090, .005, n=14, **fly),
    ]
    return [merge(out, 'hair')] + braid()


# ---------------------------------------------------------------- bím tóc
def braid():
    """Ba lọn bện quanh đường BRAID, dây buộc chàm thắt nơ, đuôi tua xòe."""
    root = np.array([[.0830, 1.3330, -.020], [.0980, 1.3130, .006]])
    pts = np.concatenate([root, R.BRAID])
    N = 200
    path = spline(pts, N)
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    # tham số xương: 0 ở gốc BRAID, tăng 1 mỗi đốt
    d, idx = cKDTree(path).query(R.BRAID)
    par = np.interp(np.arange(N), idx, np.arange(len(R.BRAID)))
    par[:idx[0]] = 0
    T, Bn, U = frames(path, np.array([.34, .05, 1.0]))
    end = seg[idx[-1]] - .078                              # chỗ buộc
    out, rib = [], []
    s = np.linspace(0, end, 104)
    at = lambda A, x: np.stack([np.interp(x, seg, A[:, k]) for k in range(3)], 1)
    L = .1240                                              # bước bện
    tap = np.interp(s / end, [0, .10, .5, .92, 1], [.62, 1.0, 1.0, .82, .62])
    P0, B0, U0 = at(path, s), at(Bn, s), at(U, s)
    for k in range(3):
        ph = TAU * s / L + k * TAU / 3
        c = P0 + B0 * (np.sin(ph) * .0150 * tap)[:, None] + U0 * (np.sin(2 * ph) * .0088 * tap)[:, None]
        # mỗi lọn phồng ở giữa, thắt ở chỗ đan; xoay nhẹ theo chiều đan
        w = (.0172 + .0030 * np.cos(2 * ph)) * tap
        h = (.0118 + .0012 * np.cos(2 * ph + 1)) * tap
        sec = np.stack([np.cos(np.linspace(0, TAU, 10, endpoint=False)), np.sin(np.linspace(0, TAU, 10, endpoint=False))], 1)
        up = norm(U0 + B0 * (.55 * np.sin(ph))[:, None])
        m = tube('hair', c, sec, up, scale=np.stack([w, h], 1), twist=np.radians(30) * np.cos(ph))
        r = np.concatenate([np.repeat(np.arange(len(s)), 11), [0, len(s) - 1]])
        v = (s[r] / L * 2 + k * 2 / 3) % 2
        q = np.concatenate([np.tile(np.append(np.arange(10), 10) / 10, len(s)), [.5, .5]])
        m.UV = np.stack([.12 + k * .21 + q * .30, .38 + .30 * np.abs(v - 1)], 1)
        m.calc_normals()
        depth = np.sin(2 * ph)[r] * .5 + .5
        side = np.concatenate([np.tile(np.append(sec[:, 1], sec[0, 1]), len(s)), [0, 0]])
        m.data(ao=np.clip(.50 + .32 * depth + .30 * np.maximum(side, 0), .2, 1), line=np.full(len(r), .95), spec=np.where(side > .1, 1, 0) * depth, extra=np.full(len(r), .2 + k * .3))
        hd = smoothstep(1.262, 1.292, m.P[:, 1])
        W = R.braid_w(np.interp(s[r], seg, par))
        m.W = {b: x * (1 - hd) for b, x in W.items()}
        m.W['head'] = hd
        out.append(m)
    # đuôi tua
    rng = np.random.default_rng(3)
    e = end - .004
    pe, te, be, ue = (at(A, np.array([e]))[0] for A in (path, T, Bn, U))
    te = norm(norm(te) * .6 + np.array([-.10, -1, .10]))
    be = norm(be - te * (be @ te))
    ue = np.cross(te, be) * np.sign(np.cross(te, be)[2])
    for i in range(15):
        a = i * 2.39996
        rr = np.sqrt((i + .5) / 15)
        x, z = np.cos(a) * rr, np.sin(a) * rr
        ln = .098 * rng.uniform(.80, 1.08)
        q = [pe + be * x * .0050 + ue * z * .0045, pe + te * .020 + be * x * .0135 + ue * z * .0100, pe + te * ln * .55 + be * x * .0195 + ue * z * .0130, pe + te * ln * .82 + be * (x * .0190 + rng.uniform(-.004, .004)) + ue * z * .0120, pe + te * ln + be * (x * .0245 + rng.uniform(-.008, .008)) + ue * z * .0135]
        m = strand(q, .0135 if i % 3 else .0095, .0050, up=norm(ue * (.4 + z) + be * x * .8 + 1e-3), n=10, taper=(.45, .45), sec=SEC_S, head=0, root_ao=.55, ln=.8)
        t = np.concatenate([np.repeat(np.linspace(0, 1, 10), len(SEC_S) + 1), [0, 1]])
        n_ = len(R.BRAID) - 1
        m.W = R.braid_w(lerp(np.interp(e, seg, par), n_, t))
        out.append(m)
    # dây buộc và nơ chàm
    wq = R.braid_w(np.array([np.interp(e, seg, par)]))
    ring = np.linspace(0, TAU, 20, endpoint=False)
    for o in (-.0060, .0, .0060):
        c = pe + te * o + be * (np.cos(ring) * .0118)[:, None] + ue * (np.sin(ring) * .0102)[:, None]
        S = []
        for a in np.linspace(0, TAU, 6, endpoint=False):
            S.append(c + (be * np.cos(ring)[:, None] + ue * np.sin(ring)[:, None]) * np.cos(a) * .0032 + te * np.sin(a) * .0034)
        S.append(S[0])
        rib.append(outward(sheet('ribbon', np.array(S), closed=True), lambda P: pe + te * ((P - pe) @ te)[:, None]))
    f = ue * .0125
    for sd in (-1, 1):
        a = np.linspace(0, TAU, 18)
        loop = pe + f + be[None] * (sd * (.0150 - .0150 * np.cos(a)))[:, None] + te[None] * (-.0085 * np.sin(a) * (1 + .3 * np.cos(a)) - .001)[:, None] + ue[None] * (.0040 * np.sin(a / 2))[:, None]
        rib.append(tube('ribbon', loop, np.array([(-1, 0), (-.6, .8), (.6, .8), (1, 0), (.6, -.8), (-.6, -.8)]), ue + te * .4, scale=np.tile([.0042, .0011], (18, 1))))
        tail = spline([pe + f, pe + f + be * sd * .010 + te * .014, pe + f * .9 + be * sd * .015 + te * .034, pe + f * .8 + be * sd * .013 + te * .052], 10)
        rib.append(tube('ribbon', tail, np.array([(-1, 0), (-.6, .8), (.6, .8), (1, 0), (.6, -.8), (-.6, -.8)]), ue, scale=np.stack([np.interp(np.linspace(0, 1, 10), [0, .3, 1], [.0022, .0044, .0050]), np.full(10, .0010)], 1)))
    rib.append(tube('ribbon', spline([pe + f * 1.05 - te * .006, pe + f * 1.25, pe + f * 1.05 + te * .006], 5), circle(8, .0052, .0034), ue))
    for m in rib:
        m.W = {b: np.full(len(m.P), x[0]) for b, x in wq.items()}
        m.N = None
        m.data(line=np.full(len(m.P), .9))
        c0, c1 = __import__('outfit').SILK['ribbon']
        m.UV = np.tile([(c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2], (len(m.P), 1))
    return [merge(out, 'hair'), merge(rib, 'ribbon')]


TAU = 2 * np.pi
