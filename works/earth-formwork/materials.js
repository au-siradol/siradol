/* Earth, concrete and the wireframe, drawn from noise in the shader so that no picture files are needed. Lengths in metres. */
(function (root) {
'use strict';
const NOISE = `
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
uniform float uHeap;
// layers of the ground: dark topsoil, then brown, ochre and grey-tan, with uneven borders
vec3 earth(vec3 p){
  float h = p.y + (vn(p * vec3(.55, .2, .55)) - .5) * .5 + (vn(p * vec3(3., 1., 3.)) - .5) * .09;
  vec3 c = lin(vec3(.66, .60, .52));
  c = mix(c, lin(vec3(.72, .61, .46)), smoothstep(1.15, 1.25, h));
  c = mix(c, lin(vec3(.62, .50, .37)), smoothstep(2.25, 2.38, h));
  c = mix(c, lin(vec3(.45, .37, .29)), smoothstep(3.42, 3.52, h));
  c = mix(c, lin(vec3(.60, .49, .37)), uHeap);
  c *= .93 + .14 * vn(vec3(p.x * .8, h * 16., p.z * .8)) * (1. - uHeap);
  float g = vn(p * 26.), k = vn(p * 75.);
  c *= .80 + .22 * g + .20 * k;
  float stone = smoothstep(.84, .89, vn(p * 11. + 4.)) * smoothstep(.35, .7, vn(p * 1.3));
  c = mix(c, lin(vec3(.74, .71, .66)), stone * .4);
  return c;
}`;

// adds a colour and a bump made from world position to three's standard material
function dress(mat, uniforms, colour, bump, rough, low) {
  mat.customProgramCacheKey = () => colour + low;   // earth and concrete are different programs
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; attribute vec2 info; varying vec2 vI;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz; vI = info;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec2 vI;\n${NOISE}\n${colour}\n${bump}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = paint(vW, vI);')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = ${rough};`)
      .replace('#include <normal_fragment_maps>', low ? '#include <normal_fragment_maps>' : `#include <normal_fragment_maps>
        { float e = .012, b = relief(vW); vec3 g = vec3(relief(vW + vec3(e,0,0)) - b, relief(vW + vec3(0,e,0)) - b, relief(vW + vec3(0,0,e)) - b) / e;
          float fade = 1. / (1. + .0016 * dot(vViewPosition, vViewPosition));
          normal = normalize(normal - (viewMatrix * vec4(g, 0.)).xyz * fade); }`);
  };
  return mat;
}
function make(THREE, low) {
  const zero = { value: 0 }, one = { value: 1 };
  const u = { cure: { value: 0 }, skin: { value: 1 }, use: { value: 0 } };
  const soil = heap => dress(new THREE.MeshStandardMaterial({ roughness: 1 }), { uHeap: heap ? one : zero },
    'vec3 paint(vec3 p, vec2 i){ return earth(p); }', 'float relief(vec3 p){ return .030 * vn(p * 14.) + .012 * vn(p * 42.); }', '1.', low);
  const concrete = dress(new THREE.MeshStandardMaterial({ roughness: .9 }), { uHeap: one, uCure: u.cure, uSkin: u.skin, uUse: u.use },
    `uniform float uCure, uSkin, uUse;
    float caked(vec3 p, vec2 i){ return uSkin * uCure * smoothstep(.25, .6, i.x) * smoothstep(.16, .44, vn(p * 2.1) * .6 + vn(p * 7.) * .4); }
    vec3 paint(vec3 p, vec2 i){
      vec3 c = mix(lin(vec3(.45, .47, .47)), lin(vec3(.80, .79, .77)), uCure);
      c *= .88 + .16 * vn(p * 1.7) + .08 * vn(p * 30.);
      c *= 1. - .35 * smoothstep(.80, .9, vn(p * 24. + 9.)) * uCure;
      c = mix(c, earth(p) * 1.05, caked(p, i) * .82);
      vec3 r = mix(lin(vec3(.93, .93, .91)), lin(vec3(.96, .74, .40)), smoothstep(.25, .8, i.y));
      r = mix(r, lin(vec3(.76, .20, .12)), smoothstep(.85, 1.02, i.y));
      return mix(c, r, uUse * .9);
    }`, 'float relief(vec3 p){ return (.006 + .022 * caked(p, vI)) * vn(p * 15.) + .004 * vn(p * 42.); }', 'mix(.38, .95, uCure)', low);
  // the wireframe: where the surface crosses planes 40 cm apart, seen from both sides and through everything
  const wire = (colour, alpha, strain) => new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uInk: { value: new THREE.Color(colour) }, uAlpha: { value: alpha }, uUse: strain ? u.use : zero },
    vertexShader: 'attribute vec2 info; varying vec3 vW, vN; varying float vUse; void main(){ vUse = info.y; vN = normal; vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }',
    fragmentShader: `varying vec3 vW, vN; varying float vUse; uniform vec3 uInk; uniform float uAlpha, uUse;
    void main(){
      vec3 q = (vW + vec3(0., .1, 0.)) / .4, w = max(fwidth(q), 1e-4), n = normalize(vN), far = abs(fract(q - .5) - .5) / w;
      vec3 line = (1. - smoothstep(.45, 1.35, far)) * smoothstep(.02, .2, 1. - n * n) * (1. - smoothstep(.2, .6, w));
      float a = max(line.x, max(line.y, line.z)); if (a < .02) discard;
      vec3 r = mix(mix(vec3(.55), vec3(.85, .42, .05), smoothstep(.25, .8, vUse)), vec3(.72, .08, .04), smoothstep(.85, 1.02, vUse));
      gl_FragColor = vec4(mix(uInk, pow(r, vec3(2.2)), uUse), a * uAlpha);
      #include <colorspace_fragment>
    }`,
  });
  return { soil: soil(false), heap: soil(true), concrete, u, wire: { soil: wire(0x8a7458, .42), heap: wire(0x8a7458, .42), concrete: wire(0x111111, .85, true) } };
}
root.EarthMaterials = { make };
})(window);
