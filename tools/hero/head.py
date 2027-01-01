"""Đầu của cô bé: lấy lưới mặt có sẵn biểu cảm từ AvatarSample_A (VRoid Project, cho phép sửa và phân phối lại),
kéo về tỉ lệ trẻ con đo trên tranh (mặt rộng, cằm ngắn, hai mắt cách xa) rồi gắn vào bộ xương của game.
"""
import numpy as np

import joints as R
from core import GLB, Mesh, lerp, merge, norm, outward, sheet, smoothstep

KEEP = {'Fcl_EYE_Close': 'eyeClose', 'Fcl_EYE_Joy': 'eyeSmile', 'Fcl_EYE_Surprised': 'eyeWide', 'Fcl_BRW_Sorrow': 'browSad', 'Fcl_BRW_Angry': 'browAngry', 'Fcl_MTH_Down': 'mouthDown', 'Fcl_MTH_Surprised': 'mouthO', 'Fcl_MTH_Fun': 'mouthFun'}
O_HEAD = np.array([0, 1.3517, -.0051])         # khớp đầu của mẫu gốc
S = np.array([1.135, 1.0, .955])
EYE0 = np.array([.0395, 1.4068])               # tâm mắt trên mẫu gốc
EYE = np.array([.0488, 1.3400])                # tâm mắt trên tranh


def _fit(P, kind=''):
    """Mẫu gốc -> cô bé. Trả về vị trí mới và hệ số phóng tại chỗ (dùng cho biểu cảm)."""
    sg = np.sign(P[:, 0])
    x, y, z = np.abs(P[:, 0]) * S[0], P[:, 1] - EYE0[1] + EYE[1], R.J['head'][2] - .001 + (P[:, 2] - O_HEAD[2]) * S[2]
    y = np.where(y > 1.40, 1.40 + (y - 1.40) * .985, y)
    y = y - .0045 * smoothstep(1.312, 1.290, y)                                          # miệng, cằm thấp xuống một chút
    x = x + .0040 * np.exp(-((y - 1.292) / .022) ** 2) * smoothstep(.030, .070, x)        # má bầu
    # đẩy mắt ra ngoài, kéo cao theo mắt trong tranh
    ex = EYE0[0] * S[0]
    d = np.hypot((x - ex) / .036, (y - EYE[1]) / .031)
    w = np.exp(-.55 * d ** 4) * (z > .045)
    x = x + w * (EYE[0] - ex)
    ky = 1 + .17 * w
    y = EYE[1] + (y - EYE[1]) * ky
    kx = np.ones(len(x))
    if kind in ('iris', 'shine'):
        kx, ky = np.full(len(x), .86), np.full(len(x), 1.10)
        x = EYE[0] - .0006 + (x - (.0387 * S[0] + EYE[0] - ex)) * .86
        y = EYE[1] - .0002 + (y - EYE[1]) / (1 + .17 * w) * 1.10
    if kind == 'brow':
        y = y + .0095
    # miệng nhỏ lại như trong tranh
    mw = .34 * np.exp(-((y - 1.2835) / .0135) ** 4) * smoothstep(.046, .024, x) * (z > .07)
    x, kx = x * (1 - mw), kx * (1 - mw)
    return np.stack([sg * x, y, z], 1), S * np.stack([kx, ky, np.ones(len(x))], 1)


def load(path):
    """Trả về {tên phần: Mesh} trong toạ độ cô bé, mọi phần gắn cứng vào xương đầu (tròng mắt gắn xương mắt)."""
    g = GLB(path)
    flip = np.array([-1.0, 1.0, -1.0])
    parts = {}
    for me in g.j['meshes'][:2]:
        names = me['primitives'][0].get('extras', {}).get('targetNames') or me.get('extras', {}).get('targetNames') or []
        for pi, p in enumerate(me['primitives']):
            mat = g.j['materials'][p['material']]['name'].replace('F00_000_00_', '')
            key = f"{me['name'].split('.')[0]}{pi}"
            if key not in ('Face0', 'Face1', 'Face2', 'Face4', 'Face5', 'Face6', 'Face7', 'Face8', 'Body3'):
                continue
            at = p['attributes']
            P, N = g.acc(at['POSITION']).astype(float) * flip, g.acc(at['NORMAL']).astype(float) * flip
            nm = {'Face0': 'mouth', 'Face1': 'white', 'Face2': 'line', 'Face4': 'brow', 'Face5': 'iris', 'Face6': 'shine', 'Face7': 'face', 'Face8': 'ears', 'Body3': 'skull'}[key]
            q, sc = _fit(P, nm)
            mo = {}
            for tn, t in zip(names, p.get('targets', [])):
                k = 'Fcl_' + tn.split('Fcl_')[-1]
                if k in KEEP and 'Face' in me['name']:
                    mo[KEEP[k]] = g.acc(t['POSITION']).astype(float) * flip * sc
            m = Mesh(mat, q, g.acc(p['indices']).reshape(-1, 3).astype(int), g.acc(at['TEXCOORD_0']).astype(float), norm(N / S), None, {'head': np.ones(len(q))}, mo).compact()
            parts[nm] = m
    for n in ('iris', 'shine'):
        m = parts[n]
        L = (m.P[:, 0] > 0).astype(float)
        m.W = {'eyeL': L, 'eyeR': 1 - L}
    return parts, g


def soften(face, skull):
    """Pháp tuyến mặt pha với hình cầu: mảng sáng tối trên mặt chuyển mềm và gọn như tranh vẽ."""
    c = np.array([0, 1.345, .010])
    for m, k in ((face, .62), (skull, .5)):
        ball = norm((m.P - c) * [1, .62, 1.05])
        chin = smoothstep(1.262, 1.250, m.P[:, 1]) * (m.N[:, 1] < -.2)
        kk = (k * (1 - .7 * chin))[:, None]
        m.N = norm(lerp(m.N, ball, kk))
    # bỏ viền quanh khe miệng, để môi chỉ là nét vẽ
    q = (np.abs(face.P[:, 0]) < .034) & (np.abs(face.P[:, 1] - 1.284) < .020) & (face.P[:, 2] > .085)
    face.D[q, 1] = 0


def neck():
    n, rows = 18, []
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    for y, rx, rz, z in ((1.285, .0330, .0340, .016), (1.262, .0320, .0330, .018), (1.238, .0320, .0325, .021), (1.215, .0350, .0360, .024), (1.190, .0470, .0470, .028), (1.165, .0660, .0610, .034), (1.140, .0760, .0700, .038)):
        rows.append(np.stack([rx * np.sin(a), np.full(n, y), z + rz * np.cos(a)], 1))
    m = outward(sheet('skin', np.array(rows), closed=True), lambda P: np.stack([0 * P[:, 0], P[:, 1], 0 * P[:, 2] + .022], 1))
    y = m.P[:, 1]
    k = smoothstep(1.205, 1.262, y)
    m.W = {'neck': 1 - k, 'head': k * .75, 'chest': 0 * k}
    m.W['neck'] = 1 - m.W['head']
    c = smoothstep(1.215, 1.170, y) * .8
    m.W = {'neck': m.W['neck'] * (1 - c), 'head': m.W['head'] * (1 - c), 'chest': c}
    m.calc_normals()
    m.data(ao=np.interp(y, [1.19, 1.235, 1.262], [1, .62, .40]))
    return m
