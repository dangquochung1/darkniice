"""Texture của cô bé, vẽ hoàn toàn bằng nét vector. Vị trí hoa văn lấy theo tranh thiết kế dáng chữ A:
toạ độ mét nhìn thẳng (x sang trái cô bé, y từ mặt đất), rồi trải lên đúng chỗ trên mặt áo nên không méo.
"""
import json
import os

import numpy as np
from scipy.interpolate import LinearNDInterpolator

import outfit as O
from canvas import Canvas
from core import lerp, norm, smoothstep

HERE = os.path.dirname(os.path.abspath(__file__))
MOTIF = json.load(open(os.path.join(HERE, 'motifs.json')))
TAU = 2 * np.pi
NAVY, NAVY_D, NAVY_L, INK = '#283566', '#171f45', '#3a4a86', '#0a0f28'
TEAL, TEAL_D, TEAL_L = '#2f6f78', '#1d4d5a', '#58a3a8'
GOLD, GOLD_L, GOLD_D = '#dcb768', '#f6e0a4', '#9a7434'
PETAL, PETAL_D = '#fbfaff', '#c6cbe8'


def F(px, py):
    """Điểm trên tranh mặt trước (896x1216) -> mét."""
    return np.stack([(np.asarray(px, float) - 455) / 784, (1203 - np.asarray(py, float)) / 784], -1)


def B(px, py):
    """Điểm trên tranh mặt lưng -> mét, cùng chiều x với mặt trước."""
    return np.stack([(452 - np.asarray(px, float)) / 784, (1203 - np.asarray(py, float)) / 784], -1)


# ---------------------------------------------------------------- trải toạ độ mét lên ô texture
def cell_px(c, s=2048):
    return c[0][0] * s, c[0][1] * s, (c[1][0] - c[0][0]) * s, (c[1][1] - c[0][1]) * s


def on_skirt(back=False):
    x0, y0, w, h = cell_px(O.SILK['skirt'])

    def f(p):
        p = np.asarray(p, float)
        y = np.clip(p[..., 1], O.HEM_Y - .02, .93)
        th = O.theta_at(O.SKIRT, p[..., 0], np.clip(y, O.HEM_Y, .92))
        th = np.where(back, np.where(th >= 0, np.pi - th, -np.pi - th), th)
        return np.stack([x0 + (th / TAU + .5) * w, y0 + (.918 - y) / (.918 - O.HEM_Y) * h], -1)
    f.sx = lambda p: _arc(O.SKIRT, p, back) * w / TAU * (-1 if back else 1)
    return f


def _arc(tab, p, back):
    """d(góc)/d(mét) dọc theo cung vải tại điểm p."""
    y = float(np.clip(p[1], .27, 1.22))
    th = float(O.theta_at(tab, p[0], y))
    th = np.pi - th if back else th
    a, b = O.on(tab, th - .01, y), O.on(tab, th + .01, y)
    return .02 / max(np.linalg.norm(b - a), 1e-6)


def on_ring(c, tab, y_mid, y1, y0_):
    """Đai quanh người: x là chiều dài cung tính từ giữa mặt trước."""
    x0, y0, w, h = cell_px(c)
    th = np.linspace(-np.pi, np.pi, 1441)
    P = O.on(tab, th, np.full(len(th), y_mid))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    s -= np.interp(0, th, s)
    L = s[-1] - s[0]

    def f(p):
        p = np.asarray(p, float)
        k = np.floor((p[..., 0] - s[0]) / L)
        q = p[..., 0] - k * L
        return np.stack([x0 + (np.interp(q, s, th) / TAU + .5 + k) * w, y0 + (y1 - p[..., 1]) / (y1 - y0_) * h], -1)
    f.length = L
    return f


def on_robe(back=False):
    x0, y0, w, h = cell_px(O.HAORI['body'])

    def f(p):
        p = np.asarray(p, float)
        y = np.clip(p[..., 1], O.ROBE_Y, 1.2255)
        th = O.theta_at(O.ROBE, p[..., 0], y)
        th = np.where(back, np.pi - th, th) % TAU
        u, _ = O.robe_uv(th, y)
        return np.stack([x0 + u * w, y0 + (1.226 - p[..., 1]) / (1.226 - O.ROBE_Y) * h], -1)

    def sx(p):
        y = float(np.clip(p[1], O.ROBE_Y, 1.22))
        a, b = float(O.theta_at(O.ROBE, O.EDGE[1](y), y)), TAU - float(O.theta_at(O.ROBE, O.EDGE[-1](y), y))
        return _arc(O.ROBE, p, back) * w / (b - a) * (-1 if back else 1)
    f.sx = sx
    return f


def on_sleeve(back=False):
    x0, y0, w, h = cell_px(O.HAORI['sleeve'])
    S, H = np.meshgrid(np.linspace(0, 1, 60), np.linspace(0, 1, 60))
    P = lerp(O._at(O.S_TOP, S.ravel()), O._at(O.S_BOT, S.ravel()), H.ravel()[:, None])
    inv = LinearNDInterpolator(P[:, :2], np.stack([S.ravel(), H.ravel()], 1), rescale=True)
    c = P[:, :2].mean(0)

    def f(p):
        p = np.asarray(p, float) * [1, 1]
        shp = p.shape
        q = inv(p.reshape(-1, 2))
        bad = np.isnan(q[:, 0])
        k = 0
        pp = p.reshape(-1, 2).copy()
        while bad.any() and k < 24:                      # điểm nằm ngoài mép: kéo dần vào trong
            pp[bad] = lerp(pp[bad], c, .06)
            q[bad] = inv(pp[bad])
            bad = np.isnan(q[:, 0])
            k += 1
        s, hh = q[:, 0], q[:, 1]
        u = np.where(back, 1 - hh * .5, hh * .5)
        return np.stack([x0 + u * w, y0 + s * h], -1).reshape(shp)
    f.flat = True
    return f


def near(M, at, e=.004):
    """Trải tại chỗ: lấy tỉ lệ điểm ảnh trên mét theo mặt áo ngay tại `at`, nên hoa ở sát hông không bị kéo dài."""
    at = np.asarray(at, float)
    o, sx, sy = M(at), M.sx(at), (M(at + [0, e]) - M(at - [0, e]))[..., 1] / (2 * e)
    return lambda p: o + (np.asarray(p, float) - at) * [sx, sy]


# ---------------------------------------------------------------- hoa lá
def petal(n=18):
    """Cánh anh đào tròn đầy, khuyết nhẹ ở đầu; gốc ở 0, dài 1, hướng +y."""
    t = np.linspace(0, 1, n)
    w = .47 * np.sin(np.pi * np.clip(t ** .80 * .80 + .05, 0, 1)) ** .72
    r = np.stack([w, t * .97], 1)
    r[-3:] = [[.285, .945], [.125, .990], [0, .885]]
    l = r[::-1][1:] * [-1, 1]
    return np.concatenate([r, l])


PET = petal()


def rot2(p, a):
    c, s = np.cos(a), np.sin(a)
    return np.stack([p[..., 0] * c - p[..., 1] * s, p[..., 0] * s + p[..., 1] * c], -1)


def fill(c, M, pts, **k):
    c.poly(M(np.asarray(pts, float)), close=True, **k)


def line(c, M, pts, w, color, a=1.0, n=24, blur=0.0, px=None):
    """Nét thon theo đường cong qua các điểm. w: bề rộng lớn nhất (điểm ảnh)."""
    from core import spline
    p = np.asarray(pts, float)
    q = spline(np.c_[p, np.zeros(len(p))], n)[:, :2] if len(p) > 2 else np.linspace(p[0], p[-1], n)
    t = np.linspace(0, 1, n)
    ww = w * np.clip(np.sin(np.pi * (t * .94 + .03)), 0, 1) ** .55 if px is None else w * np.interp(t, np.linspace(0, 1, len(px)), px)
    c.taper(M(q), np.maximum(ww, .3), color=color, a=a, blur=blur)


def sakura(c, M, at, r, turn=0.0, a=1.0):
    """Hoa anh đào 5 cánh: cánh trắng tách nhau, gốc cánh ngả lam, nhị mảnh."""
    at = np.asarray(at, float)
    M = M if getattr(M, 'flat', False) or not hasattr(M, 'sx') else near(M, at)
    for k in range(5):
        g = lambda q: at + rot2(q, turn + k * TAU / 5) * r
        fill(c, M, g(PET * [.92, .96] + [0, .05]), color=PETAL, a=a)
        fill(c, M, g(PET * [.44, .46] + [0, .06]), color=PETAL_D, a=a * .9, blur=1.4)
        line(c, M, g(np.array([[0, .16], [0, .60]])), 2.0, '#98a2d0', a * .9, 6)
    for k in range(5):
        tip = at + rot2(np.array([0, .36]), turn + (k + .5) * TAU / 5) * r
        line(c, M, [at, tip], 2.2, '#5f6aa8', a, 4, px=[1, .7])
        fill(c, M, tip + CIRC * .062 * r, color='#5a64a2', a=a)
    fill(c, M, at + CIRC * r * .11, color='#525c9c', a=a)


CIRC = np.stack([np.cos(np.linspace(0, TAU, 14)), np.sin(np.linspace(0, TAU, 14))], 1)


def bud(c, M, at, r, turn=0.0):
    at = np.asarray(at, float)
    M = M if getattr(M, 'flat', False) or not hasattr(M, 'sx') else near(M, at)
    fill(c, M, at + rot2(PET * [.85, .95] + [0, -.45], turn) * r, color=PETAL)
    fill(c, M, at + rot2(PET * [.40, .42] + [0, -.42], turn) * r, color=PETAL_D)


def leaf(c, M, at, r, turn, color='#3f9390', a=1.0, kind=0):
    """Mảng lá xanh ngọc cắt góc như trong tranh."""
    s = [np.array([(-.50, .10), (-.30, .52), (.18, .60), (.55, .28), (.42, -.25), (.10, -.55), (-.18, -.30), (-.34, -.42)]), np.array([(0, .85), (.34, .42), (.40, 0), (.20, -.45), (0, -.75), (-.26, -.40), (-.40, .05), (-.28, .45)])][kind]
    at = np.asarray(at, float)
    M = M if getattr(M, 'flat', False) or not hasattr(M, 'sx') else near(M, at)
    from core import spline
    q = spline(np.c_[s, np.zeros(len(s))], 40, closed=True)[:, :2] if kind else s
    fill(c, M, at + rot2(q, turn) * r, color=color, a=a)
    line(c, M, at + rot2(np.array([[0, -.60], [.04, 0], [0, .62]]) if kind else np.array([[-.05, -.30], [.05, .10], [.0, .45]]), turn) * r, 2.4, '#7fc4bd', a * .7, 10)


def ginkgo(c, M, at, r, turn, col='#b9c0a4', vein='#e6e2c4', a=1.0, stem=None, edge=None):
    """Lá bạch quả (lá sen trong tranh): quạt xòe mép lượn, gân tỏa từ cuống."""
    at = np.asarray(at, float)
    M0, M = M, M if getattr(M, 'flat', False) or not hasattr(M, 'sx') else near(M, at)
    t = np.linspace(-1.12, 1.12, 60)
    rr = 1 + .055 * np.sin(t * 9.5 + 1) + .035 * np.sin(t * 17 + 2) - .20 * np.exp(-(t / .10) ** 2)
    out = np.stack([np.sin(t) * rr, np.cos(t) * rr * .92], 1)
    s = np.concatenate([[[0, 0]], out * [1, 1], [[0, 0]]])
    k = np.concatenate([[[0, 0]], out * .985])
    if edge:
        fill(c, M, at + rot2(s * 1.045 - [0, .02], turn) * r, color=edge, a=a)
    fill(c, M, at + rot2(k, turn) * r, color=col, a=a)
    for q in np.linspace(-1.0, 1.0, 13):
        line(c, M, at + rot2(np.array([[0, .06], [np.sin(q) * .5, np.cos(q) * .46], [np.sin(q) * .90, np.cos(q) * .84]]), turn) * r, 1.7, vein, a * .55, 8)
    if stem is not None:
        line(c, M0, [at] + [np.asarray(p, float) for p in stem], 5, col, a, 20, px=[.7, 1, .8, .4])


def grp(c, M, groups, color, a=1.0, edge=None, dx=0.0, ew=3.0):
    """Vẽ nhóm đa giác đã dò nét (có lỗ rỗng)."""
    import skia
    for g in groups:
        b = skia.PathBuilder() if hasattr(skia, 'PathBuilder') else skia.Path()
        for p in g:
            q = M(np.asarray(p, float) + [dx, 0])
            b.moveTo(*map(float, q[0]))
            for r in q[1:]:
                b.lineTo(*map(float, r))
            b.close()
        path = b.detach() if hasattr(b, 'detach') else b
        path.setFillType(skia.PathFillType.kEvenOdd)
        if edge:
            c.draw(path, color=edge, a=a, stroke=ew)
        c.draw(path, color=color, a=a)
        # ánh kim: nửa trên sáng hơn
        x0, y0, x1, y1 = path.getBounds()
        c.draw(path, shader=c.lin(0, y0, 0, y1, [(0, GOLD_L, .75 * a), (.45, GOLD, 0), (1, GOLD_D, .55 * a)]))


# ---------------------------------------------------------------- haori
def tone(c, M, pts, color=NAVY_D, a=.55, blur=1.2):
    from core import spline
    p = np.asarray(pts, float)
    fill(c, M, spline(np.c_[p, np.zeros(len(p))], 70, closed=True)[:, :2], color=color, a=a, blur=blur)


def haori_texture(path):
    c = Canvas(2048, 2048, NAVY)
    x, y, w, h = cell_px(O.HAORI['body'])
    c.rect(x, y, w, h, shader=c.lin(0, y, 0, y + h, [(0, '#2f3e76', 1), (.35, NAVY, 1), (.8, '#222d58', 1), (1, '#1b2449', 1)]))
    Mf, Mb = on_robe(), on_robe(True)
    # mảng tối kiểu tranh: dưới tay áo, sát dải cổ, chỗ lưng thắt vào
    for s in (1, -1):
        m = lambda q: Mf(np.asarray(q) * [s, 1])
        tone(c, m, [(.150, 1.06), (.170, .98), (.186, .80), (.205, .62), (.222, .45), (.236, .45), (.215, .66), (.196, .84), (.176, 1.03)], a=.60)
        tone(c, m, [(.122, 1.13), (.128, 1.02), (.134, .90), (.146, .92), (.146, 1.06)], a=.45)
        line(c, m, [(.150, 1.00), (.158, .86), (.176, .64), (.190, .47)], 4.6, INK, .55)
        line(c, m, [(.128, 1.165), (.137, 1.10), (.139, 1.03)], 4.0, INK, .55)
        line(c, m, [(.104, .98), (.108, .84), (.118, .70)], 3.4, INK, .38)
        line(c, m, [(.196, .60), (.205, .52), (.212, .45)], 4.0, INK, .5)
        line(c, m, [(.112, 1.19), (.124, 1.12), (.124, 1.04)], 3.0, '#4b5d9e', .55)
        b = lambda q: Mb(np.asarray(q) * [s, 1])
        tone(c, b, [(.152, 1.08), (.140, .98), (.150, .86), (.176, .70), (.206, .50), (.232, .45), (.220, .62), (.196, .82), (.172, 1.02)], a=.55)
        tone(c, b, [(.060, .90), (.110, .86), (.150, .89), (.120, .82), (.060, .83)], a=.40)
        line(c, b, [(.148, 1.09), (.138, 1.00), (.146, .90)], 4.4, INK, .6)
        line(c, b, [(.140, .96), (.112, .905), (.070, .885)], 3.6, INK, .45)
        line(c, b, [(.098, .70), (.112, .58), (.126, .45)], 4.2, INK, .5)
        line(c, b, [(.042, .62), (.050, .54), (.055, .45)], 3.4, INK, .4)
        line(c, b, [(.150, .74), (.176, .60), (.190, .48)], 3.4, '#4b5d9e', .4)
    # đường may lưng: sống giữa và cầu vai
    line(c, Mb, [(0, 1.20), (0, 1.08), (0, .97)], 2.6, INK, .7, px=[1, 1, .8])
    line(c, Mb, [(-.142, .975), (-.07, .966), (0, .964), (.07, .966), (.142, .975)], 3.2, INK, .75, px=[.8, 1, 1, 1, .8])
    # gia huy tròn giữa lưng
    o = np.array([0, 1.160])
    ci = lambda r, n=48: o + np.stack([np.cos(np.linspace(0, TAU, n)), np.sin(np.linspace(0, TAU, n))], 1) * r
    fill(c, Mb, ci(.0225), color='#f3f4ff')
    fill(c, Mb, ci(.0185), color=NAVY_D)
    for k, a_ in enumerate((0, 2.1, -2.1)):
        q = o + rot2(np.stack([np.cos(np.linspace(0, TAU, 20)) * .0062, np.sin(np.linspace(0, TAU, 20)) * .0062 + .0072], 1), a_)
        fill(c, Mb, q, color='#f3f4ff')
    # vạt phải: chuỗi hoa rủ dọc như tranh
    for (px, py), r, t in (((320, 609), .0150, .3), ((316, 652), .0170, .9), ((313, 715), .0185, .1), ((317, 745), .0170, 1.2), ((297, 796), .0190, .5), ((338, 826), .0140, .2)):
        if (px, py) == (316, 652):
            leaf(c, Mf, F(337, 685), .0330, .4)
            leaf(c, Mf, F(343, 716), .0150, 1.9, '#2f7f80')
            leaf(c, Mf, F(300, 676), .0110, .8, '#3a6fa8')
        sakura(c, Mf, F(px, py), r, t)
    for px, py, t in ((300, 640, .5), (332, 770, 2.2), (281, 822, 1.0), (308, 836, 4.0)):
        bud(c, Mf, F(px, py), .0075, t)
    # vạt trái: vài bông gần gấu cho cân
    for (X, Y), r, t in (((.190, .575), .0165, .4), ((.203, .512), .0190, 1.1), ((.180, .474), .0135, .2)):
        sakura(c, Mf, (X, Y), r, t)
    leaf(c, Mf, (.212, .556), .0230, 1.3)
    bud(c, Mf, (.170, .530), .0075, 1.2)
    # lưng: cành anh đào chéo
    br = B([263, 300, 345, 400, 455, 505, 566], [731, 704, 681, 640, 598, 548, 489])
    line(c, Mb, br, 26, '#241d2c', 1, 60, px=[.55, .8, .9, 1, 1, 1, .95])
    line(c, Mb, br, 19, '#5b4a50', 1, 60, px=[.5, .8, .9, 1, 1, 1, .95])
    line(c, Mb, br + [0, .0030], 6, '#8d7873', .9, 60)
    for a_, b_ in (((345, 681), (318, 662)), ((400, 640), (392, 603)), ((455, 598), (446, 574)), ((455, 598), (478, 602)), ((505, 548), (512, 505)), ((350, 678), (343, 694)), ((330, 688), (312, 712)), ((420, 625), (427, 632)), ((520, 535), (538, 546))):
        line(c, Mb, [B(*a_), B((a_[0] + b_[0]) / 2 + 3, (a_[1] + b_[1]) / 2), B(*b_)], 8, '#3a2f38', 1, 12, px=[1, .7, .5])
    leaf(c, Mb, B(347, 727), .0330, 3.0, '#3c8d88', kind=1)
    leaf(c, Mb, B(549, 543), .0300, 2.3, '#3c8d88', kind=1)
    leaf(c, Mb, B(289, 742), .0180, 1.3, '#2f7f80', kind=1)
    for (px, py), r, t in (((318, 660), .0215, .2), ((342, 692), .0165, .9), ((313, 714), .0180, .5), ((375, 652), .0245, .1), ((427, 631), .0140, 1.0), ((391, 600), .0205, .6), ((443, 571), .0185, 1.1), ((479, 600), .0210, .3), ((503, 540), .0215, .8), ((510, 500), .0225, .25), ((512, 566), .0135, 1.3)):
        sakura(c, Mb, B(px, py), r, t)
    for px, py, t in ((300, 661, 1.8), (285, 708, 2.6), (364, 694, 3.6), (414, 603, .6), (541, 512, 5.2), (286, 726, 2.2)):
        bud(c, Mb, B(px, py), .0085, t)
    # viền gấu
    c.rect(x, y + h * .984, w, 4, color='#43549a', a=.55)
    c.rect(x, y + h * .992, w, h * .008, color=INK, a=.8)
    # ---- tay áo
    x, y, w, h = cell_px(O.HAORI['sleeve'])
    c.rect(x, y, w, h, shader=c.lin(0, y, 0, y + h, [(0, '#273462', 1), (.5, NAVY, 1), (1, '#2c3a70', 1)]))
    for back in (False, True):
        M = on_sleeve(back)
        L = (lambda px, py: B(904 - np.asarray(px, float), py)) if back else F
        # nếp rủ từ khuỷu xuống đáy túi
        tone(c, M, [(.165, 1.10), (.205, 1.07), (.235, .98), (.238, .86), (.222, .79), (.205, .84), (.196, .96)], a=.55)
        tone(c, M, [(.262, 1.04), (.290, 1.00), (.300, .90), (.294, .78), (.284, .71), (.272, .80), (.270, .92)], a=.42)
        line(c, M, [(.208, 1.12), (.222, 1.02), (.216, .90), (.200, .82)], 5.0, INK, .55)
        line(c, M, [(.262, 1.07), (.284, .97), (.286, .84), (.276, .73)], 5.0, INK, .50)
        line(c, M, [(.232, 1.10), (.262, 1.01), (.272, .92)], 3.4, INK, .42)
        line(c, M, [(.244, .98), (.250, .88), (.244, .78)], 3.4, '#4b5d9e', .45)
        line(c, M, [(.320, 1.03), (.330, .95), (.324, .86)], 3.4, '#4b5d9e', .40)
        # đường ráp vai
        c.rect(x + (w / 2 if back else 0), y + h * .20, w / 2, 3, color=INK, a=.55)
        st = [F(722, 420), F(716, 455), F(704, 492), F(694, 525), F(684, 560), F(676, 590)]
        line(c, M, st, 5, '#544a5c', .95, 40)
        for a_, b_ in (((694, 525), (672, 540)), ((684, 560), (664, 566)), ((676, 590), (690, 600)), ((716, 455), (738, 440))):
            line(c, M, [F(*a_), F(*b_)], 3.4, '#544a5c', .95, 8)
        leaf(c, M, F(745, 467), .0290, .2)
        leaf(c, M, F(712, 553), .0250, 1.6)
        leaf(c, M, F(667, 604), .0160, .9, '#2f7f80')
        for (px, py), r, t in (((722, 433), .0185, .2), ((709, 476), .0180, .8), ((698, 506), .0195, .45), ((688, 539), .0175, 1.1), ((690, 598), .0160, .1), ((655, 585), .0135, .7)):
            sakura(c, M, F(px, py), r, t)
        for px, py, t in ((742, 424, .4), (654, 545, 2.0), (676, 568, 1.2), (662, 570, 2.8), (672, 575, .6), (694, 572, 5.0), (724, 512, .9)):
            bud(c, M, F(px, py), .0078, t)
    c.rect(x, y + h * .966, w, 4, color='#43549a', a=.6)
    c.rect(x, y + h * .984, w, h * .016, color=INK, a=.8)
    # ---- dải cổ
    x, y, w, h = cell_px(O.HAORI['band'])
    c.rect(x, y, w, h, shader=c.lin(0, y, 0, y + h, [(0, '#212c56', 1), (.25, '#30407a', 1), (.8, '#293768', 1), (1, NAVY_D, 1)]))
    c.rect(x, y + h * .90, w, 4, color=INK, a=.85)
    c.rect(x, y + h * .06, w, 3, color='#4b5d9e', a=.5)
    for i in range(70):
        c.rect(x + w * (i + .25) / 70, y + h * .80, w / 140, 2.0, color='#5a6cb0', a=.5)
    x, y, w, h = cell_px(O.HAORI['plain'])
    c.rect(x - 30, y - 30, w + 60, h + 60, color=NAVY)
    c.save(path, alpha=False, quality=94)


# ---------------------------------------------------------------- kimono, obi và phụ kiện
def silk_texture(path):
    c = Canvas(2048, 2048, TEAL)
    x, y, w, h = cell_px(O.SILK['skirt'])
    Mf, Mb = on_skirt(), on_skirt(True)
    c.rect(x, y, w, h, shader=c.lin(0, y, 0, y + h, [(0, '#3b8088', 1), (.30, '#33767f', 1), (.70, '#286574', 1), (1, '#1f5568', 1)]))
    # vệt nước loang và mảng tối dọc nếp váy
    rng = np.random.default_rng(4)
    for th in (-2.9, -2.3, -1.75, -1.15, -.62, .72, 1.25, 1.8, 2.35, 2.95):
        ph = rng.uniform(0, 6)
        ys = np.linspace(.86, .275, 14)
        t_ = th + .045 * np.sin(ys * 9 + ph)
        wd = np.interp(ys, [.27, .5, .86], [.105, .085, .025]) * rng.uniform(.8, 1.2)
        a = np.stack([x + ((t_ - wd) / TAU + .5) * w, y + (.918 - ys) / (.918 - O.HEM_Y) * h], 1)
        b = np.stack([x + ((t_ + wd * .5) / TAU + .5) * w, y + (.918 - ys) / (.918 - O.HEM_Y) * h], 1)
        c.poly(np.concatenate([a, b[::-1]]), close=True, color=TEAL_D, a=.42, blur=1.2)
        c.taper(b, np.interp(ys, [.27, .86], [5, 1.2]), color='#0d2c38', a=.55)
    # hai nếp dọc trước bụng và mép vạt chồng
    X = lambda v: np.stack([np.full(24, v), np.linspace(.868, .52, 24)], 1)
    line(c, Mf, X(.026), 4.2, '#0d2c38', .85, px=[1, 1, .8, .2])
    line(c, Mf, X(-.066), 3.6, '#0d2c38', .55, px=[1, 1, .6, .1])
    line(c, Mf, X(.072), 3.4, '#0d2c38', .45, px=[1, .9, .5, .1])
    tone(c, Mf, [(-.078, .855), (.078, .855), (.082, .838), (.040, .826), (0, .832), (-.05, .824), (-.082, .838)], TEAL_D, .55)
    ys = np.linspace(.92, O.HEM_Y, 60)
    e = np.stack([O.OVER_X(ys), ys], 1)
    c.poly(np.concatenate([Mf(e - [.017, 0]), Mf(e)[::-1]]), close=True, color='#123643', a=.60, blur=2.5)
    c.taper(Mf(e - [.0010, 0]), np.full(60, 6.5), color='#071c26')
    c.taper(Mf(e + [.0030, 0]), np.full(60, 2.4), color='#6fb3b8', a=.8)
    # lá sen, dây leo và bụi hoa dưới gấu: lớp mờ sau
    for q, r, t, col, a in ((F(446, 800), .046, .2, '#4d8f9c', .75), (F(468, 838), .030, 2.6, '#4a8794', .8), (F(494, 868), .026, 2.2, '#4a8794', .7), (F(415, 830), .030, -.6, '#2f6d7d', .8), (F(406, 890), .028, .5, '#2c6878', .8), (F(520, 905), .030, -.3, '#3b8391', .8), (F(590, 930), .026, .2, '#4d96a4', .7)):
        ginkgo(c, Mf, q, r, t, col, '#6fb0b8', a)
    for pts in ([F(438, 880), F(455, 848), F(478, 842), F(500, 856)], [F(438, 852), F(470, 868), F(492, 900)], [F(540, 990), F(548, 950), F(538, 920), F(524, 900)], [F(548, 950), F(566, 925), F(580, 905)]):
        line(c, Mf, pts, 6, '#5a9fa8', .8, 24)
    for px, py, r, t in ((481, 906, .016, .3), (498, 893, .018, .1), (514, 878, .015, -.1), (455, 884, .012, .5), (561, 930, .014, .2), (572, 925, .012, .6), (560, 975, .012, 2.5)):
        leaf(c, Mf, F(px, py), r, t, '#5a9fae', .75, 1)
    # lá nổi
    ginkgo(c, Mf, F(487, 806), .046, -.95, '#c8c39c', '#efe8c6', 1, [F(478, 812), F(462, 832), F(446, 838)], '#17424f')
    ginkgo(c, Mf, F(463, 839), .054, -1.75, '#b7bda6', '#e2e2c8', 1, [F(455, 836), F(444, 830)], '#17424f')
    ginkgo(c, Mf, F(470, 992), .046, .15, '#7fa9b0', '#b9d6d6', .95, None, '#17424f')
    ginkgo(c, Mf, F(545, 992), .042, .10, '#4fa3ab', '#8fd0d0', .95, None, '#17424f')
    ginkgo(c, Mf, F(590, 914), .028, 1.0, '#63b0b4', '#a6dcd8', 1, None, '#17424f')
    # chữ và gia huy vàng
    grp(c, Mf, MOTIF['lap'], GOLD, 1, '#3d5a48', ew=4)
    grp(c, Mf, MOTIF['hemL'], GOLD, 1, '#2f4c44', ew=4)
    grp(c, Mf, MOTIF['hemR'], GOLD, 1, '#2f4c44', ew=4)
    # hai bên hông và lưng
    ginkgo(c, Mb, B(503, 941), .068, 3.05, '#d9d7a6', '#fbf6d2', 1, [B(503, 938), B(512, 905), B(545, 892)], '#17424f')
    ginkgo(c, Mb, B(545, 893), .056, -1.45 + np.pi, '#c9cdbb', '#f0f0dc', 1, [B(548, 893), B(560, 905)], '#17424f')
    ginkgo(c, Mb, B(573, 948), .032, 3.0, '#6fa6b2', '#b0d6da', .9, [B(570, 950), B(566, 930)], '#17424f')
    grp(c, Mb, [g for g in MOTIF['back']], GOLD, 1, '#2f4c44', ew=4)
    for X_, Y_, r, t, col in ((-.10, .52, .050, .4, '#4d8f9c'), (.06, .60, .044, -.5, '#3f8492'), (.13, .47, .040, .2, '#58a0a8')):
        ginkgo(c, Mb, (X_, Y_), r, t, col, '#8cc6c8', .8)
    c.rect(x, y + h * .972, w, 4, color=GOLD, a=.8)
    c.rect(x, y + h * .985, w, h * .015, color='#0d2c38', a=.75)
    # ---- nếp ohashori
    x, y, w, h = cell_px(O.SILK['fold'])
    c.rect(x, y, w, h, shader=c.lin(0, y, 0, y + h, [(0, '#2a626b', 1), (.35, '#438a90', 1), (.80, '#357a82', 1), (.93, TEAL_D, 1), (1, '#0d2c38', 1)]))
    # ---- thân áo
    x, y, w, h = cell_px(O.SILK['torso'])
    c.rect(x, y, w, h, shader=c.lin(0, y, 0, y + h, [(0, '#285e67', 1), (.5, '#33767f', 1), (1, '#275f6a', 1)]))
    X = lambda p: np.stack([x + (O.theta_at(O.TORSO, np.asarray(p)[..., 0], np.asarray(p)[..., 1]) / TAU + .5) * w, y + (1.245 - np.asarray(p)[..., 1]) / (1.245 - 1.04) * h], -1)
    for s in (1, -1):
        m = lambda q: X(np.asarray(q) * [s, 1])
        line(c, m, [(.044, 1.17), (.052, 1.13), (.050, 1.08)], 3, '#0d2c38', .6)
        tone(c, m, [(.066, 1.19), (.082, 1.14), (.084, 1.08), (.070, 1.08), (.062, 1.13)], TEAL_D, .6)
    leaf(c, X, (.030, 1.100), .020, .6, '#4d9aa0', .8, 1)
    leaf(c, X, (.046, 1.092), .016, -.4, '#4d9aa0', .7, 1)
    for q, r in (((.050, 1.140), .0085), ((.060, 1.128), .0070), ((.044, 1.124), .0060), ((.064, 1.146), .0050)):
        q = np.array(q)
        for k in range(5):
            fill(c, X, q + rot2(PET, k * TAU / 5) * r, color='#d9cf9a')
        fill(c, X, q + rot2(PET * .3, 0) * r, color='#8a6a34')
    # ---- cổ áo: mép vàng, thân lục, chỉ đen
    x, y, w, h = cell_px(O.SILK['collar'])
    for v0, v1, col in ((0, .07, '#10151c'), (.07, .30, '#c9b487'), (.30, .36, '#10151c'), (.36, .94, '#33767f'), (.94, 1, '#0d2c38')):
        c.rect(x, y + h * v0, w, h * (v1 - v0) + .5, color=col)
    c.rect(x, y + h * .14, w, h * .05, color='#efe0b4', a=.9)
    c.rect(x, y + h * .44, w, h * .10, color='#4f979c', a=.6, blur=3)
    x, y, w, h = cell_px(O.SILK['juban'])
    c.rect(x, y, w, h, shader=c.lin(0, y, 0, y + h, [(0, '#ffffff', 1), (.55, '#f0f1fa', 1), (1, '#c3c8e2', 1)]))
    # ---- obi
    x, y, w, h = cell_px(O.SILK['obi'])
    c.rect(x, y, w, h, shader=c.lin(0, y, 0, y + h, [(0, '#1a1514', 1), (.12, '#332b29', 1), (.45, '#241e1e', 1), (.9, '#2b2423', 1), (1, '#120e0e', 1)]))
    Mo = on_ring(O.SILK['obi'], O.OBI, .973, 1.0440, .9020)
    for v in (.055, .945):
        c.rect(x, y + h * v - 2, w, 4, color='#8a6a34', a=.9)
    n = max(1, round(Mo.length / .172))
    import skia
    c.c.save()
    c.c.clipRect(skia.Rect.MakeXYWH(x, y, w, h))
    for k in range(-n, n + 1):
        dx = k * Mo.length / n
        grp(c, Mo, MOTIF['obi'], GOLD, 1, '#5a4220', dx, 3)
        for q, r, t in (((.040, 1.022), .0130, .3), ((.022, .950), .0125, .7), ((-.062, .930), .0095, .2), ((-.018, .936), .0110, 1.0), ((.060, .926), .0120, .5), ((-.066, 1.012), .0080, .9)):
            p = np.array(q) + [dx, 0]
            for j in range(5):
                fill(c, Mo, p + rot2(PET * [1.12, 1.06], t + j * TAU / 5) * r, color='#5a4220')
                fill(c, Mo, p + rot2(PET, t + j * TAU / 5) * r, color='#efd79a')
                fill(c, Mo, p + rot2(PET * [.45, .5], t + j * TAU / 5) * r, color='#c08a4a', a=.8)
            fill(c, Mo, p + rot2(PET * .32, t) * r, color='#7a3a2c')
        for q in ((-.036, 1.004), (.012, .921), (.078, .958), (-.080, .966), (.052, 1.000), (-.044, .960)):
            p = np.array(q) + [dx, 0]
            fill(c, Mo, p + CIRC * .0024, color='#f3e6c0')
    c.c.restore()
    # ---- obiage cam
    x, y, w, h = cell_px(O.SILK['obiage'])
    c.rect(x, y, w, h, shader=c.lin(0, y, 0, y + h, [(0, '#f8c3a0', 1), (.25, '#f2a07a', 1), (.75, '#e07f5a', 1), (1, '#a94a38', 1)]))
    for i in range(34):
        u = (i + rng.uniform(-.3, .3)) / 34
        c.taper([(x + u * w, y + h * .1), (x + (u + rng.uniform(-.008, .008)) * w, y + h * .55), (x + (u + rng.uniform(-.014, .014)) * w, y + h * .97)], [1, rng.uniform(2, 5), 1], color='#b9553f' if i % 3 else '#ffe0c4', a=.55)
    x, y, w, h = cell_px(O.SILK['cord'])
    c.rect(x, y, w, h, shader=c.lin(0, y, 0, y + h, [(0, '#7a1c2c', 1), (.30, '#c94255', 1), (.55, '#a82d42', 1), (1, '#5c1220', 1)]))
    for i in range(110):
        c.taper([(x + w * i / 110, y + 2), (x + w * (i + .7) / 110, y + h - 2)], [2.2, 2.2], color='#e0707c' if i % 2 else '#701828', a=.45)
    # ---- váy lót xếp ly: mặt ly trắng, khe ly tím nhạt
    x, y, w, h = cell_px(O.SILK['under'])
    c.rect(x, y, w, h, shader=c.lin(0, y, 0, y + h, [(0, '#b9bfe0', 1), (.35, '#e9ebf8', 1), (.8, '#fbfcff', 1), (1, '#eceefa', 1)]))
    for k in range(24):
        a = x + w * (k + .80) / 24
        c.rect(a, y, w * .22 / 24, h, shader=c.lin(a, 0, a + w * .22 / 24, 0, [(0, '#8f97c8', 1), (.5, '#a9b0d8', 1), (1, '#cdd2ec', 1)]))
        c.rect(a - 1.4, y, 2.8, h, color='#4b5288', a=.85)
        c.taper([(x + w * (k + .38) / 24, y + h * .25), (x + w * (k + .40) / 24, y + h * .70), (x + w * (k + .42) / 24, y + h)], [1, 9, 14], color='#d3d7ee', a=.6, blur=1.5)
    c.rect(x, y + h * .955, w, 3, color='#9aa1cc', a=.8)
    # ---- tất, dép, ô màu trơn
    x, y, w, h = cell_px(O.SILK['sock'])
    c.rect(x, y, w, h, shader=c.lin(0, y, 0, y + h, [(0, '#dfe2f2', 1), (.6, '#f4f5fd', 1), (1, '#ffffff', 1)]))
    for i in range(9):
        v, u = rng.uniform(.52, .68), rng.uniform(0, 1)
        c.taper([(x + w * u, y + h * v), (x + w * (u + .10), y + h * (v + .012)), (x + w * (u + .20), y + h * (v - .004))], [1, 5, 1], color='#a9afd2', a=.7)
    c.taper([(x + w * .41, y + h * .985), (x + w * .405, y + h * .93), (x + w * .41, y + h * .885)], [5, 4, 1], color='#7f86b4', a=.9)
    x, y, w, h = cell_px(O.SILK['sole'])
    for v0, v1, col in ((0, .33, '#93303a'), (.33, .40, '#c25a5e'), (.40, 1, '#241a1e')):
        c.rect(x, y + h * v0, w, h * (v1 - v0) + .5, color=col)
    c.rect(x, y + h * .52, w, 4, color='#4a383e')
    x, y, w, h = cell_px(O.SILK['strap'])
    c.rect(x, y, w, h, shader=c.lin(x, 0, x + w, 0, [(0, '#74202c', 1), (.3, '#c4454f', 1), (.6, '#a8323f', 1), (1, '#6a1a26', 1)]))
    for k, col in (('dark', '#1b2748'), ('white', '#f4f5fd'), ('teal', TEAL), ('ribbon', '#25315f')):
        x, y, w, h = cell_px(O.SILK[k])
        c.rect(x, y, w, h, color=col)
    c.save(path, alpha=False, quality=94)


# ---------------------------------------------------------------- da và mặt (2048x1024: trái là mặt, phải là tay, cổ)
SKIN, SKIN_D, BLUSH = '#fff1e8', '#f3c9c2', '#f9b3ac'


def skin_texture(path):
    c = Canvas(2048, 1024, SKIN)
    W = 1024
    c.rect(0, 0, W, W, color=SKIN)
    # trán dưới mái ngả hồng, dưới cằm tối
    c.rect(0, 120, W, 330, shader=c.lin(0, 120, 0, 430, [(0, '#f3c0ba', .95), (.55, '#f9d6cd', .6), (1, SKIN, 0)]))
    c.rect(0, 872, W, 152, shader=c.lin(0, 862, 0, 950, [(0, SKIN, 0), (.6, '#efb9b4', .85), (1, '#e3a3a2', 1)]))
    for sx in (1, -1):
        X = lambda v: 512 + sx * (v - 512)
        c.oval(X(690), 690, 92, 46, color=BLUSH, a=.42, blur=30)
        c.oval(X(690), 676, 60, 20, color='#f79a96', a=.26, blur=14)
        for k in range(3):                                     # vài nét má hồng kiểu tranh
            c.taper([(X(668 + k * 20), 694), (X(676 + k * 20), 680)], [1.5, 3.2], color='#ee8f8c', a=.55)
        c.oval(X(985), 640, 60, 210, color='#f4c6bf', a=.75, blur=34)
        c.oval(X(925), 70, 62, 48, color='#f6bdb4', a=.8, blur=9)
        c.taper([(X(870), 40), (X(905), 32), (X(960), 50), (X(972), 86), (X(930), 118)], [3, 7, 8, 7, 3], color='#df8f88', a=.6, blur=2)
        c.oval(X(930), 965, 60, 46, color='#efb4ab', a=.6, blur=12)
    # mũi: một chấm bóng nhỏ
    c.taper([(514, 664), (516.5, 670), (513, 675)], [1, 3.6, 1.2], color='#dc938d', a=.85)
    c.oval(507, 658, 5, 9, color='#ffffff', a=.7, blur=3)
    # miệng nhỏ hơi mếu, nét phủ đúng khe môi của lưới
    c.taper([(474, 781), (486, 777.5), (500, 775), (512, 774.4), (524, 775), (538, 777.5), (550, 781)], [2, 5.4, 6.6, 7, 6.6, 5.4, 2], color='#93434b', a=1)
    c.oval(512, 794, 20, 5, color='#f0a7a2', a=.7, blur=3)
    # da đầu mang màu tóc để khe hở giữa các lọn không lộ da
    c.draw('M0 0 L1024 0 L1024 520 Q980 330 884 240 Q770 146 512 134 Q254 146 140 240 Q44 330 0 520Z', color='#c3cbe2', blur=5)
    # ---- nửa phải: dải màu tay (u: độ hồng, v: bóng kẽ) và cổ
    n = 64
    a = np.zeros((n, n, 3))
    base, pink, dark = (np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) for h in ('#fff1e8', '#f8b9ae', '#d79a98'))
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n))
    a = lerp(lerp(base, pink, u[..., None] * .85), dark, v[..., None] * .8)
    from PIL import Image
    c.image(Image.fromarray(a.astype(np.uint8)), 1040, 16, 480, 480)
    x, y = 1040, 540
    c.rect(x, y, 960, 440, shader=c.lin(0, y, 0, y + 440, [(0, '#eab4ae', 1), (.30, '#f6cfc6', 1), (.65, SKIN, 1), (1, SKIN, 1)]))
    c.save(path, alpha=False, quality=94)


HAND_CELL = ((1056 / 2048, 32 / 1024), (1504 / 2048, 480 / 1024))
NECK_CELL = ((1050 / 2048, 548 / 1024), (1990 / 2048, 972 / 1024))


# ---------------------------------------------------------------- tóc bạc ngả lam
def hair_texture(path, W=1024, H=1024):
    """u chạy ngang lọn (lặp được), v từ chân tới ngọn."""
    c = Canvas(W, H, '#e2e8f4')
    rng = np.random.default_rng(8)
    c.rect(0, 0, W, H, shader=c.lin(0, 0, 0, H, [(0, '#b7c2dd', .80), (.14, '#d3dbec', .35), (.45, '#eaf0fa', 0), (.80, '#f3f8ff', .55), (1, '#dfe7f6', .7)]))

    def ln(x, w, color, a, blur=0.0, y0=0.0, y1=1.0):
        ph, am, fr = rng.uniform(0, 6.28), rng.uniform(2, 9), rng.uniform(2.5, 4.5)
        ys = np.linspace(y0, y1, 26)
        ww = w * np.clip(np.sin(np.pi * np.clip((ys - y0) / (y1 - y0), .02, .98)) ** .5, .15, 1)
        for dx in (-W, 0, W):
            c.taper([(x + np.sin(y * fr + ph) * am + dx, y * H) for y in ys], ww, color=color, a=a, blur=blur)
    for _ in range(12):
        ln(rng.uniform(0, W), rng.uniform(26, 70), '#c4cfe6', rng.uniform(.25, .5), 10, rng.uniform(0, .3), rng.uniform(.6, 1))
    for _ in range(8):
        ln(rng.uniform(0, W), rng.uniform(20, 46), '#bfe0ec', rng.uniform(.20, .38), 9, rng.uniform(.2, .5), 1)
    for _ in range(20):
        ln(rng.uniform(0, W), rng.uniform(10, 24), '#ffffff', rng.uniform(.4, .8), 3, rng.uniform(0, .5), rng.uniform(.7, 1))
    for _ in range(26):
        ln(rng.uniform(0, W), rng.uniform(1.8, 3.6), '#8e9cc4', rng.uniform(.30, .62), .3, rng.uniform(0, .45), rng.uniform(.55, 1))
    for _ in range(10):
        ln(rng.uniform(0, W), rng.uniform(2.6, 4.6), '#5c6aa0', rng.uniform(.30, .55), .4, 0, rng.uniform(.3, .85))
    c.save(path, alpha=False, quality=92)


# ---------------------------------------------------------------- mắt
EYE_CELLS = {'iris': (0, 0, 1024, 512), 'white': (1024, 0, 512, 256), 'shine': (1536, 0, 512, 256), 'mouth': (1024, 256, 256, 256), 'line': (0, 512, 1024, 256), 'brow': (1024, 512, 1024, 256)}


def eye_uv(uv, name):
    x, y, w, h = EYE_CELLS[name]
    return np.stack([(x + uv[:, 0] * w) / 2048, (y + uv[:, 1] * h) / 1024], 1)


def eyes_texture(path):
    c = Canvas(2048, 1024)
    for cx in (260, 764):
        cy, rx, ry = 252, 143, 158
        body = f'M{cx} {cy - ry} C{cx + rx * .74} {cy - ry} {cx + rx} {cy - ry * .52} {cx + rx} {cy + 4} C{cx + rx} {cy + ry * .64} {cx + rx * .58} {cy + ry} {cx} {cy + ry} C{cx - rx * .58} {cy + ry} {cx - rx} {cy + ry * .64} {cx - rx} {cy + 4} C{cx - rx} {cy - ry * .52} {cx - rx * .74} {cy - ry} {cx} {cy - ry}Z'
        p = c.path(body)
        c.draw(p, shader=c.lin(cx, cy - ry, cx, cy + ry, [(0, '#1b1f5e', 1), (.28, '#2a49a8', 1), (.52, '#3f86d8', 1), (.76, '#6cc0f2', 1), (1, '#b9ecff', 1)]))
        c.c.save()
        c.c.clipPath(p, doAntiAlias=True)
        rng = np.random.default_rng(5)
        for a in np.linspace(0, TAU, 52, endpoint=False):
            a += rng.uniform(-.05, .05)
            r0, r1, up = rng.uniform(.46, .56), rng.uniform(.76, .96), np.sin(a) > 0
            c.poly([(cx + np.cos(a) * rx * r0, cy + np.sin(a) * ry * r0), (cx + np.cos(a) * rx * r1, cy + np.sin(a) * ry * r1)], color='#dff6ff' if up else '#141a55', a=.42 if up else .30, stroke=rng.uniform(1.5, 4.5), blur=.6)
        c.oval(cx, cy + ry * .74, rx * .70, ry * .25, color='#d9f6ff', a=.75, blur=9)
        c.oval(cx, cy + ry * .30, rx * .60, ry * .42, color='#5fb4f0', a=.35, blur=16)
        c.oval(cx, cy - 2, rx * .37, ry * .40, color='#10123f', a=.96, blur=1.4)
        c.oval(cx, cy + 16, rx * .20, ry * .20, color='#2f56b8', a=.85, blur=5)
        c.draw(p, color='#14163f', a=.98, stroke=17, blur=1.6)
        c.rect(cx - rx, cy - ry, 2 * rx, ry * 1.02, shader=c.lin(cx, cy - ry, cx, cy + ry * .02, [(0, '#0e1038', .82), (.55, '#141a55', .40), (1, '#141a55', 0)]))
        c.c.restore()
    x, y, w, h = EYE_CELLS['white']
    c.rect(x, y, w, h, shader=c.lin(0, y + h * .30, 0, y + h * .60, [(0, '#a9b3dc', 1), (.45, '#dfe5f7', 1), (1, '#fcfdff', 1)]))
    x, y, w, h = EYE_CELLS['shine']
    for cx in (260, 764):
        c.oval(x + (cx + 40) / 2, y + 176 / 2, 15, 19, color='#ffffff', blur=.5)
        c.oval(x + (cx - 52) / 2, y + 322 / 2, 8, 7, color='#e8fbff', a=.95, blur=.6)
        c.oval(x + (cx - 14) / 2, y + 356 / 2, 4, 3.5, color='#ffffff', a=.85, blur=.5)
    x, y, w, h = EYE_CELLS['mouth']
    c.rect(x, y, w, h, shader=c.lin(0, y, 0, y + h, [(0, '#8d3b44', 1), (1, '#c96d70', 1)]))
    for half in (1, -1):
        P = lambda pts: [(512 + half * a, 512 + b) for a, b in pts]
        # nếp mí
        c.taper(P([(70, 58), (140, 46), (215, 42), (300, 47), (380, 62)]), [1, 4, 5, 4.4, 1], color='#d98f8c', a=.95, blur=.4)
        # mi trên: đậm, vểnh ở đuôi mắt
        c.taper(P([(8, 113), (50, 101), (120, 91), (205, 88), (290, 91), (356, 97), (404, 97), (446, 78)]), [3, 14, 25, 30, 33, 34, 26, 2], color='#1c1b3c', a=1)
        c.taper(P([(30, 111), (130, 105), (250, 105), (366, 111)]), [2, 7, 8, 5], color='#3f3f7c', a=.9)
        for x0, y0, x1, y1, w_ in ((262, 80, 280, 56, 10), (326, 84, 356, 56, 12), (372, 88, 412, 58, 12), (398, 98, 460, 86, 13), (156, 82, 150, 64, 6)):
            c.taper(P([(x0, y0), ((x0 + x1) / 2 - 3, (y0 + y1) / 2 + 4), (x1, y1)]), [w_, w_ * .62, .8], color='#1c1b3c')
        # mi dưới
        c.taper(P([(96, 133), (190, 136.5), (290, 136), (366, 129)]), [.8, 3.6, 6.4, 3], color='#4a4470', a=.92, blur=.3)
        for x0 in (262, 304, 342):
            c.taper(P([(x0, 135), (x0 + 6, 146), (x0 + 13, 155)]), [5, 2.8, .6], color='#3b3764', a=.95)
        c.taper(P([(150, 152), (250, 157), (350, 149)]), [8, 20, 8], color='#f5a6a2', a=.32, blur=6)
        # chân mày mảnh, lo lắng
        Q = lambda pts: [(1024 + 512 + half * a, 512 + b) for a, b in pts]
        c.taper(Q([(84, 138), (130, 131), (200, 130), (285, 138), (360, 151), (420, 168)]), [5, 17, 18, 15, 10, 1], color='#39386a', a=1)
        c.taper(Q([(94, 137), (134, 131), (200, 130), (284, 138), (356, 150), (404, 163)]), [1, 9, 10, 8, 4, .6], color='#aeb8da', a=1)
    c.save(path, quality=95)


def all_textures(folder):
    os.makedirs(folder, exist_ok=True)
    for n, f in (('haori', haori_texture), ('silk', silk_texture), ('skin', skin_texture), ('hair', hair_texture), ('eyes', eyes_texture)):
        f(os.path.join(folder, n + '.webp'))
