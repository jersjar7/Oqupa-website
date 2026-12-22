// The engine behind the page: loads each place when it is close, lights it, and draws only when something changes.
import * as THREE from 'three'
import { loadSet } from './format.js'
import { createLight, createShadow, depthMat } from './luz.js'
import { ACTS, SETUP, BUILD } from './escenas.js'
import { clamp, lerp, ss } from './mates.js'
const FILES = import.meta.glob(['../sets/*.bin', '!../sets/prueba*'], { query: '?url', import: 'default', eager: true })
const SHARED = new Set(['casitas', 'arbol', 'crece'])
const url = (n) => FILES[`../sets/${n}.bin`]

/** Smooth path through keys without ever overshooting: a held key really holds. */
export function track(keys) {
  const n = keys.length, T = keys.map((k) => k[0]), V = keys.map((k) => k.slice(1).flat()), w = V[0].length, M = V.map(() => new Float64Array(w))
  for (let c = 0; c < w; c++) { const d = []; for (let i = 0; i < n - 1; i++) d.push((V[i + 1][c] - V[i][c]) / (T[i + 1] - T[i])); for (let i = 1; i < n - 1; i++) M[i][c] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]) }
  const out = new Float64Array(w)
  return (t) => { let i = 0; while (i < n - 2 && t > T[i + 1]) i++; const h = T[i + 1] - T[i], x = clamp((t - T[i]) / h), a = 2 * x ** 3 - 3 * x * x + 1, b = x ** 3 - 2 * x * x + x, c = 1 - a, d = x ** 3 - x * x; for (let k = 0; k < w; k++) out[k] = a * V[i][k] + b * h * M[i][k] + c * V[i + 1][k] + d * h * M[i + 1][k]; return out }
}

export function createEngine(canvas, { phone, tier, onFrame, onReady, onFail }) {
  const R = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance', stencil: false }), CAP = [1, phone ? 1.6 : 1.4, phone ? 2 : 1.8][tier]
  // the city map is thin lines and little geometry: it is always drawn at the screen's own sharpness
  const DPR = devicePixelRatio || 1, MAPCAP = [2, phone ? 3 : 2, 3][tier]; let quality = 1, onMap = 0; const floor = phone && tier ? 1 : .75, want = () => Math.max(Math.min(DPR, floor), Math.min(DPR, onMap === 2 ? MAPCAP : onMap ? Math.max(CAP, Math.min(2, MAPCAP)) : CAP) * (onMap ? Math.max(quality, .8) : quality)); let dpr = want(); R.setClearColor(0, 0); R.autoClear = false; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.info.autoReset = false
  const L = createLight({ phone: phone || tier < 2 }), cam = new THREE.PerspectiveCamera(30, 1, .5, 900), SH = [768, phone ? 1024 : 2048, phone ? 1536 : 3072][tier], lite = phone || tier < 2, dm = depthMat()
  const E = { R, L, THREE, cam, phone, tier, lite, sets: {}, W: 1, H: 1, time: 0, P: {}, dirty: true, scenes: [] }

  // ---- places
  const jobs = {}, datas = {}
  E.data = (n) => datas[n] ||= loadSet(url(n + (lite ? '.m' : '')) || url(n)).catch((e) => { datas[n] = null; throw e }); E.url = url
  /** mesh for one baked part; its glass goes in a second, see-through draw */
  E.mesh = (g, mat, clear, parent) => { const m = new THREE.Mesh(g, mat); m.position.copy(g.userData.lo); m.scale.setScalar(g.userData.k); m.layers.enable(1); m.frustumCulled = false; parent.add(m); if (g.userData.clear) { const c = new THREE.Mesh(g.userData.clear, clear); c.renderOrder = 8; c.frustumCulled = false; m.add(c) } return m }
  E.part = (g, S, parent) => { const p = new THREE.Group(); (parent || S.group).add(p); E.mesh(g, S.mat, S.clear, p); return p }
  E.shadow = (size = SH) => createShadow(size)
  E.useShadow = (mats, sh) => { for (const m of mats) { m.uniforms.uShadow.value = sh.rt.depthTexture; m.uniforms.uShM.value = sh.M; m.uniforms.uShPx.value = 1 / sh.size; m.uniforms.uShB = sh.bias } }
  /** draws what casts a shadow into a map; only when asked */
  E.cast = (sh, scenes, c, r, sun = L.U.uSun.value) => { sh.fit(c, r, sun); sh.cam.layers.set(1); R.setRenderTarget(sh.rt); R.clear(); for (const s of scenes) { s.overrideMaterial = dm; R.render(s, sh.cam); s.overrideMaterial = null } R.setRenderTarget(null) }
  E.instanced = (g, mat, n, scene, order = 1) => { const im = new THREE.InstancedMesh(g, mat, n); im.frustumCulled = false; im.layers.enable(1); im.renderOrder = order; im.base = new THREE.Matrix4().makeTranslation(...g.userData.lo).multiply(new THREE.Matrix4().makeScale(g.userData.k, g.userData.k, g.userData.k)); scene.add(im); return im }
  const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)
  E.place = (im, i, x, y, z, ry, sx, sy = sx, sz = sx) => im.setMatrixAt(i, m4.compose(v3.set(x, y, z), q4.setFromAxisAngle(UP, ry), s3.set(sx, sy, sz)).multiply(im.base))
  const plant = async (S) => { if (!S.meta.copias) return; const A = await E.need('arbol'), by = {}; for (const c of S.meta.copias) (by[c[0]] ||= []).push(c); for (const k in by) { const im = E.instanced(A.parts[k], S.mat, by[k].length, S.group); by[k].forEach(([, x, y, z, s, ry], i) => E.place(im, i, x, y, z, ry, s)) } }
  E.need = (name) => jobs[name] ||= (async () => {
    const file = name.replace(/@.*/, ''), S = BUILD[name] ? { parts: {}, meta: {}, own: 1 } : SHARED.has(file) ? { ...(await E.data(file)), own: 1 } : await loadSet(url(file + (lite ? '.m' : '')) || url(file)); S.name = name; S.scene = new THREE.Scene(); S.group = new THREE.Group(); S.scene.add(S.group)
    if (name === 'arbol') return (E.sets.arbol = S)
    S.mat = L.make(); S.clear = L.make({}, { clear: 1 }); S.mats = [S.mat, S.clear]; S.used = performance.now(); await (BUILD[name] || SETUP[file])?.(E, S); await plant(S); S.scene.updateMatrixWorld(true)
    if (!S.sh && !S.manual) { S.sh = E.shadow(); E.useShadow(S.mats, S.sh); S.cast = () => { S.scene.updateMatrixWorld(true); E.cast(S.sh, [S.scene], S.c || v3.set(0, 0, 0).clone(), S.r || S.meta.shadow || 20) }; S.stale = true }
    try { await R.compileAsync(S.scene, cam) } catch {} // first use of a material must not freeze the scroll
    E.sets[name] = S; E.dirty = true; kick(); return S
  })().catch((e) => { console.warn(name, e); jobs[name] = null; if (cur && E.act && ACTS[cur.a].sets(cur.p, E).includes(name)) onFail?.(); else if (!E.act && ACTS[st.a].sets(st.p, E).includes(name)) onFail?.() })
  const drop = (name) => { const S = E.sets[name]; if (!S || name === 'arbol') return; S.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose() }); if (!S.own) for (const g of Object.values(S.parts)) { g.dispose(); g.userData.clear?.dispose() } for (const m of S.mats) m.dispose(); S.sh?.rt.dispose(); S.free?.(); delete E.sets[name]; delete jobs[name] }
  E.has = (...n) => n.every((k) => E.sets[k])

  // ---- which act, and where in it
  let st = { a: 'inicio', p: 0, b: null, u: 0 }, cur = null, raf = 0, last = 0, active = true, slow = 0, frames = 0, intro = 0
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 }, tracks = {}, pose = new Float64Array(12), P = new THREE.Vector3(), T = new THREE.Vector3(), O = new THREE.Vector3()
  const cams = (a) => tracks[a] ||= track(ACTS[a].cam[phone ? 'phone' : 'desk'])
  E.world = 'peru'
  function camera(a, p, b, u) { // b: neighbour act that shares the place; u: 0..1 on the way to it
    pose.set(cams(a)(p)); if (b) { const q = cams(b)(0), e = ss(0, 1, u); for (let i = 0; i < pose.length; i++) pose[i] = lerp(pose[i], q[i], e) }
    if (E.foto) { pose[7] = 0; if (!E.foto.oy) pose[8] = 0; E.foto.cam?.forEach((v, i) => { pose[i] = v }) } P.set(pose[0], pose[1], pose[2]); T.set(pose[3], pose[4], pose[5]); O.copy(P).sub(T); O.applyAxisAngle(UP, mouse.x * -.05); O.y += mouse.y * .03 * O.length(); P.copy(T).add(O); const dist = O.length()
    ACTS[a].move?.(E, p, P, T); cam.position.copy(P); cam.fov = pose[6]; cam.aspect = E.W / E.H; cam.near = Math.max(.25, dist * .03); cam.far = Math.max(dist * 6, pose[10] * 1.15); const shift = (E.shift || 0) + (phone && a === 'inicio' && E.H < 700 ? (700 - E.H) / 700 * 1.0 * (1 - ss(.05, .13, p)) : 0)
    cam.setViewOffset(E.W, E.H, -pose[7] * E.W, -(pose[8] + shift) * E.H, E.W, E.H); cam.lookAt(T); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); L.U.uFog.value.set(pose[9], pose[10], 0, 0); E.dist = dist
  }
  const V = new THREE.Vector3()
  E.project = (x, y, z) => { V.set(x, y, z).project(cam); return [(V.x * .5 + .5) * E.W, (-V.y * .5 + .5) * E.H, V.z < 1, V.z] }
  function draw(dt) {
    const { a, p, b, u } = cur, A = ACTS[a], m = a !== 'casa' || p >= .37 ? 0 : p < .325 ? 2 : 1; if (m !== onMap) { onMap = m; const w = want(); if (Math.abs(w - dpr) > .02) { dpr = w; size() } } E.shift = cur.shift || 0; const need = A.sets(p, E), miss = !E.has(...need); if (miss) { E.missing = a; E.anim.llega = { v: 1, to: 1, s: 5 } } else if (E.anim.llega?.to) { E.anim.llega.to = 0; E.dirty = true } const haze = Math.max(cur.mist, E.anim.llega?.v || 0); L.U.uMist.value = haze; L.U.uNight.value = 0; L.U.uTime.value = E.time; E.scenes.length = 0; E.act = a; E.p = p; E.intro = intro
    camera(a, p, b, u); if (E.foto?.run) E.foto.run(E); else A.run?.(E, p, dt, b, u) // E.foto: tools/laminas.mjs takes the still pictures
    for (const S of E.scenes) if (S.stale) { S.stale = false; S.cast?.() }
    R.info.reset(); R.setRenderTarget(null); R.clear(); if (haze < .995) for (const S of E.scenes) { S.used = performance.now(); R.render(S.scene || S, cam); if (S.over) R.render(S.over, cam) }
    onFrame?.(E, a, p, b, u)
  }
  E.show = (...n) => { for (const k of n) if (E.sets[k]) E.scenes.push(E.sets[k]) }
  // between the relief and the drawn map there is nothing to walk through: the last picture of one melts into the first of the other
  let melt = null; const crosses = (a, b) => (a === 'inicio' && b === 'casa') || (a === 'casa' && b === 'inicio')
  function hold(a) { const c = E.velo; if (!c || !E.ready || (E.anim.llega?.v || 0) > .5) return; E.dirty = false; draw(0); c.width = canvas.width; c.height = canvas.height; c.getContext('2d').drawImage(canvas, 0, 0); c.getAnimations().forEach((x) => x.cancel()); c.style.opacity = 1; melt = a }
  function release() { const c = E.velo, to = melt === 'inicio' ? 1.25 : .85; melt = null; c.style.opacity = 0; c.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `scale(${to})` }], { duration: 620, easing: 'cubic-bezier(.4,0,.3,1)' }) }
  E.anim = {} // values that run on time, not on scroll
  E.to = (k, v, speed = 7) => { const o = E.anim[k] ||= { v, to: v, s: speed }; if (o.to !== v) { o.to = v; o.s = speed; kick() } return o.v }
  function tick(now) {
    raf = 0; const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; if (!cur) return
    const go = (o, k, to, s) => { const d = to - o[k]; if (Math.abs(d) > .0006) { o[k] += d * s; E.dirty = true } }
    go(mouse, 'x', mouse.tx, dt * 3.4); go(mouse, 'y', mouse.ty, dt * 3.4)
    for (const o of Object.values(E.anim)) { const d = o.to - o.v; if (Math.abs(d) > .0008) { o.v += d * (1 - Math.exp(-dt * o.s)); E.dirty = true } else if (d) { o.v = o.to; E.dirty = true } }
    // the page eases after the finger, the same way everywhere
    const k = 1 - Math.exp(-dt * 8.5); if (st.hard && cur.shift !== st.shift) { cur.shift = st.shift; E.dirty = true } if (cur.a !== st.a || cur.b !== st.b) { const keep = cur; if (crosses(cur.a, st.a)) hold(cur.a); cur = { ...st }; if (keep.a === st.a) cur.p = keep.p; E.dirty = true } else for (const q of ['p', 'u', 'mist', 'shift']) { const d = st[q] - cur[q]; if (Math.abs(d) > .00003) { cur[q] += d * k; E.dirty = true } else cur[q] = st[q] }
    if (intro < 1 && E.ready) { intro = Math.min(1, intro + dt / 1.6); E.dirty = true }
    if (ACTS[cur.a].alive?.(E, cur.p) && tier && cur.mist < .5) { E.time += dt; E.dirty = true }
    if (!E.dirty || !active) return
    E.dirty = false; draw(dt); if (melt && E.has(...ACTS[cur.a].sets(cur.p, E))) release(); if (E.after) { E.after(); E.after = null }
    // a machine that cannot keep up gets fewer pixels, not fewer frames
    if (E.ready && ++frames > 20) { slow = Math.max(0, slow + (dt > .027 ? 1 : -.6)); if (slow > 16 && quality > .45) { quality *= .82; const w = want(); slow = 0; if (w < dpr - .01) { dpr = w; size(); E.dirty = true } } }
    kick()
  }
  function kick() { if (!raf && active) raf = requestAnimationFrame(tick) }
  function size() { R.setPixelRatio(dpr); R.setSize(E.W, E.H, false) }
  let wait = 0
  Object.defineProperties(E, { dpr: { get: () => dpr }, cur: { get: () => cur } })
  Object.assign(E, {
    kick,
    resize() { E.W = canvas.clientWidth; E.H = canvas.clientHeight; size(); E.dirty = true; kick() },
    /** s: {a, p, b, u, mist, shift, near:[acts worth having ready]} */
    go(s, jump) { st = s; if (s.a !== 'inicio' || s.p > .001) E.moved = true; // a phone that has not scrolled yet only gets the first trip
      if (!cur || jump) { cur = { ...s }; E.dirty = true } clearTimeout(wait); E.request(s.near, s.a, s.p); kick() },
    request(near, a, p) {
      const want = new Set(['arbol', ...ACTS[a].sets(p, E)]); for (const s of want) E.need(s)
      const more = () => { if (!E.ready) return void (wait = setTimeout(more, 120)); for (const n of phone && !E.moved ? [a] : near || []) for (const s of ACTS[n].sets(n === a ? p : 0, E, true)) { want.add(s); E.need(s) } ; const names = Object.keys(E.sets).filter((n) => !want.has(n)).sort((x, y) => E.sets[x].used - E.sets[y].used); while (names.length > (phone ? 1 : tier < 2 ? 2 : 6)) drop(names.shift()) }; wait = setTimeout(more, 180) // the first scene has the whole line to itself
    },
    active(v) { active = v; if (v) { last = performance.now(); E.dirty = true; kick() } }, pointer(x, y) { mouse.tx = x; mouse.ty = y; kick() }, skipIntro() { intro = 1; E.dirty = true; kick() },
    redraw() { E.dirty = true; kick() }, start() { if (!E.ready) { E.ready = true; onReady?.(); kick() } },
    texture(src, then) { const t = new THREE.Texture(); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = Math.min(8, R.capabilities.getMaxAnisotropy()); const i = new Image(); i.onload = () => { (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => { t.image = i; t.needsUpdate = true; t.ok = true; E.dirty = true; kick(); then?.(t) }) }; i.src = src; return t },
  })
  const lost = (e) => { e.preventDefault(); location.reload() }
  canvas.addEventListener('webglcontextlost', lost)
  /** WEB-LANDING56: the visitor left the page: stop drawing, free the graphics memory, keep the lost-context reload from firing */
  E.dispose = () => {
    active = false; cancelAnimationFrame(raf); raf = 0; clearTimeout(wait)
    canvas.removeEventListener('webglcontextlost', lost)
    for (const S of Object.values(E.sets)) S?.scene?.traverse((o) => { o.geometry?.dispose?.() })
    R.dispose(); R.forceContextLoss()
  }
  return E
}
