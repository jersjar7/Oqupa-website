// Reads a baked set: quantised positions, normals, colour, baked light. One interleaved buffer per part.
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
/** three tries, a little further apart each time: a phone on the move drops a file now and then */
export const get = async (url) => { for (let i = 0; ; i++) try { const r = await fetch(url); if (!r.ok) throw new Error(r.status + ' ' + url); return await r.arrayBuffer() } catch (e) { if (i > 1) throw e; await new Promise((f) => setTimeout(f, 700 * 3 ** i)) } }
export async function loadSet(url) {
  await MeshoptDecoder.ready
  const buf = await get(url), hl = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), base = 4 + hl, parts = {}
  for (const p of head.parts) {
    const V = new Uint8Array(p.v * 20), I = new Uint8Array(p.i * 4)
    MeshoptDecoder.decodeVertexBuffer(V, p.v, 20, new Uint8Array(buf, base + p.vb[0], p.vb[1])); MeshoptDecoder.decodeIndexBuffer(I, p.i, 4, new Uint8Array(buf, base + p.ib[0], p.ib[1]))
    const g = new THREE.BufferGeometry()
    const u16 = new Uint16Array(V.buffer), P = new Uint16Array(p.v * 4), N = new Int8Array(p.v * 4), C = new Uint8Array(p.v * 4), L = new Uint8Array(p.v * 4)
    for (let i = 0; i < p.v; i++) { const a = i * 10, b = i * 20, c = i * 4; P[c] = u16[a]; P[c + 1] = u16[a + 1]; P[c + 2] = u16[a + 2]; P[c + 3] = V[b + 6]; N[c] = V[b + 8]; N[c + 1] = V[b + 9]; N[c + 2] = V[b + 10]; C[c] = V[b + 12]; C[c + 1] = V[b + 13]; C[c + 2] = V[b + 14]; L[c] = V[b + 16]; L[c + 1] = V[b + 17]; L[c + 2] = V[b + 18] }
    const pa = new THREE.BufferAttribute(P, 4, true); g.setAttribute('position', pa); g.setAttribute('position4', pa); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aIrr', new THREE.BufferAttribute(L, 4, true))
    const all = new Uint32Array(I.buffer), A = p.v < 65536 ? Uint16Array : Uint32Array; let c = 0; for (let i = 0; i < all.length; i += 3) if (V[all[i] * 20 + 6] === 12) c += 3
    // see-through panes go last, in their own blended draw
    const op = new A(all.length - c), cl = new A(c); for (let i = 0, a = 0, b = 0; i < all.length; i += 3) if (V[all[i] * 20 + 6] === 12) { cl[b++] = all[i]; cl[b++] = all[i + 1]; cl[b++] = all[i + 2] } else { op[a++] = all[i]; op[a++] = all[i + 1]; op[a++] = all[i + 2] }
    g.setIndex(new THREE.BufferAttribute(op, 1)); if (c) { const k = new THREE.BufferGeometry(); for (const n in g.attributes) k.setAttribute(n, g.attributes[n]); k.setIndex(new THREE.BufferAttribute(cl, 1)); g.userData.clear = k }
    const lo = new THREE.Vector3(...p.lo); Object.assign(g.userData, { lo, k: p.k })
    g.boundingBox = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 1, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(.5, .5, .5), .87)
    parts[p.n] = g
  }
  return { parts, meta: head.meta }
}
