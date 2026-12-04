import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as E from './engine.js';
import { ROSTER, TEAMS, TYPE_NAME, GLYPH, randomLoadout } from './roster.js';
import * as A from './anim.js';
import { Pipeline } from './post.js';
import { FX } from './fx.js';
import { Arena, sqPos } from './arena.js';
import { loadModels, models } from './pieces.js';
import { Stage } from './choreo.js';
import { Sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const show = (id, on = true) => $(id).classList.toggle('show', on);

// ------------------------------------------------------------------ renderer / scene
const canvas = $('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: Q.has('shot') });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.localClippingEnabled = true;
renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 140);
const pipe = new Pipeline(renderer, scene, camera);
const fx = new FX(scene, camera);
const sfx = new Sfx();
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enablePan: false, enableDamping: true, dampingFactor: 0.12, minPolarAngle: 0.25, maxPolarAngle: 1.35, minDistance: 7, maxDistance: 34, rotateSpeed: 0.6 });

// Camera rig: additive focus / kick / shake on top of whatever OrbitControls says.
const rig = {
  k: 0, zoom: 0, point: new THREE.Vector3(), fov: 38, kickV: 0, busy: false,
  focus(p, zoom = 0.3, dur = 0.9) { this.point.copy(p); this.zoom = zoom; A.tween(dur, (_, t) => { this.k = t < 0.2 ? A.E.out3(t / 0.2) : t > 0.6 ? 1 - A.E.io((t - 0.6) / 0.4) : 1; }, A.E.lin, true); },
  kick(v) { this.kickV = v; A.tween(0.4, (k) => { this.kickV = v * (1 - k); }, A.E.out3, true); },
  fly(pos, target, dur = 1.1) { const id = this.flyId = (this.flyId || 0) + 1; this.busy = true; controls.enabled = false; const p0 = camera.position.clone(), t0 = controls.target.clone();
    return A.tween(dur, (k) => { if (id !== this.flyId) return; camera.position.lerpVectors(p0, pos, k); controls.target.lerpVectors(t0, target, k); }, A.E.io, true).then(() => { if (id === this.flyId) { this.busy = false; controls.enabled = true; } }); },
  apply() {
    this.save = camera.position.clone(); this.saveQ = camera.quaternion.clone();
    const tgt = controls.target.clone().lerp(this.point, this.k * 0.5);
    camera.position.add(tgt.clone().sub(controls.target));
    camera.position.lerp(tgt, this.zoom * this.k);
    camera.position.add(fx.shakeOff); camera.lookAt(tgt); camera.rotateZ(fx.shakeRot);
    const f = this.fov * (1 - this.kickV * 0.12); if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
  },
  restore() { camera.position.copy(this.save); camera.quaternion.copy(this.saveQ); },
};
const VIEW = {
  play: (side) => { const a = camera.aspect; if (a >= 1) return [new THREE.Vector3(0, 8.4, 9.3 * side), new THREE.Vector3(0, 0, 0.55 * side)];
    const d = Math.min(30, 11.2 / a); return [new THREE.Vector3(0, d * 0.9, d * 0.44 * side), new THREE.Vector3(0, 0, 0.2 * side)]; }, // tall screens: higher and further back so all 8 files fit
  draft: () => [new THREE.Vector3(0, 1.75, 6.6), new THREE.Vector3(0, 0.7, 0)],
  title: () => [new THREE.Vector3(8.5, 5.5, 9.5), new THREE.Vector3(0, 0.3, 0)],
};
function fit() { // pull the camera back on tall screens
  const w = innerWidth, h = innerHeight, asp = w / h; camera.aspect = asp; rig.fov = asp < 1 ? 46 : 38; camera.fov = rig.fov; camera.updateProjectionMatrix();
  pipe.resize(w, h, G.pr);
}

// ------------------------------------------------------------------ game state
const G = {
  mode: 'load', vs: 'cpu', level: 1, human: 1, state: null, legal: [], sel: -1, busy: false, hover: -1,
  lo: { 1: randomLoadout(), '-1': randomLoadout() }, draftSide: 1, lineup: [], taken: { 1: [], '-1': [] }, seen: new Map(),
  pr: Math.min(devicePixelRatio || 1, Q.has('shot') ? 1 : 1.75), flip: true, gmode: 0, layout: 0,
};
const MODES = [
  { name: 'CLASSIC', cry: 'FIGHT!', help: 'Checkmate the king.' },
  { name: 'TO THE DEATH', cry: 'NO MERCY!', help: 'No check, no checkmate. Kings die like anyone else: wipe out every last piece. 50 quiet moves and the bigger army wins.' },
  { name: 'KING OF THE HILL', cry: 'TAKE THE HILL!', help: 'Checkmate still wins, but so does holding the hill: end three of your turns in a row with your king on the four centre squares.' },
];
const LAYOUTS = [
  { name: 'CLASSIC', help: 'The usual line-up.' },
  { name: 'REMIX', help: 'Back rows shuffled, the same for both sides.' },
  { name: 'KAOS', help: 'Every piece dropped on a random square. Good luck.' },
];
try { const o = JSON.parse(localStorage.getItem('mg-opts') || '{}'); if (o.gmode >= 0 && o.gmode < 3) G.gmode = o.gmode; if (o.layout >= 0 && o.layout < 3) G.layout = o.layout; if (o.level >= 0 && o.level < 4) G.level = o.level; } catch (e) { /* defaults */ }
if (Q.has('mode')) G.gmode = +Q.get('mode'); if (Q.has('layout')) G.layout = +Q.get('layout');
let arena, stage, worker, aiId = 0;

// ------------------------------------------------------------------ boot
async function boot() {
  fit(); addEventListener('resize', fit);
  const tiles = await Promise.all(['tile-dark', 'tile-light'].map((n) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = `assets/img/${n}.jpg`; })));
  arena = new Arena(scene, tiles);
  stage = new Stage(scene, fx, pipe, rig, sfx);
  const [p, t] = VIEW.title(); camera.position.copy(p); controls.target.copy(t);
  requestAnimationFrame(loop);
  try { await document.fonts.load('40px Bangers'); } catch (e) { /* fall back to Impact */ }
  await loadModels((k) => { $('loadbar').style.width = `${Math.round(k * 100)}%`; });
  buildDraftGrid();
  window.MG = { G, stage, fx, E, rig, pipe, A, start, doMove, camera, controls };
  // test/demo hook: arbitrary position, e.g. MGpos({e1: 6, e8: -6, d4: 2}, 1)
  window.MGpos = (pieces, turn = 1) => { const sq = (n) => n.charCodeAt(0) - 97 + (+n[1] - 1) * 8; const st = E.newGame(G.lo[1].slice(), G.lo[-1].slice(), { mode: G.gmode }); st.b.fill(0); st.castle = 0; st.turn = turn;
    for (const k in pieces) st.b[sq(k)] = pieces[k]; G.state = st; G.mode = 'play'; G.busy = false; stage.setup(st); fx.clearSplats(); refreshTurn(); nextTurn(); };
  window.mv = (a, b) => { const sq = (n) => n.charCodeAt(0) - 97 + (+n[1] - 1) * 8; const m = G.legal.find((q) => q.f === sq(a) && targetOf(q) === sq(b)); if (!m) return 'no such move'; doMove(m); return 'ok'; };
  show('loading', false);
  if (Q.has('lw')) G.lo[1] = [0, ...Q.get('lw').split('').map(Number)]; if (Q.has('lb')) G.lo[-1] = [0, ...Q.get('lb').split('').map(Number)];
  if (Q.has('auto')) { G.vs = Q.get('auto') === '2p' ? '2p' : 'cpu'; start(); }
  else if (Q.has('draft')) { G.vs = 'cpu'; toTitle(); enterDraft(1); }
  else toTitle();
}

function toTitle() {
  G.mode = 'title'; ['draft', 'end', 'promo'].forEach((s) => show(s, false)); $('hud').classList.add('hide'); show('title'); arena.hill.visible = false;
  clearLineup(); controls.autoRotate = true; controls.autoRotateSpeed = 1.2;
  if (!stage.actors.size) stage.setup(E.newGame(randomLoadout(), randomLoadout()));
  const [p, t] = VIEW.title(); rig.fly(p, t, 1.2);
}

// ------------------------------------------------------------------ draft
function buildDraftGrid() {
  const grid = $('grid'); grid.innerHTML = '';
  for (let v = 0; v < 3; v++) for (let t = 1; t <= 6; t++) {
    const inf = ROSTER[t][v], b = document.createElement('button'); b.className = 'cardv'; b.dataset.t = t; b.dataset.v = v;
    b.innerHTML = `<img src="assets/img/thumb/${inf.id}.jpg" alt="${inf.name}" loading="lazy"><span>${inf.name}</span>`;
    b.onclick = () => { sfx.unlock(); choose(t, v); }; b.onpointerenter = () => detail(t, v);
    grid.appendChild(b);
  }
}
function detail(t, v) { const inf = ROSTER[t][v]; $('dname').textContent = inf.name; $('dtag').textContent = `${TYPE_NAME[t]} · ${inf.tag}`; $('dtrait').textContent = inf.trait; }
function refreshGrid() { const lo = G.lo[G.draftSide]; document.querySelectorAll('#grid .cardv').forEach((b) => b.classList.toggle('on', lo[b.dataset.t] === +b.dataset.v)); }
function clearLineup() { G.lineup.forEach((a) => a && stage.remove(a)); G.lineup = []; }
function lineupSlot(t) { return new THREE.Vector3((t - 3.5) * 1.02, 0, 3.0 - Math.abs(t - 3.5) * 0.12); }
function setLineup(t, pop = true) {
  const side = G.draftSide, old = G.lineup[t]; if (old) stage.remove(old);
  const a = stage.add(side, t, G.lo[side][t], -1); a.root.position.copy(lineupSlot(t)); a.root.rotation.y = (3.5 - t) * 0.12; a.home = a.root.rotation.y; G.lineup[t] = a;
  if (pop) { a.busy = true; fx.dust(a.pos, 8, 1); fx.ring(a.pos, TEAMS[side].glow, 1.1, 0.35); fx.magic(a.pos, TEAMS[side].hi, 10, 0.8);
    A.tween(0.45, (k, tt) => { a.body.scale.setScalar(Math.max(0.01, k)); a.body.rotation.y = (1 - tt) * 5; }, A.E.outElastic, true).then(() => { a.busy = false; a.body.rotation.y = 0; }); }
}
function choose(t, v) { G.lo[G.draftSide][t] = v; detail(t, v); refreshGrid(); setLineup(t); sfx.play('select', { rate: 0.9 + v * 0.12 }); }
function enterDraft(side) {
  G.mode = 'draft'; G.draftSide = side; show('title', false); show('end', false); $('hud').classList.add('hide'); show('draft');
  document.documentElement.style.setProperty('--team', TEAMS[side].css);
  $('draftwho').textContent = G.vs === '2p' ? `PLAYER ${side > 0 ? 1 : 2} · ${TEAMS[side].name}` : TEAMS[side].name;
  $('dgo').textContent = G.vs === '2p' && side > 0 ? 'NEXT' : 'FIGHT!';
  controls.autoRotate = false; stage.clear(); fx.clearSplats(); arena.hill.visible = false; arena.showMoves([]); ['sel', 'from', 'to', 'check', 'hover'].forEach((k) => arena.mark(k, -1));
  clearLineup(); for (let t = 1; t <= 6; t++) setLineup(t, false);
  refreshGrid(); detail(1, G.lo[side][1]);
  const [p, tg] = VIEW.draft(); if (innerWidth < innerHeight) { p.set(0, 3.2, 22); tg.set(0, -5.2, 3); } else { p.set(0, 2.1, 9.6); tg.set(0, -0.8, 3); }
  rig.fly(p, tg, 0.9);
}

// ------------------------------------------------------------------ match
function start() {
  ['title', 'draft', 'end', 'promo'].forEach((s) => show(s, false)); $('hud').classList.remove('hide');
  clearLineup(); controls.autoRotate = false;
  G.mode = 'play'; G.state = E.newGame(G.lo[1].slice(), G.lo[-1].slice(), { mode: G.gmode, layout: G.layout }); G.sel = -1; G.busy = false; G.taken = { 1: [], '-1': [] }; G.seen = new Map(); G.human = 1;
  stage.setup(G.state); fx.clearSplats(); pipe.fx.uDanger.value = 0; arena.hill.visible = G.gmode === 2;
  $('rules').textContent = [G.gmode ? MODES[G.gmode].name : '', G.layout ? LAYOUTS[G.layout].name : ''].filter(Boolean).join(' · '); arena.sky.material.uniforms.uMood.value = 0;
  ['sel', 'from', 'to', 'check', 'hover'].forEach((k) => arena.mark(k, -1));
  // entrance: everyone drops in
  let i = 0; for (const a of stage.actors) { a.busy = true; const y = 9 + Math.random() * 4, d = 0.25 + (a.side > 0 ? 0 : 0.35) + (a.sq & 7) * 0.04 + Math.random() * 0.1; a.pos.y = y; i++;
    A.wait(d, true).then(() => A.tween(0.32, (k) => { a.pos.y = y * (1 - k); }, A.E.in2, true)).then(() => { a.busy = false; fx.dust(a.pos, 4, 0.8); if (a.type >= 4) { fx.shake(0.12); fx.ring(a.pos, TEAMS[a.side].glow, 0.9, 0.3); } stage.land(a, 1); if (Math.random() < 0.25) sfx.play('land', { vol: 0.5, rate: A.rand(0.8, 1.3) }); }); }
  const [p, t] = VIEW.play(1); rig.fly(p, t, 1.4).then(() => { fx.word(MODES[G.gmode].cry, new THREE.Vector3(0, 2.2, 0), { size: 3.2, dur: 1.2 }); sfx.play('start'); });
  refreshTurn(); nextTurn();
}

function refreshTurn() {
  const s = G.state.turn, team = TEAMS[s];
  document.documentElement.style.setProperty('--team', team.css);
  $('turnname').textContent = team.name;
  const ai = G.vs === 'cpu' && s !== G.human;
  $('turnmsg').textContent = ai ? 'thinking' : G.vs === 'cpu' ? 'your move' : 'to move'; $('turn').classList.toggle('think', ai);
  $('takenW').textContent = G.taken[1].map((t) => GLYPH[t]).join(''); $('takenB').textContent = G.taken[-1].map((t) => GLYPH[t]).join('');
}

function nextTurn() {
  G.legal = E.legalMoves(G.state); G.sel = -1; arena.showMoves([]); arena.mark('sel', -1);
  if (G.vs === 'cpu' && G.state.turn !== G.human) askAI();
}

function askAI() {
  if (!worker) { worker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' }); }
  const id = ++aiId, t0 = performance.now(), st = G.state;
  worker.onmessage = async (e) => { if (e.data.id !== aiId || G.mode !== 'play' || G.state !== st) return; const wait = 650 - (performance.now() - t0); if (wait > 0) await A.wait(wait / 1000, true);
    while (G.busy) await A.wait(0.1, true);
    if (e.data.id !== aiId || G.mode !== 'play' || G.state !== st) return;
    const m = e.data.move && G.legal.find((q) => q.f === e.data.move.f && q.t === e.data.move.t && q.k === e.data.move.k && q.p === e.data.move.p && q.x === e.data.move.x); if (m) doMove(m); };
  worker.postMessage({ id, level: G.level, state: { ...G.state } });
}

const targetOf = (m) => (m.k === E.SHOOT ? m.x : m.t);
function select(sq) {
  G.sel = sq; for (const a of stage.actors) a.selected = a.sq === sq && sq >= 0;
  if (sq < 0) { arena.showMoves([]); arena.mark('sel', -1); showCard(null); return; }
  const side = G.state.turn, seen = new Set(), list = [];
  for (const m of G.legal) { if (m.f !== sq) continue; const t = targetOf(m); if (seen.has(t)) continue; seen.add(t);
    list.push({ sq: t, kind: m.k === E.SHOOT ? 'shoot' : m.x >= 0 ? 'cap' : (m.k === E.LEAP || m.k === E.CASTLE_K || m.k === E.CASTLE_Q) ? 'star' : 'move' }); }
  arena.showMoves(list, TEAMS[side].glow); arena.mark('sel', sq, TEAMS[side].glow); sfx.play('select'); showCard(stage.at[sq]);
}

// Tap a piece you cannot move right now: show where it could go and what it threatens, in its own colour.
function peek(a) {
  select(-1);
  const st = a.side === G.state.turn ? G.state : { ...E.clone(G.state), turn: a.side, ep: -1 };
  const seen = new Set(), list = [];
  for (const m of E.legalMoves(st)) { if (m.f !== a.sq) continue; const t = targetOf(m); if (seen.has(t)) continue; seen.add(t); list.push({ sq: t, kind: m.x >= 0 ? 'peekcap' : 'peek' }); }
  arena.showMoves(list, TEAMS[a.side].glow); arena.mark('sel', a.sq, TEAMS[a.side].glow); sfx.play('select', { rate: 0.7, vol: 0.6 });
}

async function doMove(m) {
  if (G.busy) return; G.busy = true; const st = G.state;
  select(-1); arena.mark('check', -1); arena.mark('hover', -1);
  const ev = [], next = E.apply(st, m, ev); const mover = st.turn;
  arena.mark('from', m.f, TEAMS[mover].glow); arena.mark('to', targetOf(m), TEAMS[mover].glow);
  for (const e of ev) { if (e.k === 'capture') G.taken[e.piece > 0 ? 1 : -1].push(Math.abs(e.piece)); if (e.k === 'explode') G.taken[e.piece > 0 ? 1 : -1].push(Math.abs(e.piece)); if (e.k === 'stomp') e.victims.forEach(() => G.taken[e.piece > 0 ? 1 : -1].push(1)); }
  G.state = next;
  const killer = await stage.play(ev, next);
  if (G.mode !== 'play' || G.state !== next) { G.busy = false; return; }
  const legal = E.legalMoves(next); let status = E.status(next, legal);
  const key = E.key(next), n = (G.seen.get(key) || 0) + 1; G.seen.set(key, n); if (status === 'play' && n >= 3) status = 'repeat';
  refreshTurn();
  const inCheck = next.mode !== E.MODE.DEATH && E.inCheck(next, next.turn), ksq = E.kingSq(next, next.turn);
  if (status === 'checkmate') { arena.mark('check', ksq); await stage.mate(ksq, killer); G.busy = false; return finish(mover, 'checkmate'); }
  if (next.mode === E.MODE.HILL && status === 'play') { const held = mover > 0 ? next.hw : next.hb, k = stage.at[E.kingSq(next, mover)]; // show the countdown over the king
    if (held > 0 && k) { sfx.play('check', { rate: 1.3, vol: 0.6 }); fx.ring(k.pos, 0xffd23f, 1.6 + held * 0.5, 0.45); fx.word(`HOLD ${held}/${E.HILL_HOLD}`, k.top(1.35), { size: 1.2 + held * 0.15, fill: '#ffe14a', stroke: TEAMS[mover].css }); } }
  if (status === 'hill') { const k = stage.at[E.kingSq(next, mover)]; if (k) { sfx.play('promote'); fx.ring(k.pos, 0xffd23f, 4, 0.7); fx.ring(k.pos, 0xffffff, 2.5, 0.5); fx.magic(k.pos, 0xffd23f, 40, 1.2); fx.shake(0.5); rig.focus(k.pos, 0.4, 1.6); fx.word('MINE!', k.top(1.4), { size: 1.8 }); await A.wait(0.9, true); } }
  if (status === 'wiped' || status === 'stuck' || status === 'hill') { G.busy = false; return finish(mover, status); }
  if (status === 'points') { G.busy = false; return finish(Math.sign(E.material(next)), 'points'); }
  if (status !== 'play') { G.busy = false; return finish(0, status); }
  if (inCheck) { arena.mark('check', ksq); stage.check(ksq); }
  if (G.vs === '2p' && G.flip) { const [p, t] = VIEW.play(next.turn); await rig.fly(p, t, 0.9); }
  G.busy = false; nextTurn();
}

function finish(winner, why) {
  G.mode = 'end'; $('hud').classList.add('hide');
  const txt = { checkmate: ['CHECK', 'MATE!'], stalemate: ['STALE', 'MATE'], draw50: ['DRAW', 'BY BOREDOM'], material: ['DRAW', 'NOBODY LEFT'], repeat: ['DRAW', 'DEJA VU'], wiped: ['TOTAL', 'WIPEOUT!'], stuck: ['NO WAY', 'OUT!'], hill: ['KING OF', 'THE HILL!'], points: winner ? ['TIME!', 'ON POINTS'] : ['DRAW', 'DEAD EVEN'] }[why];
  $('endA').textContent = txt[0]; $('endB').textContent = txt[1];
  document.documentElement.style.setProperty('--team', winner ? TEAMS[winner].css : '#f4e9cf');
  $('endmsg').textContent = winner ? (G.vs === 'cpu' ? (winner === G.human ? 'You run this wasteland now.' : 'The machine sends its regards.') : `${TEAMS[winner].name} takes it.`) : 'Nobody wins. Everybody loses.';
  sfx.play(winner && (G.vs === '2p' || winner === G.human) ? 'win' : 'lose');
  controls.autoRotate = true; controls.autoRotateSpeed = 2.5;
  if (winner) { let i = 0; for (const a of stage.actors) if (a.side === winner) { const d = (i++) * 0.07; const jump = () => { if (G.mode !== 'end' || !stage.actors.has(a)) return; a.busy = true; const p = a.pos.clone(); stage.hop(a, p, 0.5 + Math.random() * 0.5, 0.45, Math.random() < 0.3 ? Math.PI * 2 : 0, A.E.lin).then(() => { a.busy = false; fx.dust(a.pos, 2, 0.6); A.wait(0.2 + Math.random() * 0.8, true).then(jump); }); }; A.wait(d, true).then(jump); } }
  A.wait(0.9, true).then(() => { if (G.mode === 'end') show('end'); });
}

// ------------------------------------------------------------------ piece card
function showCard(a) {
  const c = $('card'); if (!a) { c.classList.add('hide'); return; }
  c.classList.remove('hide'); c.style.setProperty('--team', TEAMS[a.side].css);
  $('cimg').src = `assets/img/thumb/${a.info.id}.jpg`; $('cname').textContent = a.info.name; $('ctype').textContent = `${TEAMS[a.side].name} ${TYPE_NAME[a.type]}`; $('ctrait').textContent = a.info.trait;
}

// ------------------------------------------------------------------ input
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), box = new THREE.Box3(), hit = new THREE.Vector3();
function pickSquare(ev) {
  const r = canvas.getBoundingClientRect(); ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  let best = null, bd = Infinity;
  for (const a of stage.actors) { if (a.sq < 0 || stage.at[a.sq] !== a) continue; const p = a.pos, w = 0.3; box.min.set(p.x - w, 0, p.z - w); box.max.set(p.x + w, a.h * 0.95, p.z + w);
    if (ray.ray.intersectBox(box, hit)) { const d = hit.distanceToSquared(ray.ray.origin); if (d < bd) { bd = d; best = a.sq; } } }
  let ground = -1;
  if (ray.ray.intersectPlane(plane, hit)) { const f = Math.floor(hit.x + 4), rk = Math.floor(4 - hit.z); if (f >= 0 && f < 8 && rk >= 0 && rk < 8) ground = rk * 8 + f; }
  return { piece: best, ground };
}
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; sfx.unlock(); });
canvas.addEventListener('pointerup', (e) => {
  if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null; if (moved > 8) return;
  if (G.mode !== 'play') return;
  const { piece, ground } = pickSquare(e);
  const myTurn = !G.busy && !(G.vs === 'cpu' && G.state.turn !== G.human);
  // a selected piece's legal target wins: first the piece under the cursor, then the tile
  if (myTurn && G.sel >= 0) { for (const sq of [piece, ground]) { if (sq == null || sq < 0) continue; const ms = G.legal.filter((m) => m.f === G.sel && targetOf(m) === sq); if (ms.length) return ms.length > 1 ? askPromo(ms) : doMove(ms[0]); } }
  const sq = piece != null ? piece : ground, a = sq >= 0 ? stage.at[sq] : null;
  if (a && myTurn && a.side === G.state.turn) return select(sq === G.sel ? -1 : sq);
  if (a && !G.busy) peek(a); else if (myTurn || !G.busy) select(-1);
  showCard(a || null);
});
canvas.addEventListener('pointermove', (e) => {
  if (G.mode !== 'play' || e.pointerType === 'touch') return; const { piece, ground } = pickSquare(e); const sq = piece != null ? piece : ground;
  if (sq === G.hover) return; G.hover = sq; arena.mark('hover', sq >= 0 ? sq : -1, 0xffffff);
  const a = sq >= 0 ? stage.at[sq] : null; if (a) showCard(a); else showCard(G.sel >= 0 ? stage.at[G.sel] : null);
  canvas.style.cursor = a && a.side === G.state.turn ? 'pointer' : G.sel >= 0 && G.legal.some((m) => m.f === G.sel && targetOf(m) === sq) ? 'crosshair' : 'default';
});

function askPromo(ms) {
  const row = $('promorow'); row.innerHTML = ''; const side = G.state.turn; show('promo');
  for (const m of ms) { const inf = ROSTER[m.p][G.lo[side][m.p]], b = document.createElement('button'); b.className = 'cardv on';
    b.innerHTML = `<img src="assets/img/thumb/${inf.id}.jpg" alt=""><span>${inf.name}</span>`; b.onclick = () => { show('promo', false); doMove(m); }; row.appendChild(b); }
}

// ------------------------------------------------------------------ buttons
document.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { sfx.unlock(); sfx.play('click'); G.vs = b.dataset.go; enterDraft(1); }; });
// option chips on the title screen: mode, starting layout, CPU level
const OPT = { mode: 'gmode', layout: 'layout', level: 'level' };
function refreshOpts() {
  document.querySelectorAll('[data-opt]').forEach((row) => row.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', +c.dataset.v === G[OPT[row.dataset.opt]])));
  $('optmsg').textContent = `${MODES[G.gmode].help} ${G.layout ? LAYOUTS[G.layout].help : ''} ${G.level === 3 ? 'Baby CPU: moves almost at random and never thinks ahead.' : ''}`;
  try { localStorage.setItem('mg-opts', JSON.stringify({ gmode: G.gmode, layout: G.layout, level: G.level })); } catch (e) { /* private mode */ }
}
document.querySelectorAll('[data-opt] .chip').forEach((b) => { b.onclick = () => { G[OPT[b.parentElement.dataset.opt]] = +b.dataset.v; refreshOpts(); sfx.unlock(); sfx.play('click'); }; });
refreshOpts();
$('dback').onclick = () => { sfx.play('click'); if (G.vs === '2p' && G.draftSide < 0) enterDraft(1); else { stage.clear(); toTitle(); } };
$('drandom').onclick = () => { G.lo[G.draftSide] = randomLoadout(); refreshGrid(); for (let t = 1; t <= 6; t++) setLineup(t); sfx.play('poof'); detail(1, G.lo[G.draftSide][1]); };
$('dgo').onclick = () => { sfx.play('click'); if (G.vs === '2p' && G.draftSide > 0) return enterDraft(-1); if (G.vs === 'cpu') G.lo[-1] = randomLoadout(); show('draft', false); start(); };
$('erematch').onclick = () => { sfx.play('click'); start(); };
$('enew').onclick = () => { sfx.play('click'); enterDraft(1); };
$('bmenu').onclick = () => { aiId++; G.busy = false; stage.clear(); toTitle(); };
$('bflip').onclick = () => { const side = camera.position.z >= 0 ? -1 : 1; const [p, t] = VIEW.play(side); rig.fly(p, t, 0.8); };
$('bnext').onclick = () => { sfx.unlock(); sfx.nextTrack(); };
const sndBtn = () => $('bsound').classList.toggle('off', sfx.muted); $('bsound').onclick = () => { sfx.unlock(); sfx.toggle(); sndBtn(); }; sndBtn();
addEventListener('keydown', (e) => { if (e.key === 'Escape' && G.mode === 'play') select(-1); if (e.key === 'm') { sfx.toggle(); sndBtn(); } if (e.key === 'n') sfx.nextTrack(); });

// ------------------------------------------------------------------ loop
let last = performance.now(), acc = 0, frames = 0, slowT = 0;
const MANUAL = Q.get('shot') === 'manual'; // tests drive time themselves with MG.frame(dt)
function tick(rdt, draw = true) {
  A.update(rdt);
  if (!rig.busy) controls.update();
  arena.update(); stage.update(); fx.update();
  if (G.mode === 'draft') for (const a of G.lineup) if (a && !a.busy) a.root.rotation.y = a.home + Math.sin(A.time.real * 0.9 + a.phase) * 0.35;
  if (draw) { rig.apply(); pipe.render(A.time.real); rig.restore(); }
}
// advance n frames, drawing only the last one; returns after pending promise callbacks have run
window.MGframe = async (dt = 1 / 30, n = 1, draw = true) => { for (let i = 0; i < n; i++) { tick(dt, draw && i === n - 1); await null; await null; await null; } };
function loop(now) {
  requestAnimationFrame(loop);
  const rdt = Math.min(Q.has('shot') ? 0.6 : 0.05, (now - last) / 1000); last = now;
  if (MANUAL) return;
  tick(rdt);
  // adaptive resolution: drop when slow, creep back when fast
  acc += rdt; frames++;
  if (acc > 1.5 && !Q.has('shot')) { const ms = (acc / frames) * 1000; acc = 0; frames = 0; const max = Math.min(devicePixelRatio || 1, 1.75);
    if (ms > 24 && G.pr > 0.6) { G.pr = Math.max(0.6, G.pr * 0.85); fit(); } else if (ms < 13 && G.pr < max && ++slowT > 2) { slowT = 0; G.pr = Math.min(max, G.pr * 1.1); fit(); } }
}
boot().catch((e) => { console.error(e); $('loadmsg').textContent = `Something broke: ${e.message}`; });
