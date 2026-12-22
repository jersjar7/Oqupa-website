// The city map, drawn as lines and shapes instead of a picture: every edge is computed per pixel, so it is as sharp from 1500 m as from 20 m.
import * as THREE from 'three'
import { get } from './format.js'
const hex = (h) => { const c = new THREE.Color().setHex(parseInt(h, 16), THREE.LinearSRGBColorSpace); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})` }
// class: 0 water edge, 1 walk, 2 street, 3 tertiary, 4 secondary, 5 primary, 6 trunk, 8 park edge, 9 pitch edge, 10 grass edge
const WIDE = [0, 4.5, 8.2, 12, 15, 19, 23], MINPX = [0, 1.1, 1.8, 3, 4.2, 5.4, 6.6]
export async function loadMap(url) {
  const b = await get(url), hl = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, hl)))
  const S = new Int16Array(b.slice(4 + hl, 4 + hl + h.segs * 10)), T = new Int16Array(b.slice(4 + hl + h.segs * 10)), scene = new THREE.Scene(), U = { uA: { value: 1 }, uMist: { value: 0 }, uFar: { value: new THREE.Vector2(3000, 5000) }, uPx: { value: 1 } }
  const premul = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, glslVersion: THREE.GLSL3, side: THREE.DoubleSide }
  const END = 'float k = a*uA*(1.-uMist)*(1.-smoothstep(uFar.x,uFar.y,length(vP))); o = vec4(c*k,k);'
  const land = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...premul, uniforms: U, vertexShader: 'out vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `precision highp float; in vec2 vP; uniform float uA,uMist; uniform vec2 uFar; out vec4 o; void main(){ vec3 c = ${hex('ece7e4')}; float a = 1.; ${END} }` })); land.renderOrder = 0
  const P = new Float32Array(h.tris * 9), K = new Float32Array(h.tris * 3); for (let i = 0; i < h.tris; i++) for (let j = 0; j < 3; j++) { P[i * 9 + j * 3] = T[i * 7 + j * 2] / 8; P[i * 9 + j * 3 + 2] = T[i * 7 + j * 2 + 1] / 8; K[i * 3 + j] = T[i * 7 + 6] }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aK', new THREE.BufferAttribute(K, 1))
  const COL = `vec3 col(float k){ return k < .5 ? ${hex('99ddff')} : k < 1.5 ? ${hex('b8ebad')} : k < 2.5 ? ${hex('cce6c0')} : ${hex('dcecd7')}; }`
  const areas = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...premul, uniforms: U, vertexShader: 'in float aK; out vec2 vP; flat out float vK; void main(){ vK = aK; vP = position.xz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `precision highp float; in vec2 vP; flat in float vK; uniform float uA,uMist; uniform vec2 uFar; out vec4 o; ${COL} void main(){ vec3 c = col(vK); float a = 1.; ${END} }` })); areas.renderOrder = 1; areas.frustumCulled = false
  // each piece of street is a capsule: round joins for free, and the soft edge is always one screen pixel wide
  const strip = (test, pass, order) => {
    const n = []; for (let i = 0; i < h.segs; i++) if (test(S[i * 5 + 4])) n.push(i)
    n.sort((a, b) => S[a * 5 + 4] - S[b * 5 + 4]); const A = new Float32Array(n.length * 4), C = new Float32Array(n.length * 3); n.forEach((i, j) => { const k = S[i * 5 + 4]; for (let q = 0; q < 4; q++) A[j * 4 + q] = S[i * 5 + q] / 8; C[j * 3] = k; C[j * 3 + 1] = WIDE[k] || 0; C[j * 3 + 2] = MINPX[k] || 0 })
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.setAttribute('aS', new THREE.InstancedBufferAttribute(A, 4)); q.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 3)); q.instanceCount = n.length
    const m = new THREE.Mesh(q, new THREE.ShaderMaterial({ ...premul, uniforms: U, vertexShader: `in vec4 aS; in vec3 aC; uniform float uPx; out vec2 vP; flat out vec4 vS; flat out vec3 vC;
void main(){ vec2 a = aS.xy, b = aS.zw, d = b - a; float L = max(length(d), .001); d /= L; vec2 mid = position.x < 0. ? a : b; vec4 q = viewMatrix*vec4(mid.x,0.,mid.y,1.); float px = max(-q.z, 1.)*uPx; vec4 q2 = viewMatrix*vec4((a.x+b.x)*.5,0.,(a.y+b.y)*.5,1.); float pm = max(-q2.z, 1.)*uPx;
 float w = max(aC.y*.5, aC.z*.5*pm)${pass === 'borde' ? ' + max(.45, .8*pm)' : ''}; float e = w + px*2.; vec2 n = vec2(-d.y, d.x); vec2 p = mid + d*position.x*e + n*position.y*e; vP = p; vS = aS; vC = vec3(aC.x, w, px); gl_Position = projectionMatrix*viewMatrix*vec4(p.x,0.,p.y,1.); }`,
      fragmentShader: `precision highp float; in vec2 vP; flat in vec4 vS; flat in vec3 vC; uniform float uA,uMist; uniform vec2 uFar; out vec4 o; ${COL}
void main(){ vec2 pa = vP - vS.xy, ba = vS.zw - vS.xy; float t = clamp(dot(pa,ba)/max(dot(ba,ba),1e-6),0.,1.); float d = length(pa - ba*t) - vC.y, fw = max(length(vec2(dFdx(d), dFdy(d))), 1e-5); float a = clamp(.5 - d/fw, 0., 1.); ${pass === 'filo' ? 'vec3 c = col(vC.x < .5 ? 0. : vC.x - 7.);' : pass === 'borde' ? `vec3 c = ${hex('cfd4df')};` : `vec3 c = vC.x < 1.5 ? ${hex('f7f5f2')} : vec3(1.);`} ${END} }` }))
    m.frustumCulled = false; m.renderOrder = order; scene.add(m)
  }
  scene.add(land, areas); strip((k) => k === 0 || k > 7, 'filo', 2); strip((k) => k > 0 && k < 7, 'borde', 3); strip((k) => k > 0 && k < 7, 'calle', 4)
  return { scene, U, labels: h.labels, places: h.places }
}
/** Only the shadows of what stands on the map. */
export const shadowPlane = (r) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, glslVersion: THREE.GLSL3, uniforms: { uShadow: { value: null }, uShM: { value: new THREE.Matrix4() }, uShPx: { value: 1 / 2048 }, uA: { value: 1 } }, vertexShader: 'uniform mat4 uShM; out vec4 vS; out vec2 vP; void main(){ vP = position.xz; vS = uShM*vec4(position,1.); gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: `precision highp float; precision highp sampler2DShadow; uniform highp sampler2DShadow uShadow; uniform float uShPx,uA; in vec4 vS; in vec2 vP; out vec4 o; void main(){ vec3 c = vS.xyz/vS.w; float s = 0.; for (int i=0;i<9;i++){ vec2 q = vec2(float(i%3)-1., float(i/3)-1.)*1.5; s += texture(uShadow, vec3(c.xy + q*uShPx, c.z - .0004)); } float a = (1.-s/9.)*.30*uA; o = vec4(vec3(.10,.20,.17)*a, a); }` })); m.renderOrder = 6; m.frustumCulled = false; return m
}
