"""Thư viện dựng hình dùng chung: đọc/ghi GLB, lưới có trọng số xương, các phép loft.

Hệ toạ độ xuyên suốt là glTF: mét, Y hướng lên, nhân vật nhìn về +Z, bên trái cô ấy là +X.
"""
import json
import struct

import numpy as np

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


# ---------------------------------------------------------------- đọc GLB
class GLB:
    def __init__(self, path):
        b = open(path, 'rb').read()
        n = struct.unpack('<I', b[12:16])[0]
        self.j = json.loads(b[20:20 + n])
        self.b = b[20 + n + 8:]

    def acc(self, i):
        a = self.j['accessors'][i]
        c, dt = NC[a['type']], CT[a['componentType']]
        views = self.j['bufferViews']
        if 'bufferView' in a:
            v = views[a['bufferView']]
            o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
            st, sz = v.get('byteStride') or 0, np.dtype(dt).itemsize * c
            if st and st != sz:
                r = np.stack([np.frombuffer(self.b, dt, c, o + k * st) for k in range(a['count'])])
            else:
                r = np.frombuffer(self.b, dt, a['count'] * c, o).reshape(a['count'], c)
        else:
            r = np.zeros((a['count'], c), dt)
        r = r.copy()
        if 'sparse' in a:
            sp = a['sparse']
            k = sp['count']
            vi, vv = views[sp['indices']['bufferView']], views[sp['values']['bufferView']]
            idx = np.frombuffer(self.b, CT[sp['indices']['componentType']], k,
                                vi.get('byteOffset', 0) + sp['indices'].get('byteOffset', 0))
            r[idx] = np.frombuffer(self.b, dt, k * c,
                                   vv.get('byteOffset', 0) + sp['values'].get('byteOffset', 0)).reshape(k, c)
        return r

    def image(self, name):
        for im in self.j['images']:
            if im.get('name') == name:
                v = self.j['bufferViews'][im['bufferView']]
                o = v.get('byteOffset', 0)
                return self.b[o:o + v['byteLength']]
        raise KeyError(name)


# ---------------------------------------------------------------- bộ xương
class Skeleton:
    """Xương chỉ có tịnh tiến (góc nghỉ bằng 0) để code animation dùng trực tiếp trục thế giới."""

    def __init__(self):
        self.names, self.parent, self.pos = [], [], []

    def add(self, name, parent, pos):
        assert name not in self.names, name
        self.names.append(name)
        self.parent.append(-1 if parent is None else self.names.index(parent))
        self.pos.append(np.asarray(pos, float))
        return name

    def i(self, name):
        return self.names.index(name)

    def p(self, name):
        return self.pos[self.names.index(name)].copy()

    def __len__(self):
        return len(self.names)


# ---------------------------------------------------------------- lưới
class Mesh:
    """P vị trí, N pháp tuyến, UV, D dữ liệu (AO, độ dày viền, mặt nạ bóng, phụ), W trọng số {xương: mảng}."""

    def __init__(self, mat, P, I, UV=None, N=None, D=None, W=None, morph=None):
        self.mat = mat
        self.P = np.asarray(P, float).reshape(-1, 3)
        self.I = np.asarray(I, int).reshape(-1, 3)
        n = len(self.P)
        self.UV = np.zeros((n, 2)) if UV is None else np.asarray(UV, float).reshape(-1, 2)
        self.N = N
        self.D = np.tile([1.0, 1.0, 1.0, 0.0], (n, 1)) if D is None else np.asarray(D, float)
        self.W = {} if W is None else W
        self.morph = {} if morph is None else morph
        self.ON = None  # pháp tuyến trơn dành cho viền

    def bind(self, bone, w=1.0):
        self.W = {bone: np.full(len(self.P), float(w))}
        return self

    def data(self, ao=None, line=None, spec=None, extra=None):
        for k, v in enumerate((ao, line, spec, extra)):
            if v is not None:
                self.D[:, k] = v
        return self

    def copy(self):
        m = Mesh(self.mat, self.P.copy(), self.I.copy(), self.UV.copy(),
                 None if self.N is None else self.N.copy(), self.D.copy(),
                 {k: v.copy() for k, v in self.W.items()}, {k: v.copy() for k, v in self.morph.items()})
        m.ON = None if self.ON is None else self.ON.copy()
        return m

    def transform(self, R=None, t=None, s=None):
        if s is not None:
            self.P = self.P * np.asarray(s, float)
            if np.prod(np.broadcast_to(np.asarray(s, float), 3)) < 0:
                self.I = self.I[:, ::-1]
        if R is not None:
            self.P = self.P @ np.asarray(R).T
            if self.N is not None:
                self.N = self.N @ np.asarray(R).T
            if self.ON is not None:
                self.ON = self.ON @ np.asarray(R).T
        if t is not None:
            self.P = self.P + np.asarray(t, float)
        return self

    def mirrored(self, swap=True):
        """Bản đối xứng qua mặt phẳng X=0, đổi tên xương L_ <-> R_."""
        m = self.copy()
        m.P[:, 0] *= -1
        m.I = m.I[:, ::-1]
        if m.N is not None:
            m.N[:, 0] *= -1
        if m.ON is not None:
            m.ON[:, 0] *= -1
        for v in m.morph.values():
            v[:, 0] *= -1
        if swap:
            m.W = {swap_side(k): v for k, v in m.W.items()}
        return m

    def keep_faces(self, mask):
        self.I = self.I[mask]
        return self.compact()

    def compact(self):
        u, inv = np.unique(self.I, return_inverse=True)
        self.I = inv.reshape(-1, 3)
        self.P, self.UV, self.D = self.P[u], self.UV[u], self.D[u]
        if self.N is not None:
            self.N = self.N[u]
        if self.ON is not None:
            self.ON = self.ON[u]
        self.W = {k: v[u] for k, v in self.W.items() if np.any(v[u] > 0)}
        self.morph = {k: v[u] for k, v in self.morph.items()}
        return self

    def calc_normals(self, weld=1e-5):
        """Pháp tuyến trơn, gộp các đỉnh trùng vị trí (đường nối UV)."""
        self.N = smooth_normals(self.P, self.I, weld)
        return self


def swap_side(n):
    return 'R_' + n[2:] if n.startswith('L_') else 'L_' + n[2:] if n.startswith('R_') else n


def norm(v, axis=-1):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=axis, keepdims=True), 1e-12)


def smooth_normals(P, I, weld=1e-5):
    f = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    key = np.round(P / weld).astype(np.int64) if weld else None
    inv = np.unique(key, axis=0, return_inverse=True)[1].ravel() if weld else np.arange(len(P))
    acc = np.zeros((inv.max() + 1, 3))
    # trọng số theo góc để mặt phẳng lớn không lấn mặt nhỏ
    for k in range(3):
        a, b, c = P[I[:, k]], P[I[:, (k + 1) % 3]], P[I[:, (k + 2) % 3]]
        ang = np.arccos(np.clip(np.sum(norm(b - a) * norm(c - a), 1), -1, 1))
        np.add.at(acc, inv[I[:, k]], norm(f) * ang[:, None])
    return norm(acc[inv])


def flat_shaded(m, angle=35):
    """Tách đỉnh theo góc gập để cạnh cứng sắc nét, vẫn giữ pháp tuyến trơn cho viền."""
    P, I = m.P, m.I
    f = norm(np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]))
    inv = np.unique(np.round(P / 1e-5).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
    on = smooth_normals(P, I)
    corner = I.ravel()
    fc = np.repeat(np.arange(len(I)), 3)
    vk = inv[corner]
    order = np.argsort(vk, kind='stable')
    cosA = np.cos(np.radians(angle))
    nn = np.zeros((len(corner), 3))
    start = 0
    vs = vk[order]
    bounds = np.flatnonzero(np.diff(vs)) + 1
    for grp in np.split(order, bounds):
        g = f[fc[grp]]
        nn[grp] = (((g @ g.T) > cosA).astype(float) @ g)
    r = Mesh(m.mat, P[corner], np.arange(len(corner)).reshape(-1, 3), m.UV[corner], norm(nn), m.D[corner],
             {k: v[corner] for k, v in m.W.items()}, {k: v[corner] for k, v in m.morph.items()})
    r.ON = on[corner]
    return dedupe(r)


def dedupe(m):
    cols = [np.round(m.P / 1e-6), np.round(m.UV / 1e-5), np.round(m.N / 1e-3), np.round(m.D / 1e-3)]
    _, first, inv = np.unique(np.concatenate(cols, 1), axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    r = Mesh(m.mat, m.P[first], inv[m.I], m.UV[first], m.N[first], m.D[first],
             {k: v[first] for k, v in m.W.items()}, {k: v[first] for k, v in m.morph.items()})
    r.ON = None if m.ON is None else m.ON[first]
    return r


def outward(m, axis=None):
    """Lật mặt nếu lưới đang quay vào trong. axis: hàm P -> điểm tâm, dùng cho ống hở quanh thân; bỏ trống thì xét thể tích."""
    a, b, c = m.P[m.I[:, 0]], m.P[m.I[:, 1]], m.P[m.I[:, 2]]
    f = np.cross(b - a, c - a)
    mid = (a + b + c) / 3
    ref = mid.mean(0) if axis is None else axis(mid)
    if np.sum(f * (mid - ref)) < 0:
        m.I = m.I[:, ::-1]
        if m.N is not None:
            m.N = -m.N
        if m.ON is not None:
            m.ON = -m.ON
    return m


def merge(ms, mat=None):
    ms = [m for m in ms if m is not None and len(m.I)]
    for m in ms:
        if m.N is None:
            m.calc_normals()
    off, I = 0, []
    for m in ms:
        I.append(m.I + off)
        off += len(m.P)
    names = sorted({k for m in ms for k in m.W})
    mk = sorted({k for m in ms for k in m.morph})
    r = Mesh(mat or ms[0].mat, np.concatenate([m.P for m in ms]), np.concatenate(I),
             np.concatenate([m.UV for m in ms]), np.concatenate([m.N for m in ms]),
             np.concatenate([m.D for m in ms]),
             {k: np.concatenate([m.W.get(k, np.zeros(len(m.P))) for m in ms]) for k in names},
             {k: np.concatenate([m.morph.get(k, np.zeros((len(m.P), 3))) for m in ms]) for k in mk})
    r.ON = np.concatenate([m.N if m.ON is None else m.ON for m in ms])
    return r


# ---------------------------------------------------------------- đường cong và loft
def smoothstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def spline(pts, n, closed=False, alpha=0.5, ease=1.0):
    """Catmull-Rom hướng tâm, lấy mẫu theo chiều dài. ease > 1 dồn mẫu về phía gốc (chỗ cong gắt)."""
    p = np.asarray(pts, float)
    if closed:
        p = np.concatenate([p[-1:], p, p[:2]])
    else:
        p = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    out = []
    for i in range(1, len(p) - 2):
        p0, p1, p2, p3 = p[i - 1:i + 3]
        d = [max(np.linalg.norm(b - a), 1e-9) ** alpha for a, b in ((p0, p1), (p1, p2), (p2, p3))]
        t0, t1, t2, t3 = 0, d[0], d[0] + d[1], d[0] + d[1] + d[2]
        t = np.linspace(t1, t2, 24, endpoint=False)[:, None]
        a1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1
        a2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
        a3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
        b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2
        b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
        out.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2)
    q = np.concatenate(out + [p[-2:-1]])
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
    u = np.linspace(0, 1, n, endpoint=not closed) ** ease * s[-1]
    return np.stack([np.interp(u, s, q[:, k]) for k in range(q.shape[1])], 1)


def tangents(p, closed=False):
    if closed:
        return norm(np.roll(p, -1, 0) - np.roll(p, 1, 0))
    t = np.gradient(p, axis=0)
    return norm(t)


def frames(p, up):
    """Khung (T, B, U) dọc đường cong; `up` là hướng ngoài mong muốn (1 vector hoặc mỗi điểm một vector)."""
    T = tangents(p)
    up = np.broadcast_to(np.asarray(up, float), p.shape)
    U = up - np.sum(up * T, 1, keepdims=True) * T
    U = norm(U)
    B = np.cross(T, U)
    return T, B, U


def grid(nu, nv, closed_u=False, flip=False):
    """Chỉ số tam giác cho lưới nv hàng x nu cột (hàng trước)."""
    I = []
    cu = nu if closed_u else nu - 1
    for v in range(nv - 1):
        for u in range(cu):
            a, b = v * nu + u, v * nu + (u + 1) % nu
            c, d = a + nu, b + nu
            I += [(a, c, b), (b, c, d)] if not flip else [(a, b, c), (b, d, c)]
    return np.array(I)


def sheet(mat, S, uv=((0, 0), (1, 1)), closed=False, flip=False):
    """Lưới từ mảng điểm S[v, u, 3]. Nếu closed thì nhân đôi cột nối để UV liền mạch."""
    S = np.asarray(S, float)
    if closed:
        S = np.concatenate([S, S[:, :1]], 1)
    nv, nu = S.shape[:2]
    (u0, v0), (u1, v1) = uv
    U, V = np.meshgrid(np.linspace(u0, u1, nu), np.linspace(v0, v1, nv))
    return Mesh(mat, S.reshape(-1, 3), grid(nu, nv, False, flip), np.stack([U, V], -1).reshape(-1, 2))


def tube(mat, path, prof, up, uv=((0, 0), (1, 1)), scale=None, twist=None, cap=True):
    """Quét tiết diện kín `prof` (k,2: ngang, dày) dọc `path`. scale: (n,2) hoặc (n,)."""
    path = np.asarray(path, float)
    n = len(path)
    T, B, U = frames(path, up)
    if twist is not None:
        c, s = np.cos(twist)[:, None], np.sin(twist)[:, None]
        B, U = B * c + U * s, U * c - B * s
    sc = np.ones((n, 2)) if scale is None else np.asarray(scale, float)
    if sc.ndim == 1:
        sc = np.stack([sc, sc], 1)
    prof = np.asarray(prof, float)
    S = path[:, None] + B[:, None] * (prof[None, :, :1] * sc[:, None, :1]) + U[:, None] * (prof[None, :, 1:] * sc[:, None, 1:])
    q = np.roll(prof, -1, 0)
    cw = np.sum(prof[:, 0] * q[:, 1] - q[:, 0] * prof[:, 1]) < 0  # tiết diện vẽ xuôi hay ngược chiều kim đồng hồ
    m = sheet(mat, S, uv, closed=True, flip=cw)
    if cap:
        k = len(prof) + 1
        extra, tri = [], []
        for row, fl in ((0, False), (n - 1, True)):
            c = len(m.P) + len(extra)
            extra.append((path[row], m.UV[row * k + k // 2]))
            for a in range(k - 1):
                i, j = row * k + a, row * k + a + 1
                tri.append((c, j, i) if fl == cw else (c, i, j))
        m.P = np.concatenate([m.P, [e[0] for e in extra]])
        m.UV = np.concatenate([m.UV, [e[1] for e in extra]])
        m.D = np.concatenate([m.D, np.tile([1.0, 1.0, 1.0, 0.0], (len(extra), 1))])
        m.I = np.concatenate([m.I, np.array(tri)])
    return m


def circle(n, rx=1.0, ry=None, start=0.0):
    a = start + np.arange(n) / n * 2 * np.pi
    return np.stack([np.cos(a) * rx, np.sin(a) * (rx if ry is None else ry)], 1)


def chain_weights(m, param, bones, stops=None):
    """Chia trọng số tuyến tính cho chuỗi xương theo tham số 0..1 của từng đỉnh."""
    k = len(bones)
    stops = np.linspace(0, 1, k) if stops is None else np.asarray(stops, float)
    param = np.clip(param, stops[0], stops[-1])
    W = {b: np.zeros(len(m.P)) for b in bones}
    j = np.clip(np.searchsorted(stops, param, side='right') - 1, 0, k - 2) if k > 1 else np.zeros(len(param), int)
    if k == 1:
        W[bones[0]][:] = 1
    else:
        t = (param - stops[j]) / (stops[j + 1] - stops[j])
        for b in range(k):
            W[bones[b]] += np.where(j == b, 1 - t, 0) + np.where(j + 1 == b, t, 0)
    m.W = W
    return m


def rot(axis, deg):
    a = norm(np.asarray(axis, float))
    r = np.radians(deg)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(r) * K + (1 - np.cos(r)) * K @ K


def basis(x, y, z):
    return np.stack([x, y, z], 1)


# ---------------------------------------------------------------- ghi GLB
def write_glb(path, skeleton, meshes, extras=None, clips=None):
    """Mỗi phần tử của `meshes` là (tên, Mesh). Dùng chung một skin. clips: {tên: (thời gian, {xương: quaternion, 'pos': hông})}."""
    J = {'asset': {'version': '2.0', 'generator': 'darkniice/tools/hero'}, 'scene': 0, 'scenes': [{'nodes': []}],
         'nodes': [], 'meshes': [], 'materials': [], 'accessors': [], 'bufferViews': [], 'buffers': [], 'skins': []}
    B = bytearray()

    def acc(a, typ, comp, target=None, norm_=False, mm=False):
        while len(B) % 4:
            B.append(0)
        raw = np.ascontiguousarray(a).tobytes()
        v = {'buffer': 0, 'byteOffset': len(B), 'byteLength': len(raw)}
        if target:
            v['target'] = target
        B.extend(raw)
        J['bufferViews'].append(v)
        d = {'bufferView': len(J['bufferViews']) - 1, 'componentType': comp, 'count': len(a), 'type': typ}
        if norm_:
            d['normalized'] = True
        if mm:
            d['min'], d['max'] = a.min(0).astype(float).tolist(), a.max(0).astype(float).tolist()
        J['accessors'].append(d)
        return len(J['accessors']) - 1

    skin = None
    if skeleton is not None:
        for k, nm in enumerate(skeleton.names):
            par = skeleton.parent[k]
            t = skeleton.pos[k] - (skeleton.pos[par] if par >= 0 else 0)
            nd = {'name': nm, 'translation': [round(float(x), 6) for x in t]}
            ch = [i for i, q in enumerate(skeleton.parent) if q == k]
            if ch:
                nd['children'] = ch
            J['nodes'].append(nd)
            if par < 0:
                J['scenes'][0]['nodes'].append(k)
        ibm = np.tile(np.eye(4, dtype=np.float32).ravel(), (len(skeleton), 1))
        ibm[:, 12:15] = -np.array(skeleton.pos, np.float32)
        J['skins'].append({'joints': list(range(len(skeleton))), 'inverseBindMatrices': acc(ibm, 'MAT4', 5126)})
        skin = 0

    mats = {}
    for name, m in meshes:
        if m.N is None:
            m.calc_normals()
        if m.mat not in mats:
            mats[m.mat] = len(J['materials'])
            J['materials'].append({'name': m.mat, 'doubleSided': False})
        at = {'POSITION': acc(m.P.astype(np.float32), 'VEC3', 5126, 34962, mm=True),
              'NORMAL': acc(norm(m.N).astype(np.float32), 'VEC3', 5126, 34962),
              'TEXCOORD_0': acc(m.UV.astype(np.float32), 'VEC2', 5126, 34962),
              '_DATA': acc(np.round(np.clip(m.D, 0, 1) * 255).astype(np.uint8), 'VEC4', 5121, 34962, True)}
        if m.ON is not None and np.abs(m.ON - m.N).max() > 0.02:
            at['_ON'] = acc(norm(m.ON).astype(np.float32), 'VEC3', 5126, 34962)
        if skeleton is not None:
            dense = np.zeros((len(m.P), len(skeleton)))
            for b, w in m.W.items():
                dense[:, skeleton.i(b)] += w
            assert (dense.sum(1) > 1e-6).all(), f'{name}: có đỉnh không gắn xương'
            top = np.argsort(-dense, 1)[:, :4]
            w = np.take_along_axis(dense, top, 1)
            w /= w.sum(1, keepdims=True)
            wi = np.floor(w * 255).astype(int)
            wi[:, 0] += 255 - wi.sum(1)
            top = np.where(wi > 0, top, 0)
            at['JOINTS_0'] = acc(top.astype(np.uint8 if len(skeleton) < 256 else np.uint16), 'VEC4',
                                 5121 if len(skeleton) < 256 else 5123, 34962)
            at['WEIGHTS_0'] = acc(wi.astype(np.uint8), 'VEC4', 5121, 34962, True)
        big = len(m.P) > 65535
        pr = {'attributes': at, 'material': mats[m.mat],
              'indices': acc(m.I.astype(np.uint32 if big else np.uint16).ravel(), 'SCALAR', 5125 if big else 5123, 34963)}
        md = {'name': name, 'primitives': [pr]}
        if m.morph:
            pr['targets'] = [{'POSITION': acc(v.astype(np.float32), 'VEC3', 5126, 34962, mm=True)} for v in m.morph.values()]
            md['extras'] = {'targetNames': list(m.morph)}
            md['weights'] = [0.0] * len(m.morph)
        J['meshes'].append(md)
        nd = {'name': name, 'mesh': len(J['meshes']) - 1}
        if skin is not None:
            nd['skin'] = skin
        J['nodes'].append(nd)
        J['scenes'][0]['nodes'].append(len(J['nodes']) - 1)
    for cn, (T, tracks) in (clips or {}).items():
        an = {'name': cn, 'samplers': [], 'channels': []}
        ti = acc(T.astype(np.float32).reshape(-1, 1), 'SCALAR', 5126, mm=True)
        for b, v in tracks.items():
            pos = b == 'pos'
            o = acc(v.astype(np.float32), 'VEC3', 5126) if pos else acc(np.round(v * 32767).astype(np.int16), 'VEC4', 5122, None, True)
            an['samplers'].append({'input': ti, 'output': o, 'interpolation': 'LINEAR'})
            an['channels'].append({'sampler': len(an['samplers']) - 1, 'target': {'node': skeleton.i('Hips' if pos else b), 'path': 'translation' if pos else 'rotation'}})
        J.setdefault('animations', []).append(an)
    if extras:
        J['scenes'][0]['extras'] = extras
    if not J['skins']:
        del J['skins']
    while len(B) % 4:
        B.append(0)
    J['buffers'] = [{'byteLength': len(B)}]
    js = json.dumps(J, separators=(',', ':'), ensure_ascii=False).encode()
    js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(B)))
        f.write(struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(B), b'BIN\0') + bytes(B))
    return sum(len(m.I) for _, m in meshes), len(B)
