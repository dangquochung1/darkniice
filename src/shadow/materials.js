// "Chất bóng tối": đen chàm, vệt cọ, viền sáng xanh nhạt và mép tan thành khói như quái trong tranh.
import * as THREE from 'three';
import { FxMaterial, voidUniform } from '../core/grade.js';
import { NOISE } from '../core/glsl.js';

export const shared = { uTime: { value: 0 }, uSky: { value: new THREE.Vector3(.25, .8, -.55).normalize() }, ...voidUniform, uPaper: { value: 0 } };   // uVoid: đang ở trong vực tối, mọi thứ bóng tối cần viền sáng hơn để tách khỏi nền đen

const FRAG = NOISE + /* glsl */`
uniform float uTime, uDissolve, uSmoky, uFlash, uFade, uScale, uRimGain, uVoid, uBone, uNear, uPaper; uniform vec3 uInk, uRim, uSky;
varying vec3 vN, vV, vP, vW; varying float vAO, vNail, vDis;
#include <common>
#include <fog_pars_fragment>
float cover(float v){ return clamp(v / max(fwidth(v), 1e-4) + .5, 0., 1.); }
void main(){
  vec3 N = normalize(vN), V = normalize(vV); if (!gl_FrontFacing) N = -N;
  float ndv = clamp(dot(N, V), 0., 1.), f = 1. - ndv; vec3 q = vP * uScale;
  float body = vnoise3(q * 1.7 + vec3(0., -uTime * .10, 0.)) * .62 + vnoise3(q * 3.7 - 5.) * .38;
  vec3 wq = q * vec3(5.5, 2.4, 5.5) + vec3(uTime * .07, -uTime * .45, 0.); float wisps = vnoise3(wq) * .58 + vnoise3(wq * 2.1 + 7.) * .42;
  float near = mix(1., clamp((length(vV) - .55) / 1.15, 0., 1.), uNear) * uFade;      // mờ dần khi sát ống kính để không che khung hình
  // tan biến và mép sợi khói: bỏ theo mức phủ điểm ảnh nên mép sắc mà không răng cưa
  float cut = max(uDissolve, vDis) * 1.25 - .12, dv = wisps * .72 + body * .42 - cut, al = cover(dv);
  float burn = smoothstep(.10, .0, dv) * step(.001, uDissolve) * (1. - step(uDissolve, vDis));
  if (uSmoky > .001) al *= cover(wisps + .16 - smoothstep(.34, 1., f) * uSmoky);
  al *= near; if (al < .02) discard;
  // nét cọ dọc theo khối, chia tông cắt sắc như tranh
  float s1 = vnoise(vec2(q.x * 9. + q.z * 7., q.y * 1.6 + body * 2.)), s2 = vnoise(vec2(q.x * 23. - q.z * 19., q.y * 3.1)), brush = s1 * .6 + s2 * .4;
  float sky = pow(clamp(dot(N, uSky) * .5 + .5, 0., 1.), 2.4) * smoothstep(-.4, .7, vAO) * (gl_FrontFacing ? 1. : .12), lv = sky * (.50 + brush), aw = min(fwidth(lv), .10) + .012;
  vec3 c = uInk * .85; float lt = 1. - uVoid * .72;
  c = mix(c, uInk + vec3(.0045, .0125, .0215) * lt, smoothstep(.15 - aw, .15 + aw, lv));
  c = mix(c, uInk + vec3(.0125, .0330, .0550) * lt, smoothstep(.37 - aw, .37 + aw, lv));
  c = mix(c, uInk + vec3(.0280, .0660, .1000) * lt, smoothstep(.62 - aw, .62 + aw, lv) * .85);
  c *= mix(.40, 1., max(vAO, 0.));
  // móng tay xanh xám, sáng hơn da như trong tranh
  float nw = min(fwidth(vNail), .2) + .03, nail = smoothstep(.52 - nw, .52 + nw, vNail); c = mix(c, mix(vec3(.030, .066, .094) * (.55 + step(.5, brush) * .35 + sky * .9), vec3(.30, .36, .40) * (.42 + smoothstep(.40, .44, brush) * .34 + sky * .8) * mix(.35, 1., max(vAO, 0.)), uBone), nail); c *= 1. - .70 * smoothstep(.10, .34, vNail) * (1. - nail);
  // viền sáng mảnh, đứt nét như bút lông
  float e = f + (s2 - .5) * .13, ew = min(fwidth(e), .12) + .010, line = smoothstep(.80 - ew, .80 + ew, e) * smoothstep(.26, .50, s1 + sky * .5 + uVoid * .3) * (gl_FrontFacing ? 1. : .15);
  c += uRim * line * uRimGain * (.85 + uVoid * 1.5) * (1. - uPaper * .80) * smoothstep(.10, .75, vAO);
  c += vec3(.45, .95, 1.35) * burn * .9;
  c = mix(c, vec3(.75, .95, 1.1), uFlash);
  gl_FragColor = vec4(c, al);
  #include <fog_fragment>
}`;

const VERT = NOISE + /* glsl */`
uniform float uTime, uWobble, uScale, uSway, uTail; uniform vec3 uTether; varying vec3 vN, vV, vP, vW; varying float vAO, vNail, vDis;
#ifdef USE_AO_ATTR
attribute vec4 color;
#endif
#include <common>
#include <skinning_pars_vertex>
#include <fog_pars_vertex>
void main(){
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  vP = position;
  float w = fbm3(position * uScale * 1.4 + vec3(0., uTime * .35, uTime * .12)) - .5;
  transformed += objectNormal * w * uWobble;
  #ifdef USE_AO_ATTR
  transformed.y += color.b * uTail * .62; transformed.xz *= 1. - color.b * uTail * .30; transformed += uTether * pow(color.b, 1.45); transformed.y -= sin(color.b * 3.14159) * .10 * length(uTether);
  float lg = color.b * uSway; transformed.x += sin(uTime * 2.6 + position.y * 3.4 + position.x * 5.) * .20 * lg; transformed.z += cos(uTime * 2.1 + position.y * 2.9 + position.x * 7.) * .22 * lg;
  #endif
  #include <skinning_vertex>
  vN = normalize(normalMatrix * objectNormal);
  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.); vV = -mvPosition.xyz; vW = (modelMatrix * vec4(transformed, 1.)).xyz;
  vAO = 1.; vNail = 0.; vDis = 0.;
  #ifdef USE_AO_ATTR
  vAO = color.r; vNail = color.g;
  #endif
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

// Cánh tay là một ống uốn theo đường Bezier từ chỗ neo (thân quái, tường, bóng địch...) tới cổ tay.
const ARM_VERT = NOISE + /* glsl */`
uniform float uTime, uR0, uR1, uSeed, uLen; uniform vec3 uP0, uP1, uP2, uP3, uUp;
varying vec3 vN, vV, vP, vW; varying float vAO, vNail, vDis;
#include <common>
#include <fog_pars_vertex>
void main(){
  float t = position.z, s = 1. - t;
  vec3 c = uP0*(s*s*s) + uP1*(3.*s*s*t) + uP2*(3.*s*t*t) + uP3*(t*t*t);
  vec3 T = normalize((uP1-uP0)*(3.*s*s) + (uP2-uP1)*(6.*s*t) + (uP3-uP2)*(3.*t*t) + vec3(1e-5));
  vec3 X = cross(uUp, T); X = length(X) < .05 ? normalize(cross(vec3(.3,.1,1.), T)) : normalize(X); vec3 Y = cross(T, X);
  float L = t * uLen; float n = vnoise(vec2(L * 1.6 + uSeed, uTime * .35 + uSeed)) - .5, n2 = vnoise(vec2(L * 4.7 - uSeed, uTime * .6)) - .5;
  float r = mix(uR0, uR1, 1. - pow(s, 1.5)) * (1. + (.34 * n + .16 * n2) * smoothstep(1., .82, t) + .16 * sin(t * 3.14159));
  vec2 e = vec2(1.12, .90); vec3 o = X * position.x * e.x + Y * position.y * e.y;
  vec3 p = c + o * r; p += (X * sin(uTime * 1.9 + L * 1.7 + uSeed) + Y * cos(uTime * 1.5 + L * 1.3)) * uR1 * .22 * sin(t * 3.14159);
  vec3 nn = normalize(X * position.x * e.y + Y * position.y * e.x);
  vP = vec3(position.x * .32, L * .55, position.y * .32) + uSeed; vAO = min(mix(-.72, 1., smoothstep(.08, .72, t)), mix(1., -.3, smoothstep(.50, .88, abs(dot(T, normalize(cameraPosition - p))))));      // gốc tay và đoạn nhìn dọc ống thì tối hẳn vNail = 0.; vDis = smoothstep(.16, 0., t) * .85;
  vN = normalize(mat3(viewMatrix) * nn); vec4 mvPosition = viewMatrix * vec4(p, 1.); vV = -mvPosition.xyz; vW = p; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
export function armMaterial(o = {}) {
  const m = shadowMaterial(o); m.vertexShader = ARM_VERT;
  Object.assign(m.uniforms, { uP0: { value: new THREE.Vector3() }, uP1: { value: new THREE.Vector3() }, uP2: { value: new THREE.Vector3() }, uP3: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uR0: { value: .5 }, uR1: { value: .22 }, uSeed: { value: Math.random() * 50 }, uLen: { value: 3 } });
  return m;
}

export function shadowMaterial(o = {}) {
  const m = new FxMaterial({
    vertexShader: VERT, fragmentShader: FRAG, fog: true, alphaToCoverage: true, side: o.side ?? THREE.FrontSide,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: shared.uTime, uSky: shared.uSky, uVoid: shared.uVoid,
      uDissolve: { value: o.dissolve ?? 0 }, uSmoky: { value: o.smoky ?? 0 }, uFlash: { value: 0 }, uFade: { value: 1 }, uWobble: { value: o.wobble ?? 0 }, uSway: { value: o.sway ?? 0 }, uTail: { value: 0 }, uTether: { value: new THREE.Vector3() }, uScale: { value: o.scale ?? 1 }, uRimGain: { value: o.rim ?? .55 }, uBone: { value: o.bone ?? 0 }, uNear: { value: o.near ?? 1 }, uPaper: shared.uPaper,
      uInk: { value: new THREE.Color(o.ink ?? 0x000000).setRGB(...(o.inkRGB ?? [.0075, .0125, .024])) }, uRim: { value: new THREE.Color().setRGB(...(o.rimRGB ?? [.42, .70, .86])) },
    },
  });
  if (o.ao) m.defines = { USE_AO_ATTR: 1 };
  return m;
}
