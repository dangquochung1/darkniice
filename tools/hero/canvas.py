"""Khung vẽ vector bằng Skia: đường cong, nét cọ thon, chuyển màu, làm mờ. Dùng chung cho mọi texture của cô bé."""
import re

import numpy as np
import skia
from PIL import Image

from core import norm


# ---------------------------------------------------------------- tiện ích Skia
def col(h, a=1.0):
    h = h.lstrip('#')
    return skia.Color(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), int(round(a * 255)))


def svg_path(d):
    """Đọc path SVG tối giản: M L C Q Z toạ độ tuyệt đối."""
    b = skia.PathBuilder() if hasattr(skia, 'PathBuilder') else skia.Path()
    tok = re.findall(r'[MLCQZ]|-?\d*\.?\d+(?:e-?\d+)?', d)
    need = {'M': 2, 'L': 2, 'C': 6, 'Q': 4, 'Z': 0}
    i, cmd = 0, None
    while i < len(tok):
        if tok[i] in need:
            cmd = tok[i]
            i += 1
        v = [float(x) for x in tok[i:i + need[cmd]]]
        i += need[cmd]
        if cmd == 'M':
            b.moveTo(*v)
            cmd = 'L'
        elif cmd == 'L':
            b.lineTo(*v)
        elif cmd == 'C':
            b.cubicTo(*v)
        elif cmd == 'Q':
            b.quadTo(*v)
        else:
            b.close()
    return b.detach() if hasattr(b, 'detach') else b


class Canvas:
    def __init__(self, w, h, bg=None):
        self.w, self.h = w, h
        self.s = skia.Surface.MakeRasterN32Premul(w, h)
        self.c = self.s.getCanvas()
        self.c.clear(col(bg) if bg else skia.ColorTRANSPARENT)

    def paint(self, color='#000000', a=1.0, stroke=None, blur=0, shader=None, cap=True, mode=None):
        p = skia.Paint(AntiAlias=True, Color=col(color, a))
        if stroke:
            p.setStyle(skia.Paint.kStroke_Style)
            p.setStrokeWidth(stroke)
            if cap:
                p.setStrokeCap(skia.Paint.kRound_Cap)
                p.setStrokeJoin(skia.Paint.kRound_Join)
        if blur:
            p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, blur))
        if shader:
            p.setShader(shader)
        if mode:
            p.setBlendMode(mode)
        return p

    def path(self, d):
        return svg_path(d) if isinstance(d, str) else d

    def draw(self, d, **k):
        self.c.drawPath(self.path(d), self.paint(**k))
        return self

    def rect(self, x, y, w, h, r=0, **k):
        self.c.drawRoundRect(skia.Rect.MakeXYWH(x, y, w, h), r, r, self.paint(**k))
        return self

    def oval(self, cx, cy, rx, ry, **k):
        self.c.drawOval(skia.Rect.MakeLTRB(cx - rx, cy - ry, cx + rx, cy + ry), self.paint(**k))
        return self

    def poly(self, pts, close=False, **k):
        p = skia.PathBuilder() if hasattr(skia, 'PathBuilder') else skia.Path()
        p.moveTo(*map(float, pts[0]))
        for q in pts[1:]:
            p.lineTo(*map(float, q))
        if close:
            p.close()
        p = p.detach() if hasattr(p, 'detach') else p
        self.c.drawPath(p, self.paint(**k))
        return self

    def taper(self, pts, widths, **k):
        """Nét cọ thon hai đầu theo danh sách bề rộng."""
        p, w = np.asarray(pts, float), np.asarray(widths, float)
        t = norm(np.gradient(p, axis=0))
        n = np.stack([-t[:, 1], t[:, 0]], 1) * w[:, None] / 2
        return self.poly(np.concatenate([p + n, (p - n)[::-1]]), close=True, **k)

    def lin(self, x0, y0, x1, y1, stops):
        return skia.GradientShader.MakeLinear([(x0, y0), (x1, y1)], [col(c, a) for _, c, a in stops], [s for s, _, _ in stops])

    def rad(self, cx, cy, r, stops):
        return skia.GradientShader.MakeRadial((cx, cy), r, [col(c, a) for _, c, a in stops], [s for s, _, _ in stops])

    def image(self, im, x, y, w, h, a=1.0):
        arr = np.asarray(im.convert('RGBA'))
        self.c.drawImageRect(skia.Image.fromarray(arr.copy(), colorType=skia.kRGBA_8888_ColorType), skia.Rect.MakeXYWH(x, y, w, h),
                             skia.SamplingOptions(skia.CubicResampler.Mitchell()), skia.Paint(AntiAlias=True, Alphaf=a))
        return self

    def pil(self):
        a = self.s.makeImageSnapshot().toarray(colorType=skia.kRGBA_8888_ColorType)
        return Image.fromarray(np.asarray(a), 'RGBA')

    def save(self, path, alpha=True, quality=92):
        im = self.pil()
        if not alpha:
            im = im.convert('RGB')
        im.save(path, 'WEBP', quality=quality, method=6, exact=True) if str(path).endswith('.webp') else im.save(path)
        return im
