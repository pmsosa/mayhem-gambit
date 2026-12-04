// Render pipeline: scene (HDR + depth) -> normals pre-pass -> ink shader (outlines, halftone, hatching)
// -> bloom -> comic FX (chromatic aberration, impact frame, speed lines, vignette) -> output.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const InkShader = {
  uniforms: {
    tDiffuse: { value: null }, tScene: { value: null }, tDepth: { value: null }, tNormal: { value: null },
    uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: 0.5 }, uFar: { value: 120 }, uTime: { value: 0 },
    uInk: { value: 1 }, uTone: { value: 1 },
  },
  vertexShader: VERT,
  fragmentShader: /* glsl */`
    #include <packing>
    uniform sampler2D tScene, tDepth, tNormal; uniform vec2 uRes; uniform float uNear, uFar, uTime, uInk, uTone;
    varying vec2 vUv;
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
    float viewZ(vec2 uv){ return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar); }
    void main(){
      float px = uRes.y / 900.0;                       // keep line weight constant across resolutions
      float boil = floor(uTime * 9.0);                 // lines "boil" like hand-redrawn frames
      vec2 wob = (vec2(vnoise(vUv * 70.0 + boil * 3.7), vnoise(vUv * 70.0 + 9.1 + boil * 1.3)) - 0.5) * 2.2 * px / uRes;
      vec2 uv = vUv + wob;
      float w = (1.1 + 1.3 * vnoise(vUv * 9.0 + boil)) * px * uInk;   // brushy width
      vec2 o = w / uRes;
      float zc = viewZ(uv);
      float z0 = viewZ(uv + o * vec2(-1,-1)), z1 = viewZ(uv + o * vec2(1,1));
      float z2 = viewZ(uv + o * vec2(-1,1)),  z3 = viewZ(uv + o * vec2(1,-1));
      vec4 nc = texture2D(tNormal, uv);
      vec4 n0 = texture2D(tNormal, uv + o * vec2(-1,-1)), n1 = texture2D(tNormal, uv + o * vec2(1,1));
      vec4 n2 = texture2D(tNormal, uv + o * vec2(-1,1)),  n3 = texture2D(tNormal, uv + o * vec2(1,-1));
      // depth: relative difference, relaxed at grazing angles so the board does not go black
      float facing = clamp(nc.z * 2.0 - 1.0, 0.15, 1.0);
      float dd = (abs(z0 - z1) + abs(z2 - z3)) / max(min(min(z0, z1), min(z2, z3)), 0.001);
      float eD = smoothstep(0.035, 0.07, dd * facing);
      vec3 a0 = n0.xyz * 2. - 1., a1 = n1.xyz * 2. - 1., a2 = n2.xyz * 2. - 1., a3 = n3.xyz * 2. - 1.;
      float nd = (1.0 - dot(a0, a1)) + (1.0 - dot(a2, a3));
      float hasN = n0.a * n1.a * n2.a * n3.a;
      float eN = smoothstep(0.55, 1.0, nd) * hasN;
      float edge = clamp(max(eD, eN), 0.0, 1.0);

      vec3 col = texture2D(tScene, vUv + wob * 0.35).rgb;
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      if (nc.a > 0.5 && uTone > 0.0) {
        // Ben-Day dots in the mid-darks, cross hatching in the deep darks
        mat2 r = mat2(0.7071, -0.7071, 0.7071, 0.7071);
        vec2 g = fract(r * gl_FragCoord.xy / (7.0 * px)) - 0.5;
        float dotR = 0.5 * sqrt(clamp(1.0 - lum / 0.22, 0.0, 1.0));
        float dots = 1.0 - smoothstep(dotR - 0.08, dotR, length(g));
        col *= 1.0 - 0.38 * dots * uTone;
        float h = step(lum, 0.045) * step(mod(gl_FragCoord.x + gl_FragCoord.y + wob.x * uRes.x * 3.0, 9.0 * px), 1.6 * px);
        col *= 1.0 - 0.55 * h * uTone;
      }
      col = mix(col, vec3(0.012, 0.01, 0.02), edge);
      gl_FragColor = vec4(col, 1.0);
    }`,
};

const ComicShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
    uChroma: { value: 0 }, uImpact: { value: 0 }, uImpactCol: { value: new THREE.Color(0xffe14a) }, uFlash: { value: 0 },
    uSpeed: { value: 0 }, uVig: { value: 0.55 }, uGrain: { value: 0.045 }, uCenter: { value: new THREE.Vector2(0.5, 0.5) }, uDanger: { value: 0 },
  },
  vertexShader: VERT,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime, uChroma, uImpact, uFlash, uSpeed, uVig, uGrain, uDanger; uniform vec2 uRes, uCenter; uniform vec3 uImpactCol;
    varying vec2 vUv;
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    void main(){
      vec2 d = vUv - uCenter; float r = length(d);
      float ca = (uChroma + 0.0012) * (0.4 + r * 2.2);
      vec3 col = vec3(texture2D(tDiffuse, vUv + d * ca).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d * ca).b);
      // speed lines: jagged radial wedges closing in from the edges
      if (uSpeed > 0.001) {
        float a = atan(d.y, d.x), seg = floor(a * 38.0 + floor(uTime * 14.0) * 5.0);
        float len = 0.30 + 0.5 * hash(vec2(seg, 3.0)) - uSpeed * 0.22;
        float wedge = abs(fract(a * 38.0) - 0.5) * 2.0;
        float line = step(len + wedge * 0.25, r * (uRes.x / uRes.y > 1.0 ? 1.0 : 1.4)) * step(0.45, hash(vec2(seg, 9.0)));
        col = mix(col, hash(vec2(seg, 1.0)) > 0.5 ? vec3(1.0) : vec3(0.02), line * min(uSpeed * 1.4, 1.0));
      }
      // impact frame: two-tone, inverted, for a couple of frames
      if (uImpact > 0.001) {
        float l = dot(col, vec3(0.299, 0.587, 0.114));
        float t = step(0.07 + 0.16 * hash(floor(gl_FragCoord.xy / 3.0) + floor(uTime * 20.0)), l);
        vec3 two = uImpact > 1.5 ? mix(uImpactCol, vec3(0.02), t) : mix(vec3(0.02), vec3(1.0), t);
        col = mix(col, two, min(uImpact, 1.0));
      }
      col += uFlash;
      float vig = smoothstep(0.35, 0.95, r);
      col *= 1.0 - uVig * vig * vig;
      col = mix(col, vec3(0.9, 0.05, 0.08), uDanger * vig * (0.45 + 0.2 * sin(uTime * 7.0)));
      col += (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class Pipeline {
  constructor(renderer, scene, camera) {
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    this.quality = 1;
    const depthTexture = new THREE.DepthTexture(4, 4); depthTexture.type = THREE.UnsignedIntType;
    this.rtScene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthTexture, samples: 0 });
    this.rtNormal = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.normalMat = new THREE.MeshNormalMaterial();
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
    this.ink = new ShaderPass(InkShader);
    this.ink.uniforms.tScene.value = this.rtScene.texture; this.ink.uniforms.tDepth.value = depthTexture; this.ink.uniforms.tNormal.value = this.rtNormal.texture;
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.45, 1.25);
    this.comic = new ShaderPass(ComicShader);
    this.composer.addPass(this.ink); this.composer.addPass(this.bloom); this.composer.addPass(this.comic); this.composer.addPass(new OutputPass());
    this.fx = this.comic.uniforms;
    this.layersAll = new THREE.Layers(); this.layersAll.enable(1);
  }
  resize(w, h, pr) {
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h);
    const W = Math.floor(w * pr), H = Math.floor(h * pr);
    this.rtScene.setSize(W, H); this.rtNormal.setSize(W, H);
    this.composer.setPixelRatio(pr); this.composer.setSize(w, h);
    this.ink.uniforms.uRes.value.set(W, H); this.comic.uniforms.uRes.value.set(W, H);
  }
  render(t) {
    const { renderer, scene, camera } = this;
    this.ink.uniforms.uNear.value = camera.near; this.ink.uniforms.uFar.value = camera.far;
    this.ink.uniforms.uTime.value = t; this.comic.uniforms.uTime.value = t;
    // 1. colour + depth, everything
    camera.layers.set(0); camera.layers.enable(1);
    renderer.setRenderTarget(this.rtScene); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, camera);
    // 2. view-space normals of solid things only (layer 0); alpha 0 = sky / nothing
    camera.layers.set(0);
    const bg = scene.background; scene.background = null; scene.overrideMaterial = this.normalMat;
    const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rtNormal); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera);
    scene.overrideMaterial = null; scene.background = bg; renderer.shadowMap.autoUpdate = sh;
    camera.layers.enable(1);
    renderer.setRenderTarget(null);
    this.composer.render();
  }
}
