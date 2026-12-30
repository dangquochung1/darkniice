"""Trải UV và nướng màu cho mesh cô bé.
 1) uv:   python bake_hero.py uv  in.npz out_uv.npz
 2) bake: python bake_hero.py bake out_uv.npz voxcol.npz out.png [size]
Màu gốc lấy từ khối voxel màu của TRELLIS.2 (1024^3), nội suy theo vị trí 3D của từng texel.
"""
import sys, time, numpy as np
from numba import njit, prange

@njit(cache=True)
def raster(uv, f, size, tri, bary):
    for t in range(f.shape[0]):
        a, b, c = uv[f[t, 0]] * size - .5, uv[f[t, 1]] * size - .5, uv[f[t, 2]] * size - .5
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9: continue
        x0, x1 = int(max(0, np.floor(min(a[0], b[0], c[0]) - 1))), int(min(size - 1, np.ceil(max(a[0], b[0], c[0]) + 1))); y0, y1 = int(max(0, np.floor(min(a[1], b[1], c[1]) - 1))), int(min(size - 1, np.ceil(max(a[1], b[1], c[1]) + 1)))
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d; v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d; w = 1 - u - v
                if u >= -1e-4 and v >= -1e-4 and w >= -1e-4: tri[y, x] = t; bary[y, x, 0] = u; bary[y, x, 1] = v
                elif tri[y, x] < 0:      # viền 1px quanh mảnh: kẹp về cạnh gần nhất
                    uu, vv, ww = max(u, 0), max(v, 0), max(w, 0); s = uu + vv + ww; uu /= s; vv /= s; ww /= s; px, py = uu * a[0] + vv * b[0] + ww * c[0], uu * a[1] + vv * b[1] + ww * c[1]
                    if (px - x) ** 2 + (py - y) ** 2 < 1.7: tri[y, x] = t; bary[y, x, 0] = uu; bary[y, x, 1] = vv

@njit(cache=True)
def find(keys, k):
    lo, hi = 0, keys.shape[0] - 1
    while lo <= hi:
        m = (lo + hi) >> 1
        if keys[m] < k: lo = m + 1
        elif keys[m] > k: hi = m - 1
        else: return m
    return -1

@njit(parallel=True, cache=True)
def sample(P, keys, col, R, out, ok):
    """Nội suy ba chiều trên lưới voxel thưa, thiếu ô nào thì tìm ô gần nhất."""
    for i in prange(P.shape[0]):
        p = P[i] * R - .5; b0, b1, b2 = int(np.floor(p[0])), int(np.floor(p[1])), int(np.floor(p[2])); f0, f1, f2 = p[0] - b0, p[1] - b1, p[2] - b2; W = 0.0; c0 = c1 = c2 = 0.0
        for dx in range(2):
            for dy in range(2):
                for dz in range(2):
                    x, y, z = b0 + dx, b1 + dy, b2 + dz
                    if x < 0 or y < 0 or z < 0 or x >= R or y >= R or z >= R: continue
                    j = find(keys, (x * R + y) * R + z)
                    if j >= 0: w = (f0 if dx else 1 - f0) * (f1 if dy else 1 - f1) * (f2 if dz else 1 - f2) + 1e-6; W += w; c0 += w * col[j, 0]; c1 += w * col[j, 1]; c2 += w * col[j, 2]
        if W < .05:
            best = 1e9; bj = -1
            for r in range(1, 5):
                for dx in range(-r, r + 1):
                    for dy in range(-r, r + 1):
                        for dz in range(-r, r + 1):
                            if max(abs(dx), abs(dy), abs(dz)) != r: continue
                            x, y, z = b0 + dx, b1 + dy, b2 + dz
                            if x < 0 or y < 0 or z < 0 or x >= R or y >= R or z >= R: continue
                            q = (x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2
                            if q < best:
                                j = find(keys, (x * R + y) * R + z)
                                if j >= 0: best = q; bj = j
                if bj >= 0: break
            if bj >= 0: c0, c1, c2, W = col[bj, 0], col[bj, 1], col[bj, 2], 1.0
        if W > 0: out[i, 0] = c0 / W; out[i, 1] = c1 / W; out[i, 2] = c2 / W; ok[i] = True

def dilate(img, m, n=10):
    img = img.copy(); m = m.copy()
    for _ in range(n):
        acc = np.zeros_like(img); w = np.zeros(m.shape, np.float32)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)): s = np.roll(m, (dy, dx), (0, 1)); acc += np.roll(img, (dy, dx), (0, 1)) * s[..., None]; w += s
        new = (~m) & (w > 0); img[new] = acc[new] / w[new][:, None]; m |= new
    return img, m

def texel_map(d, size):
    tri = np.full((size, size), -1, np.int32); bary = np.zeros((size, size, 2), np.float32); raster(d['uv'].astype(np.float64), d['f'], size, tri, bary); ys, xs = np.nonzero(tri >= 0); t = tri[ys, xs]; b = bary[ys, xs]; w = np.stack([b[:, 0], b[:, 1], 1 - b[:, 0] - b[:, 1]], 1); F = d['f'][t]; P = (d['v'][F] * w[..., None]).sum(1); N = (d['n'][F] * w[..., None]).sum(1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; return ys, xs, P.astype(np.float32), N.astype(np.float32), F, w.astype(np.float32)

def cloth_depth(v, f, lab):
    """Mỗi đỉnh của thân áo, váy và chân nằm sâu bao nhiêu mét so với lớp vải ngoài cùng (bắn tia ngang từ ngoài vào trục người)."""
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    v = v.astype(np.float32); sc = rs.EmbreeScene(); TriangleMesh(sc, v[f[(lab[f] == 0).all(1)]]); cz = np.interp(v[:, 1], [.15, .36, .58, .82, 1.2], [.022, .025, .030, .058, .045]); d = np.stack([v[:, 0], np.zeros(len(v)), v[:, 2] - cz], 1); r = np.linalg.norm(d, axis=1); d /= np.maximum(r, 1e-4)[:, None]
    o = d * .8; o[:, 1] += v[:, 1]; o[:, 2] += cz; hit = sc.run(o.astype(np.float32), -d.astype(np.float32), query='DISTANCE'); out = np.where(hit < .8, .8 - hit - r, 0); return np.where(np.isin(lab, (0, 3, 6)), np.maximum(out, 0), 0).astype(np.float32)
def vnormals(v, f):
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); n = np.zeros_like(v)
    for i in range(3): np.add.at(n, f[:, i], fn)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)

if __name__ == '__main__':
    t0 = time.time(); cmd = sys.argv[1]
    if cmd == 'uv':
        import xatlas; d = np.load(sys.argv[2]); v, f = d['v'].astype(np.float32), d['f'].astype(np.uint32); n = vnormals(v, f); extra = {k: d[k] for k in ('ish', 'hcol') if k in d}
        # phóng to vùng mặt/tóc và bàn tay để được nhiều texel hơn
        s = 1 + 1.0 * np.clip((v[:, 1] - .325) / .02, 0, 1) + .5 * np.clip((np.abs(v[:, 0]) - .27) / .02, 0, 1); q = v.copy(); c = np.array([0, .41, 0], np.float32); head = v[:, 1] > .325; q[head] = c + (v[head] - c) * s[head][:, None]
        at = xatlas.Atlas(); at.add_mesh(q, f, n); co = xatlas.ChartOptions(); co.max_iterations = 1; co.max_cost = 3.0; po = xatlas.PackOptions(); po.resolution = 4096; po.padding = 4; po.bilinear = True; po.create_image = False; at.generate(co, po); vm, idx, uv = at[0]
        print('charts', at.chart_count, 'util', at.utilization, len(vm), len(idx), round(time.time() - t0), 's'); np.savez(sys.argv[3], v=v[vm], f=idx.astype(np.int32), uv=uv.astype(np.float32), n=n[vm], src=vm, **extra)
    else:
        from PIL import Image
        d = dict(np.load(sys.argv[2])); vc = np.load(sys.argv[3]); size = int(sys.argv[5]) if len(sys.argv) > 5 else 4096; ys, xs, P, N, F, w = texel_map(d, size); print('texel', len(ys), round(time.time() - t0), 's', flush=True)
        R = int(vc['res']); c = vc['coords'].astype(np.int64); k = (c[:, 0] * R + c[:, 1]) * R + c[:, 2]; o = np.argsort(k); out = np.zeros((len(P), 3), np.float32); ok = np.zeros(len(P), np.bool_); sample((P + .5).astype(np.float64), k[o], vc['color'][o].astype(np.float32), R, out, ok); print('sampled', ok.mean(), round(time.time() - t0), 's', flush=True)
        out = np.where(out <= .0031308, out * 12.92, 1.055 * np.maximum(out, 1e-6) ** (1 / 2.4) - .055)      # voxel màu là tuyến tính -> sRGB
        if 'ish' in d:      # bàn tay tự tạc: màu tính sẵn theo đỉnh
            h = d['ish'][d['src']][F[:, 0]]; hc = d['hcol'][d['src']]; out[h] = (hc[F[h]] * w[h][..., None]).sum(1); ok |= h
        img = np.zeros((size, size, 3), np.float32); m = np.zeros((size, size), bool); img[ys, xs] = out; m[ys[ok], xs[ok]] = True; img, m = dilate(img, m, 12); Image.fromarray((img[::-1].clip(0, 1) * 255).astype(np.uint8)).save(sys.argv[4]); print('saved', round(time.time() - t0), 's')
