"""Bàn tay cô bé (tay trái, ngón +Z, mu tay +Y, ngón cái -X) tạc bằng SDF. Đơn vị mô hình, nhân SCALE ra mét."""
import numpy as np

import joints as R
from core import Mesh

SCALE = .0530
V = lambda *a: np.array(a, float)
def chain(name, base, d, lens, rad, curl):
    out, p, d = [], base.copy(), d / np.linalg.norm(d); ax = np.cross(V(0, 1, 0), d); ax /= np.linalg.norm(ax)
    for i, L in enumerate(lens): a = np.radians(curl[i]); d = d * np.cos(a) + np.cross(ax, d) * np.sin(a); q = p + d * L; out.append((name, i, p, q, rad[i], rad[i + 1])); p = q
    return out
F = {
 'index':  chain('index',  V(-.300, .00, 1.02), V(-.12, .02, 1), (.52, .34, .27), (.104, .092, .083, .066), (3, 7, 5)),
 'middle': chain('middle', V(-.095, .03, 1.07), V(-.02, .02, 1), (.58, .38, .29), (.107, .094, .085, .067), (4, 8, 6)),
 'ring':   chain('ring',   V(.110, .02, 1.02),  V(.08, .02, 1),  (.53, .36, .28), (.103, .091, .082, .065), (6, 9, 7)),
 'pinky':  chain('pinky',  V(.295, -.03, .90),  V(.21, .01, 1),  (.42, .27, .24), (.091, .079, .071, .057), (8, 10, 7)),
 'thumb':  chain('thumb',  V(-.225, -.07, .27), V(-.66, -.13, .80), (.44, .36, .30), (.150, .116, .100, .078), (0, 5, 5)),
}
def capsule(P, a, b, ra, rb):
    ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
def ellip(P, c, r):
    q = (P - c) / r; k = np.linalg.norm(q, axis=-1); k2 = np.linalg.norm(q / r, axis=-1); return k * (k - 1) / np.maximum(k2, 1e-6)
def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def sdf(P):
    S = P * V(1, 1.5, 1); d = capsule(S, V(.0, .0, .0), V(-.18, .02, .92), .19, .145)
    for q, r in ((V(-.04, .04, .97), .15), (V(.10, .02, .92), .145), (V(.215, -.02, .80), .13)): d = smin(d, capsule(S, V(.02, 0, .02), q, .19, r), .11)
    d = smin(d, ellip(P, V(-.20, -.07, .36), V(.17, .125, .30)), .10); d = smin(d, ellip(P, V(.21, -.06, .40), V(.11, .10, .32)), .09)
    W = P * V(.92, 1.14, 1); d = smin(d, capsule(W, V(0, 0, -2.1), V(0, 0, .0), .235, .165), .16)      # cẳng tay giấu trong tay áo
    for nm, segs in F.items():
        f = None
        for _, i, a, b, ra, rb in segs: c = capsule(P, a, b, ra, rb); f = c if f is None else smin(f, c, .03)
        d = smin(d, f, .06 if nm != 'thumb' else .10)
        if nm != 'thumb': k = segs[0][2]; d = smin(d, ellip(P, k + V(0, .015, -.02), V(.095, .075, .13)), .06)
    return d
def sculpt(tris=2600, h=.021):
    from skimage.measure import marching_cubes; import fast_simplification as fs
    lo, hi = V(-1.15, -.42, -2.2), V(.85, .36, 2.45); n = np.ceil((hi - lo) / h).astype(int); xs = [lo[i] + np.arange(n[i]) * h for i in range(3)]; YZ = np.stack(np.meshgrid(xs[1], xs[2], indexing='ij'), -1); vol = np.empty(n, np.float32)
    for i, x in enumerate(xs[0]): vol[i] = sdf(np.concatenate([np.full(YZ.shape[:2] + (1,), x), YZ], -1))
    v, f, _, _ = marching_cubes(vol, 0, spacing=(h,) * 3); v += lo; f = f[:, ::-1]; n0 = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); c = v[f].mean(1)
    if ((sdf(c + n0 / (np.linalg.norm(n0, axis=1, keepdims=True) + 1e-9) * .02) - sdf(c)).mean()) < 0: f = f[:, ::-1]
    v, f = fs.simplify(v.astype(np.float32), f.astype(np.int32), target_count=tris, agg=3); v = v.astype(float); sm = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
    order = list(F); dist = np.stack([np.min([capsule(v, s[2], s[3], s[4], s[5]) for s in F[k]], 0) for k in order]); own = dist.argmin(0); W = {}
    tot = np.zeros(len(v))
    for i, k in enumerate(order):
        a0, b0 = F[k][0][2], F[k][0][3]; d0 = (b0 - a0) / np.linalg.norm(b0 - a0); root = sm(((v - a0) @ d0 + .07) / .20); d1 = F[k][1][3] - F[k][1][2]; d1 /= np.linalg.norm(d1); near = np.maximum(sm(1 - (dist[i] - .05) / .12), sm(((v - F[k][1][2]) @ d1) / .1)); inf = root * near * (own == i); bend = sm(((v - b0) @ d1 + .06) / .12); W[k + '1'] = inf * (1 - bend); W[k + '2'] = inf * bend; tot += inf
    zf = sm((-.02 - v[:, 2]) / .40); W['hand'] = (1 - tot) * (1 - zf); W['fore'] = (1 - tot) * zf
    # độ hồng ở khớp và đầu ngón, bóng ở kẽ tay
    N = np.zeros_like(v); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for i in range(3): np.add.at(N, f[:, i], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; ao = np.ones(len(v))
    for t in (.06, .13): ao -= .32 * np.clip((t - sdf(v + N * t)) / t, 0, 1)
    pink = np.zeros(len(v))
    for k in order:
        for s in F[k]: pink = np.maximum(pink, .55 * np.exp(-(np.linalg.norm(v - s[2] - V(0, .05, 0), axis=1) / .10) ** 2))
        pink = np.maximum(pink, np.exp(-(np.linalg.norm(v - F[k][-1][3], axis=1) / .15) ** 2))
    return v, f, W, np.clip(pink, 0, 1), np.clip(ao, 0, 1)


def frame(sg):
    """Cột: trục X, Y, Z của mô hình bàn tay trong không gian nhân vật."""
    J = R.J
    d = (J['hand'] - J['fore']) * [sg, 1, 1]; d /= np.linalg.norm(d); d = d * [1, .75, 1]; d /= np.linalg.norm(d)
    pn = np.cross(d, V(0, 0, 1)) * sg; pn /= np.linalg.norm(pn); y = -pn; x = np.cross(y, d) if sg > 0 else np.cross(d, y)
    return np.stack([x, y, d], 1)


def _place(p, sg):
    return np.asarray(p, float) * SCALE @ frame(sg).T + R.J['hand'] * [sg, 1, 1]


def joints(sg):
    out = {}
    for f, segs in F.items():
        out[f + '1'], out[f + '2'] = _place(segs[0][2], sg), _place(segs[0][3], sg)
    return out


def build():
    """Hai bàn tay, UV trỏ vào dải màu da trong paint.HAND_CELL (u: độ hồng, v: bóng kẽ)."""
    import paint
    v, f, W, pink, ao = sculpt()
    (x0, y0), (x1, y1) = paint.HAND_CELL
    out = []
    for s, sg in R.SIDES:
        m = Mesh('skin', _place(v, sg), f if sg > 0 else f[:, ::-1], np.stack([x0 + (x1 - x0) * pink * .9, y0 + (y1 - y0) * (1 - ao) * .8], 1))
        t = np.maximum(sum(W.values()), 1e-9)
        m.W = {k + s: w / t for k, w in W.items()}
        m.calc_normals()
        m.data(ao=.35 + .65 * ao)
        out.append(m)
    return out
