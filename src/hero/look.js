// Vật liệu kiểu tranh anime: bóng đổ hai tông ngả chàm, viền sáng ngược, viền nét mực.
import * as THREE from 'three';

const PARS = /* glsl */`
varying vec3 vViewPosition;
struct LambertMaterial { vec3 diffuseColor; float specularStrength; };
void RE_Direct_Lambert(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight){
  float s = smoothstep(-.10, .26, dot(geometryNormal, directLight.direction)); reflectedLight.directDiffuse += s * directLight.color * BRDF_Lambert(material.diffuseColor); }
void RE_IndirectDiffuse_Lambert(const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight){ reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert(material.diffuseColor); }
#define RE_Direct RE_Direct_Lambert
#define RE_IndirectDiffuse RE_IndirectDiffuse_Lambert`;

/** Lớp vải trong (váy lót, chân) bị đẩy lùi độ sâu theo số đo trong mô hình, nên không chọc ra trước lớp ngoài khi chạy. Giá trị âm đánh dấu lọn tóc rời: viền mực mảnh hơn. */
const LAYER = 'vec4 lz = projectionMatrix * vec4(mvPosition.xy, mvPosition.z - max(_layer, 0.), 1.); gl_Position.z = lz.z / lz.w * gl_Position.w;';
export const heroUniforms = { uRim: { value: new THREE.Color(.55, .80, .95) }, uRimK: { value: .55 }, uDis: { value: 0 }, uTimeH: { value: 0 }, uShadowed: { value: 0 }, uLift: { value: .03 } };
export function toonMaterial(o = {}) {
  const { layered, ...rest } = o, solid = !rest.transparent, m = new THREE.MeshLambertMaterial(rest); m.customProgramCacheKey = () => 'toon' + (layered ? 'L' : '') + (solid ? 'S' : ''); m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, heroUniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;' + (layered ? 'attribute float _layer;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;').replace('#include <project_vertex>', '#include <project_vertex>\n' + (layered ? LAYER : ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vObj; uniform vec3 uRim; uniform float uRimK, uDis, uTimeH, uShadowed, uLift;
      float hn(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float hv(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(hn(i), hn(i+vec3(1,0,0)), f.x), mix(hn(i+vec3(0,1,0)), hn(i+vec3(1,1,0)), f.x), f.y), mix(mix(hn(i+vec3(0,0,1)), hn(i+vec3(1,0,1)), f.x), mix(hn(i+vec3(0,1,1)), hn(i+vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <lights_lambert_pars_fragment>', PARS)
      .replace('#include <opaque_fragment>', /* glsl */`
        float nv = saturate(abs(dot(normalize(vViewPosition), normal))); float fr = pow(1. - nv, 3.6);
        // da: nhận theo tỉ lệ màu của texture, giữ hồng ấm dưới ánh trăng xanh
        float br = diffuseColor.b / max(diffuseColor.r, .001), sk = smoothstep(.42, .54, br) * smoothstep(.96, .84, br) * smoothstep(.22, .42, diffuseColor.r); outgoingLight *= mix(vec3(1.), vec3(1.07, .99, .93), sk); outgoingLight += diffuseColor.rgb * vec3(1.05, .95, .90) * sk * .045;
        outgoingLight += diffuseColor.rgb * uLift; outgoingLight += uRim * fr * uRimK * (.35 + .65 * saturate(normal.y * .6 + .5));
        float dn = hv(vObj * 16. + vec3(0., -uTimeH * 1.6, 0.)) * .65 + hv(vObj * 41.) * .35; if (dn < uDis * 1.15 - .08) discard; outgoingLight = mix(outgoingLight, vec3(.55,1.1,1.5), smoothstep(uDis * 1.15 + .10, uDis * 1.15 - .04, dn) * step(.002, uDis));
        outgoingLight = mix(outgoingLight, outgoingLight * vec3(.16,.20,.30) + vec3(.004,.008,.016), uShadowed);
        #include <opaque_fragment>
        ${solid ? 'gl_FragColor.a = 0.;' : ''}      // alpha 0 = nhân vật: bước chỉnh tông cuối chừa ra`);
  }; return m;
}

/** Viền nét: lớp vỏ lật mặt phồng theo pháp tuyến, dày đều theo khoảng cách nhìn. */
export function outlineMaterial(w = 1, layered = false) {
  return new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uW: { value: w }, uDis: heroUniforms.uDis, uC: { value: new THREE.Color(.012, .018, .040) } },
    vertexShader: /* glsl */`uniform float uW; varying vec3 vObj; ${layered ? 'attribute float _layer;' : ''}
      #include <common>
      #include <skinning_pars_vertex>
      void main(){ 
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vObj = position; vec4 mv = modelViewMatrix * vec4(transformed, 1.); vec3 n = normalize(normalMatrix * objectNormal); float d = -mv.z; float w = uW * clamp(d * .00120, .0010, .0085)${layered ? ' * (_layer < -.5 ? .30 : 1.)' : ''}; mv.xy += normalize(n.xy + 1e-5) * w * smoothstep(0., .5, length(n.xy)); mv.z -= .010 + d * .0012; gl_Position = projectionMatrix * mv; ${layered ? LAYER.replaceAll('mvPosition', 'mv') : ''} }`,
    fragmentShader: /* glsl */`uniform vec3 uC; uniform float uDis; varying vec3 vObj; void main(){ if (uDis > .02) discard; gl_FragColor = vec4(uC, 1.); }` });
}
