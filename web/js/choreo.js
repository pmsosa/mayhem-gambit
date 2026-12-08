// Turns the engine's event list into mayhem: who hops, who gets sliced, what explodes.
import * as THREE from 'three';
import { P, N, B, R, Q, K, V, LEAP, DOUBLE, CASTLE_K, CASTLE_Q } from './engine.js';
import { Actor, pieceMaterial } from './pieces.js';
import { sqPos, RAMP } from './arena.js';
import { tween, wait, E, hitstop, rand, pick, lerp, time } from './anim.js';
import { KIND } from './fx.js';
import { TEAMS } from './roster.js';

const WORDS = {
  [P]: ['BONK!', 'POW!', 'SHANK!', 'BIFF!'], [N]: ['STOMP!', 'CRUNCH!', 'WHUMP!'], [B]: ['SLASH!', 'SHINK!', 'SNIKT!'],
  [R]: ['WHAM!', 'SMASH!', 'KRAK!'], [Q]: ['ZAP!', 'FWOOSH!', 'REKT!'], [K]: ['CRUSH!', 'SQUISH!', 'THOOM!'],
};
const up = new THREE.Vector3(0, 1, 0);

export class Stage {
  constructor(scene, fx, pipe, rig, sfx) {
    this.scene = scene; this.fx = fx; this.pipe = pipe; this.rig = rig; this.sfx = sfx;
    this.at = new Array(64).fill(null); this.actors = new Set(); this.speed = 1;
    this.shell = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshToonMaterial({ color: 0x2a2622, gradientMap: RAMP })); this.shell.visible = false; scene.add(this.shell);
  }
  clear() { for (const a of this.actors) a.dispose(); this.actors.clear(); this.at.fill(null); }
  add(side, type, variant, sq) { const a = new Actor(side, type, variant).place(sq); this.scene.add(a.root); this.actors.add(a); if (sq >= 0) this.at[sq] = a; return a; }
  remove(a) { this.actors.delete(a); a.dispose(); }
  setup(state) {
    this.clear();
    for (let i = 0; i < 64; i++) { const pc = state.b[i]; if (!pc) continue; const side = pc > 0 ? 1 : -1, t = pc * side; this.add(side, t, (side > 0 ? state.lw : state.lb)[t], i); }
  }
  update() { for (const a of this.actors) a.update(); }

  // ---------------------------------------------------------------- post FX pulses
  chroma(v, dur = 0.35) { const u = this.pipe.fx.uChroma; return tween(dur, (k) => { u.value = v * (1 - k); }, E.out2, true); }
  async impactFrame(mode = 1, sec = 0.07, color) { const u = this.pipe.fx; if (color !== undefined) u.uImpactCol.value.set(color); u.uImpact.value = mode; await wait(sec, true); u.uImpact.value = 0; }
  flash(v = 0.5, dur = 0.25) { const u = this.pipe.fx.uFlash; return tween(dur, (k) => { u.value = v * (1 - k); }, E.out2, true); }
  speedLines(v, dur) { const u = this.pipe.fx.uSpeed; return tween(dur, (k, t) => { u.value = v * Math.sin(Math.min(1, t * 1.15) * Math.PI); }, E.lin, true); }

  // ---------------------------------------------------------------- small moves
  async face(a, target, dur = 0.12) {
    const d = Math.atan2(target.x - a.pos.x, target.z - a.pos.z); let from = a.root.rotation.y, delta = ((d - from + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    await tween(dur, (k) => { a.root.rotation.y = from + delta * k; }, E.out2);
  }
  async unface(a) { const from = a.root.rotation.y; let delta = ((a.home - from + Math.PI * 3) % (Math.PI * 2)) - Math.PI; await tween(0.25, (k) => { a.root.rotation.y = from + delta * k; }, E.io); }
  squash(a, sy, dur, ease = E.out2) { const y0 = a.body.scale.y; return tween(dur, (k) => { const y = lerp(y0, sy, k), w = 1 / Math.sqrt(Math.max(y, 0.05)); a.body.scale.set(w, y, w); }, ease); }
  async land(a, power = 1) { this.fx.dust(a.pos, Math.round(6 * power), 0.8 + power * 0.3); await this.squash(a, 1 - 0.28 * Math.min(power, 1.6), 0.05); await this.squash(a, 1, 0.22, E.outElastic); }
  // parabolic hop from current position to `to`
  hop(a, to, height, dur, spin = 0, ease = E.lin, onT) {
    const from = a.pos.clone(), r0 = a.body.rotation.y;
    return tween(dur, (k, t) => { a.pos.lerpVectors(from, to, k); a.pos.y = lerp(from.y, to.y, k) + height * 4 * k * (1 - k);
      const st = 1 + 0.22 * Math.sin(t * Math.PI) * Math.min(1, height); a.body.scale.set(1 / Math.sqrt(st), st, 1 / Math.sqrt(st));
      if (spin) a.body.rotation.y = r0 + spin * E.io(t); if (onT) onT(t); }, ease).then(() => { a.body.rotation.y = r0; a.pos.copy(to); });
  }
  slide(a, to, dur, ease = E.io, lean = 0.25, onT) {
    const from = a.pos.clone();
    return tween(dur, (k, t) => { a.pos.lerpVectors(from, to, k); a.body.rotation.x = lean * Math.sin(t * Math.PI); if (onT) onT(t, k); }, ease).then(() => { a.body.rotation.x = 0; });
  }

  // ---------------------------------------------------------------- deaths
  async kill(v, style, dir, power = 1) {
    if (!v) return; const fx = this.fx, team = TEAMS[v.side], cols = [team.hi, team.lo, 0xfff3d0, 0x1a1618];
    v.busy = true; v.ring.visible = false; this.at[v.sq] === v && (this.at[v.sq] = null);
    fx.splat(v.pos, team.lo, rand(1.2, 1.7));
    this.sfx.play('die', { rate: rand(0.85, 1.2), vol: 0.7 });
    if (style === 'launch') {
      fx.shatter(v.pos, cols, v.h, 0.6);
      const from = v.pos.clone(), d = dir.clone().setY(0).normalize(), dist = 7 * power + rand(2), ax = new THREE.Vector3(d.z, 0, -d.x), spin = rand(9, 16);
      v.u.uFlash.value = 1; tween(0.25, (k) => { v.u.uFlash.value = 1 - k; }, E.lin);
      await tween(0.75, (k, t) => { v.pos.copy(from).addScaledVector(d, dist * k); v.pos.y = 3.2 * power * 4 * t * (1 - t) - (t > 0.6 ? (t - 0.6) * 9 : 0);
        v.body.setRotationFromAxisAngle(ax, -spin * t); v.body.position.y = v.h * 0.4 * Math.min(1, t * 4);
        if (Math.random() < 0.6) fx.trail(v.top(0.5), team.hi, 1, 0.22); if (t > 0.55) v.u.uDis.value = (t - 0.55) / 0.45; }, E.out2);
    } else if (style === 'flat') {
      v.u.uFlash.value = 1;
      await tween(0.07, (k) => { v.body.scale.set(1 + 0.75 * k, 1 - 0.93 * k, 1 + 0.75 * k); v.u.uFlash.value = 1 - k; }, E.out2);
      fx.shatter(v.pos, cols, 0.2, 0.7); await wait(0.32);
      fx.dust(v.pos, 8, 1.1); v.setLayer(1); v.mesh.castShadow = false;
      await tween(0.22, (k) => { v.u.uDis.value = k; }, E.lin);
    } else if (style === 'slice') {
      // two halves cut by a tilted plane slide apart
      const nrm = new THREE.Vector3(rand(-0.5, 0.5), 1, rand(-0.3, 0.3)).normalize(), c = v.top(0.5);
      const mk = (sign) => { const m = pieceMaterial(v.mat.map, v.side); m.userData.u.uFlash.value = 1; m.userData.u.uH.value = v.h; m.clippingPlanes = [new THREE.Plane()]; m.side = THREE.DoubleSide;
        const g = new THREE.Group(); g.position.copy(v.root.position); g.rotation.copy(v.root.rotation); const me = new THREE.Mesh(v.mesh.geometry, m); me.layers.set(1); g.add(me); this.scene.add(g); return { g, m, sign }; };
      const halves = [mk(1), mk(-1)]; v.root.visible = false;
      const setPlane = (h, off) => { const n = nrm.clone().multiplyScalar(h.sign); h.m.clippingPlanes[0].setFromNormalAndCoplanarPoint(n, c.clone().add(off)); };
      halves.forEach((h) => setPlane(h, new THREE.Vector3()));
      fx.burst(c, { n: 16, kind: KIND.SPARK, colors: [0xffffff, team.hi], speed: [3, 9], sphere: true, life: [0.15, 0.35], size: [0.12, 0.3], grav: 2 });
      await wait(0.16);
      const slideDir = new THREE.Vector3().crossVectors(nrm, new THREE.Vector3(0, 0, 1)).normalize();
      await tween(0.6, (k, t) => { halves.forEach((h) => { const off = slideDir.clone().multiplyScalar(h.sign * 0.5 * k).addScaledVector(up, h.sign > 0 ? 0.25 * k - 1.2 * t * t : -0.1 * t * t).addScaledVector(dir || up, 0.6 * k);
        h.g.position.copy(v.root.position).add(off); setPlane(h, off); h.m.userData.u.uFlash.value = Math.max(0, 1 - t * 5); h.m.userData.u.uDis.value = Math.max(0, (t - 0.35) / 0.65); }); }, E.out2);
      halves.forEach((h) => { this.scene.remove(h.g); h.m.dispose(); });
      fx.shatter(v.pos, cols, v.h, 0.5);
    } else { // vapor
      v.setLayer(1); v.mesh.castShadow = false; v.u.uFlash.value = 0.8; fx.shatter(v.pos, cols, v.h, 0.7); fx.magic(v.top(0.4), team.hi, 20, v.h);
      await tween(0.4, (k) => { v.u.uDis.value = k; v.u.uFlash.value = 0.8 * (1 - k); v.body.scale.set(1 + 0.3 * k, 1 + 0.5 * k, 1 + 0.3 * k); v.pos.y = 0.4 * k; }, E.out2);
    }
    this.remove(v);
  }

  // ---------------------------------------------------------------- one full move (list of engine events)
  async play(events, state) {
    const fx = this.fx; let lastAttacker = null;
    for (let i = 0; i < events.length; i++) {
      const e = events[i], nx = events[i + 1];
      if (e.k === 'move') {
        const a = this.at[e.from]; if (!a) continue;
        const cap = nx && nx.k === 'capture' ? nx : null; if (cap) i++;
        const castle = events.find((q) => q.k === 'castle');
        this.at[e.from] = null; a.busy = true; lastAttacker = a;
        const victim = cap ? this.at[cap.sq] : null;
        if (cap) await this.attack(a, e, victim, cap); else await this.travel(a, e, castle, state);
        a.sq = e.to; this.at[e.to] = a; a.pos.copy(sqPos(e.to)); a.body.scale.set(1, 1, 1); a.body.rotation.set(0, 0, 0); a.body.position.set(0, 0, 0);
        this.unface(a); a.busy = false;
      } else if (e.k === 'castle') {
        // handled together with the king's move
      } else if (e.k === 'shoot') {
        const a = this.at[e.from], victim = this.at[e.to]; i++; a.busy = true;
        await this.shoot(a, victim); this.unface(a); a.busy = false;
      } else if (e.k === 'promote') {
        const old = this.at[e.sq]; if (!old) continue;
        const side = e.piece > 0 ? 1 : -1, t = e.piece * side, pos = old.pos.clone();
        fx.ring(pos, TEAMS[side].glow, 2.2, 0.5); fx.magic(pos, TEAMS[side].hi, 30, 1); this.flash(0.35); this.sfx.play('promote');
        await tween(0.25, (k) => { old.body.scale.setScalar(1 - k); old.body.rotation.y = k * 8; }, E.in2);
        this.remove(old);
        const n = this.add(side, t, (side > 0 ? state.lw : state.lb)[t], e.sq); n.busy = true; n.body.scale.setScalar(0.01);
        fx.word('UPGRADE!', n.top(1.3), { fill: '#ffffff', stroke: TEAMS[side].css, size: 1.3 });
        await tween(0.5, (k) => { n.body.scale.setScalar(Math.max(0.01, k)); n.body.rotation.y = (1 - k) * 6; }, E.outElastic);
        n.body.rotation.y = 0; n.busy = false; lastAttacker = n;
      } else if (e.k === 'explode') {
        const a = this.at[e.sq]; if (!a) continue; a.busy = true;
        this.sfx.play('fuse');
        fx.word('TICK...', a.top(1.3), { fill: '#ffffff', stroke: '#222', size: 0.9, dur: 0.55 });
        await tween(0.55, (k, t) => { a.u.uFlashCol.value.set(0xff2a1a); a.u.uFlash.value = Math.floor(t * 8) % 2 ? 0.85 : 0; a.body.scale.setScalar(1 + 0.12 * t + 0.05 * Math.sin(t * 50)); }, E.lin);
        a.u.uFlashCol.value.set(0xffffff);
        hitstop(0.09); this.impactFrame(2, 0.1, 0xffd23f); this.sfx.play('boom');
        fx.explosion(a.top(0.4), 1.5); fx.shake(1.0); this.chroma(0.035, 0.5); fx.word('KABOOM!', a.top(1.6), { size: 2.3, dur: 1.1 });
        this.rig.kick(0.5);
        await this.kill(a, 'launch', new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)), 1.3);
      } else if (e.k === 'stomp') {
        const c = sqPos(e.sq); if (!e.victims.length) continue;
        fx.ring(c, 0xffffff, 3.2, 0.5); fx.ring(c, TEAMS[-Math.sign(e.piece)].glow, 2.4, 0.4); fx.shake(0.6); this.sfx.play('slam', { rate: 0.8 });
        wait(0.3, true).then(() => fx.word('SHOCKWAVE!', c.clone().setY(2.5), { size: 1.5, fill: '#fff', stroke: '#ff3b1f' }));
        await Promise.all(e.victims.map((q, j) => wait(0.05 * j).then(() => { const v = this.at[q]; return v && this.kill(v, 'launch', v.pos.clone().sub(c), 0.7); })));
      } else if (e.k === 'spawn') {
        const side = e.piece > 0 ? 1 : -1, from = sqPos(e.by, 0.6), to = sqPos(e.sq, 0.1), team = TEAMS[side];
        this.sfx.play('raise');
        await tween(0.35, (k) => { const p = from.clone().lerp(to, k); p.y += Math.sin(k * Math.PI) * 1.2; fx.trail(p, team.lo, 3, 0.26); }, E.io);
        fx.ring(to, team.lo, 1.6, 0.45); fx.bolt(to.clone().setY(2.2), to, team.hi, 0.2);
        const n = this.add(side, P, (side > 0 ? state.lw : state.lb)[P], e.sq); n.busy = true; n.setLayer(1); n.u.uDis.value = 1; n.pos.y = -0.5;
        fx.word('RISE!', sqPos(e.sq, 1.2), { fill: '#d9c7ff', stroke: '#5b1fd1', size: 1.1 });
        await tween(0.5, (k) => { n.u.uDis.value = 1 - k; n.pos.y = -0.5 * (1 - k); if (Math.random() < 0.5) fx.magic(n.pos, team.lo, 2, 0.5); }, E.out2);
        n.setLayer(0); n.pos.y = 0; n.busy = false;
      }
    }
    return lastAttacker;
  }

  // non-capturing move
  async travel(a, e, castle, state) {
    const fx = this.fx, to = sqPos(e.to), from = a.pos.clone(), dist = from.distanceTo(to), t = a.type, team = TEAMS[a.side];
    const knightish = Math.abs((e.from & 7) - (e.to & 7)) * Math.abs((e.from >> 3) - (e.to >> 3)) === 2;
    if (e.kind === CASTLE_K || e.kind === CASTLE_Q) {
      const rook = this.at[castle.from]; this.at[castle.from] = null; rook.busy = true; this.sfx.play('whoosh');
      fx.word('SWITCHEROO!', to.clone().setY(1.7), { size: 1.4, fill: '#fff', stroke: team.css });
      await Promise.all([this.hop(a, to, 0.5, 0.4, 0, E.io), wait(0.1).then(() => this.hop(rook, sqPos(castle.to), 1.6, 0.5, Math.PI * 2, E.io))]);
      this.sfx.play('land'); fx.shake(0.3); this.land(a, 1); await this.land(rook, 1.3);
      rook.sq = castle.to; this.at[castle.to] = rook; rook.busy = false; return;
    }
    await this.face(a, to, 0.08);
    if (e.kind === LEAP) { // trickster: vanish in smoke, reappear
      this.sfx.play('poof'); fx.burst(a.top(0.5), { n: 16, kind: KIND.PUFF, colors: [0xb18cff, 0xffffff, 0x4b2a8a], speed: [1, 3], sphere: true, life: [0.4, 0.8], size: [0.25, 0.45], grav: -1, drag: 2 });
      fx.word('POOF!', a.top(1.3), { fill: '#fff', stroke: '#7a3cff', size: 1.2 });
      a.setLayer(1); await tween(0.18, (k) => { a.u.uDis.value = k; a.body.rotation.y = k * 5; }, E.in2);
      a.pos.copy(to); fx.bolt(from.clone().setY(0.6), to.clone().setY(0.6), 0xb18cff, 0.5);
      fx.burst(to.clone().setY(0.5), { n: 16, kind: KIND.PUFF, colors: [0xb18cff, 0xffffff], speed: [1, 3], sphere: true, life: [0.4, 0.8], size: [0.25, 0.45], grav: -1, drag: 2 });
      await tween(0.22, (k) => { a.u.uDis.value = 1 - k; a.body.rotation.y = (1 - k) * 5; }, E.out2); a.setLayer(0); a.u.uDis.value = 0; return;
    }
    if (t === N || knightish) { // leap
      await this.squash(a, 0.7, 0.09); this.sfx.play('jump', { rate: rand(0.9, 1.15) });
      await this.hop(a, to, t === Q ? 1.9 : 1.3, 0.42, t === Q ? Math.PI * 2 : 0, E.io, t === Q ? () => fx.trail(a.top(0.5), team.hi, 2) : null);
      this.sfx.play('land', { rate: rand(0.9, 1.1) }); fx.shake(0.12); await this.land(a, 1);
    } else if (t === P) {
      const far = dist > 1.5 && e.kind === DOUBLE && a.variant === V.SPRINTER;
      this.sfx.play(far ? 'whoosh' : 'step', { rate: rand(0.9, 1.2) });
      if (far) { await this.squash(a, 0.75, 0.06); await this.slide(a, to, 0.2, E.in2, 0.5, () => { fx.dust(a.pos, 1, 0.7); fx.trail(a.top(0.4), team.hi, 1); }); fx.dust(to, 6); }
      else { const n = Math.round(dist); for (let j = 1; j <= n; j++) { await this.hop(a, from.clone().lerp(to, j / n), 0.28, 0.15); fx.dust(a.pos, 2, 0.6); } }
      await this.land(a, 0.5);
    } else if (t === R) {
      this.sfx.play('rumble'); await this.squash(a, 0.88, 0.07);
      await this.slide(a, to, 0.16 + dist * 0.055, E.io, -0.08, (tt) => { a.body.position.x = Math.sin(tt * 60) * 0.015; if (Math.random() < 0.7) fx.dust(a.pos, 1, 0.9); });
      a.body.position.x = 0; fx.shake(0.1); await this.land(a, 0.6);
    } else if (t === K) {
      const n = Math.max(1, Math.round(dist));
      for (let j = 1; j <= n; j++) { await this.hop(a, from.clone().lerp(to, j / n), 0.5, 0.3, 0, E.io); this.sfx.play('land', { rate: 0.7 }); fx.shake(0.22); fx.ring(a.pos, team.glow, 1.0, 0.3); await this.land(a, 1.2); }
    } else { // bishop, queen: glide
      const ghost = t === B && a.variant === V.PHANTOM && this.pathBlocked(e.from, e.to);
      this.sfx.play(ghost ? 'ghost' : 'whoosh', { rate: rand(0.9, 1.2) });
      if (ghost) { a.setLayer(1); await tween(0.1, (k) => { a.u.uDis.value = 0.45 * k; }); }
      await tween(0.1, (k) => { a.body.position.y = 0.22 * k; }, E.out2);
      await this.slide(a, to, 0.14 + dist * 0.05, E.io, 0.32, () => { fx.trail(a.top(0.35), ghost ? 0xffffff : team.hi, ghost ? 3 : 1, 0.2); });
      await tween(0.1, (k) => { a.body.position.y = 0.22 * (1 - k); }, E.in2);
      if (ghost) { await tween(0.12, (k) => { a.u.uDis.value = 0.45 * (1 - k); }); a.setLayer(0); }
      fx.dust(to, 3, 0.6);
    }
  }
  pathBlocked(f, t) { const df = Math.sign((t & 7) - (f & 7)), dr = Math.sign((t >> 3) - (f >> 3)); let s = f + df + dr * 8; while (s !== t && s >= 0 && s < 64) { if (this.at[s]) return true; s += df + dr * 8; } return false; }

  // capturing move, by attacker type
  async attack(a, e, victim, cap) {
    const fx = this.fx, t = a.type, team = TEAMS[a.side], to = sqPos(e.to), from = a.pos.clone(), vpos = sqPos(cap.sq);
    const dir = vpos.clone().sub(from).setY(0).normalize(), dist = from.distanceTo(to);
    const word = (w, o) => fx.word(w || pick(WORDS[t]), vpos.clone().setY(1.5 + rand(0.3)), o);
    await this.face(a, vpos, 0.08);
    this.rig.focus(from.clone().lerp(vpos, 0.65), (t === P ? 0.16 : 0.3) * Math.max(0.35, 1 - dist / 9), 0.9);
    if (t === P) {
      await this.squash(a, 0.72, 0.1); this.sfx.play('whoosh', { rate: 1.4 });
      await this.hop(a, to, 0.45, 0.16, 0, E.in2);
      hitstop(0.06); this.sfx.play('hit', { rate: rand(1, 1.3) }); fx.impact(vpos.clone().setY(0.45), team.hi, 0.8); fx.shake(0.35); this.chroma(0.012); word();
      this.kill(victim, 'launch', dir, 0.6); await this.land(a, 0.7);
    } else if (t === N || (t === Q && a.variant === V.VALKYRIE && Math.random() < 0.5)) {
      await this.squash(a, 0.6, 0.14); this.sfx.play('jump'); this.speedLines(0.7, 0.5);
      await this.hop(a, to.clone().setY(0.02), 2.6, 0.5, Math.PI * 2, E.in2, () => fx.trail(a.top(0.4), team.hi, 1));
      hitstop(0.1); this.impactFrame(1, 0.06); this.sfx.play('slam'); fx.impact(to.clone().setY(0.2), team.hi, 1.3); fx.ring(to, team.glow, 2.2, 0.45); fx.ring(to, 0xffffff, 1.4, 0.3); fx.shake(0.7); this.chroma(0.02); word();
      this.rig.kick(0.3);
      this.kill(victim, 'flat', dir); await this.land(a, 1.6);
    } else if (t === B) {
      // wind up, then cross the board as a streak and cut straight through
      await Promise.all([this.squash(a, 0.82, 0.16), tween(0.16, (k) => { a.pos.copy(from).addScaledVector(dir, -0.18 * k); })]);
      this.sfx.play('dash'); this.speedLines(0.9, 0.4);
      await tween(0.13, (k) => { a.pos.lerpVectors(from, to, k); a.body.rotation.x = 0.5; a.body.scale.set(0.8, 1, 1.5); fx.trail(a.top(0.5), team.hi, 3, 0.3); fx.trail(a.top(0.2), 0xffffff, 1, 0.2); }, E.in3);
      a.body.rotation.x = 0; hitstop(0.09); this.sfx.play('slash'); fx.slash(vpos.clone().setY(0.55), team.hi, 2.6); fx.slash(vpos.clone().setY(0.6), 0xffffff, 1.9); this.impactFrame(1, 0.05); fx.shake(0.4); this.chroma(0.025); word();
      this.kill(victim, 'slice', dir); await this.land(a, 0.8);
    } else if (t === R) {
      this.sfx.play('rumble'); await tween(0.26, (k, tt) => { a.pos.copy(from).addScaledVector(dir, -0.22 * k); a.body.position.x = Math.sin(tt * 70) * 0.03; a.body.rotation.x = -0.12 * k; fx.dust(a.pos, 1, 0.8); }, E.out2);
      this.speedLines(0.8, 0.45); this.sfx.play('dash', { rate: 0.7 });
      await tween(0.13 + dist * 0.02, (k) => { a.pos.lerpVectors(from, to, k); a.body.rotation.x = 0.22; fx.dust(a.pos, 2, 1.1); }, E.in3);
      a.body.rotation.x = 0; a.body.position.x = 0;
      hitstop(0.11); this.impactFrame(1, 0.07); this.sfx.play('slam', { rate: 1.1 }); fx.impact(vpos.clone().setY(0.4), team.hi, 1.6); fx.shake(0.8); this.chroma(0.03); word(); this.rig.kick(0.35);
      this.kill(victim, 'launch', dir, 1.5); await this.land(a, 1.3);
    } else if (t === Q) {
      // float up, blink across in a lightning bolt, obliterate
      this.sfx.play('charge');
      await tween(0.24, (k) => { a.body.position.y = 0.55 * k; a.body.rotation.y = k * Math.PI * 2; fx.magic(a.pos, team.hi, 1, 0.6); }, E.out2);
      a.body.rotation.y = 0; a.setLayer(1);
      await tween(0.1, (k) => { a.u.uDis.value = k; }); this.sfx.play('zap');
      fx.bolt(from.clone().setY(0.9), vpos.clone().setY(0.6), team.hi, 0.35); fx.bolt(from.clone().setY(0.9), vpos.clone().setY(0.6), 0xffffff, 0.2);
      a.pos.copy(to);
      hitstop(0.1); this.impactFrame(2, 0.08, team.hi); fx.impact(vpos.clone().setY(0.5), team.hi, 1.4); fx.slash(vpos.clone().setY(0.6), team.hi, 2.8); fx.ring(vpos, team.glow, 2, 0.4); fx.shake(0.6); this.chroma(0.035, 0.5);
      word(a.variant === V.REAPER ? pick(['REAPED!', 'MINE!']) : undefined, { fill: '#fff', stroke: team.css });
      this.kill(victim, a.variant === V.REAPER ? 'slice' : 'vapor', dir);
      await tween(0.16, (k) => { a.u.uDis.value = 1 - k; }); a.setLayer(0);
      await tween(0.2, (k) => { a.body.position.y = 0.55 * (1 - k); }, E.in2); await this.land(a, 0.8);
    } else { // king: slow, heavy, final
      await this.squash(a, 0.75, 0.16); this.sfx.play('jump', { rate: 0.6 });
      await this.hop(a, to.clone().setY(0.02), 1.5, 0.5, 0, E.in2);
      hitstop(0.13); this.impactFrame(1, 0.08); this.sfx.play('slam', { rate: 0.7 }); fx.impact(to.clone().setY(0.2), team.hi, 1.6); fx.ring(to, team.glow, 3, 0.55); fx.ring(to, 0xffffff, 2, 0.4); fx.shake(1.0); this.chroma(0.03); word(); this.rig.kick(0.45);
      this.kill(victim, 'flat', dir); await this.land(a, 1.8);
    }
  }

  // Mortar: lob a shell, stay put
  async shoot(a, victim) {
    const fx = this.fx, from = a.top(1.0), vpos = victim.pos.clone(), dist = a.pos.distanceTo(vpos), team = TEAMS[a.side];
    await this.face(a, vpos, 0.12); this.rig.focus(a.pos.clone().lerp(vpos, 0.6), 0.22 * Math.max(0.3, 1 - dist / 9), 1.2);
    await this.squash(a, 0.7, 0.12);
    this.sfx.play('cannon'); fx.shake(0.35); fx.flash(from, 0xffc04a, 30, 0.2);
    fx.burst(from, { n: 10, kind: KIND.PUFF, colors: [0xffffff, 0xd8d0c0, 0xffb347], speed: [1, 3], up: 2, life: [0.4, 0.8], size: [0.2, 0.4], grav: -1, drag: 2.5 });
    fx.burst(from, { n: 10, kind: KIND.SPARK, colors: [0xffd23f, 0xffffff], speed: [4, 9], up: 5, life: [0.15, 0.35], size: [0.12, 0.26] });
    fx.word('THOOMP!', from.clone().setY(from.y + 0.7), { size: 1.1, fill: '#fff', stroke: team.css, dur: 0.6 });
    this.squash(a, 1.25, 0.06).then(() => this.squash(a, 1, 0.3, E.outElastic));
    const sh = this.shell; sh.visible = true; const hgt = 2.2 + dist * 0.35, target = vpos.clone().setY(0.4);
    await tween(0.45 + dist * 0.05, (k) => { sh.position.lerpVectors(from, target, k); sh.position.y += hgt * 4 * k * (1 - k) * 0.5; sh.rotation.x += 0.5;
      fx.emit(sh.position, new THREE.Vector3(rand(-0.3, 0.3), 0.4, rand(-0.3, 0.3)), rand(0.3, 0.6), 0.12, 0.3, Math.random() < 0.3 ? 0xffb347 : 0xe8e0d0, KIND.PUFF, -0.5, 2); }, E.in2);
    sh.visible = false;
    hitstop(0.1); this.impactFrame(2, 0.09, 0xffd23f); this.sfx.play('boom'); fx.explosion(target, 1.1); fx.shake(0.9); this.chroma(0.035, 0.5); this.rig.kick(0.4);
    fx.word(pick(['BOOM!', 'KA-BLAM!', 'DIRECT HIT!']), vpos.clone().setY(1.7), { size: 2 });
    await this.kill(victim, 'launch', vpos.clone().sub(a.pos), 1.1);
  }

  // check / mate flourishes
  async check(sq) { const k = this.at[sq]; if (!k) return; this.sfx.play('check'); this.fx.word('CHECK!', k.top(1.35), { fill: '#fff', stroke: '#e0162b', size: 1.5, dur: 1.0 });
    const u = this.pipe.fx.uDanger; tween(0.9, (q, t) => { u.value = Math.sin(t * Math.PI) * 0.8; k.body.position.x = Math.sin(t * 60) * 0.03 * (1 - t); }, E.lin, true).then(() => { k.body.position.x = 0; }); }
  async mate(sq, killer) {
    const k = this.at[sq]; if (!k) return; const fx = this.fx; k.busy = true;
    time.slow = 0.25; this.rig.focus(k.pos, 0.5, 2.6); this.sfx.play('mate');
    await tween(1.1, (q, t) => { k.body.position.x = Math.sin(t * 90) * 0.05 * t; k.u.uFlashCol.value.set(0xff2a1a); k.u.uFlash.value = Math.floor(t * 12) % 2 ? 0.8 * t : 0; k.body.scale.setScalar(1 + 0.2 * t); }, E.lin, true);
    time.slow = 1; k.u.uFlashCol.value.set(0xffffff);
    hitstop(0.14); this.impactFrame(2, 0.12, TEAMS[-k.side].hi); this.sfx.play('boom', { rate: 0.75 });
    fx.explosion(k.top(0.5), 2); fx.shake(1.2); this.chroma(0.05, 0.8); fx.ring(k.pos, 0xffffff, 6, 0.8);
    for (let i = 0; i < 5; i++) wait(0.12 * i).then(() => fx.explosion(k.pos.clone().add(new THREE.Vector3(rand(-1.2, 1.2), rand(0.2, 1.4), rand(-1.2, 1.2))), 0.8));
    await this.kill(k, 'launch', new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)), 1.6);
  }
}
