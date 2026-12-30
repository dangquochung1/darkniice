"""Ghép mesh cô bé: bỏ tay thừa ngón, gắn tay tự tạc, tách bím tóc, gán nhãn vùng, tính trọng số xương.
python assemble_hero.py hero_lo.npz hero_voxcol.npz out.npz
"""
import sys, numpy as np, time
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import dijkstra, connected_components
from scipy.spatial import cKDTree
sys.path.insert(0, __file__.rsplit('/', 1)[0]); import girl_hand
from hero_joints import *
from bake_hero import sample, vnormals
t0 = time.time(); d = np.load(sys.argv[1]); vc = np.load(sys.argv[2]); p0, f = d['v'].astype(np.float64), d['f'].astype(np.int64); M = lambda p: (p + [0, .5, 0]) * 1.5
R = int(vc['res']); c = vc['coords'].astype(np.int64); k = (c[:, 0] * R + c[:, 1]) * R + c[:, 2]; o = np.argsort(k); K, COL = k[o], vc['color'][o].astype(np.float32)
def voxcol(p): out = np.zeros((len(p), 3), np.float32); ok = np.zeros(len(p), np.bool_); sample(p + .5, K, COL, R, out, ok); return out, ok
v = M(p0); col, _ = voxcol(p0); ax = np.abs(v[:, 0]); S = np.sign(v[:, 0])
# ---- 1. bỏ bàn tay AI (thừa ngón) và cẳng tay trong tay áo: nhận bằng màu da
skin = (col[:, 0] - col[:, 2] > .045) & (col[:, 0] > .52) & (ax > .30) & (v[:, 1] > .80); edge = .418 - (1.0 - v[:, 1]) * .27; beyond = (ax > edge + .006) & (ax > .39) & (v[:, 1] < .985) & (v[:, 1] > .85) & (v[:, 2] > -.035)
bad = skin | beyond; e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); keep = ~bad[f].any(1); f = f[keep]; print('bỏ', bad.sum(), 'đỉnh tay AI')
# ---- 2. bím tóc: ống quanh đường gãy khúc BRAID
def seg_d(p, a, b): ab = b - a; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(p - a - t[:, None] * ab, axis=1), t
bd = np.full(len(v), 9.); bu = np.zeros(len(v)); 
for i in range(len(BRAID) - 1):
    q, t = seg_d(v, BRAID[i], BRAID[i + 1]); m = q < bd; bd[m] = q[m]; bu[m] = i + t[m]
white = (col.min(1) > .46) & (col.max(1) - col.min(1) < .16); rad = np.interp(bu, [0, 1, 3, 5, 6, 7], [.040, .040, .036, .036, .048, .060]); front = v[:, 2] > np.interp(v[:, 1], [.84, .95, 1.03, 1.10], [.186, .186, .176, .150]); isb = (bd < rad) & (white | (bd < rad * .62) | ((bu > 4.2) & front)) & (v[:, 1] < 1.272) & (v[:, 0] > .02)
# tách bím: bỏ các mặt nối bím với áo
isb |= (bd < .046) & white & (v[:, 1] < 1.268) & (v[:, 2] > np.interp(v[:, 1], [.84, .95, 1.03, 1.10, 1.2, 1.27], [.182, .182, .172, .146, .085, .045])) & (v[:, 0] > .03); f = f[~isb[f].any(1)]; print('bỏ bím cũ', isb.sum()); import braid
# ---- 3. dọn mảnh vụn
def compact(f, *arr): u, inv = np.unique(f, return_inverse=True); return (inv.reshape(-1, 3),) + tuple(a[u] for a in arr)
f, p0, v, col, isb, bu = compact(f, p0, v, col, isb, bu); n = len(v); g = coo_matrix((np.ones(len(f) * 3), (f.ravel(), f[:, [1, 2, 0]].ravel())), (n, n)); _, l = connected_components(g, directed=False); cnt = np.bincount(l); bd = np.min([seg_d(v, BRAID[i], BRAID[i + 1])[0] for i in range(len(BRAID) - 1)], 0); far = np.zeros(len(cnt)); np.maximum.at(far, l, bd); okc = (cnt[l] >= 14) & ~((cnt[l] < 120) & (far[l] < .052));      # mảnh rời sát bím là vụn của bím cũ
f = f[okc[f].all(1)]; f, p0, v, col, isb, bu = compact(f, p0, v, col, isb, bu); n = len(v)
# ---- 4. nhãn tay áo / thân bằng khoảng cách trắc địa trên lưới
E = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); w = np.linalg.norm(v[E[:, 0]] - v[E[:, 1]], axis=1); kd = cKDTree(v); pr = kd.query_pairs(.0026, output_type='ndarray'); same = isb[pr[:, 0]] == isb[pr[:, 1]]; pr = pr[same]; G = coo_matrix((np.concatenate([w, np.full(len(pr), .004)]), (np.concatenate([E[:, 0], pr[:, 0]]), np.concatenate([E[:, 1], pr[:, 1]]))), (n, n)).tocsr(); G = G.maximum(G.T)
ax = np.abs(v[:, 0]); seedT = np.nonzero((ax < .10) & (v[:, 1] > .80) & (v[:, 1] < 1.16) & ~isb)[0]; seedS = np.nonzero((ax > .255) & (v[:, 1] < 1.10) & (v[:, 1] > .62))[0]
dT = dijkstra(G, False, seedT, min_only=True); dS = dijkstra(G, False, seedS, min_only=True); sleeve = (dS * 1.35 < dT) & (ax > .135) & (v[:, 1] > .60) & (v[:, 1] < 1.2) & ~isb; un = ~np.isfinite(dT) & ~np.isfinite(dS) & ~isb; 
if un.any(): kk = cKDTree(v[~un]); sleeve[un] = sleeve[~un][kk.query(v[un])[1]]
head = (v[:, 1] > 1.258) & ~isb; r = np.hypot(v[:, 0], v[:, 2] - J['head'][2]); hair = (~isb) & (v[:, 1] > 1.20) & (r > .062) & (col.min(1) > .5) & (ax < .16); head |= hair; feet = (v[:, 1] < .148) | ((v[:, 1] < .46) & (np.hypot(ax - J['shin'][0], v[:, 2] - .040) < .056) & ~sleeve); print('tay áo', sleeve.sum(), 'đầu', head.sum(), 'chân', feet.sum(), round(time.time() - t0), 's')
# ---- 4b. mặt trước mới trơn tru, ngôi tóc chữ V hở trán như tranh
import hair, face; f, fcv, fcf = face.rebuild(v, f, head, col, hair.opening()); p0 = v / 1.5 - [0, .5, 0]
# ---- 5. trọng số thô theo vùng
isb[:] = False; names = [b[0] for b in skeleton()]; ID = {b: i for i, b in enumerate(names)}; W = np.zeros((n, len(names)), np.float32); sm = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1)); ramp = lambda x, a, b: sm((x - a) / (b - a))
def put(m, b, x): W[np.nonzero(m)[0], ID[b]] += np.broadcast_to(x, m.shape)[m] if np.ndim(x) else x
y = v[:, 1]; body = ~(sleeve | head | feet | isb)
# thân trên
yh, ys, yc, yn = J['hips'][1], J['spine'][1], J['chest'][1], J['neck'][1]; a1 = ramp(y, yh + .03, ys + .04); a2 = ramp(y, ys + .05, yc + .05); a3 = ramp(y, yn + .000, yn + .040); up = body & (y > .80); hang = 1 - ramp(y, .775, .865)
put(body, 'hips', (1 - a1) * (1 - hang)); put(body, 'spine', a1 * (1 - a2)); put(body, 'chest', a2 * (1 - a3)); put(body, 'neck', a3)
# vạt áo và váy: 10 chuỗi quanh người
cz = np.interp(y, [.15, .36, .58, .82], [.022, .025, .030, .058]); ang = np.arctan2(v[:, 0], v[:, 2] - cz) % (2 * np.pi) / (2 * np.pi) * NHEM; i0 = np.floor(ang).astype(int) % NHEM; fr = ang - np.floor(ang); fr = sm(fr); s1 = ramp(y, HEMY[1] + .05, HEMY[1] - .05); s2 = ramp(y, HEMY[2] + .05, HEMY[2] - .05)
for i in range(NHEM):
    wa = np.where(i0 == i, 1 - fr, 0) + np.where((i0 + 1) % NHEM == i, fr, 0); L = chr(65 + i)
    put(body, f'hem{L}_0', hang * wa * (1 - s1)); put(body, f'hem{L}_1', hang * wa * s1 * (1 - s2)); put(body, f'hem{L}_2', hang * wa * s1 * s2)
# đầu, tóc mai
ht = head; ly = ramp(y, 1.335, 1.262); out = ramp(r, .060, .092); hz = v[:, 2] - J['head'][2]
for s, sg in (('L', 1), ('R', -1)): m = ht & (v[:, 0] * sg > 0); side = np.exp(-((hz - .035) / .055) ** 2) * out * ramp(v[:, 0] * sg, .035, .085); put(m, f'lock{s}A_0', ly * side * .85 * (1 - ramp(y, 1.30, 1.245))); put(m, f'lock{s}A_1', ly * side * .85 * ramp(y, 1.30, 1.245))
bk = ht * np.exp(-((hz + .10) / .05) ** 2) * out; put(ht, 'lockB_0', ly * bk * .8 * (1 - ramp(y, 1.29, 1.24))); put(ht, 'lockB_1', ly * bk * .8 * ramp(y, 1.29, 1.24)); put(ht, 'head', np.clip(1 - W[:, [ID[b] for b in names if b.startswith('lock')]].sum(1), 0, 1))
# bàn chân
for s, sg in (('L', 1), ('R', -1)): m = feet & (v[:, 0] * sg > 0); q = ramp(y, .078, .118); kn = ramp(y, .36, .46); put(m, 'thigh' + s, q * kn); q = q * (1 - kn); tz = ramp(v[:, 2], J['toe'][2] - .018, J['toe'][2] + .022); q0 = ramp(y, .078, .118); put(m, 'shin' + s, q); put(m, 'foot' + s, (1 - q0) * (1 - tz)); put(m, 'toe' + s, (1 - q0) * tz)
# tay áo
for s, sg in (('L', 1), ('R', -1)):
    m = sleeve & (v[:, 0] * sg > 0); A, Eb, H = [J[k] * [sg, 1, 1] for k in ('arm', 'fore', 'hand')]; q = v - A; du = Eb - A; l1 = np.linalg.norm(du); du /= l1; dv = H - Eb; l2 = np.linalg.norm(dv); dv /= l2; u = np.where((v - Eb) @ dv > 0, l1 + (v - Eb) @ dv, np.minimum(q @ du, l1)) / (l1 + l2); axis = np.where((u * (l1 + l2) < l1)[:, None], A + du * (u * (l1 + l2))[:, None], Eb + dv * (u * (l1 + l2) - l1)[:, None]); drop = np.maximum(0, axis[:, 1] - y) + np.maximum(0, axis[:, 2] - v[:, 2]) * .45
    hg = ramp(drop, .050, .120); eb = l1 / (l1 + l2); wf = ramp(u, eb - .11, eb + .11); cl = 1 - ramp(u, -.12, .10); put(m, 'clav' + s, (1 - hg) * cl); put(m, 'arm' + s, (1 - hg) * (1 - cl) * (1 - wf)); put(m, 'fore' + s, (1 - hg) * (1 - cl) * wf)
    wo = ramp(u, .52, .92); d2 = ramp(drop, .16, .26); put(m, f'sleeve{s}A_0', hg * wo * (1 - d2)); put(m, f'sleeve{s}A_1', hg * wo * d2); put(m, f'sleeve{s}B_0', hg * (1 - wo) * (1 - d2)); put(m, f'sleeve{s}B_1', hg * (1 - wo) * d2)
# bím tóc
nb = len(BRAID) - 1; b = np.clip(bu - .0, 0, nb - .001)
for i in range(nb): x = np.clip(1 - np.abs(b - i - .5) + 0, 0, 1); x = np.where((b < .5) & (i == 0), 1, x); x = np.where((b > nb - .5) & (i == nb - 1), 1, x); put(isb, f'braid_{i}', x)
W /= W.sum(1, keepdims=True) + 1e-9
# ---- 6. làm mượt trọng số trên lưới (không trộn bím tóc, đầu, chân với vùng khác)
grp = np.where(isb, 1, np.where(feet, 2, 0)); ok = grp[E[:, 0]] == grp[E[:, 1]]; okp = grp[pr[:, 0]] == grp[pr[:, 1]]; A = coo_matrix((np.ones(ok.sum() + okp.sum()), (np.concatenate([E[ok, 0], pr[okp, 0]]), np.concatenate([E[ok, 1], pr[okp, 1]]))), (n, n)).tocsr(); A = A + A.T; A.data[:] = 1; D = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)); A = D @ A; stiff = np.maximum(head & (y > 1.30), (body & (y < .80)) * np.clip((.82 - y) / .04, 0, 1)).astype(np.float32)[:, None]      # váy nhiều lớp: giữ trọng số giải tích để các lớp đi cùng nhau
for it in range(26): W2 = A @ W; W2 = np.where(np.asarray(A.sum(1)) > 0, W2, W); lam = .55 * (1 - stiff); W = W * (1 - lam) + W2 * lam
W /= W.sum(1, keepdims=True) + 1e-9
# viền hàm cũ sát mặt mới phải cứng theo đầu, nếu không sẽ hở khi xoay đầu
kn = 1 - ramp(cKDTree(fcv).query(v)[0], .0095, .0150); kn[(y < 1.215) | (v[:, 2] < .0)] = 0; W *= (1 - kn)[:, None]; W[:, ID['head']] += kn; W /= W.sum(1, keepdims=True) + 1e-9
# ---- 7. gắn bàn tay
hv, hf, hw, hc, _ = girl_hand.build(); P0, V_, F_, W_, C_, H_ = [p0], [v], [f], [W], [np.zeros((n, 3))], [np.zeros(n, bool)]; off = n
for s, sg in (('L', 1), ('R', -1)):
    T = hand_frame(sg); q = (hv * [1, 1, 1]) * girl_hand.SCALE; q = q @ T.T + J['hand'] * [sg, 1, 1]; ww = np.zeros((len(hv), len(names)), np.float32)
    for b, x in hw.items(): ww[:, ID[b + s]] += x
    P0.append(q / 1.5 - [0, .5, 0]); V_.append(q); F_.append((hf if sg > 0 else hf[:, ::-1]) + off); W_.append(ww); C_.append(hc); H_.append(np.ones(len(hv), bool)); off += len(hv)
bv, bfa, bc, bu_ = braid.build(); ww = np.zeros((len(bv), len(names)), np.float32); nb = len(BRAID) - 1; q = np.clip(bu_, 0, nb - .001)
for i in range(nb): x_ = np.clip(1 - np.abs(q - i - .5), 0, 1); x_ = np.where((q < .5) & (i == 0), 1, x_); x_ = np.where((q > nb - .5) & (i == nb - 1), 1, x_); ww[:, ID[f'braid_{i}']] += x_
hd = np.clip((bv[:, 1] - 1.268) / .020, 0, 1)[:, None]; ww = ww * (1 - hd); ww[:, ID['head']] += hd[:, 0]; vol = np.einsum('ij,ij->i', bv[bfa[:, 0]], np.cross(bv[bfa[:, 1]], bv[bfa[:, 2]])).sum(); bfa = bfa if vol > 0 else bfa[:, ::-1]; nbv = len(bv)
P0.append(bv / 1.5 - [0, .5, 0]); V_.append(bv); F_.append(bfa + off); W_.append(ww); C_.append(bc); H_.append(np.ones(nbv, bool)); off += nbv; print('bím mới', nbv, len(bfa))
ww = np.zeros((len(fcv), len(names)), np.float32); ww[:, ID['head']] = 1; nfc = len(fcv); P0.append(fcv / 1.5 - [0, .5, 0]); V_.append(fcv); F_.append(fcf + off); W_.append(ww); C_.append(np.tile([.84, .67, .65], (nfc, 1))); H_.append(np.zeros(nfc, bool)); off += nfc      # mặt trước
R_ = hair.surface(v, f[(head[f]).all(1)]); hd_ = f[(head[f]).all(1)]; vv_ = np.concatenate([v, fcv]); lv, lf, lc, lw = hair.build(R_, hair.front_depth(vv_, np.concatenate([hd_, fcf + len(v)]))); ww = np.zeros((len(lv), len(names)), np.float32); nhv = len(lv)      # lọn tóc rời
for b, x in lw.items(): ww[:, ID[b]] += x
P0.append(lv / 1.5 - [0, .5, 0]); V_.append(lv); F_.append(lf + off); W_.append(ww); C_.append(lc); H_.append(np.ones(nhv, bool)); off += nhv; print('lọn tóc rời', nhv, len(lf))
from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh; from scipy.ndimage import median_filter, gaussian_filter
bf = f[(body[f]).all(1)]; Sc = rs.EmbreeScene(); TriangleMesh(Sc, v[bf].astype(np.float32)); NA, NY = 64, 44; AA = np.radians(np.linspace(62, 298, NA)); YY = np.linspace(.440, 1.13, NY); cy = np.interp(YY, [.15, .36, .58, .82, 1.2], [.022, .025, .030, .058, .045]); dr = np.stack([np.sin(AA), np.zeros(NA), np.cos(AA)], 1); O = np.stack([np.stack([dr[:, 0] * .7, np.full(NA, yy), dr[:, 2] * .7 + c0], 1) for yy, c0 in zip(YY, cy)]).reshape(-1, 3); Dr = np.tile(-dr, (NY, 1)); hit = Sc.run(O.astype(np.float32), Dr.astype(np.float32), query='DISTANCE').reshape(NY, NA); Rm = np.where(hit < .69, .7 - hit, np.nan); med = np.nanmedian(Rm, 1, keepdims=True); Rm = np.where(np.isnan(Rm), med, Rm); Rm = gaussian_filter(median_filter(Rm, (9, 9), mode='nearest'), 1.2, mode='nearest'); rr = Rm - .0050; gv = np.stack([np.stack([dr[:, 0] * rr[i], np.full(NA, YY[i]), dr[:, 2] * rr[i] + cy[i]], 1) for i in range(NY)]).reshape(-1, 3); q = np.arange(NY * NA).reshape(NY, NA); a_, b_, c_, d_ = q[:-1, :-1].ravel(), q[:-1, 1:].ravel(), q[1:, 1:].ravel(), q[1:, :-1].ravel(); gf = np.concatenate([np.stack([a_, b_, c_], 1), np.stack([a_, c_, d_], 1)]); nn = cKDTree(v[body]).query(gv, k=6)[1]; ww = W[np.nonzero(body)[0][nn]].mean(1)
P0.append(gv / 1.5 - [0, .5, 0]); V_.append(gv); F_.append(gf + off); W_.append(ww.astype(np.float32)); C_.append(np.tile([.165, .200, .312], (len(gv), 1))); H_.append(np.ones(len(gv), bool)); off += len(gv); print('lớp lót', len(gv))
p0, v, f, W, hcol, ish = map(np.concatenate, (P0, V_, F_, W_, C_, H_)); isb = np.concatenate([isb, np.zeros(off - n, bool)]); top = np.argsort(-W, 1)[:, :4]; wt = np.take_along_axis(W, top, 1); wt /= wt.sum(1, keepdims=True); lab = np.concatenate([np.select([isb[:n], head, feet, sleeve], [1, 2, 3, 4], 0), np.full(off - n - NA * NY - nbv - nhv - nfc, 5), np.full(nbv, 7), np.full(nfc, 2), np.full(nhv, 8), np.full(NA * NY, 6)])
nrm = vnormals(v, f); E2 = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); A2 = coo_matrix((np.ones(len(E2)), (E2[:, 0], E2[:, 1])), (len(v), len(v))).tocsr(); A2 = A2 + A2.T; A2.data[:] = 1; A2 = diags(1 / np.maximum(np.asarray(A2.sum(1)).ravel(), 1)) @ A2; cc = np.zeros((len(v), 3)); cc[:n] = col; fs_ = (lab == 2) & (cc[:, 0] - cc[:, 2] > .05) & (cc[:, 0] > .45) & (v[:, 2] > .05); q2 = nrm.copy()
for it in range(22): q2 = q2 * .4 + (A2 @ q2) * .6; q2 /= np.linalg.norm(q2, axis=1, keepdims=True) + 1e-9; nrm = np.where(fs_[:, None], q2, q2 if it == 1 else nrm)
patch = np.zeros(len(v), bool); patch[off - NA * NY - nhv - nfc:off - NA * NY - nhv] = True
# mặt và viền hàm dùng chung pháp tuyến cầu: ánh sáng chuyển mượt kiểu anime, không gãy ở chỗ nối hai lưới
fc_ = patch | ((lab == 2) & (v[:, 1] < 1.312) & (v[:, 1] > 1.226) & (v[:, 2] > .026) & (np.abs(v[:, 0]) < .088) & (cc[:, 0] - cc[:, 2] > .028)) | (np.isin(lab, (0, 2)) & (cKDTree(v[patch]).query(v)[0] < .0095) & (v[:, 1] > 1.225) & (v[:, 1] < 1.320) & (v[:, 2] > .030)); sp_ = (v - [0, 1.350, -.030]) * [1, .42, 1]; sp_ /= np.linalg.norm(sp_, axis=1, keepdims=True); gw = np.where(patch, .30 * ramp(v[:, 1], 1.272, 1.300), .95 * ramp(-nrm[:, 1], .66, .92) * ramp(cKDTree(v[patch]).query(v)[0], .007, .015))[:, None]; q2 = nrm * gw + sp_ * (1 - gw); q2 /= np.linalg.norm(q2, axis=1, keepdims=True) + 1e-9; nrm = np.where(fc_[:, None], q2, nrm)
np.savez(sys.argv[3], patch=patch, nrm=nrm.astype(np.float32), p0=p0.astype(np.float32), v=v.astype(np.float32), f=f.astype(np.int32), joints=top.astype(np.int16), weights=wt.astype(np.float32), hcol=hcol.astype(np.float32), ish=ish, lab=lab.astype(np.int8), names=np.array(names)); print('xong', len(v), len(f), round(time.time() - t0), 's')
