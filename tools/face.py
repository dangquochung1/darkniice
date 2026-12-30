"""Thay mặt trước của cô bé bằng một mảng lưới trơn.
Lưới do AI dựng có bậc ở mí mắt và mái liền kín trán, nên chiếu tranh nét lên thì bị vỡ. Ở đây: đo độ sâu khuôn mặt nhìn từ trước,
làm mịn, kéo tiếp thành vầng trán bên dưới mái, cắt bỏ da cũ và phần mái nằm trong ngôi chữ V, rồi vê mép tóc xuống sát trán.
"""
import numpy as np, cv2
from scipy import ndimage as nd

H = .0015; X = np.arange(-.105, .1051, H); Y = np.arange(1.225, 1.476, H)      # lưới nhìn thẳng, mét


def _scene(v, f):
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    s = rs.EmbreeScene(); TriangleMesh(s, v[f].astype(np.float32)); return s


def _conv(a, m, s): w = nd.gaussian_filter(m.astype(float), s); return nd.gaussian_filter(np.where(m, a, 0.), s) / np.maximum(w, 1e-6), w


def rebuild(v, f, head, col, opening):
    """v, f: lưới (mét); head: đỉnh thuộc đầu; col: màu đỉnh; opening: đa giác ngôi tóc (mét, x y).
    Trả về f đã cắt, đỉnh và mặt của mảng mới. v được sửa tại chỗ ở mép tóc."""
    hf = np.nonzero(head[f].all(1))[0]; sc = _scene(v, f[hf]); gx, gy = np.meshgrid(X, Y); o = np.stack([gx.ravel(), gy.ravel(), np.full(gx.size, .5)], 1).astype(np.float32); d = np.tile(np.float32([0, 0, -1]), (len(o), 1))
    dist = sc.run(o, d, query='DISTANCE').reshape(gx.shape); prim = sc.run(o, d, query='INTERSECT').reshape(gx.shape); hit = prim >= 0; Z = np.where(hit, .5 - dist, -1.)
    c = np.zeros(gx.shape + (3,)); c[hit] = col[f[hf[prim[hit]]]].mean(1); skin = hit & (c[..., 0] - c[..., 2] > .040) & (c[..., 0] > .45) & (Z > .072)
    # khuôn mặt: vùng da liền khối chứa mũi, lấp mắt, miệng
    S = nd.binary_closing(skin, iterations=4) & hit & (Z > .072); S = nd.binary_fill_holes(nd.binary_opening(S, iterations=2)); lb, _ = nd.label(S); S = lb == lb[np.argmin(np.abs(Y - 1.30)), np.argmin(np.abs(X))]; S &= gy < 1.372
    k = cv2.pointPolygonTest; P = (opening * 1e4).astype(np.float32).reshape(-1, 1, 2); inside = np.array([k(P, (float(a * 1e4), float(b * 1e4)), True) for a, b in zip(gx.ravel(), gy.ravel())]).reshape(gx.shape) / 1e4      # khoảng cách có dấu tới mép ngôi tóc, dương là bên trong
    # mặt cong nền: parabol theo x, trán lượn ra sau theo sọ, cằm thu vào
    core = S & (np.abs(gx) < .058) & (gy > 1.285) & (gy < 1.356); A = np.stack([np.ones(core.sum()), gx[core] ** 2], 1); k0, k2 = np.linalg.lstsq(A, Z[core], rcond=None)[0]; base = k0 + k2 * gx ** 2 - 2.0 * np.maximum(0, gy - 1.350) ** 2 - 1.2 * np.maximum(0, 1.292 - gy) ** 2
    for ex in (-.0505, .0515): S |= hit & (((gx - ex) / .036) ** 2 + ((gy - 1.338) / .026) ** 2 < 1) & (np.abs(Z - base) < .016) & (gy < 1.366)      # mắt không phải màu da nên thêm bằng tay
    S = nd.binary_fill_holes(nd.binary_closing(S, iterations=3)) & hit; deep = nd.distance_transform_edt(S) * H
    Sin = nd.binary_erosion(S & (inside < -.001), iterations=2); near, wn = _conv(Z - base, Sin, .008 / H); fill = base + near * np.clip(wn / .05, 0, 1); smooth, _ = _conv(Z, Sin, .0032 / H); a = np.clip(nd.gaussian_filter(Sin.astype(float), .003 / H) * 2 - .7, 0, 1); F = nd.gaussian_filter(fill * (1 - a) + smooth * a, .0012 / H)
    # miền của mảng: mặt, ngôi tóc, và một viền luồn dưới tóc (chỉ nơi tóc nằm phía trước)
    hair_front = hit & (Z > F + .0012); wide = nd.binary_dilation(S, iterations=int(.010 / H)) | (inside > -.011); D = nd.binary_erosion(S, iterations=1) | (inside > 0) | (wide & hair_front); D = nd.binary_opening(D, iterations=1)
    out = ~S & (inside <= 0); F = np.where(out & hit, np.minimum(F, Z - .0022), F); F = np.where(D, F, np.nan); Fs = np.where(np.isnan(F), base, F); F = np.where(D & out, nd.gaussian_filter(Fs, 1.0), Fs)
    # cắt lưới cũ: da mặt nằm sát mặt mới, và mọi thứ của mái nằm trong ngôi tóc
    ctr = v[f[hf]].mean(1); ij = (np.clip(np.round((ctr[:, 1] - Y[0]) / H).astype(int), 0, len(Y) - 1), np.clip(np.round((ctr[:, 0] - X[0]) / H).astype(int), 0, len(X) - 1)); fz = F[ij]; ins = inside[ij]; need = np.where(ctr[:, 1] < 1.300, .0085, .0022); cut = ((deep[ij] > need) & (np.abs(ctr[:, 2] - fz) < .013) & (ctr[:, 2] > .06)) | ((ins > .0002) & (ctr[:, 2] > fz - .003)); keep = np.ones(len(f), bool); keep[hf[cut]] = False
    # mép tóc sạch: đỉnh nào của mặt còn giữ mà lọt vào ngôi, hoặc nằm sát mép, thì kéo về đúng đường viền
    from scipy.spatial import cKDTree
    e = opening[:-1]; edge = np.concatenate([np.linspace(e[i], e[(i + 1) % len(e)], 8, endpoint=False) for i in range(len(e))]); edge = edge[edge[:, 1] > 1.3585]; kd = cKDTree(edge); us = np.unique(f[hf[~cut]]); us = us[(v[us, 2] > .06) & (v[us, 1] > 1.352)]; iu = (np.clip(np.round((v[us, 1] - Y[0]) / H).astype(int), 0, len(Y) - 1), np.clip(np.round((v[us, 0] - X[0]) / H).astype(int), 0, len(X) - 1)); du = np.array([k(P, (float(x * 1e4), float(y * 1e4)), True) for x, y in v[us, :2]]) / 1e4; mv = (du > -.0022) & (v[us, 2] > F[iu] + .0010); v[us[mv], :2] = edge[kd.query(v[us[mv], :2])[1]]
    # da cũ còn sót quanh hàm lùi sau mặt mới 1 mm, nên chỗ chồng nhau không lem
    jv = np.nonzero(head & (v[:, 2] > .055) & (v[:, 1] < 1.362) & (v[:, 1] > Y[0]))[0]; ij_ = (np.clip(np.round((v[jv, 1] - Y[0]) / H).astype(int), 0, len(Y) - 1), np.clip(np.round((v[jv, 0] - X[0]) / H).astype(int), 0, len(X) - 1)); ok = (deep[ij_] > .0016) & (np.abs(v[jv, 2] - F[ij_]) < .013); v[jv[ok], 2] = np.minimum(v[jv[ok], 2], F[ij_][ok] - .0010)
    # vê mép tóc quanh ngôi xuống gần trán
    hv = np.nonzero(head & (v[:, 2] > .05) & (v[:, 1] > 1.345))[0]; dv = np.array([k(P, (float(x * 1e4), float(y * 1e4)), True) for x, y in v[hv, :2]]) / 1e4; iv = (np.clip(np.round((v[hv, 1] - Y[0]) / H).astype(int), 0, len(Y) - 1), np.clip(np.round((v[hv, 0] - X[0]) / H).astype(int), 0, len(X) - 1)); m = np.clip(1 - np.maximum(0, -dv) / .0085, 0, 1) ** 1.6; gap = v[hv, 2] - F[iv] - .0016; v[hv, 2] -= np.where((gap > 0) & (gap < .04), gap * m * .86, 0)
    # lưới mới, thưa hơn lưới đo 2 lần
    q = 2; G = D[::q, ::q]; idx = np.full(G.shape, -1); idx[G] = np.arange(G.sum()); pv = np.stack([gx[::q, ::q][G], gy[::q, ::q][G], F[::q, ::q][G]], 1); a_, b_, c_, d_ = idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]; pf = np.concatenate([np.stack(t, -1)[(t[0] >= 0) & (t[1] >= 0) & (t[2] >= 0)] for t in ((a_, b_, c_), (a_, c_, d_))])
    print(f'mặt mới: {len(pv)} đỉnh, cắt {int(cut.sum())} mặt cũ, z giữa mày {k0:.3f}'); return f[keep], pv, pf
