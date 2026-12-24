/* Concrete, bark, soot and lead, drawn from noise in the shader so that no picture files are needed. Lengths in metres. */
(function (root) {
'use strict';
const NOISE = `
varying vec3 vW; varying float vId;
uniform float uPour, uChar, uFront, uEdge, uCoal, uClock, uLead, uOpen, uDim, uH; uniform vec3 uRoom, uDoor;
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
// one day's layer is 50 cm: its own tint, coarser at the foot, an uneven joint
float level(vec3 p){ return (p.y + (vn(p * vec3(.9, .3, .9)) - .5) * .10 + (vn(p * vec3(4., 1., 4.)) - .5) * .05 + (vn(p * 13.) - .5) * .02) / .5; }
vec3 rammed(vec3 p){
  float l = level(p), k = floor(l), f = l - k, r = h3(vec3(k, 3.7, 1.3));
  vec3 c = mix(lin(vec3(.790, .755, .695)), lin(vec3(.705, .675, .625)), r);
  c = mix(c, lin(vec3(.800, .735, .635)), h3(vec3(k, 9.1, 4.2)) * .45);
  // blotches and grit are the same in every direction, so nothing reads as grain
  c *= .80 + .20 * vn(p * 1.3 + k * 7.) + .12 * vn(p * 5. + 3.) + .14 * vn(p * 27.);
  float foot = smoothstep(.55, .05, f), stone = smoothstep(.66 - .08 * foot, .74, vn(p * 21. + 5.)), hole = smoothstep(.74 - .10 * foot, .82, vn(p * 12. + 31.)) * (.35 + .65 * foot);
  c = mix(c, lin(mix(vec3(.50, .47, .43), vec3(.84, .81, .75), vn(p * 8.))), stone * .45);
  c *= 1. - .30 * hole;
  c *= 1. - .34 * smoothstep(.07, .0, f) * (.35 + .65 * vn(p * 2.1 + 11.));
  c *= 1. - .22 * smoothstep(uPour - 1.1, uPour - .1, p.y) * step(uPour, 90.);
  return c;
}
// daylight that finds its way in: from the opening above and from the door
float reach(vec3 p){ float t = clamp(p.y / uH, 0., 1.); return mix(clamp(uDim + .87 * pow(t, 2.6) + .5 * exp(-distance(p, uDoor) * .9), 0., 1.), 1., uOpen); }
`;
const FIRE = `
// how far the fire has passed this point, as a share of the height; and what still glows there
float passed(vec3 p){ return uFront - p.y / uH - .14 * vn(p * 1.3); }
vec3 glowing(vec3 p){ float d = passed(p), crack = smoothstep(.56, .80, vn(p * vec3(24., 7., 24.) + vec3(0., uClock * .12, 0.)) * .65 + .35 * vn(p * 9. + 4.));
  float edge = smoothstep(-.03, .02, d) * (1. - smoothstep(.02, .22, d)) * uEdge, coal = crack * uCoal * step(0., d) * (.55 + .45 * sin(uClock * 1.3 + 7. * vn(p * .9)));
  return vec3(1., .20, .025) * (edge * (.7 + 1.6 * crack) + coal * 2.2); }
`;
function dress(mat, u, paint, extra = {}) {
  const key = paint + JSON.stringify(extra);
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying float vId;${extra.id ? ' attribute float aId;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec4 q = vec4(position, 1.);
        #ifdef USE_INSTANCING
          q = instanceMatrix * q;
        #endif
        vW = (modelMatrix * q).xyz; vId = ${extra.id ? 'aId' : '0.'}; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}${FIRE}\nvec3 paint(vec3 p){ ${paint} }\n${extra.relief ? `float relief(vec3 p){ ${extra.relief} }` : ''}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= paint(vW);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${extra.glow ? `totalEmissiveRadiance += glowing(vW) * ${extra.glow};` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${extra.rough || ''}`)
      .replace('#include <normal_fragment_maps>', extra.relief ? `#include <normal_fragment_maps>
        { float e = .012, b = relief(vW); vec3 g = vec3(relief(vW + vec3(e,0,0)) - b, relief(vW + vec3(0,e,0)) - b, relief(vW + vec3(0,0,e)) - b) / e;
          normal = normalize(normal - (viewMatrix * vec4(g, 0.)).xyz / (1. + .004 * dot(vViewPosition, vViewPosition))); }` : '#include <normal_fragment_maps>')
      .replace('#include <aomap_fragment>', extra.within ? '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= reach(vW); reflectedLight.indirectSpecular *= reach(vW);' : '#include <aomap_fragment>');
  };
  return mat;
}
function make(THREE, low) {
  const u = { uPour: { value: 99 }, uH: { value: 12 }, uChar: { value: 0 }, uFront: { value: -1 }, uEdge: { value: 0 }, uCoal: { value: 0 }, uClock: { value: 0 }, uLead: { value: 0 }, uOpen: { value: 0 }, uDim: { value: .13 }, uRoom: { value: new THREE.Vector3() }, uDoor: { value: new THREE.Vector3() } };
  const std = o => new THREE.MeshStandardMaterial({ roughness: .95, ...o });
  const rough = low ? undefined : 'float l = level(p), f = l - floor(l); return .016 * vn(p * 21. + 5.) + .008 * vn(p * 50.) - .02 * smoothstep(.70, .82, vn(p * 12. + 31.)) - .022 * smoothstep(.07, 0., f);';
  return {
    u,
    outer: dress(std(), u, 'return rammed(p);', { relief: rough }),
    cut: dress(std(), u, 'vec3 c = rammed(p) * 1.06; float s = smoothstep(.70, .76, vn(p * 24.)), t = smoothstep(.74, .8, vn(p * 15. + 7.)); c = mix(c, lin(vec3(.62, .57, .50)), s * .45); return mix(c, lin(vec3(.86, .81, .73)), t * .4);'),
    inner: dress(std(), u, `vec3 raw = rammed(p) * .92; float a = vn(vec3(vId * 60., p.y * 1.1, vId * 23.)), b = vn(vec3(vId * 90., p.y * 6., p.x * 3.));
      vec3 soot = mix(lin(vec3(.25, .235, .225)), lin(vec3(.52, .48, .43)), smoothstep(.45, .95, a * .65 + b * .35 + .12 * vId));
      soot *= .85 + .3 * vn(p * 30.); return mix(raw, soot, smoothstep(.02, .22, passed(p)));`,
      { id: 1, within: 1, glow: '.45', relief: low ? undefined : 'return .008 * vn(p * vec3(30., 5., 30.)) + .008 * vn(p * 22.);' }),
    trunk: dress(std({ roughness: .9 }), u, `float g = vn(p * vec3(26., 2.2, 26.)), k = smoothstep(.80, .88, vn(p * vec3(15., 7., 15.)));
      vec3 c = mix(lin(vec3(.60, .46, .32)), lin(vec3(.83, .69, .51)), g); c = mix(c, lin(vec3(.40, .29, .20)), k * .55);
      vec3 coal = lin(vec3(.10, .095, .09)) * (.6 + .9 * g); return mix(c, coal, smoothstep(.0, .12, passed(p)));`,
      { within: 0, glow: '1.' }),
    floor: dress(std(), u, `float on = smoothstep(0., .25, uLead * 6.5 - distance(p.xz, uRoom.xz) - .5 * vn(p * 2.));
      vec3 dirt = lin(vec3(.50, .44, .37)) * (.75 + .4 * vn(p * 9.)), lead = lin(vec3(.46, .47, .48)) * (.7 + .45 * vn(p * vec3(1.6, 1., 1.6)) + .1 * vn(p * 12.));
      return mix(mix(dirt, dirt * .35, uChar), lead, on);`,
      { within: 1, rough: 'roughnessFactor = mix(1., .42, smoothstep(.6, 1., uLead));', relief: low ? undefined : 'return .05 * vn(p * 2.3) * min(uLead, 1.) + .006 * vn(p * 14.);' }),
    board: dress(std(), u, 'float b = p.y / .15; vec3 c = lin(vec3(.86, .77, .62)) * (.85 + .2 * h3(vec3(floor(b), 2., 1.)) + .1 * vn(p * vec3(2., 40., 2.))); return c * (1. - .35 * smoothstep(.1, 0., fract(b)));'),
    steel: std({ color: 0x55575a, metalness: .5, roughness: .5, side: THREE.DoubleSide }),
  };
}
root.ChapelMaterials = { make };
})(window);
