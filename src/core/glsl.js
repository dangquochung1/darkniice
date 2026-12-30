// Các hàm GLSL dùng chung. Nhiễu tra từ một bảng 256x256 dựng sẵn: một lần tra thay cho hàng chục phép băm, nên dựng dày điểm ảnh vẫn nhẹ.
import * as THREE from 'three';

const table = (() => {
  const n = 256, r = new Uint8Array(n * n), d = new Uint8Array(n * n * 2); let s = 9301; for (let i = 0; i < r.length; i++) { s = (s * 16807) % 2147483647; r[i] = (s >> 8) & 255; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 2; d[i] = r[y * n + x]; d[i + 1] = r[((y + 17) % n) * n + ((x + 37) % n)]; }      // kênh G là lát kế tiếp, dùng cho nhiễu 3 chiều
  const t = new THREE.DataTexture(d, n, n, THREE.RGFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
})();
/** Thêm vào uniforms của mọi vật liệu có dùng NOISE. */
export const noiseUniform = { uNoiseT: { value: table } };

export const NOISE = /* glsl */`
uniform highp sampler2D uNoiseT;
float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return textureLod(uNoiseT, (i + f + .5) / 256., 0.).r; }
float vnoise3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); vec2 g = textureLod(uNoiseT, (i.xy + vec2(37., 17.) * i.z + f.xy + .5) / 256., 0.).rg; return mix(g.x, g.y, f.z); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= .5; } return s; }
float fbm3(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise3(p); p = p * 2.02 + 11.7; a *= .5; } return s; }
`;
