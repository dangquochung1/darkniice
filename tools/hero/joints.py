"""Bộ xương của cô bé và cách chia trọng số dùng chung cho mọi lớp áo.

Mét, Y lên, nhìn về +Z, bên trái cô bé là +X. Tên và vị trí khớp thân, tay, chân giữ nguyên từ bản đầu vì src/hero/poses.js đo theo chúng.
"""
import numpy as np

from core import Skeleton, smoothstep, lerp

V = lambda *a: np.array(a, float)
J = dict(hips=V(0, .820, .045), spine=V(0, .925, .045), chest=V(0, 1.045, .043), neck=V(0, 1.205, .030), head=V(0, 1.262, .026), clav=V(.028, 1.172, .036),
         arm=V(.122, 1.146, .034), fore=V(.268, 1.046, .034), hand=V(.408, .962, .040), thigh=V(.070, .765, .040), shin=V(.078, .425, .046), foot=V(.078, .092, .030), toe=V(.090, .026, .125))
SIDES = (('L', 1), ('R', -1))
# bím tóc: mọc sau tai trái, vắt qua vai, rủ xuống trước ngực tới dưới obi
BRAID = np.array([(.106, 1.290, .030), (.116, 1.232, .064), (.114, 1.168, .108), (.108, 1.105, .150), (.106, 1.045, .182), (.102, .985, .200), (.093, .930, .210), (.076, .858, .218)])
# vạt áo và váy: 10 chuỗi quanh hông, mỗi chuỗi 3 đốt
NHEM, HEMY = 10, (.820, .580, .360, .150)
HEMR = ((.150, .112, .046), (.205, .180, .024), (.222, .195, .022), (.228, .198, .020))
# tay áo rộng: ba chuỗi treo dưới cánh tay (A sát cổ tay, B giữa, C gần nách), mỗi chuỗi 3 đốt
SLEEVE = {'A': [(.372, .965, .036), (.345, .870, .032), (.318, .775, .030), (.297, .690, .028)],
          'B': [(.288, 1.010, .036), (.268, .915, .032), (.247, .820, .030), (.230, .745, .028)],
          'C': [(.205, 1.052, .036), (.196, .970, .032), (.186, .890, .030), (.177, .830, .028)]}
# tóc: lọn mai A, lọn cạnh sau B, lọn gáy
LOCK = {'A': [(.092, 1.345, .070), (.098, 1.292, .076), (.092, 1.236, .078)], 'B': [(.108, 1.335, -.010), (.114, 1.285, -.012), (.106, 1.232, -.010)]}
NAPE = [(0, 1.335, -.088), (0, 1.282, -.094), (0, 1.232, -.084)]
EYE = V(.0482, 1.3400, .066)       # tâm xoay tròng mắt, nằm sau tròng 4 cm


def hem_ring(i, y):
    a = i / NHEM * 2 * np.pi
    k = np.array(HEMR)
    rx, rz, cz = (np.interp(y, HEMY[::-1], k[::-1, c]) for c in range(3))
    return V(np.sin(a) * rx, y, np.cos(a) * rz + cz)


def skeleton(hand=None):
    """hand(side) -> {tên xương ngón: vị trí}; bỏ trống thì không có ngón."""
    sk = Skeleton()
    add = sk.add
    add('hips', None, J['hips']); add('spine', 'hips', J['spine']); add('chest', 'spine', J['chest']); add('neck', 'chest', J['neck']); add('head', 'neck', J['head'])
    for s, k in SIDES:
        m = lambda p: np.asarray(p, float) * [k, 1, 1]
        add('eye' + s, 'head', m(EYE))
        add('clav' + s, 'chest', m(J['clav'])); add('arm' + s, 'clav' + s, m(J['arm'])); add('fore' + s, 'arm' + s, m(J['fore'])); add('hand' + s, 'fore' + s, m(J['hand']))
        for n, p in (hand(k) if hand else {}).items():
            add(n + s, 'hand' + s if n.endswith('1') else n[:-1] + '1' + s, p)
        add('thigh' + s, 'hips', m(J['thigh'])); add('shin' + s, 'thigh' + s, m(J['shin'])); add('foot' + s, 'shin' + s, m(J['foot'])); add('toe' + s, 'foot' + s, m(J['toe']))
        for c, pts in SLEEVE.items():
            for i, p in enumerate(pts[:-1]):
                add(f'sleeve{s}{c}_{i}', {'A': 'fore', 'B': 'fore', 'C': 'arm'}[c] + s if i == 0 else f'sleeve{s}{c}_{i - 1}', m(p))
        for c, pts in LOCK.items():
            for i, p in enumerate(pts[:-1]):
                add(f'lock{s}{c}_{i}', 'head' if i == 0 else f'lock{s}{c}_{i - 1}', m(p))
    for i, p in enumerate(NAPE[:-1]):
        add(f'lockN_{i}', 'head' if i == 0 else f'lockN_{i - 1}', p)
    for i in range(NHEM):
        for j in range(3):
            add(f'hem{chr(65 + i)}_{j}', 'hips' if j == 0 else f'hem{chr(65 + i)}_{j - 1}', hem_ring(i, HEMY[j]))
    for j in range(len(BRAID) - 1):
        add(f'braid_{j}', 'head' if j == 0 else f'braid_{j - 1}', BRAID[j])
    return sk


# ---------------------------------------------------------------- trọng số theo vị trí: lớp nào cũng dùng chung nên không xuyên nhau
def norm_w(W):
    s = np.maximum(sum(W.values()), 1e-9)
    return {k: v / s for k, v in W.items() if np.max(v) > 1e-5}


def body_w(P):
    """Thân áo và váy: cột sống theo độ cao, dưới hông thì chuyển dần sang 10 chuỗi vạt."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a1, a2, a3 = smoothstep(.850, .965, y), smoothstep(.975, 1.095, y), smoothstep(1.205, 1.250, y)
    hang = 1 - smoothstep(.765, .865, y)
    W = {'hips': (1 - a1) * (1 - hang), 'spine': a1 * (1 - a2) * (1 - hang), 'chest': a1 * a2 * (1 - a3), 'neck': a1 * a2 * a3}
    cz = np.interp(y, HEMY[::-1], np.array(HEMR)[::-1, 2])
    q = np.arctan2(x, z - cz) % (2 * np.pi) / (2 * np.pi) * NHEM
    i0 = np.floor(q).astype(int) % NHEM
    fr = smoothstep(0, 1, q - np.floor(q))
    s1, s2 = 1 - smoothstep(HEMY[1] - .05, HEMY[1] + .05, y), 1 - smoothstep(HEMY[2] - .05, HEMY[2] + .05, y)
    for i in range(NHEM):
        w = np.where(i0 == i, 1 - fr, 0) + np.where((i0 + 1) % NHEM == i, fr, 0)
        n = f'hem{chr(65 + i)}_'
        W[n + '0'], W[n + '1'], W[n + '2'] = hang * w * (1 - s1), hang * w * s1 * (1 - s2), hang * w * s1 * s2
    return norm_w(W)


def shoulder_w(P, amount=1.0):
    """Phần vai của áo khoác bám thêm xương đòn để nhún vai không rách áo."""
    W = body_w(P)
    x, y = P[:, 0], P[:, 1]
    k = smoothstep(.050, .125, np.abs(x)) * smoothstep(1.06, 1.15, y) * .62 * amount
    out = {b: w * (1 - k) for b, w in W.items()}
    for s, sg in SIDES:
        out['clav' + s] = k * (x * sg > 0)
    return norm_w(out)


def sleeve_w(u, drop, hang=1.0):
    """Tay áo trái. u: 0 ở vai, 1 ở cổ tay; drop: khoảng rủ xuống dưới trục tay (mét). Trả về trọng số xương bên trái."""
    u, drop = np.asarray(u, float), np.asarray(drop, float)
    el = .50
    cl, wf = 1 - smoothstep(-.02, .20, u), smoothstep(el - .14, el + .14, u)
    h = smoothstep(.035, .105, drop) * hang * smoothstep(.04, .16, u)
    W = {'clavL': (1 - h) * cl, 'armL': (1 - h) * (1 - cl) * (1 - wf), 'foreL': (1 - h) * (1 - cl) * wf}
    kA, kC = smoothstep(.60, .92, u), 1 - smoothstep(.18, .52, u)
    kB = np.clip(1 - kA - kC, 0, 1)
    d1, d2 = smoothstep(.095, .165, drop), smoothstep(.185, .255, drop)
    for c, k in (('A', kA), ('B', kB), ('C', kC)):
        W[f'sleeveL{c}_0'], W[f'sleeveL{c}_1'], W[f'sleeveL{c}_2'] = h * k * (1 - d1), h * k * d1 * (1 - d2), h * k * d1 * d2
    return norm_w(W)


def head_w(P, loose):
    """Tóc: phần rủ dưới tai đong đưa theo các chuỗi lock. loose 0..1 là độ tự do của từng đỉnh."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.degrees(np.arctan2(x, z - .010))
    f = np.clip(loose, 0, 1) * (1 - smoothstep(1.262, 1.345, y))
    d = 1 - smoothstep(1.240, 1.300, y)
    W = {'head': 1 - f}
    for n, c in (('lockLA', 50), ('lockLB', 105), ('lockN', 180), ('lockRB', -105), ('lockRA', -50)):
        q = np.abs((a - c + 180) % 360 - 180)
        w = np.clip(1 - q / 62, 0, 1) ** 1.5
        W[n + '_0'], W[n + '_1'] = f * w * (1 - d), f * w * d
    s = np.maximum(sum(v for k, v in W.items() if k != 'head'), 1e-9)
    for k in W:
        if k != 'head':
            W[k] = W[k] / s * f
    return norm_w(W)


def braid_w(t):
    """Bím: t là tham số 0..số đốt."""
    n = len(BRAID) - 1
    t = np.clip(np.asarray(t, float), 0, n - 1e-3)
    W = {}
    for i in range(n):
        w = np.clip(1 - np.abs(t - i - .5), 0, 1)
        w = np.where((t < .5) & (i == 0), 1, w)
        W[f'braid_{i}'] = np.where((t > n - .5) & (i == n - 1), 1, w)
    return norm_w(W)


def mirror_w(W):
    """Đổi trái sang phải theo quy ước tên xương của game."""
    out = {}
    for k, v in W.items():
        if k.startswith(('lock', 'sleeve')):
            i = 4 if k.startswith('lock') else 6
            n = k[:i] + {'L': 'R', 'R': 'L'}.get(k[i], k[i]) + k[i + 1:]
        elif k.startswith('hem'):
            n = 'hem' + chr(65 + (NHEM - (ord(k[3]) - 65)) % NHEM) + k[4:]
        elif k[-1] in 'LR' and not k.startswith('braid'):
            n = k[:-1] + ('R' if k[-1] == 'L' else 'L')
        else:
            n = k
        out[n] = v
    return out
