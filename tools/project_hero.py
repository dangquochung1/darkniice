"""Chiếu tranh 2D sắc nét lên texture theo một hướng nhìn, tự căn khớp bằng optical flow.
python project_hero.py render uv.npz base.png view out_render.png              # view: front|back
python project_hero.py apply  uv.npz base.png view image.png out.png marks|direct|flow|head asm.npz
Ảnh phải cùng khung với ảnh render (896x1216, 1177 px = chiều cao nhân vật). Riêng chế độ head nhận tranh vuông chỉ vẽ phần đầu
(khung HEAD_BOX của ảnh trên, độ nét tùy ý) và chỉ tô lên đầu, bỏ qua bím tóc và lọn rời khi xét che khuất.
"""
import sys, numpy as np, cv2, time
from PIL import Image
from bake_hero import texel_map, dilate, raster
W, H, S = 896, 1216, 1177.0
def proj(P, view, k=1):
    sx = 1 if view == 'front' else -1; return np.stack([(P[:, 0] * sx * S + 458 if view == 'front' else P[:, 0] * sx * S + (W - 458)) * k, (1203 - (P[:, 1] + .5) * S) * k, P[:, 2] * sx], 1)
def zrender(d, tex, view, k=2):
    from numba import njit; v = proj(d['v'].astype(np.float64), view, k); z, uvm, m = _zb(v, d['uv'].astype(np.float64), d['f'].astype(np.int64), W * k, H * k); im = np.full((H * k, W * k, 3), .845, np.float32); T = tex.shape[0]; im[m] = tex[(T - 1 - (uvm[m][:, 1] * T)).clip(0, T - 1).astype(int), (uvm[m][:, 0] * T).clip(0, T - 1).astype(int)]; return im, z, m
from numba import njit
@njit(cache=True)
def _zb(P, uv, f, W, H):
    z = np.full((H, W), -1e9); U = np.zeros((H, W, 2)); M = np.zeros((H, W), np.bool_)
    for t in range(f.shape[0]):
        a, b, c = P[f[t, 0]], P[f[t, 1]], P[f[t, 2]]; d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-12: continue
        x0, x1 = max(0, int(np.floor(min(a[0], b[0], c[0])))), min(W - 1, int(np.ceil(max(a[0], b[0], c[0])))); y0, y1 = max(0, int(np.floor(min(a[1], b[1], c[1])))), min(H - 1, int(np.ceil(max(a[1], b[1], c[1]))))
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d; v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d; w = 1 - u - v
                if u >= -1e-6 and v >= -1e-6 and w >= -1e-6:
                    q = u * a[2] + v * b[2] + w * c[2]
                    if q > z[y, x]: z[y, x] = q; M[y, x] = True; U[y, x] = u * uv[f[t, 0]] + v * uv[f[t, 1]] + w * uv[f[t, 2]]
    return z, U, M
def sample2(im, x, y, it=cv2.INTER_LINEAR): return np.concatenate([cv2.remap(im, x[None, i:i + 30000], y[None, i:i + 30000], it)[0] for i in range(0, len(x), 30000)])
def load(p): return np.asarray(Image.open(p).convert('RGB')).astype(np.float32) / 255
def flow(render, img, lim=26):
    """Trường dịch chuyển từ ảnh render sang ảnh vẽ (độ phân giải gốc)."""
    g = lambda x: cv2.GaussianBlur(cv2.cvtColor((x.clip(0, 1) * 255).astype(np.uint8), cv2.COLOR_RGB2GRAY), (0, 0), 1.2); cl = cv2.createCLAHE(2.0, (8, 8)); a, b = cl.apply(g(render)), cl.apply(g(img)); D = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); D.setFinestScale(1); D.setPatchSize(14); D.setPatchStride(4); D.setVariationalRefinementIterations(8); D.setVariationalRefinementAlpha(40.); fl = D.calc(a, b, None); fl = np.clip(fl, -lim, lim); fl = cv2.medianBlur(fl, 5); return cv2.GaussianBlur(fl, (0, 0), 7)
# ---- điểm mốc: (x, y) trên ảnh render của mesh -> (x, y) trên tranh dáng chữ A
HEAD_BOX = (330, 5, 250)      # khung vuông quanh đầu (x, y, cạnh); tranh đầu vẽ riêng phủ đúng khung này
HEAD = [((457, 26), (455, 27)), ((402, 50), (397, 50)), ((523, 50), (513, 50)), ((371, 100), (368, 100)), ((549, 100), (546, 100)), ((363, 150), (360, 150)), ((566, 150), (561, 150)), ((368, 200), (371, 198)), ((560, 190), (556, 190)), ((424, 98), (427, 87)), ((399, 130), (394, 133)), ((520, 140), (511, 140)),
        ((419, 153), (416, 155)), ((499, 153), (489.5, 151)), ((398, 152), (394, 153)), ((440, 152), (434, 154)), ((478, 152), (473, 150)), ((519, 152), (512, 151)), ((419, 137), (416, 141)), ((499, 137), (489, 135)), ((419, 168), (416, 171)), ((499, 167), (488, 167)), ((458.5, 177), (453, 175)), ((459, 199), (454.5, 197)), ((458, 222), (456, 224)), ((414, 196), (407, 197)), ((504, 194), (505, 196)), ((402, 178), (398, 180)), ((515, 176), (511, 178)), ((398, 214), (402, 226)), ((430, 224), (433, 226)), ((488, 224), (481, 226)), ((445, 135), (446, 129)), ((475, 134), (470, 128)), ((505, 133), (503, 127))]
# điểm mốc trên ảnh render -> toạ độ 0..1024 trên tranh đầu vẽ riêng
HEAD_ART = [(m, ((a[0] - HEAD_BOX[0]) * 1024 / HEAD_BOX[2], (a[1] - HEAD_BOX[1]) * 1024 / HEAD_BOX[2])) for m, a in HEAD if m != (424, 98)]      # bỏ đỉnh tam giác mái cũ: ngôi tóc nay mở cao hơn
BRAID2 = [((545, 200), (541, 200)), ((527, 215), (521, 215)), ((567, 215), (560, 215)), ((546, 250), (538, 250)), ((530, 300), (520, 300)), ((563, 300), (552, 300)), ((547, 350), (533, 350)), ((530, 400), (516, 398)), ((560, 400), (544, 398)), ((543, 440), (526, 424)), ((536, 470), (523, 452)), ((548, 475), (533, 458)), ((520, 500), (516, 480)), ((505, 535), (512, 508)), ((525, 520), (528, 508))]
BODY = [((456, 284), (456, 291)), ((425, 222), (420, 228)), ((493, 222), (495, 227)), ((440, 255), (438, 262)), ((475, 255), (476, 262)), ((399, 250), (399, 250)), ((396, 350), (393, 350)), ((391, 392), (390, 386)), ((390, 500), (390, 493)), ((391, 600), (390, 600)), ((390, 700), (390, 700)), ((390, 862), (390, 857)), ((392, 367), (392, 366)), ((457, 385), (456, 378)), ((520, 361), (509, 364)), ((457, 396), (456, 383)), ((525, 397), (515, 386)), ((457, 500), (456, 489)), ((545, 500), (540, 488)), ((392, 538), (391, 521)), ((457, 540), (456, 513)), ((548, 540), (541, 523)),
        ((245, 868), (255, 848)), ((330, 864), (322, 858)), ((285, 652), (293, 624)), ((268, 750), (274, 750)), ((552, 480), (540, 480)), ((565, 700), (556, 700)), ((578, 862), (571, 853)), ((676, 868), (660, 850)), ((655, 750), (643, 750)), ((635, 658), (625, 624)), ((286, 998), (284, 984)), ((440, 998), (440, 992)), ((625, 998), (621, 985)), ((300, 876), (297, 872)), ((612, 876), (611, 872)), ((273, 1083), (281, 1056)), ((350, 1083), (348, 1076)), ((440, 1083), (440, 1084)), ((540, 1083), (540, 1078)), ((628, 1083), (624, 1060)),
        ((350, 270), (350, 274)), ((300, 312), (300, 313)), ((270, 333), (258, 343)), ((250, 356), (240, 359)), ((130, 413), (141, 418)), ((138, 460), (146, 466)), ((210, 703), (225, 671)), ((225, 688), (226, 660)), ((180, 560), (188, 545)), ((160, 590), (175, 560)), ((570, 270), (556, 262)), ((602, 307), (607, 314)), ((652, 334), (661, 353)), ((672, 356), (676, 366)), ((787, 414), (775, 428)), ((768, 470), (766, 474)), ((703, 703), (692, 676)), ((692, 688), (693, 656)), ((738, 560), (730, 545)), ((757, 590), (745, 560)), ((458, 750), (458, 750)), ((458, 880), (458, 880)), ((520, 620), (512, 610)), ((420, 620), (418, 610))]
def warp_head(q, size):
    from scipy.interpolate import RBFInterpolator; a = np.array([p[0] for p in HEAD_ART], float); b = np.array([p[1] for p in HEAD_ART], float); f = 1024 / HEAD_BOX[2]; base = (a - HEAD_BOX[:2]) * f; R = RBFInterpolator(a, b - base, kernel='thin_plate_spline', smoothing=1.0); x0, y0, s = HEAD_BOX; gx, gy = np.meshgrid(np.arange(x0 - 8, x0 + s + 12, 4.), np.arange(y0 - 8, y0 + s + 12, 4.)); D = R(np.stack([gx.ravel(), gy.ravel()], 1)).reshape(gx.shape + (2,)).astype(np.float32)
    return ((q[:, :2] - [x0, y0]) * f + sample2(D, ((q[:, 0] - x0 + 8) / 4).astype(np.float32), ((q[:, 1] - y0 + 8) / 4).astype(np.float32))) * size / 1024
def split_art(img):
    """Tách tranh đầu thành hai lớp: lớp da (tóc được thay bằng da trong bóng) và lớp tóc (da được thay bằng tóc kề bên), để mép tóc không dính màu da và ngược lại."""
    from scipy import ndimage as nd; n = img.shape[0]; u = n / 768; r, b = img[..., 0], img[..., 2]; yy, xx = np.mgrid[0:n, 0:n] / u; skin = (r - b > .045) & (r > .55); lb, _ = nd.label(skin); face = lb == lb[int(500 * u), int(380 * u)]
    for cx, cy, rx, ry in ((261, 447, 62, 62), (481, 435, 62, 62)): face |= ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 < 1      # mắt
    for x0, x1, y0, y1 in ((214, 306, 334, 386), (418, 540, 352, 398)): face |= (xx > x0) & (xx < x1) & (yy > y0) & (yy < y1) & (cv2.GaussianBlur(skin.astype(np.float32), (0, 0), 12 * u) > .25)      # mày
    face = nd.binary_fill_holes(nd.binary_closing(face, iterations=int(5 * u))); core = nd.binary_erosion(face & skin, iterations=max(1, int(2 * u))); ij = nd.distance_transform_edt(~core, return_distances=False, return_indices=True); A = img.copy(); sh = cv2.GaussianBlur(img[ij[0], ij[1]], (0, 0), 2.5 * u) * .35 + np.float32([.835, .675, .665]) * .65; A[~face] = sh[~face]
    core2 = nd.binary_erosion(face & skin, iterations=int(8 * u)); ij = nd.distance_transform_edt(~core2, return_distances=False, return_indices=True); rim = (yy > 540) & ~nd.binary_erosion(face, iterations=int(7 * u)); A[rim] = cv2.GaussianBlur(img[ij[0], ij[1]], (0, 0), 2 * u)[rim]      # quanh hàm: bỏ nét viền cằm của tranh, lưới đã có viền riêng
    lum = img @ np.float32([.3, .59, .11]); hair = ~nd.binary_dilation(face, iterations=max(1, int(1 * u))) & ~nd.binary_dilation(skin, iterations=max(1, int(2 * u))) & (lum > .62) & (yy < 690) & (b >= r - .01); ij = nd.distance_transform_edt(~hair, return_distances=False, return_indices=True); B = img.copy(); hb = cv2.GaussianBlur(img[ij[0], ij[1]], (0, 0), 1.5 * u); fs = nd.binary_dilation(face | skin, iterations=max(1, int(1 * u))) | (~hair & (nd.distance_transform_edt(~hair) > 2.5 * u)); B[fs] = hb[fs]; return A, B      # nét mực mảnh sát tóc thì giữ
def warp_points(q, lab):
    from scipy.interpolate import RBFInterpolator; out = q[:, :2].copy(); L = lab.astype(int)
    for labs, pts in (((2,), HEAD), ((1,), BRAID2), ((0, 4), BODY)):
        a = np.array([p[0] for p in pts], float); b = np.array([p[1] for p in pts], float); R = RBFInterpolator(a, b - a, kernel='thin_plate_spline', smoothing=2.0); m = np.isin(L, labs); idx = np.nonzero(m)[0]
        if len(idx) == 0: continue
        # nội suy trên lưới thưa cho nhanh
        gx, gy = np.meshgrid(np.arange(0, W + 8, 8.), np.arange(0, H + 8, 8.)); D = R(np.stack([gx.ravel(), gy.ravel()], 1)).reshape(gx.shape + (2,)).astype(np.float32); out[idx] = q[idx, :2] + sample2(D, (q[idx, 0] / 8).astype(np.float32), (q[idx, 1] / 8).astype(np.float32))
    return out
if __name__ == '__main__':
    t0 = time.time(); cmd, uvp, base, view = sys.argv[1:5]; d = dict(np.load(uvp)); tex = load(base)
    if cmd == 'render': im, z, m = zrender(d, tex, view, 2); im = cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA); Image.fromarray((im.clip(0, 1) * 255).astype(np.uint8)).save(sys.argv[5]); print('ok', round(time.time() - t0), 's')
    else:
        img = load(sys.argv[5]); out = sys.argv[6]; mode = sys.argv[7] if len(sys.argv) > 7 else 'marks'; stg = 1.0; lab = np.load(sys.argv[8])['lab'][d['src']] if len(sys.argv) > 8 else None; hide = (7, 8) if mode == 'head' else (8,); im, z, m = zrender(d if lab is None else {**d, 'f': d['f'][~np.isin(lab[d['f'][:, 0]], hide)]}, tex, view, 2)
        if mode == 'flow': lo = cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA); fl = flow(lo, img, 12); print('dịch', np.abs(fl).mean((0, 1)))
        T = tex.shape[0]; ys, xs, P, N, F, w = texel_map(d, T); q = proj(P.astype(np.float64), view, 1); sx = 1 if view == 'front' else -1; face = N[:, 2] * sx; qi = proj(P.astype(np.float64), view, 2); xi, yi = qi[:, 0].round().astype(int).clip(0, W * 2 - 1), qi[:, 1].round().astype(int).clip(0, H * 2 - 1); zmax = np.max([z[(yi + dy).clip(0, H * 2 - 1), (xi + dx).clip(0, W * 2 - 1)] for dx, dy in ((0, 0), (2, 0), (-2, 0), (0, 2), (0, -2))], 0); vis = qi[:, 2] > zmax - .0045
        # chỉ lấy pixel nằm hẳn trong hình (tránh dính nền xám ở mép)
        fg = (np.abs(img - np.median(img[:20, :20].reshape(-1, 3), 0)).max(2) > .05).astype(np.uint8)
        if mode == 'head':      # tóc bạc gần màu nền: nền là vùng loang từ góc ảnh
            fl8 = np.ascontiguousarray((img * 255).astype(np.uint8)); mk = np.zeros((img.shape[0] + 2, img.shape[1] + 2), np.uint8)
            for sx_, sy_ in ((3, 3), (img.shape[1] - 4, 3), (3, img.shape[0] // 2), (img.shape[1] - 4, img.shape[0] // 3)): cv2.floodFill(fl8.copy(), mk, (sx_, sy_), 0, (3, 3, 3), (3, 3, 3), 4 | (255 << 8) | cv2.FLOODFILL_MASK_ONLY)
            fg = (mk[1:-1, 1:-1] == 0).astype(np.uint8)
        fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); fg = cv2.GaussianBlur(cv2.erode(fg, np.ones((5, 5), np.uint8)).astype(np.float32), (0, 0), 1.2); mx, my = q[:, 0].astype(np.float32), q[:, 1].astype(np.float32); 
        if mode == 'flow': fx = sample2(fl, mx, my); sxp, syp = mx + fx[:, 0], my + fx[:, 1]
        elif mode == 'direct': sxp, syp = mx, my
        elif mode == 'head': wp = warp_head(q, img.shape[1]).astype(np.float32); sxp, syp = wp[:, 0], wp[:, 1]
        else: wp = warp_points(q, lab[F[:, 0]]).astype(np.float32); sxp, syp = wp[:, 0], wp[:, 1]
       
        col = np.concatenate([cv2.remap(img, sxp[None, i:i + 30000], syp[None, i:i + 30000], cv2.INTER_CUBIC)[0] for i in range(0, len(sxp), 30000)]); inn = np.concatenate([cv2.remap(fg, sxp[None, i:i + 30000], syp[None, i:i + 30000], cv2.INTER_LINEAR)[0] for i in range(0, len(sxp), 30000)]); fmin = np.where(lab[F[:, 0]] == 2, .42, .22) if lab is not None else .22; k = np.clip((face - fmin) / .28, 0, 1); k = k * k * (3 - 2 * k) * vis * np.clip(inn, 0, 1) * stg
        if mode == 'head':
            pt = np.load(sys.argv[8])['patch'][d['src']][F[:, 0]]; bs = tex[::-1][ys, xs]; hairy = (bs[:, 0] - bs[:, 2] < .035) & ~pt; A_, B_ = split_art(img); smp = lambda im_: np.concatenate([cv2.remap(im_, sxp[None, i:i + 30000], syp[None, i:i + 30000], cv2.INTER_CUBIC)[0] for i in range(0, len(sxp), 30000)]); col = np.where(pt[:, None], smp(A_), np.where(hairy[:, None], smp(B_), col))
        if 'ish' in d: k[d['ish'][d['src']][F[:, 0]] & ((lab[F[:, 0]] != 6) if lab is not None else True)] = 0
        if lab is not None: k[lab[F[:, 0]] == 3] = 0
        if mode == 'head': k[lab[F[:, 0]] != 2] = 0; k[pt] = 1      # mảng mặt: lớp da phủ kín, kể cả phần khuất dưới tóc
        new = tex[::-1].copy()
        if mode == 'head':      # viền da luồn dưới tóc: da trong bóng; da cũ quanh hàm và cổ: một màu da đều
            new[ys[pt], xs[pt]] = [.80, .635, .625]; Ym = (P[:, 1] + .5) * 1.5; jaw = ~pt & ~hairy & (lab[F[:, 0]] == 2) & (Ym < 1.33) & (P[:, 2] * 1.5 > .02); new[ys[jaw], xs[jaw]] = [.968, .882, .838]
        new[ys, xs] = new[ys, xs] * (1 - k[:, None]) + col.clip(0, 1) * k[:, None]; mk = np.zeros((T, T), bool); mk[ys, xs] = True; new, _ = dilate(new * mk[..., None], mk, 12); Image.fromarray((new[::-1].clip(0, 1) * 255).astype(np.uint8)).save(out); km = np.zeros((T, T), np.uint8); km[ys, xs] = (k * 255).astype(np.uint8); np.save(out[:-4] + '_k.npy', km); print('phủ', float((k > .5).mean()), round(time.time() - t0), 's')
