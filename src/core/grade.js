// Chỉnh sáng ngay trong từng vật liệu, trước khi card đồ họa khử răng cưa.
// Nhờ vậy điểm ảnh ở mép (nửa nền sáng, nửa viền mực) được trộn trên màu đã hiển thị, nên nét tối trên nền sáng mượt và mảnh đúng cỡ.
// Màu ghi ra đã mã hóa sRGB; phần vượt 1 vẫn giữ lại để làm quầng sáng.
import * as THREE from 'three';
import { noiseUniform } from './glsl.js';

export const GRADE = /* glsl */`
vec3 toS(vec3 c){ c = max(c, 0.); vec3 k = min(c, 1.); return mix(k * 12.92, 1.055 * pow(k, vec3(1. / 2.4)) - .055, step(.0031308, k)) + (c - k) * .35; }
vec3 grade(vec3 x){
  if (!(dot(x, x) < 1e6)) x = vec3(0.);
  vec3 o = max(x - 1., 0.); x *= 1.02;
  vec3 c = clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.);
  float g = dot(c, vec3(.299, .587, .114)); c = mix(vec3(g), c, 1.06);
  c = mix(c, c * vec3(.86, .97, 1.10) + vec3(.004, .010, .022), .6);                // vùng tối ngả chàm
  // vùng xám về dải xanh thép đo từ tranh gốc; tông ấm và màu đã đậm thì giữ nguyên
  g = dot(c, vec3(.299, .587, .114)); float tn = sqrt(clamp(g, 0., 1.)); vec3 st = vec3(.30 + .58 * tn, 0., 2.35 - 1.42 * tn); st.g = (1. - .299 * st.r - .114 * st.b) / .587;
  float hi = max(c.r, max(c.g, c.b)), sa = (hi - min(c.r, min(c.g, c.b))) / (hi + 1e-4), warm = smoothstep(0., .10, (c.r - c.b) / (hi + 1e-4));
  c = mix(c, g * st, .55 * clamp(1. - sa / ((st.b - st.r) / st.b), 0., 1.) * (1. - warm));
  return toS(max(c, 0.)) + o * .30;
}`;

// vật liệu dựng sẵn của three.js: chèn vào đúng chỗ nó gọi bước tone mapping
THREE.ShaderChunk.common = THREE.ShaderChunk.common + GRADE;
THREE.ShaderChunk.tonemapping_fragment = 'gl_FragColor.rgb = grade(gl_FragColor.rgb);';

/** 0 ngoài sân, 1 khi ở trong vực tối: bỏ phần nâng sáng của vùng tối để màu đen ra đen thật. */
export const voidUniform = { uVoid: { value: 0 } };

/** ShaderMaterial của game: tự thêm bước ghi màu cuối vào cuối hàm main. raw: màu trong shader đã là màu hiển thị, giữ nguyên. */
export class FxMaterial extends THREE.ShaderMaterial {
  constructor({ raw = false, ...o }) { const f = o.fragmentShader, i = f.lastIndexOf('}'); super({ ...o, uniforms: { ...o.uniforms, ...noiseUniform, ...voidUniform }, fragmentShader: (f.includes('#include <common>') ? '' : GRADE) + (/uniform [^;]*\buVoid\b/.test(f) ? '' : 'uniform float uVoid;\n') + f.slice(0, i) + (raw ? '' : '\n  gl_FragColor.rgb = grade(gl_FragColor.rgb); gl_FragColor.rgb = max(gl_FragColor.rgb - uVoid * vec3(.028, .058, .088), 0.);') + '\n}' }); }
}
