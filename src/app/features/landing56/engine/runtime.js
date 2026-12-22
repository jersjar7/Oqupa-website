import { HOMES, PERU, OPENED, NEGOCIO, ANALITICA, IA, CHAT, view } from './data.js'
import { PHONE_WORDS } from './telefono.js'
import { clamp, lerp, ss } from './3d/mates.js'

/**
 * WEB-LANDING56: the approved landing's scroll director, ported from landing-56/src/main.js.
 * It binds to the markup already in the page (`root`), so the words are real HTML before any of this
 * runs, and it hands everything back when the visitor leaves: `mount()` returns the cleanup.
 * `opts.calm` forces the still-picture version (reduced motion, no graphics chip, data saver).
 */
export function mount(ROOT, opts = {}) {
const off = [], on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); off.push(() => t.removeEventListener(ev, fn, o)) }
let dead = false

const $ = (s, r = ROOT) => r.querySelector(s), $$ = (s, r = ROOT) => [...r.querySelectorAll(s)]
const root = ROOT, q = new URLSearchParams(location.search)
const phone = matchMedia('(max-width:900px)').matches
const gpu = () => { try { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return null; const x = g.getExtension('WEBGL_debug_renderer_info'), n = x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; g.getExtension('WEBGL_lose_context')?.loseContext(); return n || 'gpu' } catch { return null } }
const GPU = gpu(), soft = /swiftshader|llvmpipe|software|basic render/i.test(GPU || '')
const calm = opts.calm || q.has('calma') || matchMedia('(prefers-reduced-motion: reduce)').matches || !!navigator.connection?.saveData || innerHeight < 480 || !GPU || (soft && !q.has('nivel'))
// 0 simple, 1 middle, 2 full
const tier = q.has('nivel') ? +q.get('nivel') : phone ? ((navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4 || /Adreno \(TM\) [2-5]\d\d|Mali-(4|T|G5\d|G3\d)|PowerVR/i.test(GPU) ? 0 : 1) : (/Intel|UHD|HD Graphics|Iris|Vega/i.test(GPU) || (navigator.hardwareConcurrency || 8) <= 4 ? 1 : 2)
root.classList.toggle('calma', calm)
const go = (y) => scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' })
if (phone) { for (const [s, t] of PHONE_WORDS) { const e = $(s); if (e) e.textContent = t; else console.warn('sin texto', s) } $$('.solo-pc').forEach((e) => e.remove()) } else $$('.solo-tel').forEach((e) => e.remove())
$$('img[data-p]').forEach((i) => { i.src = view(i.dataset.p) })

// ------------------------------------------------------------------ the one listing card
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 14c1.5-1.5 3-3.2 3-5.500A5.500 5.500 0 0 0 16.500 3c-1.800 0-3 .5-4.500 2-1.500-1.500-2.700-2-4.500-2A5.500 5.500 0 0 0 2 8.500c0 2.300 1.500 4 3 5.500l7 7Z"/></svg>'
const HOUSE = '<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="currentColor" d="M5 50 50 5l45 45v50H62V70H38v30H5Z"/></svg>'
const TOWER = '<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M18 0h64v100H60V74H40v26H18ZM32 14v13h13V14Zm23 0v13h13V14ZM32 42v13h13V42Zm23 0v13h13V42Z"/></svg>'
const globalSaved = new Set()
const ARROW = (c, l, d) => `<button type="button" class="flecha ${c}" aria-label="${l}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></button>`
const ARROWS = ARROW('izq', 'Foto anterior', 'm14.5 5-7 7 7 7') + ARROW('der', 'Foto siguiente', 'm9.5 5 7 7-7 7')
const arrows = (box, strip) => $$('.flecha', box).forEach((b) => { b.onclick = () => strip.scrollBy({ left: strip.clientWidth * (b.classList.contains('der') ? .9 : -.9), behavior: calm ? 'auto' : 'smooth' }) })
function card(host, saved = globalSaved) {
  let home, i = 0
  const show = (h) => {
    home = h; i = 0
    host.innerHTML = `<article class="ficha"><h3>${h.t} en ${h.zone}</h3><p class="esp">${h.specs}</p>
      <div class="fotos"><div class="tira" tabindex="0" role="group" aria-label="Fotos de ${h.t} en ${h.zone}">${h.imgs.map((s, n) => `<img src="${s}" alt="Foto ${n + 1} de ${h.imgs.length}" draggable="false"${n ? ' loading="lazy"' : ''}>`).join('')}</div>${h.imgs.length > 1 ? ARROWS : ''}
      ${h.main ? '<span class="nuevo">Nuevo</span>' : ''}<button type="button" class="cora" aria-label="Guardar" aria-pressed="${saved.has(h.id)}">${HEART}</button>
      <div class="puntos">${h.imgs.map((_, n) => `<i${n ? '' : ' class="on"'}></i>`).join('')}</div></div>
      <div class="fila"><div><span class="op">${h.op === 'v' ? 'Venta' : 'Alquiler'}</span><span class="pre"><span class="rueda">${h.price}</span>${h.per ? `<small>${h.per}</small>` : ''}</span></div><button type="button" class="btn btn-verde ver" aria-label="Ver ${h.t} en ${h.zone}">Ver</button></div></article>`
    const strip = $('.tira', host)
    strip.onscroll = () => { const n = Math.round(strip.scrollLeft / strip.clientWidth); if (n !== i) { i = n; $$('.puntos i', host).forEach((d, k) => d.classList.toggle('on', k === n)) } }
    arrows(host, strip)
    $('.cora', host).onclick = () => { saved.has(h.id) ? saved.delete(h.id) : saved.add(h.id); $('.cora', host).setAttribute('aria-pressed', saved.has(h.id)) }
    $('.ver', host).onclick = () => api.ver(h)
  }
  const api = {
    show, get home() { return home }, ver: viewer,
    photo(n) { const s = $('.tira', host); if (s && api.at !== n) { api.at = n; s.scrollTo({ left: n * s.clientWidth, behavior: calm ? 'auto' : 'smooth' }) } },
  }
  return api
}
arrows($('.visor-marco'), $('#visorFotos'))

const visor = $('#visor')
function viewer(h, price = h.price) {
  $('#visorFotos').innerHTML = h.imgs.map((s, n) => `<img src="${s}" alt="Foto ${n + 1} de ${h.imgs.length}">`).join('')
  $('#visorT').textContent = `${h.t} en ${h.zone}`; $('#visorS').textContent = h.specs; $('#visorP').textContent = price + (h.per || '')
  visor.showModal(); $('#visorFotos').scrollLeft = 0
}
$('.cerrar', visor).onclick = () => visor.close()
visor.onclick = (e) => { if (e.target === visor) visor.close() }


// a real screen of Oqupa, large
const lupa = $('#lupa')
const enlarge = (n, alt) => { const i = $('img', lupa); i.src = view(n); i.alt = alt; $('#lupaT').textContent = alt; lupa.classList.toggle('alta', !n.startsWith('w-')); lupa.showModal() }
on(document, 'click', (e) => { const b = e.target.closest('[data-ver]'); if (b) enlarge(b.dataset.ver, b.getAttribute('aria-label')?.replace('Ver en grande: ', '') || 'Pantalla de ejemplo') })
$('.cerrar', lupa).onclick = () => lupa.close(); lupa.onclick = (e) => { if (e.target === lupa) lupa.close() }

// ------------------------------------------------------------------ pins and cards of the trip and the map
let E = null, op = 'v'
const pinOf = (h, i, box, pick) => { const el = document.createElement('button'); el.type = 'button'; el.className = `opin ${h.op}`; el.style.setProperty('--r', `${(i % 6) * .05}s`); el.innerHTML = `<b>${h.t === 'Casa' ? HOUSE : h.t === 'Terreno' ? LOT : TOWER}${h.pin}</b>`; el.setAttribute('aria-label', `${h.t} en ${h.zone}, ${h.pin}`); el.onclick = () => pick(h); box.append(el); return { h, el, i, x: 0, y: 0, z: 0 } }
const LOT = '<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="currentColor" d="M8 30 50 12l42 18v52L50 96 8 82Zm12 9v34l30 10 30-10V39L50 26Z" fill-rule="evenodd"/></svg>'
const cP = card($('#lugarPeru')), cM = card($('#lugar')), main = HOMES[0]
let pickP = PERU[0], pickM = main; cP.show(pickP); cM.show(main)
const selP = (h) => { pickP = h; cP.show(h); pinsP.forEach((n) => n.el.classList.toggle('sel', n.h === h)) }
const pinsP = PERU.map((h, i) => pinOf(h, i, $('#pinesPeru'), (x) => { if (act === 'inicio' && actP < .78) viewer(x); else selP(x) }))
const pinsM = HOMES.map((h, i) => pinOf(h, i, $('#pines'), choose))
function choose(h) { pickM = h; cM.at = -1; cM.show(h); pinsM.forEach((n) => n.el.classList.toggle('sel', n.h === h)) }
selP(PERU[0]); choose(main)
const inPhone = (h) => !phone || h.m[0] < 330
let pinKey = ''
$$('[data-op]').forEach((b) => { b.onclick = () => { op = b.dataset.op; $$('[data-op]').forEach((x) => x.setAttribute('aria-pressed', x === b)); choose(HOMES.find((h) => h.op === op)); if (E) { E.pinKey = op; E.redraw() } pinKey = '' } })
cM.ver = (h) => { if (h.main && act === 'casa' && actP < .35 && !calm) go(yOf('casa', .57)); else viewer(h) }

const NOTES = [['3 habitaciones', 3.4, 1.4, 1.2, 1, .555, .6], ['3 baños', -4.9, .7, -3.4, 1, .565, .6, 1], ['216 m²', 6, 1.5, -1.5, 0, .575, .6], ['Sala', -4.9, 1.1, 1.9, 0, .65, .715, 1], ['Cocina', 3, 1.4, -2.2, 0, .752, .818], ['Comedor', 3.1, 1, 1.5, 0, .757, .818], ['Principal', 3.5, 1, .8, 1, .86, .92], ['Dos camas', -3.4, .8, 1.4, 1, .866, .92, 1], ['Estudio', 4.6, .8, -3.2, 1, .872, .92]]
  .map(([t, x, y, z, f, a, b, left]) => { const el = document.createElement('div'); el.className = 'nota' + (left ? ' izq' : ''); el.innerHTML = `<i></i><span>${t}</span>`; $('#notas').append(el); return { el, x, y, z, f, a, b } })
const tr = (el, x, y) => { el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)` }
let photoAt = -1
/** on a phone a price never sits under the words or on the card */
let zT = 0, zone = [0, 1e9]
function clearZone(id) { const now = performance.now(); if (now - zT > 90) { zT = now; const t = $(`#${id} .cuadro.on`), c = $(`#${id} .ficha-lugar.on`); zone = [t ? t.getBoundingClientRect().bottom : 0, c ? c.getBoundingClientRect().top : 1e9] } return zone }
function paintTrip(e, p) {
  const all = p > .79 && p < .955
  for (const n of pinsP) {
    const h = n.h, stop = h.k && ({ lima: p < .07, arequipa: p > .245 && p < .33, cusco: p > .445 && p < .525, iquitos: p > .635 && p < .715 })[h.k], on = all || stop; n.el.classList.toggle('on', !!on); n.el.tabIndex = on ? 0 : -1; if (!on) continue
    const X = (h.g[0] + 75.2) * 22, Z = -(h.g[1] + 9.2) * 22, w = all ? [X, 9, Z] : AT(h.k, ...h.w); const [x, y] = e.project(...w); if (phone && (([a, b]) => y - 58 < a || y > b)(clearZone('inicio'))) { n.el.classList.remove('on'); n.el.tabIndex = -1 } { const w = (n.w ||= n.el.firstChild.offsetWidth / 2 + 12); tr(n.el, phone ? clamp(x, w, innerWidth - w) : x, y) }
  }
  $('#lugarPeru').classList.toggle('on', p > .805 && p < .955)
}
function paintHouse(e, p) {
  const live = p > .065 && p < .265; const k = live + op + pickM.id
  if (k !== pinKey) { pinKey = k; for (const { h, el } of pinsM) { const on = live && h.op === op && inPhone(h); el.classList.toggle('on', on); el.tabIndex = on ? 0 : -1 } }
  if (p > .05 && p < .28) for (const n of pinsM) { const [x, y] = e.project(n.h.m[0], n.h.main ? (phone ? 78 : 50) : (n.h.t === 'Casa' ? 6.2 : 11.8) * (phone ? 23 : 15.5), n.h.m[1]); const w = (n.w ||= n.el.firstChild.offsetWidth / 2 + 10); tr(n.el, phone ? clamp(x, w, innerWidth - w) : x, y); if (phone) { const [a, b] = clearZone('casa'), out = y - 40 < a || y > b; n.el.style.visibility = out ? 'hidden' : '' } }
  const C = e.sets.casa_hero
  for (const n of NOTES) { const on = p > n.a && p < n.b; n.el.classList.toggle('on', on); if (C && (on || Math.abs(p - n.a) < .02)) { let [x, y] = e.project(n.x, n.y + (n.f ? C.f[n.f].g.position.y : 0), n.z); if (phone) { const w = (n.w ||= n.el.lastChild.offsetWidth) / 2 + 8; x = clamp(x, w, innerWidth - w) } else if (x > innerWidth - 230) x = innerWidth - 230; tr(n.el, x, y) } }
  const place = $('#lugar'); place.classList.toggle('on', p > .085 && p < .28 || p > .41)
  if (p > .4 && cM.home !== main) choose(main)
  const f = p < .62 ? 0 : p < .725 ? 1 : p < .83 ? 2 : p < .93 ? 3 : 0; if (p > .4 && f !== photoAt) { photoAt = f; cM.photo(f) }
  $('#credito').hidden = p > .42
}

// ---- names on the map: real text, so it is sharp on every screen
const rot = $('#rotulos'), pool = new Map(); let names = null, W2 = document.createElement('canvas').getContext('2d')
function paintNames(e, p) {
  const M = e.sets.mapa?.map, on = act === 'casa' && p < .4 && M && e.cur.mist < .6; if (!on) { if (pool.size) { pool.forEach((o) => o.el.remove()); pool.clear() } return }
  if (!names) { W2.font = '500 13px Barlow'; names = [...M.places.map(([t, x, z, k]) => ({ t: t.toUpperCase(), x, z, c: 'barrio', r: k ? 8.5 : 7 })), ...M.labels.map(([t, x, z, dx, dz, c, L]) => ({ t, x, z, dx, dz, L, c: c === 9 ? 'rio' : 'calle', r: c }))].map((n) => ({ ...n, w: W2.measureText(n.t).width * (n.c === 'barrio' ? 1.18 : 1) })) }
  const ppm = 1 / (e.dist * 2 * Math.tan(e.cam.fov * Math.PI / 360) / e.H), used = [], keep = new Set(), H = e.H, W = e.W; for (const n of pinsM) if (n.el.classList.contains('on')) { const m = e.project(n.h.m[0], 40, n.h.m[1]), g = e.project(n.h.m[0], 0, n.h.m[1]), s = (n.h.main ? (phone ? 52 : 36) : phone ? 40 : 27) * ppm; used.push([m[0], m[1], 62, 58], [g[0], g[1], s, s * .8]) } // a street name never runs under a model house
  const lim = phone ? 11 : 26, cand = names.filter((n) => (n.c === 'barrio' ? ppm > .3 && ppm < 2.4 : n.L * ppm > n.w + 26 && ppm * (n.r > 2 ? 30 : 9) > 11)).sort((a, b) => (pool.has(b) - pool.has(a)) || b.r - a.r)
  for (const n of cand) {
    if (keep.size >= lim) break; const [x, y, front, z] = e.project(n.x, 0, n.z); if (!front || z > .9999 || x < 30 || y < 70 || x > W - 30 || y > H - 20) continue
    let a = 0; if (n.dx !== undefined) { const [x2, y2] = e.project(n.x + n.dx * 12, 0, n.z + n.dz * 12); a = Math.atan2(y2 - y, x2 - x); if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI }
    const hw = (Math.abs(Math.cos(a)) * n.w + Math.abs(Math.sin(a)) * 16) / 2 + 8, hh = (Math.abs(Math.sin(a)) * n.w + Math.abs(Math.cos(a)) * 16) / 2 + 8; if (used.some((u) => Math.abs(u[0] - x) < u[2] + hw && Math.abs(u[1] - y) < u[3] + hh)) continue
    used.push([x, y, hw, hh]); keep.add(n); let o = pool.get(n); if (!o) { const el = document.createElement('span'); el.className = n.c; el.textContent = n.t; rot.append(el); o = { el }; pool.set(n, o); requestAnimationFrame(() => el.classList.add('on')) }
    o.el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${a.toFixed(4)}rad) translate(-50%,-50%)`
  }
  pool.forEach((o, n) => { if (!keep.has(n)) { o.el.remove(); pool.delete(n) } }); rot.style.opacity = 1 - ss(.32, .38, p)
}

// ------------------------------------------------------------------ the sentence
const escena = $('#escena'), place2 = $('#lugar2'), heart2 = new Set(), c2 = card(place2, heart2); c2.show(main); c2.ver = (h) => viewer(h, $('.pre', place2).textContent)
const steps = $$('.paso'); let st = -2
function fraseState(s) {
  if (s === st) return
  const before = st; st = s; escena.dataset.estado = s
  steps.forEach((el, i) => { el.classList.toggle('on', i <= Math.max(0, s) && s >= 0 || calm); el.classList.toggle('ya', i === Math.max(0, s)) })
  if (s >= 0 && before < 0 || s < 0 && before >= 0) { s >= 0 ? heart2.add(main.id) : heart2.delete(main.id); $('.cora', place2).setAttribute('aria-pressed', s >= 0) }
  const pre = $('.pre', place2), txt = s >= 1 ? 'US$ 158,000' : main.price
  if (pre.textContent !== txt) { pre.firstElementChild.textContent = txt; pre.classList.remove('baja'); void pre.offsetWidth; pre.classList.add('baja') }
}
$$('.pal').forEach((b) => { b.onclick = () => { const i = +b.dataset.ve; calm ? fraseState(i) : go(yOf('frase', [.22, .5, .82][i])) } })

// ------------------------------------------------------------------ the green house opens
const verde = $('#casaVerde')
function puertaPaint(p) {
  const e = Math.pow(ss(.02, .62, p), 2.1), W = innerWidth, H = innerHeight, r = (phone ? 62 : 92) + e * Math.max(W, H) * 1.75, cx = W / 2, cy = H * .54
  // the house of the logo: roof, eaves, walls, and its arched door while it is small
  const pt = (x, y) => `${(cx + x * r).toFixed(1)}px ${(cy + y * r).toFixed(1)}px`, d = .24 * (1 - ss(0, .2, e))
  const door = []; if (d > .002) for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; door.push(pt(Math.cos(a) * d, 1 - d * 1.6 - Math.sin(a) * d)) }
  verde.style.clipPath = `polygon(${[pt(0, -1), pt(1, -.16), pt(1, 1), ...(door.length ? [pt(d, 1), ...door, pt(-d, 1)] : []), pt(-1, 1), pt(-1, -.16)].join(',')})`
  verde.style.setProperty('--o', ss(.24, .42, p).toFixed(3))
}

// ------------------------------------------------------------------ your listing, dropped on the street
const F = { op: 'venta', tipo: 'casa', ver: 'punto' }, range = $('#precio'), pinDemo = $('#pinDemo'), zona = $('#zona')
const STEP = { venta: [25000, 280000, 1000], mes: [500, 6000, 50], noche: [60, 700, 10] }
const money = () => { const [a, b, s] = STEP[F.op], v = Math.round((a + (b - a) * range.value / 100) / s) * s; return (F.op === 'venta' ? 'US$ ' : 'S/. ') + v.toLocaleString('en-US') + (F.op === 'mes' ? '/mes' : F.op === 'noche' ? '/noche' : '') }
function priceUi() { const m = money(); $('#monto').textContent = m; $('b', pinDemo).innerHTML = (F.tipo === 'depa' ? TOWER : F.tipo === 'lote' ? LOT : HOUSE) + m; range.style.setProperty('--v', range.value + '%'); range.setAttribute('aria-valuetext', m); pinDemo.className = 'opin on grande ' + (F.op === 'venta' ? 'v' : 'a') }
function drop() { if (!E) return; E.kind = F.tipo; E.anim.cae = { v: 0, to: 1, s: 3.4 }; E.redraw() }
range.oninput = priceUi
$$('.opciones').forEach((g) => { g.onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return
  const k = g.dataset.campo; if (F[k] === b.dataset.v) return
  F[k] = b.dataset.v; $$('button', g).forEach((x) => x.setAttribute('aria-pressed', x === b))
  if (k === 'op' && F.tipo === 'lote' && F.op === 'noche') $('[data-v=casa]').click()
  if (k === 'tipo' && F.op === 'noche' && F.tipo === 'lote') $('[data-v=venta]').click()
  if (k === 'tipo' || (k === 'ver' && F.ver === 'punto')) drop()
  if (k === 'ver') { zona.classList.toggle('on', F.ver === 'zona'); E?.redraw() }
  priceUi()
} })
priceUi()

// ------------------------------------------------------------------ your brand on the sign
const marca = $('#marca'), slugOf = (n) => n.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'tu-marca'
marca.oninput = () => { $('#slug').textContent = slugOf(marca.value); if (E) { E.brand = marca.value.trim() || 'Tu marca'; E.sets.tienda?.sign(E.brand) } }
let noteT = 0
$('#copiar').onclick = async () => { const u = 'https://oqupa.com/' + slugOf(marca.value), n = $('#notaMarca'); try { await navigator.clipboard.writeText(u); n.textContent = 'Enlace de ejemplo copiado' } catch { n.textContent = u } clearTimeout(noteT); noteT = setTimeout(() => { n.textContent = 'Vista previa de un enlace · No crea una página real.' }, 3200) }

// ------------------------------------------------------------------ thirty days, thirty houses
const DAYS = 30, end = new Date(2026, 11, 20), day = (i) => { const d = new Date(end); d.setDate(d.getDate() - (DAYS - 1 - i)); return d }, name = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })
const SERIES = {
  abrieron: { v: OPENED, t: 'veces la abrieron en 30 días', u: ['vez la abrieron', 'veces la abrieron'] },
  mostro: { v: OPENED.map((n, i) => n * 11 + (i * 7) % 13 + 4), t: 'veces se mostró en 30 días', u: ['vez se mostró', 'veces se mostró'] },
  whatsapp: { v: OPENED.map((n, i) => n > 7 ? 2 : n > 4 && i % 2 ? 1 : 0), t: 'veces tocaron WhatsApp en 30 días', u: ['vez tocaron WhatsApp', 'veces tocaron WhatsApp'] },
}
let serie = 'abrieron', totalRaf = 0; const total = $('#total'), dato = $('#dato')
const floorsOf = (s) => { const v = SERIES[s].v, m = Math.max(...v); return v.map((n) => n / m * 5) }
function count() {
  cancelAnimationFrame(totalRaf); const sum = SERIES[serie].v.reduce((a, b) => a + b), n0 = +total.dataset.n || 0, t0 = performance.now(); $('#totalTxt').textContent = SERIES[serie].t
  const f = (now) => { const t = calm ? 1 : clamp((now - t0) / 1400), n = Math.round(n0 + (sum - n0) * (1 - (1 - t) ** 3)); total.textContent = n.toLocaleString('en-US'); total.dataset.n = n; if (t < 1) totalRaf = requestAnimationFrame(f) }; f(t0)
  $('#tabla').innerHTML = `<caption>Los mismos datos, día por día</caption><tr><th>Día</th><th>${SERIES[serie].t}</th></tr>` + SERIES[serie].v.map((n, i) => `<tr><td>${name.format(day(i))}</td><td>${n}</td></tr>`).join('')
  if (E) { E.series = floorsOf(serie); E.redraw() }
}
$$('[data-serie]').forEach((b) => { b.onclick = () => { serie = b.dataset.serie; $$('[data-serie]').forEach((x) => x.setAttribute('aria-pressed', x === b)); count() } })
let counted = false, mx = -1, my = 0
function paintDays(e, p) { // the number of the house under the pointer (on a phone: the highest day)
  const S = e.sets.casitas, live = S && p > .1 && p < .3; if (!live) return dato.classList.remove('on')
  let i = -1; const v = SERIES[serie].v; if (mx >= 0) { let b = 1e9; for (let k = 0; k < 30; k++) { const [x] = e.project(S.x(k), 0, 1); if (Math.abs(x - mx) < b) { b = Math.abs(x - mx); i = k } } if (my < e.H * .45 || b > 60) i = -1 } if (i < 0) i = v.indexOf(Math.max(...v))
  const [x, y] = e.project(S.x(i), S.top(i) + .6, 0); if (x < 40 || x > e.W - 40) return dato.classList.remove('on')
  $('b', dato).textContent = `${v[i]} ${SERIES[serie].u[v[i] === 1 ? 0 : 1]}`; $('span', dato).textContent = name.format(day(i)); dato.classList.add('on'); const w = dato.offsetWidth; tr(dato, clamp(x - w / 2, 8, e.W - w - 8), y - dato.offsetHeight - 8)
}

// ------------------------------------------------------------------ the three stories: chips, words, real screens
const HIST = {}
for (const box of $$('.historia')) {
  const k = box.dataset.historia, items = { pro: NEGOCIO, analitica: ANALITICA, ia: IA }[k], wall = k === 'pro' && !calm
  box.innerHTML = `<div class="chips" role="group" aria-label="Vistas del producto">${items.map(([c], i) => `<button type="button" data-i="${i}">${c}</button>`).join('')}</div><div class="hojas">${items.map(([, v, t, l, pts], i) => `<article data-i="${i}"><h3>${t}</h3><p>${l}</p><ul>${pts.map((x) => `<li>${x}</li>`).join('')}</ul>${calm ? `<button type="button" class="pantalla" data-ver="${v}" aria-label="Ver en grande: ${t}"><img src="${view(v)}" alt="${t}" width="1700" height="1063" loading="lazy"></button>` : ''}</article>`).join('')}</div>` + (calm ? '' : `<div class="vistas">${wall ? '<button type="button" class="pared" data-ver="w-props" aria-label="Ver en grande"></button>' : items.map(([, v, t], i) => `<button type="button" class="pantalla" data-i="${i}" data-ver="${v}" aria-label="Ver en grande: ${t}"><img data-src="${view(v)}" alt="${t}" width="1700" height="1063"></button>`).join('')}</div>`)
  const h = HIST[k] = { box, items, i: -1, a: +box.dataset.de, b: Math.min(1, +box.dataset.a), set(i) {
    if (i === h.i) return; h.i = i; $$('[data-i]', box).forEach((e) => { const n = +e.dataset.i; e.classList.toggle('on', n === i); e.classList.toggle('ido', n < i); if (e.matches('.chips button')) e.setAttribute('aria-current', n === i); const im = $('img[data-src]', e); if (im && Math.abs(n - i) < 2 && !im.src) im.src = im.dataset.src })
    const c = $('.chips', box), b = c.children[i]; if (c.scrollWidth > c.clientWidth) c.scrollTo({ left: b.offsetLeft + b.offsetWidth / 2 - c.clientWidth / 2, behavior: calm ? 'auto' : 'smooth' })
    if (k === 'pro') { const w = $('.pared', box); if (w) { w.dataset.ver = items[i][1]; w.setAttribute('aria-label', 'Ver en grande: ' + items[i][2]) } if (E) { E.slide = i; E.redraw() } }
    if (k === 'ia' && E) { E.doors = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 1, 1]][i]; E.redraw() }
    if (k === 'analitica' && E && act === 'analitica') { E.series = [floorsOf(serie), OPENED.map((_, i) => [5, 3.6, 2.2, 1.2, .5][Math.floor(i / 6)]), OPENED.map((_, i) => 2.4 + 2.2 * Math.sin(i * .42)), OPENED.map((n, i) => i % 5 === 2 ? 4.6 : .4), floorsOf('mostro')][i]; E.redraw() }
  } }
  $$('.chips button', box).forEach((b) => { b.onclick = () => { const i = +b.dataset.i; calm ? ($$('.chips button', box).forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-current', on) }), $(`article[data-i="${i}"]`, box).scrollIntoView({ block: 'center' })) : go(yOf(box.closest('[data-acto]').id, h.a + (h.b - h.a) * (i + .5) / items.length)) } })
  if (calm) h.set(0)
}
const storyAt = (k, p) => { const h = HIST[k]; if (h && p > h.a - .06) h.set(clamp(Math.floor((p - h.a) / (h.b - h.a) * h.items.length), 0, h.items.length - 1)) }
function paintWall(e, p) { const w = $('.pared'); if (!w || p < .09) return; const [x0, y0] = e.project(1.75 - 3.93, 5.25, -3.53), [x1, y1] = e.project(1.75 + 3.93, .87, -3.53); const r = w.offsetParent.getBoundingClientRect(); Object.assign(w.style, { left: x0 - r.left + 'px', top: y0 - r.top + 'px', width: x1 - x0 + 'px', height: y1 - y0 + 'px' }) }
const letreros = $$('#letreros span')
function paintDoors(e, p) { const on = p > .1 && p < .86; const box = $('#ia .historia'), cb = on ? $('.chips', box).getBoundingClientRect().bottom : 0, vr = on ? $('.vistas', box).getBoundingClientRect() : 0; letreros.forEach((el, i) => { el.classList.toggle('si', !!E?.doors?.[i]); const [x, y] = e.project([-3.7, 0, 3.7][i], 4.25, .2); el.classList.toggle('on', on && y - 20 > cb && !(y + 20 > vr.top && y - 20 < vr.bottom && x + 48 > vr.left && x - 48 < vr.right)); tr(el, x, y) }) }

// ------------------------------------------------------------------ pause a home, see it leave the map
const INV = [['Casa en Los Ejidos', HOMES[4].imgs[0], 28, 40], ['Departamento en Castilla', HOMES[5].imgs[0], 72, 62]].map(([t, img, x, y], i) => {
  const r = document.createElement('div'); r.className = 'fila-inv'; r.innerHTML = `<img src="${img}" alt="" width="64" height="64" loading="lazy"><span>${t}</span><button type="button" class="btn btn-linea" aria-label="Pausar: ${t}">Pausar</button>`; $('#lista').append(r)
  const p = document.createElement('div'); p.className = 'opin v on'; p.style.left = x + '%'; p.style.top = y + '%'; p.innerHTML = `<b>${i ? TOWER + 'US$ 96k' : HOUSE + 'US$ 185k'}</b>`; $('#miniMapa').append(p); const o = { on: true }
  $('button', r).onclick = (e) => { o.on = !o.on; e.target.textContent = o.on ? 'Pausar' : 'Reactivar'; e.target.setAttribute('aria-label', (o.on ? 'Pausar: ' : 'Reactivar: ') + t); r.classList.toggle('pausada', !o.on); p.classList.toggle('on', o.on); const n = INV.filter((q) => q.on).length; $('#activas').textContent = `Sol del Norte · ${n} ${n === 1 ? 'activa' : 'activas'}` }; return o })

// ------------------------------------------------------------------ the assistant's conversation
let said = 0
function chat() { $('#chatLog').innerHTML = CHAT.slice(0, said + 1).map(([w, t], i) => `<p class="${w === 'in' ? 'entra' : 'sale'}${i === said ? ' nueva' : ''}">${t}</p>`).join(''); const b = $('#chatNext'); b.textContent = ['Ver cómo responde →', 'Elegir un horario →', 'Confirmar visita →', '✓ Visita agendada'][said]; if (said > 2 && document.activeElement === b) $('#chatOtra').focus(); b.disabled = said > 2; const l = $('#chatLog'); l.scrollTop = l.scrollHeight }
$('#chatNext').onclick = () => { said = Math.min(3, said + 1); chat() }; $('#chatOtra').onclick = () => { said = 0; chat() }; chat()

// ------------------------------------------------------------------ asesores, team, neighbours
const terna = $('#terna'), people = $$('.persona', terna)
people.forEach((b) => { b.onclick = () => {
  const on = b.getAttribute('aria-pressed') === 'true'; people.forEach((x) => x.setAttribute('aria-pressed', x === b && !on)); terna.classList.toggle('hay', !on)
  $('#elegido').textContent = on ? 'Elige a una persona. Son personas de ejemplo.' : `Elegiste a ${$('b', b).textContent}. Puedes cambiar cuando quieras.`
} })
const team = [1, 0], usd = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
function plan(ds, da) { team[0] = clamp(team[0] + ds, 1, 99); team[1] = clamp(team[1] + da, 0, team[0]); const cent = 999 + 299 * (team[0] - 1) + 599 * team[1], t = cent / 100; $('#nSeats').textContent = team[0]; $('#nAi').textContent = team[1]; $('#mes').textContent = 'US$ ' + usd(t); $('#mesS').textContent = `IGV incluido · aprox. S/. ${usd(Math.floor((cent * 375 + 500) / 1000) / 10)}`; if (E) { E.team = team; E.redraw() } }
$$('[data-n]').forEach((b) => { b.onclick = () => plan(+b.dataset.n, 0) }); $$('[data-ai]').forEach((b) => { b.onclick = () => plan(0, +b.dataset.ai) })
const VEC = import.meta.glob('./img/vecinos/*.webp', { eager: true, import: 'default', query: '?url' }), vecinos = $('#vecinos')
vecinos.innerHTML = Object.values(VEC).map((s, i) => `<img src="${s}" alt="" loading="lazy" style="--r:${i * .06}s;--g:${i % 2 ? 6 : -6}deg">`).join('')
const hop = (e) => { const t = e.target; if (t.tagName !== 'IMG' || t.classList.contains('salta') || calm) return; t.classList.add('salta'); t.onanimationend = () => t.classList.remove('salta') }
vecinos.addEventListener('pointerover', hop); vecinos.addEventListener('pointerdown', hop)
const seenIo = new IntersectionObserver((es, o) => { if (es.some((e) => e.isIntersecting)) { vecinos.classList.add('on'); o.disconnect() } }, { rootMargin: '0px 0px -8% 0px' }); seenIo.observe(vecinos); off.push(() => seenIo.disconnect())

// ------------------------------------------------------------------ the director: scroll -> act, camera, light, ring
// ring: centre x, centre y (share of the screen), diameter (share of the shorter... width on phones, height on computers), opacity
const RING = phone
  ? { inicio: [.74, .52, .8, 1], casa: [.5, .5, .5, 0], frase: [.7, .42, 1.1, 1], arma: [.5, .24, .9, .0], recap: [.9, .3, .9, .5], directorio: [.5, .82, 1.1, 1], destacar: [.4, .74, 1.0, 1], analitica: [.6, .5, .95, 1], informe: [1.05, .5, .7, .7], pro: [.5, .4, .4, 0], movil: [.62, .62, 1.05, 1], prueba: [0, .9, .7, .6], asistente: [.8, .5, .3, 1], asistente2: [1, .1, .5, .25], ia: [.5, .72, 1.1, 1], publicar: [.6, .5, 1, 1], asesores: [1, .1, .6, .7], planes: [0, .5, .8, .55], equipo: [.5, .72, 1.05, 1], cierre: [.5, .74, .72, 1], pie: [.5, 1, .8, 0], puerta: [.5, .54, .5, 0] }
  : { inicio: [.7, .56, .72, 1], casa: [.66, .5, .6, 0], frase: [.86, .4, .8, 1], arma: [.7, .5, .8, 0], directorio: [.67, .5, 1.0, 1], destacar: [.64, .5, .9, 1], analitica: [.5, .72, .8, 1], informe: [.98, .3, .7, .8], pro: [.6, .4, .6, 0], movil: [.67, .52, .98, 1], prueba: [.02, .9, .8, .8], asistente: [.86, .27, .3, 1], asistente2: [1, .1, .5, .3], ia: [.69, .46, 1.05, 1], publicar: [.5, .46, .86, 1], asesores: [.98, .1, .6, .8], planes: [.0, .6, .9, .6], equipo: [.7, .5, 1.05, 1], cierre: [.5, .8, .5, 1], pie: [.5, 1, .8, 0], puerta: [.5, .54, .5, 0] }
const TONE = { dia: [[255, 249, 240], [230, 244, 238]], verde: [[58, 106, 85], [46, 86, 69]], noche: [[24, 48, 40], [44, 84, 72]] }
const acts = $$('[data-acto]').map((el) => ({ el, id: el.id || 'pie', act: el.dataset.acto, same: 'seguido' in el.dataset, stick: 'pegado' in el.dataset, tone: el.dataset.tono || (el.matches('.noche') ? 'noche' : el.matches('.arma') ? 'verde' : 'dia'), top: 0, h: 0, beats: $$('[data-de]', el).map((b) => ({ el: b, a: +b.dataset.de, b: +b.dataset.a })), p: -9 }))
acts.forEach((a, i) => { a.turn = i > 0 && acts[i - 1].tone !== a.tone && acts[i - 1].id !== 'puerta' })
const byId = Object.fromEntries(acts.map((a) => [a.id, a])), yOf = (id, p) => byId[id].top + p * Math.max(0, byId[id].h - innerHeight)
const kind = () => [matchMedia('(max-width:900px)').matches, innerHeight < 480].join(), kind0 = kind()
let act = 'inicio', actP = 0, y0 = 0, queued = false, VH = innerHeight, here = 'inicio@0@.5', jumpNext = true, AT = () => [0, 0, 0]
const aro = $('#aro'), fondo = $('#fondo'), bar = $('#barra'), css = (c) => `rgb(${c.map(Math.round)})`, mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t))
function read(jump) {
  queued = false; if (dead) return; const y = scrollY, H = VH, mid = y + H / 2; bar.classList.toggle('con', y > 90)
  if (y > y0 + 4 && y > H * 2) bar.classList.add('fuera'); else if (y < y0 - 4 || y < H * 2) bar.classList.remove('fuera'); y0 = y
  let i = 0; acts.forEach((a, k) => { if (a.top <= mid) i = k }); const A = acts[i], N = acts[i + 1], L = acts[i - 1], p = clamp((y - A.top) / Math.max(1, A.h - H)); act = A.act; actP = p; if (kind() === kind0) here = `${A.id}@${p.toFixed(4)}@${((mid - A.top) / A.h).toFixed(4)}`
  if (calm) return
  const dt = (mid - A.top) / H, db = (A.top + A.h - mid) / H
  for (const a of acts) if (a.beats.length && a.top < y + H * 1.2 && a.top + a.h > y - H * .2) { const ap = clamp((y - a.top) / Math.max(1, a.h - H)), u = (y - a.top) / Math.max(1, a.h - H); for (const b of a.beats) b.el.classList.toggle('on', ap >= b.a && ap < b.b && u > -(a.turn ? .14 : .9) * H / Math.max(1, a.h - H)); storyAt(a.act, ap) } else if (a.beats.length) for (const b of a.beats) b.el.classList.remove('on') // a far section never leaves anything lit
  const inFrase = byId.frase; { const f = (y - inFrase.top) / (inFrase.h - H); fraseState(f < .06 ? -1 : f < .36 ? 0 : f < .66 ? 1 : 2) }
  if (Math.abs(y - byId.puerta.top) < byId.puerta.h + H) puertaPaint(clamp((y - byId.puerta.top) / (byId.puerta.h - H)))
  if (A.act === 'analitica' && p > .04 && !counted) { counted = true; count() }
  // light and ring slide from one place to the next
  const B = dt < .5 && L ? L : db < .5 && N ? N : null, u = B ? (B === L ? .5 - dt : .5 - db) : 0, w = ss(.28, .5, u) * .5
  const tone = (a) => TONE[a.id === 'puerta' && (a === A ? p > .6 : a === L) ? 'verde' : a.tone], ta = tone(A.id === 'pie' ? L : A), tb = B && N?.id !== 'pie' ? tone(B) : ta; fondo.style.background = `linear-gradient(135deg,${css(mix3(ta[0], tb[0], w))} 0%,${css(mix3(ta[1], tb[1], w))} 100%)`
  let ra = RING[A.id], rb = B ? RING[B.id] : ra, e = ss(0, 1, u + .5) - .5; if (A.act === 'inicio' && (!B || B === N)) { const d = ss(.06, .2, p); ra = [ra[0], ra[1] + d * .9, ra[2], ra[3]]; if (p > .5) ra = [ra[0], ra[1], ra[2], 0] } if (A.act === 'casa') { const d = ss(.9, 1, p); ra = [lerp(.8, RING.frase[0], d), lerp(.95, .45, d), RING.frase[2], d] } if (A.act === 'casa' && B === L && B) rb = [rb[0], rb[1] + .9, rb[2], 0]; if (B?.act === 'casa' && B === L) rb = [RING.frase[0], .45, RING.frase[2], 1]
  const r = ra.map((v, k) => lerp(v, rb[k], e)); if (A.act === 'cierre') { const d = ss(.1, .8, p); aro.classList.toggle('logo', d > .75); r[1] = lerp(1.15, RING.cierre[1], d) } else if (A.id !== 'pie') aro.classList.remove('logo')
  if (A.id === 'pie' || N?.id === 'pie' && db < .5) RING.cierre.forEach((v, k) => { r[k] = k === 1 ? v - (A.id === 'pie' ? .5 + dt : .5 - db) : v }) // the closing picture leaves with the page
  const D = r[2] * (phone ? innerWidth : H); aro.style.transform = `translate3d(${(r[0] * innerWidth).toFixed(1)}px,${(r[1] * H).toFixed(1)}px,0) scale(${(D / 1000).toFixed(4)})`; aro.style.opacity = r[3]
  if (!E) return
  // the 3D: a place either continues into the next one, or melts away and the next one arrives through the haze
  const near = [i, i + 1, i - 1, i + 2].map((k) => acts[k]?.act).filter(Boolean), s = { a: A.act, p, b: null, u: 0, mist: A.act === 'nada' ? 1 : 0, shift: 0, near: [...new Set(near)] }, base = (a) => (a.act === 'frase' ? .84 : 0)
  s.mist = Math.max(s.mist, base(A))
  if (dt < .5 && L) { if (A.same) Object.assign(s, { a: L.act, p: 1, b: A.act, u: .5 + dt, mist: lerp(base(L), base(A), .5 + dt) }); else { s.mist = Math.max(s.mist, 1 - ss(.05, A.act === 'nada' ? .5 : .46, dt)); s.shift = A.id === 'casa' ? 0 : ss(0, .5, .5 - dt) * .3 } }
  if (db < .5 && N) { if (N.same) Object.assign(s, { b: N.act, u: .5 - db, mist: lerp(base(A), base(N), .5 - db) }); else { s.mist = Math.max(s.mist, 1 - ss(.05, .46, db)); s.shift = -ss(0, .5, .5 - db) * .3 } }
  if (A.id === 'casa' && dt < .5) { s.a = 'casa'; s.b = null; s.p = 0; s.u = 0; s.shift = 0; s.mist = 0 } if (N?.id === 'casa' && db < .5) { s.b = null; s.u = 0; s.shift = 0; s.mist = 0 }
  if (A.id === 'pie') Object.assign(s, { a: 'cierre', p: 1, b: null, u: 0, mist: 0, shift: -(.5 + dt), hard: 1 }); else if (N?.id === 'pie' && db < .5) Object.assign(s, { b: null, u: 0, mist: 0, shift: -(.5 - db), hard: 1 })
  E.go(s, jump === true || jumpNext); jumpNext = false
}
function measure() { VH = $('#mundo').offsetHeight || innerHeight; for (const a of acts) { a.top = a.el.offsetTop; a.h = a.el.offsetHeight } E?.resize(); read() }
on(window, 'scroll', () => { if (!menu.hidden && Math.abs(scrollY - menuY) > 60) openMenu(false); if (!queued) { queued = true; requestAnimationFrame(() => read()) } }, { passive: true })
let pinnedY = 0, menuY = 0
function onFrame(e, a, p) {
  if (act === 'inicio' && a === 'inicio') paintTrip(e, p); if (act === 'casa' && a === 'casa') paintHouse(e, p); paintNames(e, p)
  if (a === 'analitica') paintDays(e, p); if (a === 'pro') paintWall(e, p); if (a === 'ia') paintDoors(e, p)
  if (a !== 'arma') pinDemo.style.opacity = 0; if (a === 'arma') { const [x, y] = e.project(0, F.tipo === 'casa' ? 8.6 : F.tipo === 'depa' ? 17.4 : 3.6, -1.2), [zx, zy] = e.project(0, 0, -1), [zr] = e.project(9, 0, -1); const r = byId.arma.el.firstElementChild.getBoundingClientRect(); tr(pinDemo, x, (F.ver === 'zona' ? zy : y) - r.top); pinDemo.style.opacity = e.cur.mist > .5 ? 0 : 1; const d = Math.abs(zr - zx) * 2; zona.style.width = zona.style.height = d + 'px'; tr(zona, zx - d / 2, zy - d / 2 - r.top) }
}

// the small menu
const hambre = $('#hambre'), menu = $('#menu'), openMenu = (on) => { menu.hidden = !on; menuY = scrollY; hambre.setAttribute('aria-expanded', on); hambre.setAttribute('aria-label', on ? 'Cerrar menú' : 'Abrir menú'); bar.classList.toggle('abierto', on); $('path', hambre).setAttribute('d', on ? 'M5 5l14 14M19 5L5 19' : 'M3 7h18M3 12h18M3 17h18') }
hambre.onclick = () => openMenu(menu.hidden); menu.onclick = () => openMenu(false); on(window, 'keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { openMenu(false); hambre.focus() } }); on(document, 'click', (e) => { if (!menu.hidden && !bar.contains(e.target)) openMenu(false) })

// links inside the page land on the moment that answers them
const SPOT = { inicio: 0, explorar: ['casa', .16], casa: ['casa', .16], arma: ['arma', .5], frase: ['frase', .2], directorio: ['directorio', .3], destacar: ['destacar', .6], analitica: ['analitica', .15], pro: ['pro', .03], movil: ['movil', .7], asistente: ['asistente', .15], ia: ['ia', .07], publicar: ['publicar', .6], equipo: ['equipo', .5], cierre: ['cierre', .7] }
const land = (id) => { const s = SPOT[id]; if (s === 0) return 0; if (!s) return byId[id] ? byId[id].top : null; return yOf(s[0], s[1]) }
on(document, 'click', (e) => { const a = e.target.closest('a[href^="#"]'); if (!a) return; const id = a.hash.slice(1); if (calm) return; const y = land(id); if (y === null) return; e.preventDefault(); history.replaceState(history.state, '', '#' + id); const far = Math.abs(y - scrollY) > VH * 7; scrollTo({ top: y, behavior: far ? 'instant' : 'smooth' }); if (far) jumpNext = true; const t = document.getElementById(id); if (t && e.detail === 0) { t.tabIndex = -1; t.focus({ preventScroll: true }) } })
// keyboard: a control of a moment that is not on screen brings its moment
acts.forEach((a) => a.beats.forEach((b) => b.el.addEventListener('focusin', (e) => { if (!calm && !b.el.classList.contains('on') && e.target.matches(':focus-visible')) go(yOf(a.id, clamp((Math.max(0, b.a) + Math.min(1, b.b)) / 2))) })))

// another layout (a phone turned on its side, a window dragged narrow): start again in the same moment
let rw = innerWidth, rt = 0
/** the same moment in this layout: how far through a long scene, or what was in the middle of a short one */
const spotOf = (s) => { const [id, p, m] = s.split('@'), a = byId[id] || byId[id === 'recap' ? 'directorio' : 'inicio']; return a.h > VH * 1.2 ? a.top + +p * (a.h - VH) : a.top + +m * a.h - VH / 2 }
on(window, 'resize', () => {
  if (kind() !== kind0) { clearTimeout(rt); rt = setTimeout(() => { if (kind() === kind0) return; sessionStorage.setItem('oq-lugar', here); location.replace(location.pathname + location.search) }, 250); return }
  if (phone && innerWidth === rw) return; rw = innerWidth; const was = here; measure(); scrollTo({ top: spotOf(was), behavior: 'instant' }); jumpNext = true; read(); here = was
})
/** calm version: stay on the linked section while pictures and type settle, until the visitor moves */
function hold(el) { if (!el) return; const pin = () => { measure(); el.scrollIntoView({ block: 'start', behavior: 'instant' }) }, o = new ResizeObserver(pin), end = () => o.disconnect(); off.push(end); o.observe(document.body); pin(); for (const n of ['wheel', 'touchstart', 'pointerdown', 'keydown']) on(window, n, end, { once: true, passive: true }); setTimeout(end, 8000) }
function arrive() {
  const s = sessionStorage.getItem('oq-lugar'); sessionStorage.removeItem('oq-lugar')
  if (s) scrollTo({ top: spotOf(s), behavior: 'instant' }); else if (location.hash) { const id = location.hash.slice(1); if (calm) hold(document.getElementById(id)); else { const y = land(id); if (y) scrollTo({ top: y, behavior: 'instant' }) } }
  jumpNext = true; read()
}

// ------------------------------------------------------------------ calm version: every moment as a still picture
const STILL = import.meta.glob('./img/quieto/*.webp', { eager: true, import: 'default', query: '?url' })
async function calmPage() {
  for (const a of acts) { const f = $('.fijo', a.el), C = f ? $$('.cuadro', f) : []; for (let n = 0; n < Math.max(1, C.length); n++) { const s = STILL[`./img/quieto/${a.id}${n ? '-' + (n + 1) : ''}.webp`]; if (!s) continue; const i = new Image(); i.className = 'lamina'; i.loading = a.id === 'inicio' && !n ? 'eager' : 'lazy'; i.width = 1440; i.height = 720; i.alt = ''; i.src = s; C[n] ? C[n].after(i) : f.append(i) } }
  { const img = $('#arma .lamina'); if (img) { const w = document.createElement('div'); w.className = 'arma-quieta'; img.before(w); w.append(img, zona, pinDemo); const on = () => { img.src = STILL[`./img/quieto/arma${F.tipo === 'casa' ? '' : '-' + F.tipo}.webp`] || img.src; pinDemo.style.top = { casa: 20, depa: 14, lote: 46 }[F.tipo] + '%' }; $('#armar').addEventListener('click', on); on() } }
  const m = document.createElement('div'); m.className = 'fichas-quietas'; for (const h of [PERU[0], PERU[1], PERU[2]]) { const d = document.createElement('div'); d.className = 'ficha-lugar on'; m.append(d); card(d).show(h) } $('#inicio .texto').append(m); $('#lugar').classList.add('on'); fraseState(-1); counted = true; count(); measure()
  await document.fonts?.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); measure(); arrive()
}
/** a 3D file that will not come: the same page in still pictures, at the same place */
function onFail() { if (calm || onFail.on) return; onFail.on = 1; sessionStorage.setItem('oq-lugar', here); const s = new URLSearchParams(location.search); s.set('calma', ''); location.replace(location.pathname + '?' + s) }
async function start3d() {
  const [{ createEngine }, esc] = await Promise.all([import('./3d/motor.js'), import('./3d/escenas.js')]); if (dead) return; AT = esc.at
  E = createEngine($('#lienzo'), { phone, tier, onFrame, onFail }); window.__oq = E; E.velo = $('#velo'); E.wallViews = NEGOCIO.map(([, v]) => view(v)); E.pinOn = (i) => HOMES[i].op === op && inPhone(HOMES[i]); E.pinKey = op; E.team = team; E.series = floorsOf(serie); E.kind = F.tipo; E.brand = marca.value.trim(); E.resize(); jumpNext = true; read(true)
  const first = scrollY < VH, wait = () => { if (dead) return; const need = esc.ACTS[act].sets(actP, E); if (E.has(...need)) { E.start(); if (!first) E.skipIntro(); requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('lista'))) } else setTimeout(wait, 50) }; wait()
  on(document, 'visibilitychange', () => E.active(!document.hidden))
  if (matchMedia('(hover:hover)').matches) on(window, 'pointermove', (e) => { mx = e.clientX; my = e.clientY; E.pointer(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); if (act === 'analitica') paintDays(E, actP) }, { passive: true })
}
void pinnedY
measure(); if (!calm) { puertaPaint(0); arrive() } document.fonts?.ready.then(measure); on(window, 'load', () => { measure(); if (!calm && location.hash) setTimeout(arrive, 0) }, { once: true }) // the browser's own jump to #section lands first; ours is the exact moment
if (calm) calmPage()
else { const run = () => dead ? 0 : start3d().catch((e) => { console.error(e); if (!q.has('calma')) location.search = '?calma' }); setTimeout(run, 30) } // inside the website the page's own files are still arriving at `load`; the 3D does not wait for them

return () => {
  dead = true; off.forEach((f) => f()); clearTimeout(rt); clearTimeout(noteT); cancelAnimationFrame(totalRaf)
  E?.dispose?.(); if (window.__oq === E) delete window.__oq
  root.classList.remove('lista')
}
}
