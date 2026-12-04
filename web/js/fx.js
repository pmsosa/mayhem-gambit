// Visual effects: GPU particles, shock rings, comic word pops, ink splats, slash arcs, a flash light, camera shake.
// Everything here lives on layer 1 and never writes depth, so the ink pass does not outline it.
import * as THREE from 'three';
import { time, tween, E, rand, pick } from './anim.js';

const MAXP = 4096;
export const KIND = { CHUNK: 0, PUFF: 1, SPARK: 2, EMBER: 3, SHARD: 4 };

export class FX {
  constructor(scene, camera) {
    this.scene = scene; this.camera = camera; this.trauma = 0; this.head = 0;
    this.group = new THREE.Group(); scene.add(this.group);
    this._particles(); this._rings(); this._texts(); this._splats(); this._slashes();
    this.light = new THREE.PointLight(0xffffff, 0, 5.5, 1.4); this.light.position.set(0, 2, 0); scene.add(this.light);
    this.shakeOff = new THREE.Vector3(); this.shakeRot = 0;
  }

  // ------------------------------------------------------------ particles
  _particles() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.pa = { aPos: mk(3), aVel: mk(3), aTime: mk(2), aSize: mk(2), aCol: mk(3), aMisc: mk(4) };
    for (const k in this.pa) g.setAttribute(k, this.pa[k]);
    for (let i = 0; i < MAXP; i++) this.pa.aTime.setXY(i, -100, 1);
    g.instanceCount = MAXP;
    this.pmat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */`
        attribute vec3 aPos, aVel, aCol; attribute vec2 aTime, aSize; attribute vec4 aMisc; // misc: kind, gravity, drag, seed
        uniform float uTime; varying vec2 vUv; varying vec3 vCol; varying float vAge, vKind, vSeed;
        void main(){
          float t = uTime - aTime.x, age = t / aTime.y;
          vUv = position.xy; vCol = aCol; vAge = age; vKind = aMisc.x; vSeed = aMisc.w;
          if (age < 0.0 || age >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float dr = aMisc.z; float tt = dr > 0.0 ? (1.0 - exp(-dr * t)) / dr : t;
          vec3 p = aPos + aVel * tt; p.y -= 0.5 * aMisc.y * t * t;
          if (aMisc.y > 0.0 && p.y < 0.03 && abs(p.x) < 4.6 && abs(p.z) < 4.6) p.y = 0.03 + abs(p.y - 0.03) * 0.35; // bounce on the board
          float s = mix(aSize.x, aSize.y, vKind == 1.0 ? 1.0 - pow(1.0 - age, 3.0) : age);
          float rot = aMisc.w * 6.283 + (vKind == 0.0 || vKind == 4.0 ? t * (aMisc.w - 0.5) * 22.0 : 0.0);
          vec2 q = position.xy; if (vKind == 4.0) q.x *= 0.28; if (vKind == 2.0) q *= vec2(0.35, 1.6);
          q = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * q;
          vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += q * s;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vUv; varying vec3 vCol; varying float vAge, vKind, vSeed;
        void main(){
          vec2 u = vUv * 2.0; float a = 1.0; vec3 c = vCol;
          if (vKind == 0.0 || vKind == 4.0) {            // inked chunk / shard
            float d = max(abs(u.x), abs(u.y) + u.x * (vSeed - 0.5) * 0.6);
            if (d > 1.0) discard; if (d > 0.62) c = vec3(0.02);
            a = 1.0 - smoothstep(0.85, 1.0, vAge);
          } else if (vKind == 1.0) {                      // toon smoke puff, eaten away from the inside as it ages
            float r = length(u) + 0.10 * sin(atan(u.y, u.x) * 5.0 + vSeed * 20.0);
            float hole = (vAge - 0.42) * 1.9;
            if (r > 1.0) discard; if (r < hole) discard;
            if (r > 0.80 || r < hole + 0.14) c = vec3(0.02);
            else if (u.y - u.x * 0.4 < -0.25) c *= 0.72;
          } else if (vKind == 2.0) {                      // spark streak
            float d = abs(u.x) + abs(u.y) * abs(u.y); if (d > 1.0) discard;
            c *= 3.0 * (1.0 - vAge);  a = 1.0 - vAge * vAge;
          } else {                                        // ember: glowing four-point star
            float d = pow(abs(u.x), 0.55) + pow(abs(u.y), 0.55); if (d > 1.0) discard;
            c *= 2.6 * (1.0 - vAge * 0.7); a = 1.0 - pow(vAge, 3.0);
          }
          gl_FragColor = vec4(c, a);
        }`,
    });
    this.points = new THREE.Mesh(g, this.pmat); this.points.frustumCulled = false; this.points.layers.set(1); this.points.renderOrder = 20;
    this.group.add(this.points);
    this.dirty = false;
  }

  emit(pos, vel, life, s0, s1, color, kind = 0, grav = 9, drag = 0) {
    const i = this.head; this.head = (this.head + 1) % MAXP; const a = this.pa;
    a.aPos.setXYZ(i, pos.x, pos.y, pos.z); a.aVel.setXYZ(i, vel.x, vel.y, vel.z);
    a.aTime.setXY(i, time.now, life); a.aSize.setXY(i, s0, s1);
    _c.set(color); a.aCol.setXYZ(i, _c.r, _c.g, _c.b); a.aMisc.setXYZW(i, kind, grav, drag, Math.random());
    this.dirty = true;
  }

  // o: { n, kind, color|colors, speed:[a,b], up, life:[a,b], size:[a,b], end, grav, drag, spread (0..1 hemisphere..sphere), dir, cone, radius }
  burst(pos, o) {
    const n = o.n || 12, sp = o.speed || [2, 5], lf = o.life || [0.4, 0.9], sz = o.size || [0.08, 0.18];
    for (let i = 0; i < n; i++) {
      if (o.dir) { _v.copy(o.dir).normalize(); _v.x += rand(-1, 1) * (o.cone ?? 0.4); _v.y += rand(-1, 1) * (o.cone ?? 0.4); _v.z += rand(-1, 1) * (o.cone ?? 0.4); _v.normalize(); }
      else { const th = rand(Math.PI * 2), ph = Math.acos(rand(o.flat ? 0.0 : (o.sphere ? -1 : 0.15), o.flat ? 0.25 : 1)); _v.set(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)); }
      _v.multiplyScalar(rand(sp[0], sp[1])); _v.y += o.up || 0;
      _p.copy(pos); if (o.radius) { _p.x += rand(-o.radius, o.radius); _p.z += rand(-o.radius, o.radius); _p.y += rand(0, o.radius); }
      const s = rand(sz[0], sz[1]);
      this.emit(_p, _v, rand(lf[0], lf[1]), s, s * (o.end ?? (o.kind === KIND.PUFF ? 2.2 : 0.6)), o.colors ? pick(o.colors) : o.color ?? 0xffffff, o.kind ?? 0, o.grav ?? 9, o.drag ?? 0);
    }
  }

  // ------------------------------------------------------------ canned effects
  dust(pos, n = 8, scale = 1) {
    this.burst(pos, { n, kind: KIND.PUFF, colors: [0xe8dcc0, 0xcfc2a4, 0xf5ecd8], speed: [0.8 * scale, 2.4 * scale], flat: true, life: [0.35, 0.7], size: [0.12 * scale, 0.26 * scale], grav: -0.6, drag: 3 });
  }
  impact(pos, color, power = 1) {
    this.burst(pos, { n: 14 * power, kind: KIND.SPARK, colors: [0xffffff, color, 0xfff2a8], speed: [4, 11 * power], sphere: true, life: [0.18, 0.4], size: [0.12, 0.3], grav: 4, drag: 2 });
    this.burst(pos, { n: 10 * power, kind: KIND.CHUNK, colors: [color, 0xfff3d0, 0x2a2622], speed: [2, 6.5 * power], up: 2.5, life: [0.7, 1.4], size: [0.07, 0.17], grav: 14 });
    this.burst(pos, { n: 6 * power, kind: KIND.PUFF, colors: [0xffffff, 0xf2e8cf], speed: [0.6, 2.2], life: [0.3, 0.6], size: [0.18, 0.34], grav: -1, drag: 3 });
    this.flash(pos, color, 26 * power, 0.3);
  }
  explosion(pos, power = 1) {
    this.burst(pos, { n: 26 * power, kind: KIND.PUFF, colors: [0xff7a1a, 0xffd23f, 0xff3b1f, 0x3a3230, 0xfff1b8], speed: [1.2, 5.5 * power], up: 1.2, sphere: true, life: [0.5, 1.15], size: [0.3, 0.62 * power], grav: -1.6, drag: 2.6, radius: 0.2 });
    this.burst(pos, { n: 34 * power, kind: KIND.SPARK, colors: [0xffffff, 0xffd23f, 0xff7a1a], speed: [6, 16 * power], sphere: true, life: [0.25, 0.6], size: [0.16, 0.36], grav: 6, drag: 1.5 });
    this.burst(pos, { n: 22 * power, kind: KIND.CHUNK, colors: [0x2a2622, 0x5a4d44, 0xff7a1a], speed: [3, 9 * power], up: 4, life: [0.9, 1.7], size: [0.08, 0.2], grav: 15 });
    this.burst(pos, { n: 14 * power, kind: KIND.EMBER, colors: [0xffd23f, 0xff7a1a], speed: [1, 4], up: 2, sphere: true, life: [0.8, 1.6], size: [0.1, 0.22], grav: -1, drag: 1.2 });
    this.ring(pos, 0xffd23f, 2.6 * power, 0.45); this.ring(pos, 0xffffff, 1.6 * power, 0.3);
    this.flash(pos, 0xffa53f, 60 * power, 0.45);
  }
  shatter(pos, colors, h = 0.8, power = 1) {
    for (let i = 0; i < 4; i++) { _p.copy(pos); _p.y += (h * (i + 0.5)) / 4;
      this.burst(_p, { n: 7 * power, kind: KIND.CHUNK, colors, speed: [1.5, 6 * power], up: 2.6, sphere: true, life: [0.8, 1.6], size: [0.09, 0.22], grav: 15 });
      this.burst(_p, { n: 3 * power, kind: KIND.SHARD, colors, speed: [3, 8 * power], up: 2, sphere: true, life: [0.5, 1.1], size: [0.2, 0.4], grav: 12 }); }
  }
  magic(pos, color, n = 18, h = 0.9) {
    this.burst(pos, { n, kind: KIND.EMBER, colors: [color, 0xffffff], speed: [0.2, 1.4], up: 1.6, sphere: true, life: [0.5, 1.2], size: [0.08, 0.2], grav: -2.5, drag: 1.5, radius: h * 0.35 });
  }
  // jagged lightning made of sparks between two points
  bolt(a, b, color, jag = 0.25) {
    const n = Math.max(6, Math.floor(a.distanceTo(b) * 9)); _v.set(0, 0, 0);
    for (let i = 0; i <= n; i++) { const t = i / n; _p.lerpVectors(a, b, t);
      const k = jag * Math.sin(t * Math.PI); _p.x += rand(-k, k); _p.y += rand(-k, k); _p.z += rand(-k, k);
      this.emit(_p, _v, rand(0.12, 0.3), rand(0.14, 0.3), 0.02, Math.random() < 0.4 ? 0xffffff : color, KIND.EMBER, 0, 0); }
  }
  trail(pos, color, n = 2, size = 0.2) {
    this.burst(pos, { n, kind: KIND.EMBER, colors: [color, 0xffffff], speed: [0, 0.5], sphere: true, life: [0.25, 0.5], size: [size * 0.6, size], grav: 0, radius: 0.12 });
  }
  flash(pos, color, intensity = 30, dur = 0.3) {
    this.light.position.copy(pos); this.light.position.y += 0.8; this.light.color.set(color);
    tween(dur, (k) => { this.light.intensity = intensity * 0.22 * (1 - k); }, E.out2, true);
  }
  shake(amount) { this.trauma = Math.min(1.2, this.trauma + amount); }

  // ------------------------------------------------------------ shock rings (flat on the board)
  _rings() {
    this.rings = [];
    const geo = new THREE.PlaneGeometry(2, 2); geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { uCol: { value: new THREE.Color() }, uK: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 uCol; uniform float uK; varying vec2 vUv;
          void main(){ float r = length(vUv), a = atan(vUv.y, vUv.x); float w = mix(0.34, 0.05, uK);
            float rr = r + 0.035 * sin(a * 14.0) * (1.0 - uK);
            if (rr > 1.0 || rr < 1.0 - w) discard;
            vec3 c = (rr > 0.965 || rr < 1.0 - w + 0.035) ? vec3(0.02) : uCol * (1.6 - uK);
            gl_FragColor = vec4(c, 1.0 - uK * uK * uK); }`,
      }));
      m.visible = false; m.layers.set(1); m.renderOrder = 6; this.group.add(m); this.rings.push(m);
    }
    this.ringI = 0;
  }
  ring(pos, color, radius = 1.5, dur = 0.4, y = 0.03) {
    const m = this.rings[this.ringI = (this.ringI + 1) % this.rings.length];
    m.position.set(pos.x, y, pos.z); m.material.uniforms.uCol.value.set(color); m.visible = true;
    return tween(dur, (k) => { m.scale.setScalar(0.15 + radius * k); m.material.uniforms.uK.value = k; }, E.out3).then(() => { m.visible = false; });
  }

  // ------------------------------------------------------------ comic words
  _texts() { this.texCache = new Map(); this.sprites = []; }
  _wordTex(word, fill, stroke) {
    const key = word + fill + stroke; if (this.texCache.has(key)) return this.texCache.get(key);
    const c = document.createElement('canvas'); c.width = 768; c.height = 384; const x = c.getContext('2d');
    x.translate(384, 192); x.rotate(-0.06);
    // spiky burst behind the word
    const spikes = 16; x.beginPath();
    for (let i = 0; i < spikes * 2; i++) { const a = (i / (spikes * 2)) * Math.PI * 2, r = i % 2 ? 1 : 0.72 + Math.random() * 0.1; x.lineTo(Math.cos(a) * 350 * r, Math.sin(a) * 168 * r); }
    x.closePath(); x.fillStyle = '#0b0a0d'; x.fill();
    x.save(); x.scale(0.93, 0.9); x.fillStyle = stroke; x.fill(); x.restore();
    x.save(); x.clip(); x.fillStyle = 'rgba(0,0,0,.22)'; for (let yy = -190; yy < 190; yy += 11) for (let xx = -380; xx < 380; xx += 11) { x.beginPath(); x.arc(xx + (yy % 22 ? 5 : 0), yy, 2.2 + (yy + 190) / 110, 0, 7); x.fill(); } x.restore();
    let size = 170; x.font = `${size}px Bangers, Impact, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    const wdt = x.measureText(word).width; if (wdt > 560) { size *= 560 / wdt; x.font = `${size}px Bangers, Impact, sans-serif`; }
    x.lineJoin = 'round'; x.lineWidth = 26; x.strokeStyle = '#0b0a0d'; x.strokeText(word, 6, 14);
    x.fillStyle = '#0b0a0d'; x.fillText(word, 10, 18);
    x.lineWidth = 14; x.strokeText(word, 0, 6); x.fillStyle = fill; x.fillText(word, 0, 6);
    x.fillStyle = 'rgba(255,255,255,.55)'; x.save(); x.beginPath(); x.rect(-384, -192, 768, 178); x.clip(); x.fillText(word, 0, 6); x.restore();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.texCache.set(key, t); return t;
  }
  word(text, pos, { fill = '#ffe14a', stroke = '#ff3b1f', size = 1.6, dur = 0.9, rise = 0.5 } = {}) {
    let s = this.sprites.find((q) => !q.visible);
    if (!s) { s = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, depthWrite: false, transparent: true })); s.layers.set(1); s.renderOrder = 50; this.group.add(s); this.sprites.push(s); }
    s.material.map = this._wordTex(text, fill, stroke); s.material.opacity = 1; s.material.needsUpdate = true;
    s.material.rotation = rand(-0.28, 0.28); s.position.copy(pos); s.visible = true;
    const y0 = pos.y;
    return tween(dur, (_, t) => {
      const k = t < 0.22 ? E.outBack(t / 0.22) : t > 0.8 ? 1 - E.in2((t - 0.8) / 0.2) : 1 + 0.04 * Math.sin(t * 40);
      s.scale.set(size * 2 * k, size * k, 1); s.position.y = y0 + rise * t; s.material.opacity = t > 0.8 ? 1 - (t - 0.8) / 0.2 : 1;
    }, E.lin, true).then(() => { s.visible = false; });
  }

  // ------------------------------------------------------------ ink splats on the board
  _splats() {
    this.splatTex = [0, 1, 2, 3].map(() => {
      const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.translate(128, 128); x.fillStyle = '#fff';
      x.beginPath(); const n = 26; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, r = 46 + Math.random() * 30 + (Math.random() < 0.3 ? 34 : 0); x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill();
      for (let i = 0; i < 16; i++) { const a = rand(7), r = rand(60, 118), s = rand(3, 13); x.beginPath(); x.arc(Math.cos(a) * r, Math.sin(a) * r, s, 0, 7); x.fill(); }
      return new THREE.CanvasTexture(c);
    });
    this.splats = []; this.splatI = 0;
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 28; i++) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2 })); m.visible = false; m.layers.set(1); m.renderOrder = 2; this.group.add(m); this.splats.push(m); }
  }
  splat(pos, color, size = 1.5) {
    const m = this.splats[this.splatI = (this.splatI + 1) % this.splats.length];
    m.material.map = pick(this.splatTex); m.material.color.set(color).multiplyScalar(0.55); m.material.needsUpdate = true; m.material.opacity = 0.8;
    m.position.set(pos.x + rand(-0.1, 0.1), 0.012 + this.splatI * 0.0004, pos.z + rand(-0.1, 0.1)); m.rotation.y = rand(7); m.visible = true;
    tween(0.18, (k) => m.scale.setScalar(size * k), E.outBack);
  }
  clearSplats() { for (const m of this.splats) m.visible = false; }

  // ------------------------------------------------------------ slash arcs
  _slashes() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    x.fillStyle = '#0b0a0d'; x.beginPath(); x.arc(128, 150, 118, Math.PI * 1.08, Math.PI * 1.92); x.arc(128, 196, 132, Math.PI * 1.80, Math.PI * 1.20, true); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(128, 150, 108, Math.PI * 1.12, Math.PI * 1.88); x.arc(128, 190, 126, Math.PI * 1.78, Math.PI * 1.22, true); x.fill();
    const tex = new THREE.CanvasTexture(c);
    this.slashes = [];
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide })); m.visible = false; m.layers.set(1); m.renderOrder = 30; this.group.add(m); this.slashes.push(m); }
    this.slashI = 0;
  }
  slash(pos, color, size = 2, roll = rand(-0.8, 0.8)) {
    const m = this.slashes[this.slashI = (this.slashI + 1) % this.slashes.length];
    m.position.copy(pos); m.quaternion.copy(this.camera.quaternion); m.rotateZ(roll); m.material.color.set(color).multiplyScalar(2.2); m.visible = true;
    return tween(0.22, (k, t) => { m.scale.set(size * (0.4 + k * 0.9), size * (1.1 - t * 0.6), 1); m.material.opacity = 1 - t * t * t; m.rotateZ(-0.05); }, E.out3, true).then(() => { m.visible = false; });
  }

  update() {
    this.pmat.uniforms.uTime.value = time.now;
    if (this.dirty) { for (const k in this.pa) this.pa[k].needsUpdate = true; this.dirty = false; }
    // camera shake from decaying trauma
    this.trauma = Math.max(0, this.trauma - time.rdt * 1.9);
    const s = this.trauma * this.trauma, t = time.real * 40;
    this.shakeOff.set(Math.sin(t * 1.3) + Math.sin(t * 2.9 + 1), Math.sin(t * 1.7 + 2) + Math.sin(t * 3.3), Math.sin(t * 2.1)).multiplyScalar(0.14 * s);
    this.shakeRot = Math.sin(t * 1.1 + 4) * 0.035 * s;
  }
}
const _c = new THREE.Color(), _v = new THREE.Vector3(), _p = new THREE.Vector3();
