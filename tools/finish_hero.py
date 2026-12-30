"""Hoàn thiện màu: trầm da theo ánh ngược của tranh, đồng bộ màu bím tóc, sửa lưng áo về chàm; làm mí mắt nhắm để chớp mắt.
python finish_hero.py uv.npz asm.npz in.png out.png thu_mục_lids
"""
import sys, os, numpy as np, cv2, time
from PIL import Image, ImageDraw, ImageFilter
from scipy.interpolate import RBFInterpolator
from bake_hero import texel_map, dilate, vnormals, cloth_depth
from project_hero import proj, _zb, W, H, S
t0 = time.time(); uvp, asmp, inp, outp, ld = sys.argv[1:6]; d = dict(np.load(uvp)); a = np.load(asmp); lab = a['lab'][d['src']]; tex = np.asarray(Image.open(inp).convert('RGB')).astype(np.float32) / 255; T = tex.shape[0]; ys, xs, P, N, F, w = texel_map(d, T); im = tex[::-1].copy(); c = im[ys, xs]; L = lab[F[:, 0]]; y = (P[:, 1] + .5) * 1.5; x = P[:, 0] * 1.5; z = P[:, 2] * 1.5; sm = lambda q: np.clip(q, 0, 1) ** 2 * (3 - 2 * np.clip(q, 0, 1))
lum = c @ np.array([.3, .59, .11], np.float32); rb = c[:, 0] - c[:, 2]
# ---- gầm hàm và cổ: tranh nhìn thẳng không thấy, tô da liền, tối dần dưới cằm
pt_ = a['patch'][d['src']][F[:, 0]]; from scipy.spatial import cKDTree; Pm = np.stack([x, y, z], 1); cand = np.isin(L, (0, 2)) & ~pt_ & (y > 1.180) & (y < 1.300) & (np.abs(x) < .075) & (z > -.035); near_ = np.full(len(c), 9., np.float32); near_[cand] = cKDTree(a['v'][a['patch']]).query(Pm[cand])[0]
gam = cand & ((near_ < .0085) | ((L == 2) & (y < 1.290) & (np.abs(x) < .064 - .5 * np.maximum(0, .03 - z)) & (z > .012))); co = cand & (L == 0) & (y > 1.185) & (y < 1.275) & (np.abs(x) < .056) & (rb > .045) & (c[:, 0] > .50) & ~gam; un = np.where(co, 1., sm((-N[:, 1] - .20) / .45) * sm((near_ - .004) / .010))[:, None]; sk_ = gam | co; c[sk_] = (np.array([.998, .938, .895], np.float32) * (1 - un) + np.array([.895, .770, .742], np.float32) * un)[sk_]; rb = c[:, 0] - c[:, 2]
# ---- da: đầu, cổ, tay
skin = sm((rb - .035) / .05) * sm((c[:, 0] - .55) / .15) * np.isin(L, (0, 2)) * (y > 1.10) * (np.abs(x) < .13) * (z > -.06); skin = np.maximum(skin, (L == 5).astype(np.float32)); tint = np.array([.880, .815, .835], np.float32); c = c * (1 - skin[:, None]) + (c * tint) * skin[:, None]
# ---- tóc và bím: kéo phần chưa được chiếu tranh về cùng tông bạc tím nhạt
hair = np.isin(L, (1, 2)) * (1 - skin) * sm((lum - .42) / .12); target = np.array([.800, .825, .885], np.float32); chroma = c - lum[:, None]; k = (hair * np.where(L == 1, .80, .45))[:, None]; tl = np.where(L == 1, .30 + lum * .74, lum * .97)[:, None]; c = c * (1 - k) + (target / (target @ np.array([.3, .59, .11], np.float32)) * tl) * k
# ---- chóp tóc rủ xuống vai bị dính màu áo: trả về màu tóc trong bóng
tipc = (L == 2) & (y < 1.272) & (np.hypot(x, z - .026) > .062) & ~gam & (skin < .3) & (lum < .60); c[tipc] = np.array([.66, .70, .80], np.float32)
# ---- haori phía lưng và hông: lớp ngoài cùng trên y=0.42 phải là chàm
back = sm((.12 - N[:, 2]) / .25) * np.isin(L, (0, 4)) * sm((y - .425) / .006) * (y < 1.235); teal = sm((c[:, 1] - c[:, 0] * 1.12) / .05) * sm((c[:, 1] * 1.12 - c[:, 2] + .02) / .06); navy = np.array([.185, .225, .400], np.float32); nl = navy @ np.array([.3, .59, .11], np.float32); lum = c @ np.array([.3, .59, .11], np.float32); done = np.zeros(len(c), np.float32)      # chỗ đã có tranh vẽ thì giữ nguyên
for q_ in ('hero_b1_k.npy', 'hero_b2_k.npy'):
    q_ = os.path.join(os.path.dirname(os.path.abspath(uvp)), q_)
    if os.path.exists(q_): done = np.maximum(done, np.load(q_)[ys, xs] / 255.)
kb = (back * teal * (lum < .62) * (1 - done))[:, None]; c = c * (1 - kb) + navy * np.clip(.55 + lum[:, None] / nl * .30, .7, 1.5) * kb
# ---- phần haori mà tranh không thấy (sườn, nách, mặt dưới tay áo): tô chàm cho liền với phần có tranh
vm_ = (d['v'].astype(np.float64) + [0, .5, 0]) * 1.5; dep = cloth_depth(vm_, d['f'].astype(np.int64), lab); np.save(os.path.join(ld, 'layer.npy'), np.where(lab == 8, -1, np.where(lab == 3, np.clip((dep - .004) / .010, 0, 1) * .13, np.clip((dep - .004) / .010, 0, 1) * np.clip(dep * 1.6, .012, .05))).astype(np.float32))      # web dùng để lớp trong không chọc ra trước lớp ngoài; -1 là lọn tóc rời, viền mảnh hơn
dt = (dep[F] * w).sum(1); lum = c @ np.array([.3, .59, .11], np.float32); rng = sm((y - .425) / .006) * (y < 1.225); front = np.maximum(sm((z - .085) / .02) * (np.abs(x) < .125), (y > 1.085) * (np.abs(x) < .100) * sm((z + .005) / .02)); outer = (L == 0) * sm((.016 - dt) / .008) * (1 - front); pit = np.isin(L, (0, 4)) * sm((lum - .24) / .08) * (1 - front) * sm((y - .60) / .02)
kh = ((1 - done) * rng * np.maximum(outer, pit) * (skin < .2))[:, None]; c = c * (1 - kh) + np.array([.178, .215, .335], np.float32) * np.clip(1 + (lum[:, None] / nl - 1) * .10, .90, 1.10) * kh; print('haori tô lại', float((kh > .5).mean()))
# ---- phần thân trước bị bím tóc che trong tranh: mượn màu đối xứng ở bên kia
from scipy.spatial import cKDTree
fr_ = (L == 0) & (N[:, 2] > .15) & (z > .07) & (y > .80) & (y < 1.20); g_ = np.nonzero(fr_ & (done > .85) & (x < -.02))[0]; h_ = np.nonzero(fr_ & (done < .97) & (x > .035) & (x < .175))[0]
if len(h_): c0 = c.copy(); q_ = np.stack([-x[h_], y[h_], z[h_]], 1); dd, ii = cKDTree(np.stack([x[g_], y[g_], z[g_]], 1)).query(q_, k=3); near = sm((.030 - dd[:, 0]) / .012)[:, None] * (1 - done[h_])[:, None]; c[h_] = c0[h_] * (1 - near) + c0[g_[ii]].mean(1) * near; print('mượn đối xứng', len(h_))
im[ys, xs] = c.clip(0, 1); m = np.zeros((T, T), bool); m[ys, xs] = True; im, _ = dilate(im * m[..., None], m, 12); Image.fromarray((im[::-1].clip(0, 1) * 255).astype(np.uint8)).save(outp); print('màu xong', round(time.time() - t0), 's')
# ---- mí mắt nhắm: mặt cong nhỏ phủ lên hốc mắt, nội suy độ sâu từ vùng da quanh mắt
v = d['v'].astype(np.float64); q = proj(v, 'front', 4); fz = np.full((H * 4, W * 4), 0.); hf = np.isin(lab[d['f'][:, 0]], (2,)); Z, U, M = _zb(q, d['uv'].astype(np.float64), d['f'][hf].astype(np.int64), W * 4, H * 4); tx = im[::-1]; R = 16; Vv, Ff, UV, Nn, off = [], [], [], [], 0; X0, Y0, X1, Y1 = 384, 118, 534, 186; TX = Image.new('RGBA', ((X1 - X0) * R, (Y1 - Y0) * R), (0, 0, 0, 0)); dr = ImageDraw.Draw(TX)
skc = np.median(c[(skin > .9) & (L == 2) & (y > 1.27) & (y < 1.36) & (z > .08) & (lum > .5)], 0); sk = tuple((np.clip(skc, 0, 1) * 255).astype(int)); print('màu da', sk)
for ex, ey, rx, ry, sg in ((419, 153, 25, 17.5, -1), (498.5, 152.5, 25, 17.5, 1)):
    an = np.linspace(0, 2 * np.pi, 40, endpoint=False); ring = []
    for k_ in (1.10, 1.28, 1.5):
        for t in an:
            px, py = ex + np.cos(t) * rx * k_, ey + np.sin(t) * ry * k_; i, j = int(py * 4), int(px * 4); zz = Z[i - 2:i + 3, j - 2:j + 3]; zz = zz[zz > -1e8]
            if len(zz) and np.median(zz) < .108 + .5 * 0 and py > ey - ry * 1.15: ring.append((px, py, np.median(zz)))
    ring = np.array(ring); ring = ring[np.abs(ring[:, 2] - np.median(ring[:, 2])) < .03]; I = RBFInterpolator(ring[:, :2], ring[:, 2], kernel='thin_plate_spline', smoothing=60.0); nu, nv = 18, 12; gx, gy = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(-1, 1, nv)); px, py = ex + gx * rx * 1.12, ey + gy * ry * 1.16; zz = I(np.stack([px.ravel(), py.ravel()], 1)).reshape(px.shape); bul = np.clip(1 - gx ** 2 - gy ** 2, 0, 1) * .0050 + .0032; zz = zz + bul; vv = np.stack([(px.ravel() - 458) / S, (1203 - py.ravel()) / S - .5, zz.ravel()], 1); idx = np.arange(nu * nv).reshape(nv, nu); f1 = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:]], -1).reshape(-1, 3); f2 = np.stack([idx[:-1, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 3); Vv.append(vv); Ff.append(np.concatenate([f1, f2]) + off); UV.append(np.stack([(px.ravel() - X0) / (X1 - X0), 1 - (py.ravel() - Y0) / (Y1 - Y0)], 1)); off += len(vv)
    # vẽ mí: nền da mờ mép, đường mi cong xuống và vài sợi mi
    e = Image.new('L', TX.size, 0); ed = ImageDraw.Draw(e); cx, cy = (ex - X0) * R, (ey - Y0) * R; ed.ellipse([cx - rx * R * 1.02, cy - ry * R * 1.02, cx + rx * R * 1.02, cy + ry * R * 1.02], fill=255); e = e.filter(ImageFilter.GaussianBlur(R * 1.6)); base = Image.new('RGBA', TX.size, sk + (255,)); base.putalpha(e); TX.alpha_composite(base); ln = Image.new('RGBA', TX.size, (0, 0, 0, 0)); ld_ = ImageDraw.Draw(ln)
    pts = [(ex + t * rx * .92, ey + 4.5 + 5.0 * (1 - t * t) + 1.2 * t * sg) for t in np.linspace(-1, 1, 60)]
    for (x0, y0), (x1, y1), t in zip(pts[:-1], pts[1:], np.linspace(-1, 1, 59)): wd = (1.1 + 1.5 * (1 - t * t) + .9 * max(0, t * sg)) * R; ld_.line([((x0 - X0) * R, (y0 - Y0) * R), ((x1 - X0) * R, (y1 - Y0) * R)], fill=(34, 34, 56, 255), width=int(wd))
    for t in (.62, .78, .92): xx, yy = ex + t * rx * .92 * sg, ey + 4.5 + 5.0 * (1 - t * t) + 1.2 * t; ld_.line([((xx - X0) * R, (yy - Y0) * R), ((xx + sg * 3.6 - X0) * R, (yy + 2.6 - Y0) * R)], fill=(34, 34, 56, 255), width=int(1.0 * R))
    ld_.arc([(ex - rx * .8 - X0) * R, (ey - ry * .72 - Y0) * R, (ex + rx * .8 - X0) * R, (ey + ry * .5 - Y0) * R], 200, 340, fill=(sk[0] - 46, sk[1] - 58, sk[2] - 48, 150), width=int(R * .8)); TX.alpha_composite(ln.filter(ImageFilter.GaussianBlur(R * .18)))
VV = np.concatenate(Vv); FF = np.concatenate(Ff); UU = np.concatenate(UV); vm = (VV + [0, .5, 0]) * 1.5; n = vnormals(vm, FF)
if n[:, 2].mean() < 0: FF = FF[:, ::-1]; n = -n
np.savez(os.path.join(ld, 'lids.npz'), v=vm.astype(np.float32), f=FF.astype(np.int32), uv=UU.astype(np.float32), n=n.astype(np.float32)); TX.resize((1024, int(1024 * TX.height / TX.width)), Image.LANCZOS).save(os.path.join(ld, 'lids.png')); print('mí mắt', len(VV), round(time.time() - t0), 's')
