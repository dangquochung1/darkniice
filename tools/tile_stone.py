"""Biến ảnh sân đá thành texture lặp kín: cắt theo mạch vữa, hòa mép bằng phần ảnh thừa ngoài khung cắt.
python tile_stone.py stone.png x0 y0 x1 y1 out.webp"""
import sys, numpy as np
from PIL import Image
src, x0, y0, x1, y1, out = sys.argv[1], *map(int, sys.argv[2:6]), sys.argv[6]; im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32); H, W = im.shape[:2]; w, h = x1 - x0, y1 - y0
fx, fy = min(46, W - x1), min(46, H - y1); a = im[y0:min(H, y1 + fy), x0:min(W, x1 + fx)].copy(); s = lambda n: (lambda t: t * t * (3 - 2 * t))(np.linspace(0, 1, n))
k = s(fx)[None, :, None]; a[:, :fx] = a[:, w:w + fx] * (1 - k) + a[:, :fx] * k; a = a[:, :w]; k = s(fy)[:, None, None]; a[:fy] = a[h:h + fy] * (1 - k) + a[:fy] * k; a = a[:h]
Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(out, quality=88, method=6); print(out, w, h)
