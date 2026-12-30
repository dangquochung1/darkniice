"""Lọn tóc rời quanh khuôn mặt như trong tranh: lọn mai, ba lọn mái vuốt chéo, vài sợi hất ra ngoài.
Mỗi lọn là một ống dẹt thon hai đầu, đi theo bề mặt tóc: điểm điều khiển cho bằng (góc quanh đầu, độ cao, khoảng cách tới bề mặt).
Góc 0 là trước mặt, dương về bên trái cô bé. Trả về đỉnh, mặt, màu, trọng số xương {tên: mảng}.

opening() là đường viền ngôi rẽ chữ V hở trán, tools/face.py dùng để cắt mái và dựng trán.
"""
import numpy as np
from scipy.interpolate import CubicSpline, RBFInterpolator

Z0 = .005      # trục đầu
V = lambda *a: np.array(a, float)
HI, MID, LO, INK = V(.915, .935, .975), V(.845, .872, .930), V(.640, .685, .800), V(.170, .185, .300)

# hai mép ngôi tóc trên tranh đầu (toạ độ 0..1024, xem HEAD_BOX trong project_hero.py): từ đỉnh ngôi tới hai đầu mày
PART_L = [(392, 232), (373, 299), (342, 371), (308, 441), (260, 523)]
PART_R = [(392, 232), (415, 290), (459, 354), (530, 406), (605, 441), (679, 466), (748, 483)]
# ba lọn mái dài vuốt chéo sang trái cô bé, cũng theo toạ độ tranh đầu: (tâm lọn, bề rộng)
BANGS = [([(575, 304), (657, 384), (714, 441), (753, 515)], 37), ([(495, 282), (570, 366), (644, 428), (709, 505)], 40), ([(421, 260), (473, 342), (543, 409), (612, 485)], 42)]
# (điểm điều khiển, bán kính lớn nhất, độ dẹt, nhóm xương)
LOCKS = [
    # bên phải cô bé (trái người xem)
    ([(-60, 1.440, -.008), (-59, 1.402, .001), (-56, 1.358, .004), (-53, 1.312, .007), (-51, 1.266, .010), (-45, 1.224, .008)], .0125, .26, 'R'),
    ([(-80, 1.436, -.008), (-78, 1.394, .001), (-74, 1.340, .005), (-70, 1.288, .009), (-68, 1.244, .012), (-61, 1.206, .010)], .0118, .26, 'R'),
    ([(-69, 1.408, -.004), (-71, 1.366, .010), (-70, 1.320, .017), (-71, 1.278, .023), (-78, 1.250, .035)], .0056, .50, 'R'),
    ([(-94, 1.424, -.004), (-93, 1.394, .015), (-89, 1.355, .025), (-84, 1.318, .022), (-78, 1.292, .012)], .0052, .50, 'R'),
    ([(-82, 1.462, -.007), (-86, 1.448, .007), (-88, 1.434, .019), (-90, 1.427, .029), (-91, 1.429, .038)], .0066, .50, 'H'),
    # bên trái cô bé (phải người xem), nằm trước gốc bím
    ([(60, 1.440, -.008), (59, 1.402, .001), (56, 1.358, .004), (53, 1.314, .006), (48, 1.276, .006)], .0120, .26, 'L'),
    ([(77, 1.436, -.008), (75, 1.394, .001), (71, 1.345, .005), (66, 1.300, .007), (61, 1.262, .005)], .0110, .26, 'L'),
    ([(82, 1.462, -.007), (86, 1.449, .007), (88, 1.437, .019), (90, 1.434, .029), (91, 1.441, .038)], .0066, .50, 'H'),
    ([(92, 1.424, -.004), (92, 1.396, .013), (92, 1.360, .025), (92, 1.326, .035), (95, 1.302, .044)], .0056, .50, 'L'),
    ([(104, 1.400, -.004), (103, 1.365, .017), (100, 1.325, .027), (96, 1.291, .024), (89, 1.270, .015)], .0052, .50, 'L'),
]


def art_to_mesh(P):
    """Toạ độ tranh đầu (0..1024) -> mét trên mô hình (x, y), qua đúng bộ điểm mốc dùng để chiếu tranh."""
    from project_hero import HEAD_ART, HEAD_BOX
    a = np.array([q[1] for q in HEAD_ART], float); b = np.array([q[0] for q in HEAD_ART], float); f = HEAD_BOX[2] / 1024; base = a * f + HEAD_BOX[:2]
    R = RBFInterpolator(a, b - base, kernel='thin_plate_spline', smoothing=1.0); P = np.asarray(P, float); q = P * f + HEAD_BOX[:2] + R(P); return np.stack([(q[:, 0] - 458) / 1177 * 1.5, (1203 - q[:, 1]) / 1177 * 1.5], 1)


def _curve(P, n=60): P = np.array(P, float); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; return CubicSpline(t, P)(np.linspace(0, t[-1], n))


def opening():
    """Đa giác ngôi tóc trên mô hình (mét): hai mép tóc, đáy là đường mày."""
    return art_to_mesh(np.r_[_curve(PART_R), [(753, 540), (580, 552), (419, 552), (252, 545)], _curve(PART_L)[::-1]])


def front_depth(tri_v, tri_f):
    """Hàm z(x, y): bề mặt gần người xem nhất khi nhìn từ trước."""
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    sc = rs.EmbreeScene(); TriangleMesh(sc, tri_v[tri_f].astype(np.float32))
    return lambda x, y: .5 - sc.run(np.stack([x, y, np.full(len(x), .5)], 1).astype(np.float32), np.tile(np.float32([0, 0, -1]), (len(x), 1)), query='DISTANCE')


def surface(tri_v, tri_f):
    """Hàm R(góc, cao): bán kính bề mặt tóc; dưới chân tóc thì giữ bán kính cũ để lọn rủ thẳng."""
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    sc = rs.EmbreeScene(); TriangleMesh(sc, tri_v[tri_f].astype(np.float32)); th = np.radians(np.arange(-180, 181, 3)); ys = np.arange(1.49, 1.18, -.005); R = np.zeros((len(ys), len(th)))
    for i, y in enumerate(ys):
        d = np.stack([np.sin(th), 0 * th, np.cos(th)], 1); o = d * .6; o[:, 1] += y; o[:, 2] += Z0; h = sc.run(o.astype(np.float32), -d.astype(np.float32), query='DISTANCE'); R[i] = np.where(h < .6, .6 - h, 0)
        if i: R[i] = np.maximum(R[i], R[i - 1] * (.985 if y < 1.33 else 0))
    from scipy.ndimage import gaussian_filter; R = gaussian_filter(R, (1.6, 1.4), mode=('nearest', 'wrap')); from scipy.interpolate import RegularGridInterpolator
    f = RegularGridInterpolator((ys[::-1], np.degrees(th)), R[::-1], bounds_error=False, fill_value=None); return lambda a, y: f(np.stack(np.broadcast_arrays(np.asarray(y, float), (np.asarray(a, float) + 180) % 360 - 180), -1))


def build(R, front):
    rng = np.random.default_rng(4); VV, FF, CC, W = [], [], [], {k: [] for k in ('head', 'lockRA_0', 'lockRA_1', 'lockLA_0', 'lockLA_1', 'lockB_0', 'lockB_1')}; off = 0; ramp = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    locks = list(LOCKS)
    for C, wd in BANGS: locks.append((art_to_mesh(_curve(C, 7)), wd / 1024 * 250 / 1177 * 1.5 / 2, .30, 'M'))
    for ctrl, r, flat, grp in locks:
        c = np.array(ctrl, float); n = 8 + 3 * len(c); m = 8; s = np.linspace(0, 1, len(c)); t = np.linspace(0, 1, n)
        if grp == 'M':      # lọn mái: (x, y) theo tranh, độ sâu theo mặt tóc rồi hạ dần xuống trán
            x, y = CubicSpline(s, c[:, 0])(t), CubicSpline(s, c[:, 1])(t); z = front(x, y); z0, z1 = z[:4].max(), front(x[-1:], y[-1:])[0]; ease = t * t * (3 - 2 * t); line = z0 - .002 + (z1 + .0035 - z0 + .002) * ease ** 1.3; z = np.where(t < .22, np.minimum(line, z - .0025 + .010 * t), np.maximum(line, z + .0022)); z = np.convolve(np.pad(z, 3, mode='edge'), np.ones(7) / 7, 'valid'); P = np.stack([x, y, z], 1); th = np.arctan2(x, z)
        else:
            a, y, d = (CubicSpline(s, c[:, k])(t) for k in range(3)); rad = R(a, y) + d; th = np.radians(a); P = np.stack([np.sin(th) * rad, y, Z0 + np.cos(th) * rad], 1)
        T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); N = np.stack([np.sin(th), 0 * th, np.cos(th)], 1); N -= T * (N * T).sum(1, keepdims=True); N /= np.linalg.norm(N, axis=1, keepdims=True); B = np.cross(T, N)
        w = r * np.clip(np.sin(np.clip(t * .97 + .06, 0, 1) * np.pi), 0, 1) ** .62; w[-1] = r * .01; q = np.arange(m) / m * 2 * np.pi; ca, sa = np.cos(q), np.sin(q); ring = np.sign(sa) * np.abs(sa) ** 1.25      # mặt cắt hơi nhọn hai mép
        v = P[:, None] + B[:, None] * (ca[None] * w[:, None])[..., None] + N[:, None] * (ring[None] * w[:, None] * flat)[..., None]
        f = [(i * m + j, (i + 1) * m + (j + 1) % m, i * m + (j + 1) % m) for i in range(n - 1) for j in range(m)] + [(i * m + j, (i + 1) * m + j, (i + 1) * m + (j + 1) % m) for i in range(n - 1) for j in range(m)]
        up = np.clip(.5 + .5 * ring, 0, 1)[None] * np.ones((n, 1)); gl = np.exp(-((t - .34) / .13) ** 2)[:, None] * np.exp(-((ca + .15) / .42) ** 2)[None]; col = LO + (MID - LO) * np.clip(.25 + up * .9, 0, 1)[..., None]; col = col + (HI - col) * np.clip(gl * up + .30 * up * rng.uniform(.4, 1), 0, 1)[..., None]
        line = np.zeros((n, m)); line[:, [0, m // 2]] = .42; line[:, m // 2 + 2] = .30; tip = ramp(t, .80, 1.0)[:, None]; col = col + (INK - col) * np.clip(line + tip * .22, 0, 1)[..., None]
        VV.append(v.reshape(-1, 3)); FF.append(np.array(f) + off); CC.append(col.reshape(-1, 3)); off += n * m
        yy = np.repeat(y, m); sw = np.repeat(ramp(t, .22, .80), m) * {'R': .9, 'L': .9}.get(grp, 0); lo = 1 - ramp(yy, 1.245, 1.305); names = {'R': ('lockRA_0', 'lockRA_1'), 'L': ('lockLA_0', 'lockLA_1')}.get(grp, (None, None))
        for k in W: W[k].append((1 - sw) if k == 'head' else sw * (1 - lo) if k == names[0] else sw * lo if k == names[1] else np.zeros(n * m))
    # khối lót trong đầu, màu tóc trong bóng: nhìn qua khe tóc không thấy trời phía sau
    nu, nv = 24, 14; u, w_ = np.meshgrid(np.linspace(0, 2 * np.pi, nu, endpoint=False), np.linspace(.04, np.pi - .04, nv)); cp = np.stack([np.sin(w_) * np.sin(u) * .086, np.cos(w_) * .090, np.sin(w_) * np.cos(u) * .096], -1).reshape(-1, 3) + [0, 1.372, 0]; qf = [t for i in range(nv - 1) for j in range(nu) for t in ((i * nu + j, (i + 1) * nu + j, (i + 1) * nu + (j + 1) % nu), (i * nu + j, (i + 1) * nu + (j + 1) % nu, i * nu + (j + 1) % nu))]; VV.append(cp); FF.append(np.array(qf) + off); CC.append(np.tile(LO * .62, (len(cp), 1))); off += len(cp)
    for k in W: W[k].append(np.ones(len(cp)) if k == 'head' else np.zeros(len(cp)))
    v, f = np.concatenate(VV), np.concatenate(FF)
    return v, f, np.concatenate(CC).clip(0, 1), {k: np.concatenate(x) for k, x in W.items()}
