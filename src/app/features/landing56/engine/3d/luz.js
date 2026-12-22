// The one material of the whole page. Sky light, corner shade and bounce come baked per vertex; the sun, its shadow, glass, water,
// foliage and the small surface textures are computed here. Everything melts into the page's own background, never into a fog colour.
import * as THREE from 'three'
const N = 256
function grain() { // tileable noise: r fine, g medium, b broad, a streaks
  const v = (n, s) => { const a = new Float32Array(n * n); let x = s; for (let i = 0; i < a.length; i++) { x = (x * 1664525 + 1013904223) >>> 0; a[i] = x / 4294967296 } return a }
  const tab = {}, val = (n, s, x, y) => { const a = (tab[n + '_' + s] ||= v(n, s)), i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), w = g * g * (3 - 2 * g), q = (p, r) => a[((r % n + n) % n) * n + (p % n + n) % n]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - w) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * w }
  const d = new Uint8Array(N * N * 4)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, w = y / N, o = (y * N + x) * 4, f = (n, s) => val(n, s, u * n, w * n)
    d[o] = 255 * (.5 * f(64, 1) + .3 * f(128, 2) + .2 * f(32, 3)); d[o + 1] = 255 * (.55 * f(16, 4) + .3 * f(32, 5) + .15 * f(64, 6)); d[o + 2] = 255 * (.6 * f(4, 7) + .3 * f(8, 8) + .1 * f(16, 9)); d[o + 3] = 255 * (.6 * val(64, 10, u * 64, w * 4) + .4 * val(128, 11, u * 128, w * 8)) }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t
}
export function createLight({ phone }) {
  const U = { uGrain: { value: grain() }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(-.62, .62, .48).normalize() }, uSunC: { value: new THREE.Color(1.56, 1.27, .90) }, uAmb: { value: new THREE.Color(.98, 1.02, 1.12) }, uExp: { value: .72 }, uNight: { value: 0 },
    uMist: { value: 0 }, uFog: { value: new THREE.Vector4(60, 140, 0, 0) } }
  const make = (own = {}, opt = {}) => {
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: opt.side ?? THREE.DoubleSide, defines: { ...(opt.clear ? { CLEARPASS: 1 } : {}), ...(phone ? { PHONE: 1 } : {}), ...(opt.defines || {}) },
      uniforms: { ...U, uShadow: { value: null }, uShM: { value: new THREE.Matrix4() }, uShPx: { value: 1 / 2048 }, uShB: { value: .035 }, uTint: { value: new THREE.Color(1, 1, 1) }, uGrow: { value: 1 }, uRim: { value: new THREE.Vector3() }, ...own },
      vertexShader: /* glsl */`
in vec4 aCol, aIrr; uniform mat4 uShM; uniform float uGrow, uShB; ${opt.vhead || ''}
out vec3 vW, vN; out vec3 vC, vL; out vec4 vS; out float vD; flat out float vM;
void main(){ vec3 p = position.xyz; vec3 n = normal.xyz; mat4 M = modelMatrix;
#ifdef USE_INSTANCING
  M = modelMatrix * instanceMatrix;
#endif
  ${opt.vert || ''}
  vec4 w = M * vec4(p,1.); vW = w.xyz; vN = normalize(mat3(M) * n); vC = aCol.rgb; vL = aIrr.rgb*aIrr.rgb*2.5; vM = floor(ATTR_W*65535. + .5);
  vS = uShM * vec4(w.xyz + vN*uShB, 1.); vec4 v = viewMatrix * w; vD = -v.z; gl_Position = projectionMatrix * v; }`.replace('ATTR_W', 'position4.w').replace('void main(){ vec3 p = position.xyz;', 'in vec4 position4; void main(){ vec3 p = position4.xyz;'),
      fragmentShader: /* glsl */`
precision highp float; precision highp sampler2DShadow;
in vec3 vW, vN, vC, vL; in vec4 vS; in float vD; flat in float vM; out vec4 outC;
uniform sampler2D uGrain; uniform highp sampler2DShadow uShadow; uniform float uShPx, uTime, uExp, uMist, uNight; uniform vec3 uSun, uSunC, uAmb, uTint, uRim; uniform vec4 uFog; ${opt.fhead || ''}
vec3 lin(vec3 c){ return mix(c/12.92, pow((c+.055)/1.055, vec3(2.4)), step(.04045, c)); }
vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(max(c,0.), vec3(1./2.4)) - .055, step(.0031308, c)); }
vec3 neutral(vec3 c){ float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25*x*x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); const float s = .8 - .04; if (p < s) return c; float d = 1. - s, q = 1. - d*d/(p + d - s); c *= q/p; float g = 1. - 1./(.15*(p - q) + 1.); return mix(c, vec3(q), g); }
float shade(){ vec3 c = vS.xyz/vS.w; if (any(lessThan(c, vec3(.002))) || any(greaterThan(c, vec3(.998)))) return 1.; float s = 0., ed = smoothstep(.41,.495, max(abs(c.x-.5), abs(c.y-.5))); c.z -= .0006;
#ifdef PHONE
  for (int i=0;i<4;i++){ vec2 o = vec2(float(i&1)*2.-1., float(i>>1)*2.-1.)*.85; s += texture(uShadow, vec3(c.xy + o*uShPx, c.z)); } return mix(s*.25, 1., ed);
#else
  for (int i=0;i<9;i++){ vec2 o = vec2(float(i%3)-1., float(i/3)-1.)*1.35; s += texture(uShadow, vec3(c.xy + o*uShPx, c.z)); } return mix(s/9., 1., ed);
#endif
}
vec3 env(vec3 r){ float h = r.y; vec3 c = mix(vec3(.98,.86,.66), vec3(.42,.72,.86), smoothstep(-.05,.6,h)); vec2 q = r.xz/(abs(h)+.35); float cl = texture(uGrain, q*.09).b; c = mix(c, vec3(1.,.97,.9), smoothstep(.5,.72,cl)*smoothstep(.0,.3,h)); c = mix(c, vec3(.36,.45,.38), smoothstep(.03,-.10,h + (texture(uGrain, vec2(atan(r.z,r.x)*.35,.3)).g-.5)*.22)); return c*mix(1., .22, uNight); }
void main(){
  int m = int(vM); vec3 N = normalize(vN), V = normalize(cameraPosition - vW); vec3 aw = abs(N); vec2 uv = aw.y > .6 ? vW.xz : aw.x > aw.z ? vW.zy : vW.xy;
  float near = smoothstep(70., 12., vD); vec3 alb = lin(vC); float gloss = 0., sp = 0.; vec3 add = vec3(0.); float sh = shade(); if (uRim.z > 0.) sh = mix(sh, 1., smoothstep(.70, .95, distance(vW.xz, uRim.xy)/uRim.z)); float nl = dot(N, uSun), wrap = 0.;
  if (m == 4) { // glass: a painted room, curtains, the sky on top
    vec2 w = vC.xy; float s = vC.z, px = max(fwidth(w.x), fwidth(w.y)), fine = 1. - smoothstep(.012, .035, px), mid = 1. - smoothstep(.03, .09, px); // detail smaller than a pixel fades out instead of twinkling
    vec3 T = normalize(cross(vec3(0,1,0), N)); if (abs(N.y) > .8) T = vec3(1,0,0); vec3 Vt = vec3(dot(V,T), V.y, max(.25, dot(V,N))); vec2 off = Vt.xy/Vt.z; vec2 r = w - off*.30; vec2 r2 = w - off*.07;
    float lit = step(mix(.50,.30,uNight), fract(s*7.31)); vec3 room = mix(mix(vec3(.13,.17,.16), vec3(.30,.20,.12), fract(s*3.3)), mix(vec3(.34,.40,.36), vec3(.55,.42,.27), fract(s*3.3)), smoothstep(-.1,1.,r.y)); room = mix(room, vec3(1.25,.80,.36)*(.55 + .75*smoothstep(1.1,.1,length((r-vec2(.5,.72))*vec2(1.,1.2)))), lit*mix(.72,1.,uNight)); room *= mix(1., mix(.16, .9 + 1.1*fract(s*17.7), lit), uNight);
    float shelf = step(.24, r.y)*step(r.y,.30) + step(abs(r.x-.72),.09)*step(r.y,.46)*step(.3,r.y); room *= 1. - .35*clamp(shelf,0.,1.)*mid;
    float side = min(r2.x, 1.-r2.x), open = .17 + .16*fract(s*3.7); float cur = smoothstep(open+.03+px, open-px, side) * step(.16, fract(s*5.13)); float fold = .80 + .2*fine*sin(r2.x*70. + s*20.); vec3 cc = mix(vec3(.95,.90,.80), mix(vec3(.93,.62,.42), vec3(.66,.80,.72), step(.5,fract(s*11.))), step(.55,fract(s*13.7))); room = mix(room, cc*fold*(.42 + .4*lit*mix(.5,1.,uNight)), cur);
    float dark = .72 + .28*smoothstep(0.,.10, min(min(w.x,1.-w.x), min(w.y,1.-w.y))); vec3 rf = reflect(-V, N); float fr = .25 + .75*pow(1. - clamp(dot(N,V),0.,1.), 3.2); vec3 e = env(rf); e = mix(e, vec3(.46,.76,.92)*mix(1.,.10,uNight), .55*smoothstep(.15,1.,w.y)*abs(N.y < .8 ? 1. : 0.)); float band = smoothstep(.10,.0,abs(fract((w.x + w.y*.7)*.5 + dot(V,T)*.6 + s) - .32) - .10)*.20*mid;
    vec3 c = room*dark*(.55 + .6*max(vL.g,.25)) * (1. - fr) + e*(fr + band)*mix(.95,.55,1.-smoothstep(.0,.9,vL.g)); float spc = pow(max(dot(rf, uSun),0.), 900.)*14.*sh; outC.rgb = c + uSunC*spc*(1.-uNight); if (dot(N,V) < 0.) outC.rgb = mix(vec3(.95,1.02,.98)*mix(.75,1.15,w.y), vec3(.10,.16,.24), uNight);
  } else {
    if (m == 8) { vec2 q = vW.xz*.16; float t = uTime*.02; vec4 a = texture(uGrain, q + vec2(t,t*.6)), b = texture(uGrain, q*1.7 - vec2(t*.8,-t)); vec2 g = vec2(a.g + b.g - 1., a.b + b.r - 1.); float wn = smoothstep(150., 30., vD); g *= wn; N = normalize(vec3(g.x*.32, 1., g.y*.32)); vec3 rf = reflect(-V,N); float fr = .06 + .94*pow(1.-max(dot(N,V),0.),4.); alb *= mix(1.02, .82 + .4*a.b, wn); add = env(rf)*fr*.75; float g2 = pow(max(dot(rf,uSun),0.), 180.); add += uSunC*(g2*3. + pow(max(dot(rf,uSun),0.), 24.)*.16)*sh*(1.-uNight); nl = .8; }
    else if (m == 5) { vec4 g = texture(uGrain, vW.xz*.22 + vW.y*.13); alb *= .86 + .3*g.g; wrap = .42; float back = pow(max(dot(-V, uSun),0.), 2.)*.6 + .22; add = alb*vec3(.85,1.,.35)*uSunC*back*(.35 + .65*sh)*(1.-uNight)*.36; gloss = 18.; sp = .05; }
    else if (m == 10) { vec4 g = texture(uGrain, vW.xz*.31), h = texture(uGrain, vW.xz*.035); alb = mix(vec3(dot(alb, vec3(.3,.59,.11))), alb, .80)*vec3(1.02,.97,.90); alb *= .74 + .38*mix(.5,g.r,near) + .24*h.b; wrap = .15; }
    else if (m == 1) { vec4 g = texture(uGrain, uv.yx*vec2(.35,.35)); alb *= .84 + .34*mix(.47, g.a, near); gloss = 30.; sp = .10; }
    else if (m == 2) { vec4 g = texture(uGrain, uv*.5); alb *= .84 + .32*mix(.5, g.g, near); gloss = 24.; sp = .09; }
    else if (m == 3) { gloss = 60.; sp = .45; add = alb*env(reflect(-V,N))*.35; }
    else if (m == 6) { vec4 g = texture(uGrain, uv*.42), h = texture(uGrain, uv*.06); alb *= .82 + .26*mix(.5,g.r,near) + .1*h.b; gloss = 16.; sp = .05; }
    else if (m == 7) { vec4 g = texture(uGrain, uv*1.6); alb *= .93 + .14*mix(.5,g.r,near); wrap = .2; float f = pow(1.-abs(dot(N,V)), 3.); add = alb*f*.25*vL; }
    else if (m == 9) { alb *= 1.; }
    else if (m == 11) { gloss = 90.; sp = .38; float f = .05 + .5*pow(1.-max(dot(N,V),0.),4.); add = env(reflect(-V,N))*f; }
    else { vec4 g = texture(uGrain, uv*.38), h = texture(uGrain, uv*.045 + .2); alb *= .90 + .13*mix(.5,g.r,near) + .09*h.b; vec2 b = (g.rg - .5)*.22*near; N = normalize(N + (aw.y > .6 ? vec3(b.x,0,b.y) : aw.x > aw.z ? vec3(0,b.y,b.x) : vec3(b,0))); nl = dot(N,uSun); }
    float d = max((nl + wrap)/(1.+wrap), 0.); vec3 Hh = normalize(V + uSun); vec3 sunC = mix(uSunC, vec3(.08,.17,.30), uNight); vec3 light = vL*uAmb*mix(vec3(1.), vec3(.075,.15,.235), uNight) + sunC*d*sh; if (uNight > .01) { // street lamps, the porch and the light that falls out of the windows
      vec3 L5[6] = vec3[6](vec3(-13.,3.3,10.8), vec3(4.6,3.3,10.8), vec3(19.8,3.3,10.8), vec3(-17.,3.3,18.7), vec3(6.,3.3,18.7), vec3(-1.2,2.5,6.));
      for (int i=0;i<6;i++){ vec3 q = L5[i] - vW; float r2 = dot(q,q); light += uNight*vec3(1.,.55,.20)*(i == 5 ? 3.4 : 9.)*max(dot(N, q/sqrt(r2 + .01))*.8 + .2, 0.)/(1.2 + r2); } } float rim = pow(1.-max(dot(normalize(vN),V),0.), 3.)*.10*max(0.,.4+N.y);
    outC.rgb = alb*uTint*light + add*mix(1.,.2,uNight) + sunC*sp*pow(max(dot(N,Hh),0.), max(gloss,1.))*sh*step(.5,gloss) + rim*vL*uAmb*mix(1.,.3,uNight);
    if (m == 9) outC.rgb = mix(lin(vC)*1.7, vec3(4.2,2.5,1.1), uNight);
  }
  float al = 1.;
#ifdef CLEARPASS
  { vec3 rf = reflect(-V,N); float fr = .10 + .8*pow(1.-abs(dot(N,V)),3.); outC.rgb = mix(vec3(.62,.80,.74)*vL*1.1, env(rf)*1.1, clamp(fr*1.4,0.,1.)) + uSunC*pow(max(dot(rf,uSun),0.),300.)*4.*sh; al = clamp(.24 + fr*.9, 0., .85); }
#endif
  ${opt.frag || ''}
  vec3 c = neutral(outC.rgb*uExp); float lu = dot(c, vec3(.2126,.7152,.0722)); c = mix(vec3(lu), c, 1.02); c = srgb(clamp(c,0.,1.)); c = mix(c, c*c*(3.-2.*c), .10);
  float f = max(smoothstep(uFog.x, uFog.y, vD), uMist); float k = (1.-f)*al; outC = vec4(c*k, k); ${opt.end || ''}
}` })
    if (opt.clear) { m.transparent = true; m.depthWrite = false } if (opt.clear || opt.fade) { m.transparent = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor }
    return m
  }
  return { U, make }
}
/** A sun shadow map drawn once per set (or while something moves). */
export function createShadow(size) {
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true, stencilBuffer: false }), d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; rt.depthTexture = d
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 100), M = new THREE.Matrix4(), B = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1)
  const bias = { value: .035 }
  return { rt, cam, M, size, bias, fit(c, r, sun) { bias.value = .02 + 2 * r / size * 1.15; cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = .1; cam.far = r * 4.2; cam.position.copy(c).addScaledVector(sun, r * 2.1); cam.up.set(0, 1, 0); cam.lookAt(c); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); M.copy(B).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse) } }
}
export const depthMat = (vhead = '', vert = '') => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { uGrow: { value: 1 } }, vertexShader: `in vec4 position4; uniform float uGrow; ${vhead} void main(){ vec3 p = position4.xyz; mat4 M = modelMatrix;
#ifdef USE_INSTANCING
 M = modelMatrix * instanceMatrix;
#endif
 ${vert} gl_Position = projectionMatrix * viewMatrix * M * vec4(p,1.); }`, fragmentShader: 'out vec4 o; void main(){ o = vec4(1.); }' })
