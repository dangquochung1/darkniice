// Vật liệu anime của cô bé: hai tông sáng tối dứt khoát có màu bóng riêng cho từng chất liệu, vệt sáng trên tóc, viền nét mảnh.
// Vẽ thẳng ra màu cuối, không qua sương mù hay chỉnh tông, nên hoa văn và nét viền giữ nguyên độ sắc.
// Kênh _data của mỗi đỉnh: r bóng kẽ, g độ dày viền, b độ bóng, a độ lùi sâu (lớp vải trong) hoặc số hiệu lọn tóc.
import * as THREE from 'three';
import '../core/grade.js';
import { noiseUniform } from '../core/glsl.js';

export const heroUniforms = {
  ...noiseUniform,
  uTimeH: { value: 0 }, uKey: { value: new THREE.Vector3(-.42, .60, .68).normalize() }, uMoonV: { value: new THREE.Vector3(.2, .4, -.9).normalize() }, uTint: { value: new THREE.Color(.965, .985, 1.03) },
  uDis: { value: 0 }, uDark: { value: 0 }, uFoot: { value: 0 }, uNight: { value: 0 }, uFlashH: { value: 0 }, uOutline: { value: 1 }, uClipY: { value: -99 },
};

const D = THREE.DoubleSide;
/** Màu bóng nhân vào màu gốc: shade là mảng tối, shade2 là mảng tối sâu. line: màu và độ dày viền (pixel ở màn hình cao 1080). */
export const LOOK = {
  face: { map: 'skin', shade: [.88, .79, .90], shade2: [.74, .64, .82], thr: .38, soft: .03, ao: .55, rim: 0, order: 0, line: { color: 0x5a4f7c, width: 1.15 } },
  skin: { map: 'skin', shade: [.85, .76, .89], shade2: [.70, .60, .80], thr: .46, soft: .035, ao: .5, rim: .10, line: { color: 0x5a4f7c, width: 1.2 } },
  eyes: { map: 'eyes', shade: [.93, .90, .96], shade2: [.88, .84, .93], thr: .3, ao: 0, rim: 0, blend: true, order: 1 },
  hair: { map: 'hair', kind: 'hair', shade: [.68, .74, .88], shade2: [.46, .53, .76], thr: .50, soft: .05, ao: .85, rim: .40, rimCol: [.80, .92, 1], spec: .75, specCol: [.96, .99, 1], order: 2, line: { color: 0x323a66, width: 1.25 } },
  haori: { map: 'haori', shade: [.66, .70, .86], shade2: [.42, .46, .66], thr: .48, soft: .045, ao: .65, rim: .30, rimCol: [.42, .60, .92], spec: .05, gloss: 9, specSoft: .3, specCol: [.30, .42, .66], line: { color: 0x050818, width: 1.6 } },
  lining: { color: 0x17314a, shade: [.62, .68, .84], shade2: [.36, .42, .60], thr: .48, soft: .05, ao: .9, rim: .12, line: { color: 0x050818, width: 1.2 } },
  kimono: { map: 'silk', side: D, shade: [.66, .72, .82], shade2: [.42, .48, .64], thr: .48, soft: .045, ao: .7, rim: .22, rimCol: [.42, .78, .86], spec: .08, gloss: 11, specSoft: .3, specCol: [.42, .72, .78], line: { color: 0x04121a, width: 1.5 } },
  obi: { map: 'silk', side: D, shade: [.70, .70, .80], shade2: [.46, .46, .60], thr: .47, soft: .045, ao: .6, rim: .16, rimCol: [.70, .66, .70], spec: .10, gloss: 14, specSoft: .25, specCol: [.70, .60, .46], line: { color: 0x050508, width: 1.4 } },
  white: { map: 'silk', side: D, shade: [.80, .83, .94], shade2: [.58, .63, .83], thr: .50, soft: .045, ao: .8, rim: .10, line: { color: 0x2c3357, width: 1.35 } },
  cord: { map: 'silk', side: D, shade: [.78, .64, .72], shade2: [.54, .40, .54], thr: .47, soft: .045, ao: .6, rim: .12, line: { color: 0x2a0c14, width: 1.3 } },
  zori: { map: 'silk', side: D, shade: [.70, .62, .74], shade2: [.44, .38, .54], thr: .46, soft: .05, ao: .5, rim: .18, spec: .25, gloss: 22, specSoft: .2, specCol: [.80, .62, .62], line: { color: 0x0c0608, width: 1.4 } },
  ribbon: { map: 'silk', side: D, shade: [.66, .70, .84], shade2: [.42, .46, .64], thr: .48, soft: .045, rim: .2, line: { color: 0x050818, width: 1.2 } },
};

const NOISE = /* glsl */`
uniform highp sampler2D uNoiseT;
float tN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 g = textureLod(uNoiseT, (i.xy + vec2(37., 17.) * i.z + f.xy + .5) / 256., 0.).rg; return mix(g.x, g.y, f.z); }
// phần tan biến: bỏ điểm ảnh đã tan, trả về mép cháy
float melt(vec3 w, float k){ if (k <= .004) return 0.; float n = tN(w * 9. - vec3(0., uTimeH * 1.4, 0.)) * .62 + tN(w * 23.) * .38, d = n - k * 1.18 + .06; if (d < 0.) discard; return 1. - smoothstep(0., .09, d); }
// bóng đêm dâng từ chân lên phủ kín người
float nightAt(vec3 w){ if (uNight <= 0.) return 0.; float h = w.y - uFoot + (tN(w * vec3(7., 3., 7.) - vec3(0., uTimeH * .9, 0.)) - .5) * .34; return smoothstep(.05, -.05, h - uNight * 1.95 + .20); }`;

const PARS = /* glsl */`
varying vec3 vViewPosition; varying vec4 vData; varying vec3 vWp;
uniform float uTimeH, uDis, uDark, uFoot, uNight, uFlashH, uClipY; uniform vec3 uKey, uMoonV, uTint, uShade, uShade2, uRimCol, uSpecCol;
uniform float uThr, uSoft, uThr2, uSoft2, uAo, uRim, uSpec, uGloss, uSpecSoft;
struct ToonMaterial { vec3 diffuseColor; };
void RE_Direct_Toon(const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 c, const in ToonMaterial m, inout ReflectedLight r){}
void RE_IndirectDiffuse_Toon(const in vec3 irradiance, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 c, const in ToonMaterial m, inout ReflectedLight r){}
#define RE_Direct RE_Direct_Toon
#define RE_IndirectDiffuse RE_IndirectDiffuse_Toon
${NOISE}`;

const MAIN = /* glsl */`
  if (vWp.y < uClipY) discard;
  float edge = melt(vWp, uDis), nt = nightAt(vWp);
  vec3 V = normalize(vViewPosition), Nn = normalize(normal);
  float ndl = dot(Nn, uKey) * .5 + .5, k = ndl - (1. - vData.r) * uAo;
  float lit = smoothstep(uThr - uSoft, uThr + uSoft, k), mid = smoothstep(uThr2 - uSoft2, uThr2 + uSoft2, k);
  vec3 base = diffuseColor.rgb; float NdV0 = dot(Nn, V);
  vec3 outgoingLight = base * mix(uShade2, mix(uShade, vec3(1.), lit), mid);
  #if defined(TOON_HAIR)
    // vòng sáng trên tóc: dải theo pháp tuyến, mép răng cưa theo từng lọn
    float zig = abs(fract(vMapUv.x * 3. + vData.a * 7.) - .5) * 2.;
    float hy = dot(Nn, normalize(uKey + V * 1.6 + vec3(0., .18, 0.))), band = smoothstep(.955 - zig * .05, .985 - zig * .03, hy);
    outgoingLight = mix(outgoingLight, uSpecCol, band * uSpec * lit * vData.b);
  #else
    float sp = pow(max(dot(Nn, normalize(uKey + V)), 0.), uGloss); sp = smoothstep(.5 - uSpecSoft, .5 + uSpecSoft, sp) * uSpec * vData.b * mix(.25, 1., lit);
    outgoingLight = mix(outgoingLight, uSpecCol, sp);
  #endif
  // viền sáng, mạnh ở phía quay về mặt trăng
  float fr = pow(1. - min(abs(NdV0), 1.), 3.), moon = .25 + .75 * smoothstep(-.25, .55, dot(Nn, uMoonV));
  outgoingLight += uRimCol * smoothstep(.26, .60, fr) * uRim * moon * mix(.55, 1., lit) * vData.r;
  outgoingLight *= uTint * mix(vec3(1.), vec3(.34, .40, .56), uDark);
  // thân bóng đêm: đen tuyền, chỉ còn vệt sáng lạnh ở mép và vài nét gợi khối
  float nfr = smoothstep(.30, .52, fr) * (.35 + .65 * moon), fold = smoothstep(uThr + .16, uThr + .20, k) * .5;
  vec3 ink = vec3(.0035, .0055, .012) + vec3(.012, .022, .042) * fold + vec3(.10, .19, .30) * nfr;
  outgoingLight = mix(outgoingLight, ink, nt); outgoingLight = mix(outgoingLight, vec3(.30, .62, .95), nt * (1. - nt) * 2.4 * step(uNight, .985));
  outgoingLight = mix(outgoingLight, vec3(.80, .93, 1.), uFlashH);
  outgoingLight = mix(outgoingLight, vec3(.42, .78, 1.05), edge);
`;

const DEF = { color: 0xffffff, map: null, side: THREE.FrontSide, depthWrite: true, shade: [.80, .74, .86], shade2: [.60, .55, .72], thr: .48, soft: .04, thr2: .24, soft2: .10, ao: .55, rim: .10, rimCol: [.72, .86, 1], spec: 0, specCol: [1, 1, 1], gloss: 40, specSoft: .12, kind: '', blend: false };

// Trộn alpha nhưng vẫn nằm trong lượt vẽ vật đặc, để mắt vẽ trước tóc.
function blendOpaque(m) { m.transparent = false; m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; }

const PULL = '.075';     // lớp vải trong lùi độ sâu tối đa chừng này mét, không đổi vị trí trên màn hình
export function toonMaterial(opts = {}) {
  const o = { ...DEF, ...opts }, m = new THREE.MeshToonMaterial({ color: o.color, map: o.map, side: o.side, depthWrite: o.depthWrite, fog: false, vertexColors: !!o.vertexColors }); if (o.blend) blendOpaque(m); m.toneMapped = false;
  const v3 = (a) => ({ value: new THREE.Vector3(...a) }), f = (value) => ({ value }), noData = o.noData;
  const u = { ...heroUniforms, ...(o.free ? { uNight: f(0), uDis: heroUniforms.uDis } : {}), uShade: v3(o.shade), uShade2: v3(o.shade2), uRimCol: v3(o.rimCol), uSpecCol: v3(o.specCol), uThr: f(o.thr), uSoft: f(o.soft), uThr2: f(o.thr2), uSoft2: f(o.soft2), uAo: f(o.ao), uRim: f(o.rim), uSpec: f(o.spec), uGloss: f(o.gloss), uSpecSoft: f(o.specSoft) };
  m.userData.u = u; if (o.kind) m.defines = { ...m.defines, ['TOON_' + o.kind.toUpperCase()]: 1 }; m.customProgramCacheKey = () => 'toon' + o.kind + (o.blend ? 'b' : '') + (noData ? 'n' : '') + (o.free ? 'f' : '');
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('varying vec3 vViewPosition;', `varying vec3 vViewPosition;\n${noData ? '' : 'attribute vec4 _data;'}\nvarying vec4 vData; varying vec3 vWp;`).replace('#include <uv_vertex>', `#include <uv_vertex>\nvData = ${noData ? 'vec4(1., 1., 1., 0.)' : '_data'};`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.)).xyz;${noData || o.kind === 'hair' ? '' : `\nif (_data.a > 0.) { mvPosition.xyz *= 1. + _data.a * ${PULL} / max(-mvPosition.z, .3); gl_Position = projectionMatrix * mvPosition; }`}`);
    s.fragmentShader = s.fragmentShader.replace('#include <lights_toon_pars_fragment>', PARS).replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;', MAIN).replace('#include <tonemapping_fragment>', `gl_FragColor.rgb = toS(gl_FragColor.rgb);${o.free ? ' gl_FragColor.a = 2.;' : ''}`);
    if (!s.fragmentShader.includes('float edge = melt(') || !s.fragmentShader.includes('toS(gl_FragColor.rgb)')) throw new Error('toon: three.js đổi mã shader, không chèn được');
  };
  return m;
}

/** Viền nét: vỏ lật mặt phồng theo pháp tuyến. width tính theo pixel ở màn hình cao 1080, chặn trên để nhìn xa không dày cục. */
export function outlineMaterial({ color = 0x0a0f24, width = 1.4, smooth = false, hair = false, noData = false, free = false } = {}) {
  const c = new THREE.Color(color); return new THREE.ShaderMaterial({
    side: THREE.BackSide, defines: smooth ? { USE_ON: 1 } : {}, uniforms: { ...heroUniforms, ...(free ? { uNight: { value: 0 } } : {}), uC: { value: c }, uW: { value: width }, uHair: { value: hair ? 1 : 0 } },
    vertexShader: /* glsl */`
      #include <common>
      #include <morphtarget_pars_vertex>
      #include <skinning_pars_vertex>
      ${noData ? 'const vec4 _data = vec4(1., 1., 1., 0.);' : 'attribute vec4 _data;'}
      #ifdef USE_ON
      attribute vec3 _on;
      #endif
      uniform float uW, uOutline, uHair; varying vec3 vWp;
      void main(){
        #include <beginnormal_vertex>
        #ifdef USE_ON
        objectNormal = _on;
        #endif
        #include <morphnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        #include <skinning_vertex>
        #include <project_vertex>
        vWp = (modelMatrix * vec4(transformed, 1.)).xyz;
        float w = min(-mvPosition.z * uW * 1.85e-3 / projectionMatrix[1][1], .0050) * _data.g * uOutline;
        mvPosition.xyz += normalize(normalMatrix * objectNormal) * w;
        mvPosition.xyz += normalize(mvPosition.xyz) * (uHair > .5 ? 0. : _data.a * ${PULL});
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      uniform vec3 uC, uTint; uniform float uTimeH, uDis, uFoot, uNight, uClipY, uDark, uFlashH; varying vec3 vWp;
      ${NOISE}
      void main(){ if (vWp.y < uClipY) discard; float e = melt(vWp, uDis), nt = nightAt(vWp); vec3 c = mix(uC * uTint, vec3(.055, .105, .175), nt); gl_FragColor = vec4(toS(mix(mix(c, vec3(.80, .93, 1.), uFlashH), vec3(.42, .78, 1.05), e)), 1.); }`,
  });
}

/** Gắn vật liệu và viền cho cả cây mô hình theo tên vật liệu trong GLB. */
export function dress(root, texs, look = LOOK) {
  const mats = {}, meshes = [], outlines = []; root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const m of meshes) {
    const name = m.material.name, L = look[name] || {}; mats[name] ||= toonMaterial({ ...L, map: L.map ? texs[L.map] ?? null : null }); m.userData.look = name;
    m.material = mats[name]; m.castShadow = !L.blend && name !== 'face'; m.receiveShadow = false; m.frustumCulled = false; m.renderOrder = L.order ?? 3;
    if (L.line) {
      const om = outlineMaterial({ ...L.line, smooth: !!m.geometry.attributes._on, hair: L.kind === 'hair' }), o = m.isSkinnedMesh ? new THREE.SkinnedMesh(m.geometry, om) : new THREE.Mesh(m.geometry, om); if (m.isSkinnedMesh) o.bind(m.skeleton, m.bindMatrix); if (m.morphTargetInfluences) { o.morphTargetInfluences = m.morphTargetInfluences; o.morphTargetDictionary = m.morphTargetDictionary; }
      o.frustumCulled = false; o.renderOrder = m.renderOrder; o.name = m.name + '_line'; m.parent.add(o); outlines.push(o);
    }
  }
  const morphs = {}; for (const m of meshes) for (const [k, i] of Object.entries(m.morphTargetDictionary || {})) (morphs[k] ||= []).push([m.morphTargetInfluences, i]);
  return { meshes, outlines, mats, morphs, setMorph(n, v) { for (const [a, i] of morphs[n] || []) a[i] = v; } };
}
