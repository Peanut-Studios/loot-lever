// Cheap, pooled effects, each of which ends by itself so the scene can go back to sleep:
//   sparks    one THREE.Points for every sparkle, puff and streak (sprites from the sheet)   1 draw call
//   confetti  one instanced mesh of little paper rectangles                                 1 draw call
//   decals    a few flat sprites: rings that spread from a win, beams of light               1 each, while alive
//   flash     one veil over the whole picture (a machine change, a big win)                 1, while alive
// `live` counts what is still going (glints apart: they never keep the scene awake for themselves).

import { THREE } from './plush.js';
import { decal, CELLS } from './scene_kit.js';

const MAX_SPARKS = 360;
const MAX_CONFETTI = 150;
const rnd = (a, b) => a + Math.random() * (b - a);
const srgb = new Map();
// Colours of sparks are kept in sRGB (the shader writes them straight out).
function rgb(hex) {
  let c = srgb.get(hex);
  if (!c) { c = new THREE.Color(hex).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace); srgb.set(hex, c); }
  return c;
}

const VERT = `
attribute vec4 aColor;
attribute vec3 aInfo; // size in metres, cell of the sheet, 1 = adds light / 0 = covers
uniform float uScale;
varying vec4 vColor; varying vec2 vCell; varying float vAdd;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aInfo.x * uScale / -mv.z;
  vColor = aColor; vAdd = aInfo.z;
  vCell = vec2(mod(aInfo.y, 4.0), floor(aInfo.y / 4.0));
}`;
const FRAG = `
uniform sampler2D map;
varying vec4 vColor; varying vec2 vCell; varying float vAdd;
void main() {
  vec2 uv = (vCell + gl_PointCoord) * vec2(0.25, 0.5);
  float a = texture2D(map, vec2(uv.x, 1.0 - uv.y)).a * vColor.a;
  gl_FragColor = vec4(vColor.rgb * a, a * (1.0 - vAdd));
}`;

export class Fx {
  constructor(sheet, camera) {
    this.group = new THREE.Group();
    this.lite = false;
    this.live = 0; // effects alive, glints apart
    this.was = 0;
    // ---- sparks
    this.sparks = [];
    const geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(MAX_SPARKS * 3), 3);
    this.col = new THREE.BufferAttribute(new Float32Array(MAX_SPARKS * 4), 4);
    this.info = new THREE.BufferAttribute(new Float32Array(MAX_SPARKS * 3), 3);
    for (const a of [this.pos, this.col, this.info]) a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.pos); geo.setAttribute('aColor', this.col); geo.setAttribute('aInfo', this.info);
    this.sparkMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: sheet }, uScale: { value: 600 } }, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.points = new THREE.Points(geo, this.sparkMat);
    this.points.frustumCulled = false; this.points.visible = false; this.points.renderOrder = 6;
    // ---- confetti
    this.paper = [];
    this.confettiMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.17, 0.11), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), MAX_CONFETTI);
    this.confettiMesh.frustumCulled = false; this.confettiMesh.visible = false; this.confettiMesh.count = 0;
    this.confettiMesh.setColorAt(0, new THREE.Color('#ffffff'));
    // ---- decals: rings on the floor and beams
    this.decals = [];
    for (let i = 0; i < 4; i++) this.decals.push({ mesh: decal(sheet, CELLS.ring, { additive: true }), t: 0, dur: 0 });
    for (let i = 0; i < 2; i++) this.decals.push({ mesh: decal(sheet, CELLS.streak, { additive: true }), t: 0, dur: 0, beam: true });
    for (const d of this.decals) { d.mesh.renderOrder = 6; this.group.add(d.mesh); }
    // ---- flash: a veil just in front of the camera
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, opacity: 0 }));
    this.veil.position.z = -3; this.veil.renderOrder = 20; this.veil.visible = false; this.veil.frustumCulled = false;
    camera.add(this.veil);
    this.flashT = 0; this.flashDur = 1; this.flashA = 0;
    this.group.add(this.points, this.confettiMesh);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.s = new THREE.Vector3(); this.p = new THREE.Vector3();
    this.c = new THREE.Color();
  }

  // Lite mode keeps a third of the particles.
  count(n) { return this.lite ? Math.ceil(n / 3) : n; }

  // Sparks. o: { n, at: [x, y, z], jitter, dir: [x, y, z], spread 0..1, speed: [lo, hi], life: [lo, hi], size: [start, end],
  //   colors: ['#hex'], cell, add (1 light, 0 paint), g (gravity), drag, alpha, glint }.
  burst(o) {
    const n = this.count(o.n || 1);
    const dir = o.dir || [0, 1, 0]; const spread = o.spread == null ? 1 : o.spread;
    const speed = o.speed || [1, 2]; const life = o.life || [0.4, 0.8]; const size = o.size || [0.3, 0.1];
    const colors = o.colors || ['#ffffff']; const j = o.jitter || 0;
    for (let i = 0; i < n; i++) {
      if (this.sparks.length >= MAX_SPARKS) return;
      // a random direction, pulled toward `dir`
      let x = rnd(-1, 1); let y = rnd(-1, 1); let z = rnd(-1, 1);
      const l = Math.hypot(x, y, z) || 1;
      x = dir[0] + (x / l) * spread; y = dir[1] + (y / l) * spread; z = dir[2] + (z / l) * spread;
      const k = rnd(speed[0], speed[1]) / (Math.hypot(x, y, z) || 1);
      const c = rgb(colors[Math.floor(Math.random() * colors.length)]);
      const t = rnd(life[0], life[1]);
      this.sparks.push({
        x: o.at[0] + rnd(-j, j), y: o.at[1] + rnd(-j, j), z: o.at[2] + rnd(-j, j), vx: x * k, vy: y * k, vz: z * k,
        g: o.g == null ? 3 : o.g, drag: o.drag == null ? 1.5 : o.drag, t, max: t, s0: size[0], s1: size[1], r: c.r, gr: c.g, b: c.b,
        a: o.alpha == null ? 1 : o.alpha, cell: o.cell == null ? CELLS.star : o.cell, add: o.add == null ? 1 : o.add, glint: !!o.glint, wait: o.delay ? rnd(0, o.delay) : 0,
      });
    }
  }

  // Paper confetti. o: { n, at, jitter, dir, spread, speed: [lo, hi], colors, life: [lo, hi] }.
  confetti(o) {
    const n = this.count(o.n);
    const dir = o.dir || [0, 1, 0]; const spread = o.spread == null ? 0.6 : o.spread; const speed = o.speed || [4, 8]; const life = o.life || [1.5, 2.5]; const j = o.jitter || 0;
    for (let i = 0; i < n; i++) {
      let slot = this.paper.findIndex((p) => p.t <= 0);
      if (slot < 0) { if (this.paper.length >= MAX_CONFETTI) return; slot = this.paper.length; this.paper.push({ t: 0 }); }
      let x = rnd(-1, 1); let y = rnd(-1, 1); let z = rnd(-1, 1);
      const l = Math.hypot(x, y, z) || 1;
      x = dir[0] + (x / l) * spread; y = dir[1] + (y / l) * spread; z = dir[2] + (z / l) * spread;
      const k = rnd(speed[0], speed[1]) / (Math.hypot(x, y, z) || 1);
      const t = rnd(life[0], life[1]);
      Object.assign(this.paper[slot], {
        x: o.at[0] + rnd(-j, j), y: o.at[1] + rnd(-j, j), z: o.at[2] + rnd(-j, j), vx: x * k, vy: y * k, vz: z * k, t, max: t,
        rx: rnd(0, 6), ry: rnd(0, 6), rz: rnd(0, 6), wx: rnd(-9, 9), wy: rnd(-9, 9), sway: rnd(0, 6), size: rnd(0.8, 1.4),
      });
      this.confettiMesh.setColorAt(slot, this.c.set(o.colors[Math.floor(Math.random() * o.colors.length)]));
    }
    this.confettiMesh.instanceColor.needsUpdate = true;
  }

  // A ring of light that spreads from `at`, from radius r0 to r1 (it faces the camera).
  ring(at, color, r0, r1, dur = 0.5) {
    const d = this.decals.find((x) => !x.beam && x.t <= 0);
    if (!d) return;
    Object.assign(d, { t: dur, dur, r0, r1 });
    d.mesh.position.set(at[0], at[1], at[2]);
    d.mesh.material.color.set(color);
    d.mesh.visible = true;
  }

  // A beam of light standing at `at`, `h` high and `w` wide.
  beam(at, color, h, w, dur = 1.2) {
    const d = this.decals.find((x) => x.beam && x.t <= 0);
    if (!d) return;
    Object.assign(d, { t: dur, dur, h, w });
    d.mesh.position.set(at[0], at[1] + h / 2, at[2]);
    d.mesh.material.color.set(color);
    d.mesh.visible = true;
  }

  flash(color, alpha, dur = 0.35) {
    this.veil.material.color.set(color);
    this.flashT = dur; this.flashDur = dur; this.flashA = alpha;
    this.veil.visible = true;
  }

  clear() {
    this.sparks.length = 0;
    for (const p of this.paper) p.t = 0;
    for (const d of this.decals) { d.t = 0; d.mesh.visible = false; }
    this.flashT = 0; this.veil.visible = false;
    this.points.visible = false; this.confettiMesh.visible = false;
    this.live = 0; this.was = 1;
  }

  // Ages everything. Returns true while anything on screen changes (also a glint).
  update(dt, camera) {
    let live = 0;
    // sparks: `n` are drawn, `keep` stay in the list (some still wait for their start)
    const P = this.pos.array; const C = this.col.array; const I = this.info.array;
    let n = 0; let keep = 0;
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (s.wait > 0) { s.wait -= dt; if (!s.glint) live++; this.sparks[keep++] = s; continue; }
      s.t -= dt;
      if (s.t <= 0) continue;
      const damp = Math.max(0, 1 - s.drag * dt);
      s.vx *= damp; s.vy = s.vy * damp - s.g * dt; s.vz *= damp;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const k = 1 - s.t / s.max; // 0 -> 1 over its life
      const fade = Math.min(1, k * 8) * Math.min(1, (1 - k) * 2.2);
      P[n * 3] = s.x; P[n * 3 + 1] = s.y; P[n * 3 + 2] = s.z;
      C[n * 4] = s.r; C[n * 4 + 1] = s.gr; C[n * 4 + 2] = s.b; C[n * 4 + 3] = s.a * fade;
      I[n * 3] = s.s0 + (s.s1 - s.s0) * k; I[n * 3 + 1] = s.cell; I[n * 3 + 2] = s.add;
      if (!s.glint) live++;
      n++;
      this.sparks[keep++] = s;
    }
    this.sparks.length = keep;
    let total = keep;
    this.points.visible = n > 0;
    if (n) {
      this.points.geometry.setDrawRange(0, n);
      this.pos.needsUpdate = this.col.needsUpdate = this.info.needsUpdate = true;
    }
    // confetti: tumbling paper that flutters down
    let papers = 0; let top = 0;
    for (let i = 0; i < this.paper.length; i++) {
      const p = this.paper[i];
      if (p.t <= 0) continue;
      p.t -= dt;
      if (p.t <= 0) { this.confettiMesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); top = i + 1; continue; }
      const damp = Math.max(0, 1 - 2.2 * dt);
      p.vx *= damp; p.vz *= damp; p.vy = Math.max(-2.2, p.vy * Math.max(0, 1 - 1.1 * dt) - 7 * dt);
      p.sway += dt * 5;
      p.x += (p.vx + Math.sin(p.sway) * 0.5) * dt; p.y += p.vy * dt; p.z += (p.vz + Math.cos(p.sway * 0.8) * 0.4) * dt;
      p.rx += p.wx * dt; p.ry += p.wy * dt;
      const size = p.size * Math.min(1, p.t * 4);
      this.m.compose(this.p.set(p.x, p.y, p.z), this.q.setFromEuler(this.e.set(p.rx, p.ry, p.rz)), this.s.set(size, size, size));
      this.confettiMesh.setMatrixAt(i, this.m);
      papers++; top = i + 1;
    }
    this.confettiMesh.visible = papers > 0;
    if (top) { this.confettiMesh.count = top; this.confettiMesh.instanceMatrix.needsUpdate = true; }
    if (!papers) this.paper.length = 0;
    live += papers; total += papers;
    // rings and beams
    for (const d of this.decals) {
      if (d.t <= 0) continue;
      d.t -= dt;
      if (d.t <= 0) { d.mesh.visible = false; continue; }
      const k = 1 - d.t / d.dur;
      if (d.beam) {
        d.mesh.rotation.set(0, Math.atan2(camera.position.x - d.mesh.position.x, camera.position.z - d.mesh.position.z), 0);
        d.mesh.scale.set(d.w * (0.6 + 0.4 * Math.sin(k * Math.PI)), d.h, 1);
        d.mesh.material.opacity = Math.min(1, k * 10) * (1 - k) ** 1.5;
      } else {
        const r = d.r0 + (d.r1 - d.r0) * (1 - (1 - k) ** 2);
        d.mesh.quaternion.copy(camera.quaternion);
        d.mesh.scale.setScalar(r * 2 / 0.72);
        d.mesh.material.opacity = (1 - k) ** 1.2;
      }
      live++; total++;
    }
    // the flash
    if (this.flashT > 0) {
      this.flashT -= dt;
      if (this.flashT <= 0) this.veil.visible = false;
      else { this.veil.material.opacity = this.flashA * (this.flashT / this.flashDur) ** 1.5; live++; total++; }
    }
    this.live = live;
    // one more frame after the last effect ended, to take it off the screen
    const changed = total > 0 || this.was > 0;
    this.was = total;
    return changed;
  }
}
