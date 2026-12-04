// The stage: comic sky dome, floating board, lights, tile markers.
import * as THREE from 'three';
import { time } from './anim.js';

export const sqPos = (sq, y = 0) => new THREE.Vector3((sq & 7) - 3.5, y, 3.5 - (sq >> 3));

export function toonRamp(steps = [0.32, 0.62, 1.0]) {
  const d = new Uint8Array(steps.length * 4);
  steps.forEach((s, i) => { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.round(s * 255); d[i * 4 + 3] = 255; });
  const t = new THREE.DataTexture(d, steps.length, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}
export const RAMP = toonRamp();

function boardTexture(tiles) {
  const S = 2048, T = S / 8, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const dark = (r + f) % 2 === 0, px = f * T, py = (7 - r) * T;
    const img = tiles && tiles[dark ? 0 : 1];
    if (img) { // fal-generated plate, randomly rotated/flipped for variety
      x.save(); x.translate(px + T / 2, py + T / 2); x.rotate(Math.floor(rnd() * 4) * Math.PI / 2); if (rnd() < 0.5) x.scale(-1, 1);
      x.drawImage(img, -T / 2, -T / 2, T, T); x.restore();
      x.fillStyle = dark ? 'rgba(140,110,200,.16)' : 'rgba(255,238,205,.10)'; x.fillRect(px, py, T, T);
    } else {
      x.fillStyle = dark ? '#4a4258' : '#e9dcc0'; x.fillRect(px, py, T, T);
      x.strokeStyle = dark ? 'rgba(0,0,0,.35)' : 'rgba(60,40,20,.25)'; x.lineWidth = 2;
      for (let i = 0; i < 9; i++) { const a = rnd() * T, b = rnd() * T, l = 20 + rnd() * 60; x.beginPath(); x.moveTo(px + a, py + b); x.lineTo(px + a + l, py + b - l * 0.6); x.stroke(); }
    }
    // inked, slightly wonky tile border
    x.strokeStyle = '#0d0b10'; x.lineWidth = 9; x.lineJoin = 'round'; x.beginPath();
    const j = () => (rnd() - 0.5) * 5;
    x.moveTo(px + j(), py + j()); x.lineTo(px + T + j(), py + j()); x.lineTo(px + T + j(), py + T + j()); x.lineTo(px + j(), py + T + j()); x.closePath(); x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class Arena {
  constructor(scene, tiles) {
    this.scene = scene;
    // --- sky: sunburst + halftone, on layer 1 so it gets no outline
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uA: { value: new THREE.Color(0x2b1b4a) }, uB: { value: new THREE.Color(0xff6a2b) }, uC: { value: new THREE.Color(0xffd23f) }, uMood: { value: 0 } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform float uTime, uMood; uniform vec3 uA, uB, uC; varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir); float h = d.y;
          float a = atan(d.z, d.x);
          float rays = step(0.5, fract(a * 9.0 / 6.2832 * 2.0 + uTime * 0.012));
          // dark pit below, a burning band at the horizon, deep violet above
          vec3 pit = mix(vec3(0.055, 0.03, 0.10), uA * 0.75, smoothstep(-1.0, -0.2, h));
          vec3 band = mix(uB, uC, smoothstep(-0.10, 0.10, h));
          vec3 col = mix(pit, band, smoothstep(-0.34, -0.04, h));
          col = mix(col, uA, smoothstep(0.03, 0.62, h + rays * 0.07));
          col *= 1.0 - 0.12 * rays * smoothstep(0.9, 0.0, abs(h));
          vec2 g = fract(vec2(a * 14.0, h * 22.0 + floor(a * 14.0) * 0.5)) - 0.5;
          float rad = 0.40 * smoothstep(0.6, -0.05, h) * smoothstep(-1.1, -0.2, h);
          col = mix(col, col * (h < -0.2 ? 1.5 : 0.74), 1.0 - smoothstep(rad - 0.04, rad, length(g)));
          col = mix(col, vec3(dot(col, vec3(0.33))) * vec3(0.9, 0.25, 0.3), uMood * 0.6);
          gl_FragColor = vec4(col * 0.9, 1.0);
        }`,
    }));
    this.sky.layers.set(1); this.sky.renderOrder = -10; this.sky.frustumCulled = false; scene.add(this.sky);

    // --- lights
    scene.add(new THREE.HemisphereLight(0xfff0dc, 0x6a5a8a, 1.5));
    const sun = new THREE.DirectionalLight(0xfff4e0, 2.3); sun.position.set(-5, 10, 4); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 26 }); sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.03;
    scene.add(sun); this.sun = sun;
    const rim = new THREE.DirectionalLight(0x8a6cff, 0.7); rim.position.set(6, 4, -7); scene.add(rim);

    // --- board
    const top = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), new THREE.MeshToonMaterial({ map: boardTexture(tiles), gradientMap: RAMP }));
    top.receiveShadow = true; scene.add(top); this.top = top;
    const frameMat = new THREE.MeshToonMaterial({ color: 0x2a2433, gradientMap: RAMP });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(8.7, 0.5, 8.7), frameMat); frame.position.y = -0.26; frame.receiveShadow = true; scene.add(frame);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(9.1, 0.16, 9.1), new THREE.MeshToonMaterial({ color: 0xffb52e, gradientMap: RAMP })); trim.position.y = -0.5; scene.add(trim);
    // chunky rock underside
    const rockMat = new THREE.MeshToonMaterial({ color: 0x5b4a5e, gradientMap: RAMP });
    const flat = (g) => { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return n; };
    const rock = new THREE.Mesh(new THREE.ConeGeometry(6.2, 5.5, 7, 3), rockMat); rock.rotation.x = Math.PI; rock.position.y = -3.35;
    const rp = rock.geometry.attributes.position; for (let i = 0; i < rp.count; i++) { const y = rp.getY(i); if (Math.abs(y) < 2.7) { rp.setX(i, rp.getX(i) * (0.85 + Math.random() * 0.4)); rp.setZ(i, rp.getZ(i) * (0.85 + Math.random() * 0.4)); } }
    rock.geometry = flat(rock.geometry); scene.add(rock);
    // rivets on the frame corners
    const bolt = new THREE.CylinderGeometry(0.16, 0.16, 0.12, 6);
    for (const [bx, bz] of [[-4.15, -4.15], [4.15, -4.15], [-4.15, 4.15], [4.15, 4.15]]) { const m = new THREE.Mesh(bolt, new THREE.MeshToonMaterial({ color: 0xffb52e, gradientMap: RAMP })); m.position.set(bx, 0.03, bz); scene.add(m); }

    // --- floating junk
    this.junk = [];
    const geos = [new THREE.DodecahedronGeometry(1, 0), new THREE.BoxGeometry(1.2, 1.2, 1.2), new THREE.OctahedronGeometry(1, 0), new THREE.TetrahedronGeometry(1.1, 0)].map(flat);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + Math.random() * 0.3, r = 9.5 + Math.random() * 9, s = 0.35 + Math.random() * 1.5;
      const m = new THREE.Mesh(geos[i % geos.length], i % 5 === 0 ? new THREE.MeshToonMaterial({ color: i % 2 ? 0xff6a2b : 0x35e0ff, gradientMap: RAMP }) : rockMat);
      m.position.set(Math.cos(a) * r, -3 + Math.random() * 8, Math.sin(a) * r); m.scale.setScalar(s); m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      m.userData = { y: m.position.y, ph: Math.random() * 6, sp: 0.1 + Math.random() * 0.3 }; scene.add(m); this.junk.push(m);
    }

    this._markers();
  }

  // ---- tile markers (moves, captures, selection, last move, check)
  _markers() {
    const mk = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.translate(64, 64); x.lineJoin = 'round'; draw(x); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    const ink = '#0b0a0d';
    this.mtex = {
      move: mk((x) => { x.fillStyle = ink; x.beginPath(); x.arc(0, 0, 24, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 16, 0, 7); x.fill(); }),
      cap: mk((x) => { for (const [w, col] of [[20, ink], [9, '#fff']]) { x.strokeStyle = col; x.lineWidth = w; for (let i = 0; i < 4; i++) { x.save(); x.rotate(i * Math.PI / 2); x.beginPath(); x.moveTo(26, 50); x.lineTo(50, 50); x.lineTo(50, 26); x.stroke(); x.restore(); } } }),
      shoot: mk((x) => { for (const [w, col] of [[18, ink], [8, '#fff']]) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.arc(0, 0, 34, 0, 7); x.stroke(); x.beginPath(); x.moveTo(-54, 0); x.lineTo(-16, 0); x.moveTo(54, 0); x.lineTo(16, 0); x.moveTo(0, -54); x.lineTo(0, -16); x.moveTo(0, 54); x.lineTo(0, 16); x.stroke(); } }),
      star: mk((x) => { const p = () => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 16 : 38; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); }; x.strokeStyle = ink; x.lineWidth = 16; p(); x.stroke(); x.fillStyle = '#fff'; p(); x.fill(); }),
      // enemy "what could it do" markers: hollow and dashed, so they never read as your own moves
      peek: mk((x) => { x.setLineDash([15, 11]); for (const [w, col] of [[19, ink], [10, '#fff']]) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.arc(0, 0, 30, 0, 7); x.stroke(); } }),
      peekcap: mk((x) => { for (const [w, col] of [[22, ink], [10, '#fff']]) { x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.moveTo(-34, -34); x.lineTo(34, 34); x.moveTo(34, -34); x.lineTo(-34, 34); x.stroke(); } }),
      fill: mk((x) => { x.fillStyle = '#fff'; x.fillRect(-58, -58, 116, 116); x.strokeStyle = ink; x.lineWidth = 10; x.strokeRect(-56, -56, 112, 112); }),
    };
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.markers = [];
    for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); m.visible = false; m.layers.set(1); m.renderOrder = 4; this.scene.add(m); this.markers.push(m); }
    this.fixed = {};
    for (const k of ['sel', 'from', 'to', 'check', 'hover']) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.mtex.fill, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); m.visible = false; m.layers.set(1); m.renderOrder = 3; m.position.y = 0.008; this.scene.add(m); this.fixed[k] = m; }
    // King of the Hill: the four centre squares glow
    this.hill = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uTime; varying vec2 vUv; void main(){ float e = max(abs(vUv.x), abs(vUv.y)); float stripe = step(0.5, fract((vUv.x + vUv.y) * 3.0 - uTime * 0.6)); float border = step(0.86, e); float a = border > 0.5 ? 0.95 : 0.16 + 0.10 * stripe + 0.08 * sin(uTime * 3.0); vec3 c = border > 0.5 ? (stripe > 0.5 ? vec3(1.0, 0.82, 0.2) : vec3(0.03)) : vec3(1.0, 0.82, 0.2) * 1.3; gl_FragColor = vec4(c, a); }' }));
    this.hill.position.y = 0.007; this.hill.layers.set(1); this.hill.renderOrder = 2; this.hill.visible = false; this.scene.add(this.hill);
    this.fixed.check.material.color.set(0xff2a2a); this.fixed.check.material.opacity = 0.7;
    this.fixed.hover.material.opacity = 0.22;
  }
  // list: [{sq, kind:'move'|'cap'|'shoot'|'star'}]
  showMoves(list, color) {
    this.markers.forEach((m) => { m.visible = false; });
    list.forEach((it, i) => { const m = this.markers[i]; if (!m) return; m.material.map = this.mtex[it.kind]; m.material.color.set(it.kind === 'cap' || it.kind === 'shoot' ? 0xff3b3b : color); m.material.opacity = it.kind.startsWith('peek') ? 0.8 : 1; m.rotation.y = 0; m.material.needsUpdate = true;
      m.position.copy(sqPos(it.sq, 0.014)); m.userData.ph = i * 0.4; m.userData.kind = it.kind; m.visible = true; });
  }
  mark(name, sq, color) { const m = this.fixed[name]; if (sq == null || sq < 0) { m.visible = false; return; } m.position.copy(sqPos(sq, m.position.y)); if (color !== undefined) m.material.color.set(color); m.visible = true; }

  update() {
    const t = time.real;
    this.sky.material.uniforms.uTime.value = t; this.hill.material.uniforms.uTime.value = t;
    for (const m of this.junk) { m.position.y = m.userData.y + Math.sin(t * m.userData.sp + m.userData.ph) * 0.6; m.rotation.x += 0.0015 * m.userData.sp * 10; m.rotation.y += 0.001; }
    for (const m of this.markers) if (m.visible) { const k = m.userData.kind;
      if (k === 'peek' || k === 'peekcap') { m.scale.setScalar(k === 'peek' ? 0.95 : 0.9); continue; } // enemy markers hold still
      m.scale.setScalar((k === 'move' ? 0.8 : 0.92) + 0.07 * Math.sin(t * 6 + m.userData.ph)); if (k !== 'move') m.rotation.y = k === 'cap' ? Math.sin(t * 3) * 0.12 : t * 1.2; }
    if (this.fixed.check.visible) this.fixed.check.material.opacity = 0.45 + 0.3 * Math.sin(t * 9);
  }
}
