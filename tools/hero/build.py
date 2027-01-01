"""Dựng cô bé: python tools/hero/build.py <AvatarSample_A.vrm> [--no-ao] [--no-tex] [--out thư mục]
Cần Python có bpy (nướng bóng kẽ), numpy, scipy, skia-python, fast-simplification, scikit-image. Ra models/hero.glb và assets/tex/*.webp.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np

import hair
import hand
import head
import joints as R
import outfit
import paint
from core import merge, write_glb

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def character(vrm):
    sk = R.skeleton(hand.joints)
    parts, _ = head.load(vrm)
    face, ears, skull = parts['face'], parts['ears'], parts['skull']
    pts = np.concatenate([face.P[face.P[:, 1] > 1.262], skull.P, ears.P * [.94, 1, 1]])
    head.soften(face, skull)
    for m in (face, ears):
        m.UV = m.UV * [.5, 1]
    skull.UV = np.tile([.25, .04], (len(skull.P), 1))
    skull.morph = {}
    eyes = []
    for n in ('mouth', 'white', 'iris', 'shine', 'line', 'brow'):
        parts[n].UV = paint.eye_uv(parts[n].UV, n)
        eyes.append(parts[n])
    nk = head.neck()
    (x0, y0), (x1, y1) = paint.NECK_CELL
    nk.UV = np.stack([x0 + (x1 - x0) * nk.UV[:, 0], y0 + (y1 - y0) * nk.UV[:, 1]], 1)
    ms = outfit.build() + hair.build(pts) + hand.build() + [nk]
    g = {}
    for m in ms:
        g.setdefault(m.mat, []).append(m)
    out = [('Face', merge([face, ears, skull], 'face')), ('Eyes', merge(eyes, 'eyes'))] + [(k.capitalize(), merge(v, k)) for k, v in g.items()]
    return sk, out


if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    out = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else None
    glb = os.path.join(out, 'hero.glb') if out else os.path.join(ROOT, 'models', 'hero.glb')
    if '--no-tex' not in sys.argv:
        paint.all_textures(os.path.join(out, 'tex') if out else os.path.join(ROOT, 'assets', 'tex'))
    sk, ms = character(a[0])
    if '--no-ao' not in sys.argv:
        import ao
        ao.bake(ms, dist=.085, samples=40, strength=.80)
    tri, size = write_glb(glb, sk, ms)
    for n, m in ms:
        print(f'{n:8s} {len(m.P):6d} đỉnh {len(m.I):6d} tam giác')
    print(f'tổng {tri} tam giác, {size / 1e6:.2f} MB, {len(sk)} xương -> {glb}')
