"""Trang phục của cô bé: haori chàm tay rộng, kimono xanh lục, obi đen hoa vàng, váy lót trắng xếp ly, tất tabi và dép zori.

Mỗi món là một mặt tham số (góc quanh người, độ cao) nên lưới đều, hoa văn không méo và viền nét chạy liền.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator

import joints as R
from core import Mesh, circle, frames, lerp, merge, norm, outward, sheet, smoothstep, spline, tube

HEM_Y, UNDER_Y, ROBE_Y = .265, .147, .440


# ---------------------------------------------------------------- ô texture (toạ độ 0..1)
def cell(x, y, w, h, s=2048):
    return ((x / s, y / s), ((x + w) / s, (y + h) / s))


HAORI = {'body': cell(0, 0, 2048, 1180), 'sleeve': cell(0, 1190, 1500, 760), 'band': cell(0, 1960, 2048, 80), 'plain': cell(1560, 1240, 200, 200)}
SILK = {'skirt': cell(0, 0, 2048, 980), 'obi': cell(0, 990, 2048, 300), 'torso': cell(0, 1300, 900, 420), 'collar': cell(0, 1730, 1400, 80), 'juban': cell(0, 1820, 1400, 50),
        'under': cell(0, 1880, 2048, 160), 'obiage': cell(910, 1300, 700, 90), 'cord': cell(910, 1400, 700, 50), 'sock': cell(910, 1460, 480, 260), 'sole': cell(1420, 1460, 200, 120),
        'strap': cell(1420, 1590, 200, 60), 'fold': cell(1420, 1660, 600, 50), 'dark': cell(1660, 1300, 120, 120), 'white': cell(1800, 1300, 120, 120), 'teal': cell(1660, 1440, 120, 120), 'ribbon': cell(1800, 1440, 120, 120)}


def put(m, c):
    """Đưa UV 0..1 vào ô texture, chừa lề nửa điểm ảnh để không lem sang ô bên."""
    (x0, y0), (x1, y1) = c
    e = 1.5 / 2048
    u, v = np.clip(m.UV[:, 0], 0, 1), np.clip(m.UV[:, 1], 0, 1)
    m.UV = np.stack([lerp(x0 + e, x1 - e, u), lerp(y0 + e, y1 - e, v)], 1)
    return m


def flat(m, c):
    m.UV = np.tile([(c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2], (len(m.P), 1))
    return m


# ---------------------------------------------------------------- tiết diện thân
P_ = 2.3


def table(rows):
    a = np.array(rows, float)
    a = a[np.argsort(a[:, 0])]
    f = [PchipInterpolator(a[:, 0], a[:, k]) for k in range(1, a.shape[1])]
    return lambda y: [g(np.clip(y, a[0, 0], a[-1, 0])) for g in f]


def on(tab, th, y, off=0.0):
    """Điểm trên vỏ `tab` tại góc th (0 trước mặt, 90 độ bên trái cô bé) và độ cao y."""
    th, y = np.asarray(th, float), np.asarray(y, float)
    rx, zf, zb = tab(y)
    s, c, e = np.sin(th), np.cos(th), 2 / P_
    cz = (zf + zb) / 2
    r = np.where(c >= 0, zf - cz, cz - zb)
    x = (rx + off) * np.sign(s) * np.abs(s) ** e
    z = cz + (r + off) * np.sign(c) * np.abs(c) ** e
    return np.stack(np.broadcast_arrays(x, y, z), -1)


def theta_at(tab, x, y):
    """Góc của điểm có hoành độ x ở mặt trước."""
    rx = tab(y)[0]
    return np.arcsin(np.clip(np.sign(x) * (np.abs(x) / rx) ** (P_ / 2), -1, 1))


# (độ cao, nửa rộng, z trước, z sau)
TORSO = table([(1.000, .114, .150, -.046), (1.070, .112, .144, -.045), (1.110, .114, .133, -.043), (1.150, .112, .114, -.040), (1.180, .096, .096, -.035), (1.205, .066, .078, -.028), (1.224, .047, .066, -.021), (1.245, .042, .060, -.017)])
OBI = table([(.895, .1215, .1600, -.056), (.930, .1195, .1625, -.054), (.975, .1185, .1630, -.053), (1.020, .1185, .1600, -.053), (1.046, .1180, .1560, -.053), (1.080, .1160, .1490, -.051)])
SKIRT = table([(.920, .1190, .1575, -.056), (.880, .1310, .1630, -.070), (.820, .1480, .1670, -.092), (.740, .1650, .1720, -.112), (.620, .1810, .1800, -.130), (.500, .1950, .1890, -.144), (.380, .2060, .1980, -.155), (.265, .2150, .2060, -.163)])
UNDER = table([(.360, .1960, .1860, -.146), (.250, .2120, .2010, -.159), (.147, .2260, .2120, -.170)])
ROBE = table([(1.226, .0520, .0640, -.026), (1.220, .0720, .0700, -.031), (1.212, .0980, .0780, -.036), (1.200, .1220, .0900, -.042), (1.180, .1390, .1080, -.048), (1.150, .1480, .1300, -.054), (1.110, .1520, .1500, -.059),
              (1.050, .1540, .1680, -.063), (.970, .1580, .1780, -.069), (.900, .1670, .1820, -.079), (.820, .1810, .1850, -.099), (.720, .1990, .1900, -.126), (.600, .2190, .1990, -.153), (.500, .2350, .2070, -.174), (.440, .2450, .2120, -.186)])
TRUNK = lambda P: np.stack([0 * P[:, 0], P[:, 1], 0 * P[:, 2] + .045], 1)
TAU = 2 * np.pi


# ---------------------------------------------------------------- haori
# mép trước: hoành độ theo độ cao, vạt trái mở rộng hơn vạt phải như trong tranh
EDGE = {1: PchipInterpolator([.44, .62, .80, .95, 1.08, 1.17, 1.205, 1.226], [.140, .123, .106, .095, .087, .080, .068, .050]),
        -1: PchipInterpolator([.44, .62, .80, .95, 1.08, 1.17, 1.205, 1.226], [.086, .082, .078, .076, .076, .073, .064, .049])}


def robe_fold(th, y):
    """Nếp vải: vạt dưới gợn sóng thưa, lưng và nách có nếp kéo."""
    k = smoothstep(.98, .46, y)
    a = .0085 * np.sin(5 * th + 1.1 + .6 * np.sin(2 * th)) + .0048 * np.sin(9 * th - 1.7 + y * 2.0) + .0026 * np.sin(15 * th + .7)
    b = .0030 * np.sin(7 * th + 16 * y) * np.exp(-((y - 1.02) / .10) ** 2) * (1 - np.cos(th)) / 2
    return a * k + b


def robe_uv(th, y):
    """Toạ độ hoa văn trên thân haori: u theo góc (0 mép trái, 0.5 giữa lưng, 1 mép phải), v theo độ cao."""
    a, b = theta_at(ROBE, EDGE[1](y), y), TAU - theta_at(ROBE, EDGE[-1](y), y)
    return (np.asarray(th) % TAU - a) / (b - a), (1.226 - y) / (1.226 - ROBE_Y)


def robe():
    ys = np.r_[1.226, 1.222, 1.216, 1.208, 1.197, 1.183, 1.165, 1.14, np.linspace(1.105, .47, 19), ROBE_Y]
    nu = 78
    rows, V, T, Y = [], [], [], []

    def row(y, off, v):
        a, b = theta_at(ROBE, EDGE[1](y), y), TAU - theta_at(ROBE, EDGE[-1](y), y)
        t = lerp(a, b, np.linspace(0, 1, nu))
        rows.append(on(ROBE, t, np.full(nu, y), robe_fold(t, y) + off))
        V.append(v)
        T.append(t)
        Y.append(y)

    for y in ys:
        row(y, 0, (1.226 - y) / (1.226 - ROBE_Y))
    row(ROBE_Y - .0022, -.0018, 1)
    row(ROBE_Y + .0006, -.0048, 1)
    row(ROBE_Y + .016, -.0056, .985)
    m = outward(sheet('haori', np.array(rows)), TRUNK)
    m.UV[:, 1] = np.repeat(V, nu)
    m.W = R.shoulder_w(m.P)
    m.calc_normals()
    n = nu * len(ys)
    ao = np.ones(len(m.P))
    ao[n:] = np.repeat([.8, .4, .3], nu)
    m.data(ao=ao)
    put(m, HAORI['body'])
    # lớp lót bên trong, lật mặt
    q = np.arange(0, len(ys), 1)
    li = sheet('lining', np.array(rows)[q][:, ::2] * 1.0)
    li.P = np.array([on(ROBE, T[i][::2], np.full(len(T[i][::2]), Y[i]), robe_fold(T[i][::2], Y[i]) - .0058) for i in q]).reshape(-1, 3)
    outward(li, TRUNK)
    li.I = li.I[:, ::-1]
    li.calc_normals()
    li.W = R.shoulder_w(li.P)
    li.data(ao=np.full(len(li.P), .62), line=np.zeros(len(li.P)), extra=np.full(len(li.P), .35))
    return [m, li]


def robe_band():
    """Dải cổ chạy theo mép trước, vòng qua gáy: tấm dẹt có bề dày để viền nét ôm trọn hai mép."""
    W_, n = .0335, 40
    ys = np.r_[np.linspace(ROBE_Y - .001, 1.10, 22), np.linspace(1.12, 1.205, 8)]
    prof = [(-.0010, -.0030), (-.0016, .0016), (.0004, .0052), (.030, .0056), (.0325, .0046), (.0340, .0012), (.0330, -.0022)]
    neck = {1: [(.064, 1.2235, .052), (.0545, 1.2370, .026), (.0370, 1.2450, -.004), (0, 1.2480, -.022)]}
    half = {}
    for s in (1, -1):
        x = EDGE[s](ys)
        th = theta_at(ROBE, x, ys)
        front = []
        for k, h in prof:
            e = 1e-3
            ds = np.linalg.norm(on(ROBE, th + e, ys) - on(ROBE, th - e, ys), axis=1) / (2 * e)
            t = th + k / ds
            front.append(on(ROBE, t, ys, robe_fold(t, ys) + h) * [s, 1, 1])
        half[s] = np.array(front)
    # phần ôm gáy: nối hai bên bằng spline, bề rộng ngả dần từ hướng ngoài sang hướng xuống lưng
    k_ = [p[0] for p in prof]
    mid = []
    for j, (k, h) in enumerate(prof):
        a, b = half[1][j][-3:], half[-1][j][-3:][::-1]
        f = k / W_
        arc = [np.array([.0600 + .032 * f, 1.2245 - .006 * f, .045 - .012 * f]), np.array([.0500 + .036 * f, 1.2390 - .012 * f, .018 - .016 * f]), np.array([.0290 + .020 * f, 1.2475 - .019 * f, -.012 - .022 * f]), np.array([0, 1.2500 - .023 * f, -.0225 - .024 * f])]
        up = np.array([0, h * .5, 0])
        pts = [a[-1]] + [p + up for p in arc] + [(p + up) * [-1, 1, 1] for p in arc[:-1][::-1]] + [b[0]]
        mid.append(spline(pts, 25)[1:-1])
    S = np.concatenate([half[1], np.array(mid), half[-1][:, ::-1]], 1)
    m = sheet('haori', S)
    m.calc_normals()
    # chiều mặt: phía trước ngực pháp tuyến phải hướng ra ngoài
    c = (np.abs(m.P[:, 1] - .8) < .2) & (np.repeat(np.arange(len(prof)), S.shape[1]) == 3)
    if m.N[c, 2].mean() < 0:
        m.I = m.I[:, ::-1]
        m.calc_normals()
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(S[3], axis=0), axis=1))])
    m.UV = np.stack([np.tile(L / L[-1], len(prof)), np.repeat(np.clip((np.array(k_) + .001) / .034, 0, 1), S.shape[1])], 1)
    m.W = R.shoulder_w(m.P, .8)
    m.data(ao=np.repeat([.45, .8, 1, 1, .9, .6, .4], S.shape[1]))
    return [put(m, HAORI['band'])]


# ---------------------------------------------------------------- tay áo rộng (dựng tay trái, tay phải là bản đối xứng)
S_TOP = spline([(.104, 1.186, .036), (.150, 1.181, .036), (.205, 1.143, .037), (.262, 1.098, .038), (.325, 1.054, .039), (.392, 1.006, .040)], 40)
S_BOT = spline([(.122, .965, .036), (.150, .905, .035), (.186, .838, .034), (.224, .776, .033), (.262, .722, .032), (.300, .678, .031)], 40)
AXIS = np.array([R.J['arm'], R.J['fore'], R.J['hand']])


def _at(path, s):
    q = np.clip(s, 0, 1) * (len(path) - 1)
    i = np.minimum(q.astype(int), len(path) - 2)
    return lerp(path[i], path[i + 1], (q - i)[..., None])


def sleeve_point(s, phi, off=0.0, ext=0.0):
    """s: 0 ở vai, 1 ở cổ tay. phi: 0 sống trên, nửa đầu là mặt trước, pi ở đáy túi, nửa sau là mặt lưng."""
    s, phi = np.broadcast_arrays(np.asarray(s, float), np.asarray(phi, float))
    T, B = _at(S_TOP, s), _at(S_BOT, s)
    d = norm(_at(S_TOP, np.clip(s + .01, 0, 1)) - _at(S_TOP, np.clip(s - .01, 0, 1)))
    h = (1 - np.cos(phi)) / 2
    front = np.sin(phi) >= 0
    # bề dày: ôm cánh tay ở trên, dẹt dần xuống đáy; miệng tay áo hơi loe
    w = lerp(.0500, .0215, smoothstep(.02, .85, h)) * lerp(.92, 1.10, s) + .010 * np.sin(np.pi * np.clip(s, 0, 1)) * np.sin(np.pi * h)
    k = smoothstep(.06, .30, s)
    fold = .0052 * np.sin(9.5 * h - 7.0 * s + 1.0) * smoothstep(.10, .45, h) + .0040 * np.sin(17 * s + 5 * h) * np.exp(-((h - .12) / .16) ** 2) * smoothstep(.15, .35, s) * smoothstep(.95, .7, s) + .0030 * np.sin(21 * h + 5 * s) * smoothstep(.55, 1, s) * np.sin(np.pi * h)
    fold = np.where(front, fold, .85 * np.sin(1.3) * fold + .0035 * np.sin(8 * h + 9 * s) * np.sin(np.pi * h))
    wz = (np.abs(np.sin(phi)) ** .80) * (w + k * fold + off)
    P = lerp(T, B, h[..., None])
    down = norm(B - T)
    P = P - down * (off * np.cos(phi))[..., None]
    P[..., 2] += np.where(front, wz, -wz)
    return P + d * np.asarray(ext)[..., None] if np.ndim(ext) or ext else P


def _drop(P):
    """Khoảng cách rủ xuống dưới trục tay và tham số dọc tay."""
    a, b, c = AXIS
    t1 = np.clip(((P - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
    t2 = np.clip(((P - b) @ (c - b)) / ((c - b) @ (c - b)), 0, 1)
    ax = np.where((t2 > 0)[:, None], b + (c - b) * t2[:, None], a + (b - a) * t1[:, None])
    return np.maximum(0, ax[:, 1] - P[:, 1])


def sleeve():
    nu, ss = 46, np.r_[np.linspace(0, .12, 4), np.linspace(.18, .94, 15), .975, 1.0]
    ph = np.linspace(0, TAU, nu, endpoint=False)
    # dồn mẫu về sống trên và đáy, nơi cong gắt
    ph = ph - .30 * np.sin(2 * ph)
    rows = [sleeve_point(np.full(nu, s), ph) for s in ss]
    V = list(ss)
    for ext, off, v in ((.0032, -.0016, 1.0), (.0010, -.0048, 1.0), (-.016, -.0058, .985)):
        rows.append(sleeve_point(np.full(nu, 1.0), ph, off, np.full(nu, ext)))
        V.append(v)
    mid = lambda P: lerp(_at(S_TOP, np.clip((P[:, 0] - .11) / .28, 0, 1)), _at(S_BOT, np.clip((P[:, 0] - .11) / .19, 0, 1)), .45) * [1, 0, 1] + P * [0, 1, 0]
    m = outward(sheet('haori', np.array(rows), closed=True), mid)
    n1 = nu + 1
    m.UV = np.stack([np.tile(np.append((1 - np.cos(ph)) / 4 * 1.0, 1.0), len(rows)), np.repeat(V, n1)], 1)
    h = (1 - np.cos(ph)) / 2
    u = np.where(np.sin(ph) >= 0, h * .5, 1 - h * .5)       # 0..0.5 mặt trước từ sống xuống đáy, 0.5..1 mặt lưng từ đáy lên sống
    m.UV[:, 0] = np.tile(np.append(u, 1.0), len(rows))
    s = np.repeat(V, n1)
    m.W = R.sleeve_w(s, _drop(m.P))
    m.calc_normals()
    m.data(ao=np.r_[np.ones(n1 * len(ss)), np.repeat([.8, .45, .35], n1)] * lerp(.55, 1, smoothstep(0, .16, s)))
    put(m, HAORI['sleeve'])
    # lót trong ống tay: từ miệng vào quá nửa rồi khép lại
    sl = np.r_[1.0, np.linspace(.90, .42, 6)]
    rows = [sleeve_point(np.full(nu, s_), ph, -.0056) for s_ in sl]
    c = lerp(_at(S_TOP, np.full(nu, .42)), _at(S_BOT, np.full(nu, .42)), ((1 - np.cos(ph)) / 2)[:, None])
    rows.append(c)
    li = outward(sheet('lining', np.array(rows), closed=True), mid)
    li.I = li.I[:, ::-1]
    li.calc_normals()
    sv = np.repeat(np.r_[sl, .42], n1)
    li.W = R.sleeve_w(sv, _drop(li.P))
    li.data(ao=np.interp(sv, [.42, .8, 1], [.05, .45, .8]), line=np.zeros(len(li.P)), extra=np.interp(sv, [.8, 1], [.35, .06]))
    return [m, li]


# ---------------------------------------------------------------- kimono
def torso():
    nu = 44
    th = np.linspace(-np.pi, np.pi, nu, endpoint=False)
    top = np.interp(np.abs(np.degrees(th)), [0, 18, 40, 62, 90, 130, 180], [1.140, 1.170, 1.204, 1.220, 1.226, 1.232, 1.236])       # khoét theo cổ áo chéo
    q = np.r_[0, .06, .16, .32, .50, .70, 1]
    rows = np.array([on(TORSO, th, lerp(top, 1.04, k), .0022 * np.sin(5 * th + 24 * lerp(top, 1.04, k)) * smoothstep(1.17, 1.10, lerp(top, 1.04, k))) for k in q])
    m = outward(sheet('kimono', rows, closed=True), TRUNK)
    m.UV = np.stack([np.tile(np.append(th, np.pi) / TAU + .5, len(q)), (1.245 - m.P[:, 1]) / (1.245 - 1.04)], 1)
    m.W = R.body_w(m.P)
    m.data(ao=np.full(len(m.P), .92), line=np.repeat([0, 0, .5, 1, 1, 1, 1], nu + 1))
    return [put(m, SILK['torso'])]


def v_collar(xs, ys, side, width, lift, mat, c, taper=1.0, n=40, rows_=((-.0004, -.0016), (-.0010, .0010), (.0008, .0030), (.5, .0034), (1.0, .0030), (1.04, .0006))):
    """Một dải cổ chéo theo đường (x, y) trên ngực trái qua phải, vòng ra sau gáy. side = -1 là dải phía bên kia."""
    f = PchipInterpolator(ys, xs)
    y = np.linspace(ys[0], ys[-1], n)
    x = f(y)
    th = theta_at(TORSO, x, y)
    base = on(TORSO, th, y)
    T = norm(np.gradient(base, axis=0))
    N = norm(np.cross(np.stack([np.cos(th), 0 * th, -np.sin(th)], 1), [0, 1.0, 0])) * -1
    N = norm(np.stack([np.sin(th), .25 + 0 * th, np.cos(th)], 1))
    N = norm(N - (N * T).sum(1, keepdims=True) * T)
    D = np.cross(T, N)
    D = D * np.sign(D[n // 2, 0] + 1e-9)            # hướng ra vai trái
    out = []
    w = width * np.linspace(1, taper, n)
    for k, h in rows_:
        kk = k if abs(k) < .01 else k * w
        p = base + D * np.broadcast_to(kk, n)[:, None]
        # bám lại mặt ngực
        t2 = np.arctan2(p[:, 0], p[:, 2] - .045)
        s_ = on(TORSO, theta_at(TORSO, np.clip(p[:, 0], -.111, .111), p[:, 1]), p[:, 1])
        p = np.stack([p[:, 0], p[:, 1], np.where(p[:, 1] < 1.225, s_[:, 2], p[:, 2])], 1)
        out.append(p + N * (h + lift))
    # nối qua gáy: ôm nửa vòng cổ
    top = np.array([o[-1] for o in out])
    ph = np.linspace(0, 1, 13)[1:]
    neck = []
    for o, (k, h) in zip(out, rows_):
        a = o[-1]
        q = (k if abs(k) >= .01 else 0)
        pts = [o[-2], a, [.0455 + .006 * q + lift, 1.2415 + .004 * (1 - q), .018], [.0330 + .006 * q + lift, 1.2470 + .001 * (1 - q), -.010], [0, 1.2490 - .004 * q, -.0205 - .006 * q - lift]]
        neck.append(spline(pts, 15)[2:])
    S = np.concatenate([np.array(out), np.array(neck)], 1)
    S = S * [side, 1, 1]
    m = sheet(mat, S)
    m.calc_normals()
    q = np.repeat(np.arange(len(rows_)), S.shape[1]) == 3
    if m.N[q, 2][:n - 8].mean() < 0:
        m.I = m.I[:, ::-1]
        m.calc_normals()
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(S[3], axis=0), axis=1))])
    m.UV = np.stack([np.tile(L / .42, len(rows_)), np.repeat([0, .02, .06, .5, .95, 1], S.shape[1])], 1)
    m.W = R.body_w(m.P)
    m.data(ao=np.repeat([.4, .8, 1, 1, .9, .6], S.shape[1]))
    return put(m, c)


def collars():
    """Cổ áo: lót trắng trong cùng, rồi kimono; bên trái cô bé vắt lên trên bên phải."""
    y_ = np.array([1.050, 1.080, 1.120, 1.165, 1.200, 1.226])
    outer, inner = np.array([-.050, -.038, -.0200, .0020, .0200, .0365]), np.array([-.040, -.028, -.0110, .0080, .0235, .0385])
    out = []
    out.append(v_collar(inner, y_, -1, .020, .0004, 'white', SILK['juban']))
    out.append(v_collar(outer + .0125, y_, -1, .033, .0022, 'kimono', SILK['collar']))
    out.append(v_collar(inner, y_, 1, .020, .0026, 'white', SILK['juban']))
    out.append(v_collar(outer + .0125, y_, 1, .034, .0044, 'kimono', SILK['collar']))
    return out


def band(mat, tab, rows, c, nu=72, vs=None, ao=None, yfn=None, W=None):
    """Đai kín quanh thân. rows: [(độ cao, độ nổi)] từ trên xuống."""
    th = np.linspace(-np.pi, np.pi, nu, endpoint=False)
    S = []
    for i, (y, o) in enumerate(rows):
        yy = np.full(nu, y) if yfn is None else yfn(th, y, i)
        S.append(on(tab, th, yy, o if not callable(o) else o(th)))
    m = outward(sheet(mat, np.array(S), closed=True), TRUNK)
    vs = np.linspace(0, 1, len(rows)) if vs is None else np.asarray(vs, float)
    m.UV = np.stack([np.tile(np.append(th, np.pi) / TAU + .5, len(rows)), np.repeat(vs, nu + 1)], 1)
    m.W = R.body_w(m.P) if W is None else W(m.P)
    m.data(ao=np.ones(len(m.P)) if ao is None else np.repeat(ao, nu + 1))
    return put(m, c)


def obi():
    out = []
    # obi đen hoa vàng
    y1, y0 = 1.0440, .9020
    q = np.linspace(0, 1, 9)
    rows = [(y1 - .001, -.010), (y1, .0010)] + [(lerp(y1 - .003, y0 + .003, k), .0030 + .0012 * np.sin(np.pi * k)) for k in q] + [(y0, .0010), (y0 + .001, -.010)]
    out.append(band('obi', OBI, rows, SILK['obi'], vs=np.r_[0, 0, q * .98 + .01, 1, 1], ao=[.3, .8] + [1] * 9 + [.8, .3]))
    # khăn obiage cam, mép trên lượn hai nhịp như trong tranh
    wave = lambda th: .0058 * np.cos(np.sin(th) * 0 + th * 5.6) * np.exp(-(th / .75) ** 2) * -1
    yf = lambda th, y, i: y + (wave(th) if i < 5 else 0) + .0010 * np.sin(11 * th + i)
    rows = [(1.0665, -.008), (1.0705, .0005), (1.0700, .0040), (1.0630, .0066), (1.0540, .0072), (1.0450, .0060), (1.0410, .0030)]
    out.append(band('cord', OBI, rows, SILK['obiage'], vs=[0, .08, .16, .4, .65, .92, 1], ao=[.4, .8, 1, 1, .95, .8, .5], yfn=yf))
    # dây obijime đỏ
    rows = [(.9890, .0030), (.9880, .0070), (.9820, .0095), (.9750, .0098), (.9690, .0070), (.9680, .0030)]
    out.append(band('cord', OBI, rows, SILK['cord'], vs=[0, .1, .35, .65, .9, 1], ao=[.4, .9, 1, 1, .9, .4]))
    return out


OVER_X = PchipInterpolator([.265, .50, .70, .88, .92], [-.0290, -.0265, -.0245, -.0235, -.0235])     # mép vạt trên của kimono


def skirt_fold(th, y):
    k = smoothstep(.84, .30, y)
    f = .0055 * np.sin(4 * th + .5 + .5 * np.sin(3 * th)) + .0032 * np.sin(8 * th - 1.2 + 2.2 * y) + .0018 * np.sin(13 * th + 2)
    # hai nếp dọc ở mặt trước
    g = -.0030 * np.exp(-((th - .30) / .035) ** 2) * smoothstep(.55, .75, y)
    return f * k + g


def skirt():
    """Thân váy kimono: vạt trái đè lên vạt phải, mép vạt là một bậc thật."""
    ys = np.r_[.918, .895, .872, np.linspace(.84, .30, 17), .278, HEM_Y]
    nu = 90
    rows, T, V = [], [], []
    e = theta_at(SKIRT, OVER_X(ys), ys)
    q = np.r_[0, .004, .010, np.linspace(.03, .985, nu - 5), .994, 1.0]
    for i, y in enumerate(ys):
        th = e[i] + q * TAU
        lift = np.interp(q, [0, .004, .010, .40, .62, .985, 1.0], [.0002, .0036, .0044, .0044, 0, -.0016, -.0022])
        rows.append(on(SKIRT, th, np.full(len(q), y), skirt_fold(np.where(q > .5, th - TAU, th), y) + lift))
        T.append(th)
        V.append((.918 - y) / (.918 - HEM_Y))
    n = len(q)
    for dy, o, v in ((-.0020, -.0018, 1), (.0010, -.0045, 1), (.020, -.0056, .97)):
        th = e[-1] + q * TAU
        lift = np.interp(q, [0, .004, .010, .40, .62, .985, 1.0], [.0002, .0036, .0044, .0044, 0, -.0016, -.0022])
        rows.append(on(SKIRT, th, np.full(n, HEM_Y + dy), skirt_fold(np.where(q > .5, th - TAU, th), HEM_Y) + lift + o))
        T.append(th)
        V.append(v)
    m = outward(sheet('kimono', np.array(rows)), TRUNK)
    # hoa văn trải theo góc thật quanh người: 0.5 là chính giữa mặt trước
    t = np.array(T)
    u = (t / TAU + .5)
    m.UV = np.stack([u.ravel() % 1.0, np.repeat(V, n)], 1)
    # góc chạy từ mép vạt đi hết một vòng nên u vượt 1 ở nửa phải; tách làm hai để không quấn ngược
    Q = np.tile(q, len(rows))
    ao = np.where(Q > .985, .55, np.where(Q < .002, .5, 1.0))
    ao[n * len(ys):] = np.repeat([.8, .4, .3], n)
    m.data(ao=ao, extra=np.full(len(ao), .20))
    m = _wrap_u(m, n)
    m.W = R.body_w(m.P)
    m.calc_normals()
    put(m, SILK['skirt'])
    out = [m]
    # nếp ohashori ngang hông
    wob = lambda th, y, i: y + .0040 * np.cos(th) * (i > 1) + .0014 * np.sin(6 * th)
    rows = [(.918, -.004), (.912, .0030), (.895, .0074), (.880, .0078), (.8715, .0064), (.8700, .0020), (.8720, -.002)]
    f = band('kimono', SKIRT, rows, SILK['fold'], vs=[0, .1, .45, .8, .95, 1, 1], ao=[.4, .7, 1, 1, .9, .5, .3], yfn=wob)
    f.D[:, 3] = .20
    out.append(f)
    return out


def _wrap_u(m, n):
    """Nhân đôi đỉnh ở chỗ u nhảy từ 1 về 0 để tam giác không quét ngang cả texture."""
    u = m.UV[:, 0]
    tri = m.I
    bad = (u[tri].max(1) - u[tri].min(1)) > .5
    dup, I = {}, tri.copy()
    P, UV, D = [m.P], [m.UV], [m.D]
    k = len(m.P)
    for t in np.nonzero(bad)[0]:
        for c in range(3):
            i = tri[t, c]
            if u[i] < .5:
                if i not in dup:
                    dup[i] = k
                    P.append(m.P[i][None]); UV.append((m.UV[i] + [1, 0])[None]); D.append(m.D[i][None])
                    k += 1
                I[t, c] = dup[i]
    r = Mesh(m.mat, np.concatenate(P), I, np.concatenate(UV), None, np.concatenate(D))
    return r


def under_skirt():
    """Váy lót trắng xếp ly dao, lộ ra dưới gấu kimono."""
    N = 24
    q = np.array([.02, .30, .58, .80, .90])
    ph = np.concatenate([k + q for k in range(N)]) / N * TAU
    ys = np.r_[.350, .29, .24, .195, .165, UNDER_Y]
    rows, V = [], []

    def pl(y):
        f = np.tile(q, N)
        d = np.interp(y, [UNDER_Y, .25, .35], [.0170, .0120, .0050])
        return -np.where(f < .80, f / .80 * .30, .30 + (f - .80) / .20 * .70) * d
    for y in ys:
        rows.append(on(UNDER, ph, np.full(len(ph), y), pl(y) + .003 * np.sin(3 * ph + 1) * smoothstep(.30, .15, y)))
        V.append((.350 - y) / (.350 - UNDER_Y))
    hem = .0030 * np.sin(ph * 5 + .6)
    rows[-1][:, 1] += hem
    for dy, o in ((-.0018, -.0016), (.0010, -.0040), (.018, -.0050)):
        r = on(UNDER, ph, np.full(len(ph), UNDER_Y + dy), pl(UNDER_Y) + .003 * np.sin(3 * ph + 1) + o)
        r[:, 1] += hem
        rows.append(r)
        V.append(1.0)
    m = outward(sheet('white', np.array(rows), closed=True), TRUNK)
    n = len(ph) + 1
    m.UV = np.stack([np.tile(np.append(ph, TAU) / TAU, len(rows)), np.repeat(V, n)], 1)
    m.W = R.body_w(m.P)
    m.calc_normals()
    f = np.tile(np.append(np.tile(q, N), q[0]), len(rows))
    ao = np.where(f < .05, .96, np.where(f < .85, 1, .40)) * np.interp(m.P[:, 1], [.24, .275], [1, .55])
    ao[n * len(ys):] *= np.repeat([.8, .4, .3], n)
    m.data(ao=ao, line=np.where(f > .85, .45, 1.0))
    m.D[:, 3] = .42
    return [put(m, SILK['under'])]


# ---------------------------------------------------------------- chân, tất, dép (bên trái)
def leg():
    J = R.J
    n = 14
    a = np.linspace(0, TAU, n, endpoint=False)
    rows, V = [], []
    # ống quyển trong tất trắng, đùi mặc quần lót dài chàm để khi váy tung vẫn kín
    prof = [(.690, .060, .062), (.560, .052, .055), (.470, .047, .050), (.425, .045, .048), (.330, .043, .048), (.230, .036, .041), (.150, .0305, .036), (.110, .0295, .036), (.080, .030, .040), (.060, .030, .044)]
    for y, rx, rz in prof:
        cx = np.interp(y, [.060, .092, .425, .765], [J['foot'][0], J['foot'][0], J['shin'][0], J['thigh'][0]])
        cz = np.interp(y, [.060, .092, .425, .765], [J['foot'][2] - .002, J['foot'][2], J['shin'][2], J['thigh'][2]])
        rows.append(np.stack([cx + rx * np.sin(a), np.full(n, y), cz + rz * np.cos(a)], 1))
        V.append((.690 - y) / .63)
    out = []
    for mat, i0, i1, c in (('dark', 0, 3, SILK['dark']), ('white', 2, len(rows), SILK['sock'])):
        m = sheet(mat if mat == 'white' else 'kimono', np.array(rows[i0:i1]), closed=True)
        outward(m, lambda P: np.stack([np.full(len(P), J['shin'][0]), P[:, 1], np.full(len(P), .04)], 1))
        m.UV = np.stack([np.tile(np.append(a, TAU) / TAU, i1 - i0), np.repeat(np.array(V[i0:i1]), n + 1) * .7], 1)
        y = m.P[:, 1]
        kn, an = smoothstep(.36, .50, y), smoothstep(.125, .075, y)
        m.W = {'thighL': kn, 'shinL': (1 - kn) * (1 - an), 'footL': (1 - kn) * an}
        m.calc_normals()
        m.D[:, 3] = smoothstep(.13, .30, y)
        m.data(ao=np.interp(y, [.10, .16, .30], [1, .8, .5]))
        out.append(put(m, c) if mat == 'white' else flat(m, c))
    return out


SOLE = .0240


def foot():
    """Bàn chân mang tabi tách ngón trên dép zori quai đỏ."""
    J = R.J
    cx = lambda z: lerp(J['foot'][0] + .001, J['toe'][0] + .003, smoothstep(0, .16, z))
    secs = [(-.022, .012, .034, .010), (-.016, .0230, .062, .002), (-.002, .0300, .094, .0005), (.020, .0310, .104, .0005), (.046, .0315, .088, .0005), (.074, .0345, .066, .0005),
            (.102, .0385, .049, .0005), (.128, .0405, .037, .0005), (.150, .0390, .030, .0005), (.166, .0335, .0250, .001), (.177, .0235, .0190, .003), (.182, .0110, .0130, .006)]
    n = 20
    a = np.linspace(0, TAU, n, endpoint=False)
    rows = []
    for z, w, top, bot in secs:
        h = (top - bot) / 2
        s_, c_ = np.sin(a), np.cos(a)
        x = w * np.sign(c_) * np.abs(c_) ** .86
        yv = bot + h + h * np.sign(s_) * np.abs(s_) ** np.where(s_ < 0, .42, .95)
        g = smoothstep(.134, .156, z) * smoothstep(.183, .169, z) * .0085 * np.exp(-((x + .0095) / .0045) ** 2) * (s_ > 0)
        rows.append(np.stack([cx(z) + x, SOLE + yv - g, np.full(n, z) - .011 * smoothstep(.12, .17, z) * np.maximum(0, x / w)], 1))
    m = outward(sheet('white', np.array(rows), closed=True))
    m.calc_normals()
    z = m.P[:, 2]
    k = smoothstep(.085, .130, z)
    m.W = {'footL': 1 - k, 'toeL': k}
    m.UV = np.stack([np.clip(.5 + (m.P[:, 0] - cx(z)) / .10, 0, 1), np.clip(.72 + (z + .022) / .205 * .28, 0, 1)], 1)
    out = [put(m, SILK['sock'])]
    # đế dép: mặt trên đỏ sẫm, thành đế đen, gót hơi dày hơn mũi
    q = np.linspace(0, TAU, 36, endpoint=False)
    zc, zl = .078, .1190
    o = np.stack([zc + zl * np.cos(q), .0475 * np.abs(np.sin(q)) ** .66 * np.sign(np.sin(q))], 1)
    o[:, 1] *= lerp(.88, 1.06, smoothstep(-.02, .16, o[:, 0]))
    lay = lambda k_, y: np.stack([cx(o[:, 0]) + o[:, 1] * k_, np.broadcast_to(y, len(o)) + 0.0, zc + (o[:, 0] - zc) * (1 - (1 - k_) * .4)], 1)
    top = lambda z_: SOLE - .0045 * smoothstep(.02, .19, z_)
    tz = top(o[:, 0])
    rows = [lay(0, SOLE - .003), lay(.90, tz - .0004), lay(.985, tz - .0010), lay(1.0, tz - .0030), lay(1.0, tz * .55), lay(.985, .0012 + .0035 * smoothstep(.14, .20, o[:, 0])), lay(.95, .0002 + .0040 * smoothstep(.14, .20, o[:, 0])), lay(0, .0002)]
    g = outward(sheet('zori', np.array(rows), closed=True))
    g.UV = np.stack([np.tile(np.append(q, TAU) / TAU, len(rows)), np.repeat([0, .30, .36, .44, .7, .9, .95, 1], 37)], 1)
    g.calc_normals()
    k = smoothstep(.085, .130, g.P[:, 2]) * .55
    g.W = {'footL': 1 - k, 'toeL': k}
    out.append(put(g, SILK['sole']))
    # quai chữ V
    t0 = np.array([cx(.150) - .0085, SOLE + .0275, .1450])
    for s, zb in ((1, .038), (-1, .046)):
        e = np.array([cx(zb) + s * .0425, SOLE + .002, zb])
        md = np.array([cx(.095) + s * .0335, SOLE + .0500, .095])
        p = spline([t0 + [0, -.003, .003], lerp(t0, md, .55) + [0, .0045, 0], md + [s * .0015, .001, 0], lerp(md, e, .6) + [s * .0045, .001, 0], e], 14)
        up = norm(p - np.c_[cx(p[:, 2]), np.full(14, SOLE + .012), p[:, 2]])
        st = tube('zori', p, np.array([(-1, 0), (-.75, .75), (0, 1), (.75, .75), (1, 0), (0, -.5)]), up, scale=np.stack([np.interp(np.linspace(0, 1, 14), [0, .3, 1], [.0050, .0092, .0084]), np.full(14, .0040)], 1))
        k = smoothstep(.085, .130, st.P[:, 2])
        st.W = {'footL': 1 - k, 'toeL': k}
        out.append(put(outward(st), SILK['strap']))
    post = outward(tube('zori', spline([t0 + [0, .002, .001], t0 + [0, -.010, .003], t0 + [0, -.024, .003]], 5), circle(6, .0042, .0042), np.array([0, 0, 1.0])))
    post.bind('toeL')
    out.append(flat(post, SILK['strap']))
    return out


def mirror(ms):
    out = []
    for m in ms:
        r = m.mirrored(swap=False)
        r.W = R.mirror_w(r.W)
        out.append(r)
    return out


def build():
    out = robe() + robe_band() + torso() + collars() + obi() + skirt() + under_skirt()
    side = sleeve() + leg() + foot()
    return out + side + mirror(side)
