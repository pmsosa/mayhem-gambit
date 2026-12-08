// Piece models (generated with fal.ai, see tools/) and the actors that stand on the board.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROSTER, TEAMS, WIDTH_CAP } from './roster.js';
import { RAMP, sqPos } from './arena.js';
import { time } from './anim.js';

export const models = {}; // id -> { geo, map, h }

export async function loadModels(onProgress) {
  const loader = new GLTFLoader();
  const list = Object.values(ROSTER).flat();
  let done = 0;
  await Promise.all(list.map(async (inf) => {
    const g = await loader.loadAsync(`assets/models/${inf.id}.glb`);
    g.scene.updateMatrixWorld(true);
    const geos = []; let map = null;
    g.scene.traverse((o) => { if (!o.isMesh) return; const ge = o.geometry.clone(); ge.applyMatrix4(o.matrixWorld); for (const k of Object.keys(ge.attributes)) if (!['position', 'normal', 'uv'].includes(k)) ge.deleteAttribute(k); geos.push(ge); map = map || o.material.map; });
    const geo = geos.length === 1 ? geos[0] : mergeGeometries(geos);
    geo.rotateY(inf.yaw ?? -Math.PI / 2); // Tripo models face +X
    geo.computeBoundingBox(); const b = geo.boundingBox, s = b.getSize(new THREE.Vector3());
    const k = Math.min(inf.h / s.y, WIDTH_CAP / Math.max(s.x, s.z));
    geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); geo.scale(k, k, k);
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    if (map) { map.anisotropy = 4; }
    models[inf.id] = { geo, map, h: s.y * k, r: Math.max(s.x, s.z) * k / 2 };
    onProgress && onProgress(++done / list.length);
  }));
}

const NOISE = /* glsl */`
  float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }`;

export function pieceMaterial(map, side) {
  const team = TEAMS[side];
  const m = new THREE.MeshToonMaterial({ map, gradientMap: RAMP });
  const u = m.userData.u = {
    uHi: { value: new THREE.Color(team.hi) }, uLo: { value: new THREE.Color(team.lo) },
    uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color(0xffffff) },
    uDis: { value: 0 }, uDisCol: { value: new THREE.Color(team.glow) }, uTint: { value: 0.78 }, uH: { value: 1 },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vObj; uniform vec3 uHi, uLo, uFlashCol, uDisCol; uniform float uFlash, uDis, uTint, uH;\n${NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float dn = n3(vObj * 9.0) * 0.7 + n3(vObj * 23.0) * 0.3;
        if (uDis > 0.0 && dn < uDis) discard;
        float L = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        vec3 teamCol = mix(uLo, uHi, smoothstep(0.03, 0.38, L)) * (0.14 + 2.3 * L);
        diffuseColor.rgb = mix(diffuseColor.rgb, teamCol, uTint);
        diffuseColor.rgb *= mix(0.62, 1.18, smoothstep(0.0, 1.0, vObj.y / uH)); // darker feet, brighter head: the top is what tells pieces apart`)
      .replace('#include <opaque_fragment>', `
        float rimF = 1.0 - max(dot(normalize(vViewPosition), normal), 0.0);
        outgoingLight += uHi * step(0.74, rimF) * 0.35 * smoothstep(0.0, 0.15, L);
        outgoingLight = mix(outgoingLight, uFlashCol * 1.6, uFlash);
        if (uDis > 0.0 && dn < uDis + 0.07) outgoingLight = uDisCol * 3.0;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'piece';
  return m;
}

const ringGeo = new THREE.RingGeometry(0.37, 0.47, 28).rotateX(-Math.PI / 2);

export class Actor {
  constructor(side, type, variant) {
    this.side = side; this.type = type; this.variant = variant; this.info = ROSTER[type][variant];
    const mdl = models[this.info.id]; this.h = mdl.h;
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.mat = pieceMaterial(mdl.map, side); this.u = this.mat.userData.u; this.u.uH.value = mdl.h;
    this.mesh = new THREE.Mesh(mdl.geo, this.mat); this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.body.add(this.mesh);
    this.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(TEAMS[side].glow).multiplyScalar(1.5), transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
    this.ring.position.y = 0.006; this.ring.layers.set(1); this.ring.renderOrder = 1; this.root.add(this.ring);
    this.home = side > 0 ? Math.PI : 0; // square-on to the enemy, so the flat tells (cross, crown fan) face both players
    this.root.rotation.y = this.home;
    this.phase = Math.random() * 6; this.selected = false; this.busy = false; this.sel = 0;
    this.root.userData.actor = this;
  }
  place(sq) { this.sq = sq; this.root.position.copy(sqPos(sq)); return this; }
  setLayer(l) { this.mesh.layers.set(l); }
  get pos() { return this.root.position; }
  top(k = 1) { return new THREE.Vector3(this.root.position.x, this.root.position.y + this.h * k, this.root.position.z); }
  update() {
    const t = time.real;
    this.sel += ((this.selected ? 1 : 0) - this.sel) * Math.min(1, time.rdt * 12);
    if (!this.busy) {
      const br = Math.sin(t * 2.1 + this.phase) * 0.014, hop = this.sel * Math.abs(Math.sin(t * 6.5)) * 0.16;
      this.body.position.y = hop; const sq = 1 + br - this.sel * 0.06 * Math.cos(t * 13);
      this.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      this.body.rotation.z = this.sel * Math.sin(t * 6.5) * 0.07;
    }
    this.ring.scale.setScalar(1 + this.sel * 0.25 + 0.03 * Math.sin(t * 3 + this.phase));
    this.ring.rotation.y = t * 0.6;
  }
  dispose() { this.root.parent && this.root.parent.remove(this.root); this.mat.dispose(); this.ring.material.dispose(); }
}
