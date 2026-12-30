"""Nén models/*.glb rồi gói thành assets/models/*.json cho trang web.
Vì sao: trang chia sẻ công khai không phát file .glb cho người ngoài, còn .json thì có.
Cách nén: pháp tuyến 8 bit, UV 16 bit, trọng số xương 8 bit, chỉ số 16 bit khi đủ chỗ. Vị trí đỉnh giữ nguyên.
Chạy: python tools/pack_models.py            (chỉ cần numpy)
"""
import base64, glob, json, os, struct, sys
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TYPES = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
CODES = {np.dtype(v): k for k, v in TYPES.items()}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read_glb(path):
    raw = open(path, 'rb').read()
    n = struct.unpack('<I', raw[12:16])[0]
    doc = json.loads(raw[20:20 + n])
    return doc, raw[20 + n + 8:]


def fetch(doc, blob, i):
    a = doc['accessors'][i]; bv = doc['bufferViews'][a['bufferView']]
    dt = np.dtype(TYPES[a['componentType']]); w = WIDTH[a['type']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0); stride = bv.get('byteStride') or dt.itemsize * w
    if stride == dt.itemsize * w:
        return np.frombuffer(blob, dt, a['count'] * w, off).reshape(a['count'], w)
    rows = [np.frombuffer(blob, dt, w, off + k * stride) for k in range(a['count'])]
    return np.stack(rows)


def weights8(w):
    """Trọng số về 8 bit mà tổng vẫn đúng 255, để da không bị co kéo."""
    w = w.astype(np.float64); w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    q = np.floor(w * 255); rest = (255 - q.sum(1)).astype(int); order = np.argsort(-(w * 255 - q), axis=1)
    for k in range(4):
        m = rest > k; q[np.nonzero(m)[0], order[m, k]] += 1
    return q.astype(np.uint8)


def pack(path):
    doc, blob = read_glb(path); role = {}
    for mesh in doc['meshes']:
        for p in mesh['primitives']:
            role[p['indices']] = 'INDEX'
            for name, i in p['attributes'].items(): role[i] = name
    out, views = bytearray(), []
    for i, a in enumerate(doc['accessors']):
        x = fetch(doc, blob, i); r = role.get(i, ''); norm = a.get('normalized', False); stride = None; target = 34962
        if r in ('NORMAL', '_ON'):
            q = np.rint(np.clip(x, -1, 1) * 127).astype(np.int8); x = np.concatenate([q, np.zeros((len(q), 1), np.int8)], 1); norm, stride = True, 4
        elif r == 'TEXCOORD_0' and x.dtype == np.float32 and x.min() >= 0 and x.max() <= 1:
            x = np.rint(x * 65535).astype(np.uint16); norm = True
        elif r == 'WEIGHTS_0' and x.dtype == np.float32:
            x = weights8(x); norm = True
        elif r == 'COLOR_0' and x.dtype == np.float32:
            x = np.rint(np.clip(x, 0, 1) * 65535).astype(np.uint16); norm = True
        elif r == 'INDEX':
            target = 34963
            if x.max() < 65535: x = x.astype(np.uint16)
        elif not r:
            target = None
        while len(out) % 4: out.append(0)
        v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': x.nbytes}
        if stride: v['byteStride'] = stride
        if target: v['target'] = target
        out += x.tobytes(); views.append(v)
        a.update(bufferView=i, componentType=CODES[x.dtype]); a.pop('byteOffset', None)
        if norm: a['normalized'] = True
        if r in ('NORMAL', '_ON'): a.pop('min', None); a.pop('max', None)
    while len(out) % 4: out.append(0)
    doc['bufferViews'] = views; doc['buffers'] = [{'byteLength': len(out)}]
    for k in ('extensionsUsed', 'extensionsRequired'): doc[k] = sorted(set(doc.get(k, [])) | {'KHR_mesh_quantization'})
    js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    return b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(out)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(out)) + b'BIN\0' + bytes(out)


if __name__ == '__main__':
    src = sys.argv[1:] or sorted(glob.glob(os.path.join(ROOT, 'models', '*.glb'))); dst = os.path.join(ROOT, 'assets', 'models'); os.makedirs(dst, exist_ok=True)
    for f in src:
        glb = pack(f); name = os.path.splitext(os.path.basename(f))[0]; o = os.path.join(dst, name + '.json')
        with open(o, 'w') as h: json.dump({'glb': base64.b64encode(glb).decode()}, h)
        print(f'{name}: {os.path.getsize(f) / 1e6:.2f} MB -> {len(glb) / 1e6:.2f} MB, file json {os.path.getsize(o) / 1e6:.2f} MB')
