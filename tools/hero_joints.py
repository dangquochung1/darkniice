"""Khớp xương đo từ mesh (mét; cao 1.5m; Y lên; Z ra trước; X+ là bên trái nhân vật)."""
import numpy as np, math
V = lambda *a: np.array(a, float)
J = dict(hips=V(0, .820, .045), spine=V(0, .925, .045), chest=V(0, 1.045, .043), neck=V(0, 1.205, .030), head=V(0, 1.262, .026), arm=V(.122, 1.146, .034), fore=V(.268, 1.046, .034), hand=V(.408, .962, .040), thigh=V(.070, .765, .040), shin=V(.078, .425, .046), foot=V(.078, .092, .030), toe=V(.090, .026, .125))
BRAID = np.array([(.116, 1.285, .034), (.119, 1.225, .066), (.112, 1.165, .105), (.106, 1.105, .137), (.104, 1.045, .165), (.101, .985, .188), (.090, .930, .208), (.062, .850, .226)], float)
NHEM = 10; HEMY = (.820, .580, .360, .150); HEMR = ((.165, .120, .058), (.215, .205, .030), (.226, .212, .025), (.232, .200, .022))
def hand_frame(sg):
    """Cột: trục X, Y, Z của mô hình bàn tay trong không gian nhân vật."""
    d = (J['hand'] - J['fore']) * [sg, 1, 1]; d /= np.linalg.norm(d); d = d * [1, .75, 1]; d /= np.linalg.norm(d); pn = np.cross(d, V(0, 0, 1)) * sg; pn /= np.linalg.norm(pn); y = -pn; x = np.cross(y, d) if sg > 0 else np.cross(d, y); return np.stack([x, y, d], 1)
def skeleton():
    import girl_hand as gh; L = []; add = lambda n, a, b, p: L.append((n, np.array(a, float), np.array(b, float), p))
    add('hips', J['hips'], J['spine'], None); add('spine', J['spine'], J['chest'], 'hips'); add('chest', J['chest'], J['neck'], 'spine'); add('neck', J['neck'], J['head'], 'chest'); add('head', J['head'], J['head'] + [0, .238, 0], 'neck')
    for s, k in (('L', 1), ('R', -1)):
        m = lambda p: np.array(p, float) * [k, 1, 1]; a, e, w = m(J['arm']), m(J['fore']), m(J['hand']); add('clav' + s, m((.028, 1.172, .036)), a, 'chest'); add('arm' + s, a, e, 'clav' + s); add('fore' + s, e, w, 'arm' + s); T = hand_frame(k); P = lambda q: (np.array(q) * gh.SCALE) @ T.T + w; add('hand' + s, w, P((0, 0, .9)), 'fore' + s)
        for f, segs in gh.F.items(): add(f + '1' + s, P(segs[0][2]), P(segs[0][3]), 'hand' + s); add(f + '2' + s, P(segs[0][3]), P(segs[-1][3]), f + '1' + s)
        add('thigh' + s, m(J['thigh']), m(J['shin']), 'hips'); add('shin' + s, m(J['shin']), m(J['foot']), 'thigh' + s); add('foot' + s, m(J['foot']), m(J['toe']), 'shin' + s); add('toe' + s, m(J['toe']), m(J['toe'] + [.004, 0, .065]), 'foot' + s)
        add('sleeve' + s + 'A_0', m((.345, .985, .020)), m((.335, .830, -.062)), 'fore' + s); add('sleeve' + s + 'A_1', m((.335, .830, -.062)), m((.318, .650, -.165)), 'sleeve' + s + 'A_0'); add('sleeve' + s + 'B_0', m((.222, 1.050, .018)), m((.216, .905, -.060)), 'arm' + s); add('sleeve' + s + 'B_1', m((.216, .905, -.060)), m((.212, .735, -.150)), 'sleeve' + s + 'B_0')
        add('lock' + s + 'A_0', m((.108, 1.345, .058)), m((.114, 1.292, .064)), 'head'); add('lock' + s + 'A_1', m((.114, 1.292, .064)), m((.110, 1.232, .066)), 'lock' + s + 'A_0')
    add('lockB_0', (0, 1.330, -.090), (0, 1.285, -.095), 'head'); add('lockB_1', (0, 1.285, -.095), (0, 1.228, -.088), 'lockB_0')
    for i in range(NHEM):
        a = i / NHEM * 2 * math.pi; Q = [V(math.sin(a) * rx, y, math.cos(a) * rz + cz) for y, (rx, rz, cz) in zip(HEMY, HEMR)]
        for j in range(3): add(f'hem{chr(65 + i)}_{j}', Q[j], Q[j + 1], 'hips' if j == 0 else f'hem{chr(65 + i)}_{j - 1}')
    for j in range(len(BRAID) - 1): add(f'braid_{j}', BRAID[j], BRAID[j + 1], 'head' if j == 0 else f'braid_{j - 1}')
    return L
