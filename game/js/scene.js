// Loot Lever's 3D machine on the stage canvas (three.js). docs/ARCHITECTURE.md, "scene.js", is the contract.
// This file owns the renderer, the two cameras and the rule that keeps the machine cheap: draw()
// renders only when something on screen changed, and never more than `fps` times a second.
//   scene_kit.js      merging shapes into few meshes, colours, the small textures
//   scene_cabinet.js  the machine that never moves (+ scene_signs.js the marquee, scene_room.js the arcade behind)
//   scene_claw.js     gantry, cable, claw, reticle        scene_prizes.js  the plush in the pit
//   scene_fx.js       sparks, confetti, rings, flashes    scene_props.js   the crate and the trapdoor
//   scene_show.js     events -> effects, FEVER, rainbow, glints
// No timers and no requestAnimationFrame here: main.js calls update(dt, game) and then draw() every frame.

import { THREE } from './plush.js';
import { BOX, MACHINES } from './data.js';
import { makeMaterials, spriteSheet } from './scene_kit.js';
import { Cabinet, ROOF_Y } from './scene_cabinet.js';
import { Claw } from './scene_claw.js';
import { Prizes } from './scene_prizes.js';
import { Fx } from './scene_fx.js';
import { Props } from './scene_props.js';
import { Show } from './scene_show.js';

const D = Math.PI / 180;
const W = BOX.w / 2; const DP = BOX.d / 2;
const GLIDE = 0.5; // seconds between the two views
const MARGIN = 0.95; // how much of the picture the machine may fill
// The two views: how steeply the camera looks down, its field of view, the points that must be in the picture, and
// `pad`: the shares of the stage's height that the page covers with its own controls (the FEVER bar and the hint at
// the top; the DROP button and the prize card at the bottom, which may sit on the machine's deck but not on the box).
const both = (pts) => pts.flatMap(([x, y, z]) => [[x, y, z], [-x, y, z]]);
const VIEWS = {
  front: { pitch: 20, fov: 30, pad: { top: 0.085, bottom: 0 }, look: [0, 2.3, 0.6], fit: both([[3.55, 6.72, -2.5], [3.55, 6.72, -3.4], [3.55, 5.3, 3], [3.55, 0, 3], [3.5, -1.25, 4.25], [3.5, -1.75, 3.05]]) },
  top: { pitch: 74, fov: 21, pad: { top: 0.085, bottom: 0.11 }, look: [0, 1, 0], fit: both([[3.5, 5.3, 3], [3.5, 5.3, -3], [3.45, 0, 2.95], [3.45, 0, -2.95], [3.4, -0.2, 3.4]]) },
};

// Where the camera stands so that every point of `view.fit` is in a picture of this shape,
// keeping clear of the strips at the top and the bottom that the page covers (`pad`, shares of the height).
function frame(view, aspect, pad) {
  const tanV = Math.tan(view.fov / 2 * D); const tanH = tanV * MARGIN * aspect;
  // the free part of the picture, top and bottom, as -1..1 of its height
  const mid = pad.bottom - pad.top; const half = (1 - pad.top - pad.bottom) * MARGIN;
  const p = view.pitch * D;
  const fwd = new THREE.Vector3(0, -Math.sin(p), -Math.cos(p)); const up = new THREE.Vector3(0, Math.cos(p), -Math.sin(p));
  const target = new THREE.Vector3(...view.look);
  const rel = new THREE.Vector3();
  let dist = 10;
  for (let pass = 0; pass < 8; pass++) {
    dist = 0;
    for (const pt of view.fit) {
      rel.set(...pt).sub(target);
      const d = rel.dot(fwd); const y = rel.dot(up);
      dist = Math.max(dist, Math.abs(rel.x) / tanH - d, y / ((mid + half) * tanV) - d, y / ((mid - half) * tanV) - d);
    }
    // put what is seen in the middle of the free part, then fit again
    let x0 = 9; let x1 = -9; let y0 = 9; let y1 = -9;
    for (const pt of view.fit) {
      rel.set(...pt).sub(target);
      const z = dist + rel.dot(fwd);
      const sx = rel.x / (z * tanH); const sy = rel.dot(up) / (z * tanV);
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    target.x += (x0 + x1) / 2 * dist * tanH;
    target.addScaledVector(up, ((y0 + y1) / 2 - mid) * dist * tanV);
  }
  return { pos: target.clone().addScaledVector(fwd, -dist), target, fov: view.fov };
}

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.setClearColor('#07040f', 1);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false; // the one shadow map is redrawn only on frames that draw

    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = true;
    this.camera = new THREE.PerspectiveCamera(30, 1, 2, 140);
    this.scene.add(this.camera);
    // light: soft from everywhere, one lamp from above the glass roof (it casts the one shadow), a pink fill from the front
    this.hemi = new THREE.HemisphereLight(0xefe6ff, 0xb9a6d6, 1.0);
    this.key = new THREE.DirectionalLight(0xfff3e4, 2.4);
    this.key.position.set(1.5, 10.6, 2.4); // nearly straight down: every prize stands on its own shadow, which tells how deep it sits
    this.key.target.position.set(0, 0.6, 0);
    this.key.castShadow = true;
    const sh = this.key.shadow;
    sh.mapSize.set(1024, 1024);
    sh.camera.left = -4.3; sh.camera.right = 4.3; sh.camera.top = 4.3; sh.camera.bottom = -4.3; sh.camera.near = 3; sh.camera.far = 16;
    sh.camera.layers.set(1); // only what is put on layer 1 casts: the prizes' shadow balls, the claw, the crate
    sh.bias = -0.0006; sh.normalBias = 0.02; sh.radius = 4; sh.intensity = 1;
    this.fill = new THREE.DirectionalLight(0xffb4e6, 0.95);
    this.fill.position.set(-4, 2.5, 8);
    this.scene.add(this.hemi, this.key, this.key.target, this.fill);

    const mats = makeMaterials();
    const sheet = spriteSheet();
    this.cabinet = new Cabinet(mats);
    this.claw = new Claw(mats, sheet);
    this.prizes = new Prizes();
    this.fx = new Fx(sheet, this.camera);
    this.props = new Props(mats);
    this.show = new Show({ fx: this.fx, props: this.props, cabinet: this.cabinet, claw: this.claw, prizes: this.prizes, lights: { key: this.key, hemi: this.hemi, keyColor: this.key.color.clone(), hemiColor: this.hemi.color.clone() } });
    this.scene.add(this.cabinet.group, this.prizes.group, this.claw.group, this.props.group, this.fx.group);

    this.game = null;
    this.w = 0; this.h = 0; this.dpr = 1; this.lite = false;
    this.view = 'front'; this.blend = 0; this.blendTo = 0; // 0 = front, 1 = top
    this.poses = null;
    this.pads = { front: VIEWS.front.pad, top: VIEWS.top.pad };
    this.fps = 60; this.hz = 60; this.every = 1; this.ticks = 0; this.lastTick = -1e9;
    this.dirty = true; this.frozen = false; this.quiet = true;
    this.frames = 0; this.last = { calls: 0, triangles: 0 };
    this.ro = new THREE.Vector3(); this.rd = new THREE.Vector3(); this.v = new THREE.Vector3(); this.v2 = new THREE.Vector2();
    this.style(MACHINES[0]);
    this.resize(canvas.clientWidth || 640, canvas.clientHeight || 640, 1);
  }

  // ---------------------------------------------------------------- size, views, settings
  resize(w, h, dpr = 1) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.dpr = dpr;
    this.renderer.setPixelRatio(this.lite ? Math.min(1, dpr) : dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.reframe();
  }

  reframe() {
    this.poses = { front: frame(VIEWS.front, this.w / this.h, this.pads.front), top: frame(VIEWS.top, this.w / this.h, this.pads.top) };
    this.pose();
    this.dirty = true;
  }

  // Not in the contract (main.js does not call it): tells the scene how much of the stage the page covers at the
  // top and the bottom in a view, as shares of its height, so the machine is framed clear of it.
  setPad(view, top, bottom) {
    this.pads[view === 'top' ? 'top' : 'front'] = { top, bottom };
    if (this.w) this.reframe();
  }

  // Puts the camera between the two views by `blend` (0 front, 1 top).
  pose() {
    const a = this.poses.front; const b = this.poses.top;
    const k = this.blend * this.blend * (3 - 2 * this.blend);
    const cam = this.camera;
    cam.position.lerpVectors(a.pos, b.pos, k);
    cam.lookAt(this.v.lerpVectors(a.target, b.target, k));
    cam.fov = a.fov + (b.fov - a.fov) * k;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    // looking down, the marquee and the gantry are left out: more room for the box, and the claw is not hidden
    const top = k > 0.5;
    this.cabinet.setTop(top);
    if (top !== this.claw.top) this.claw.setTop(top);
    this.claw.faceCamera(cam);
  }

  setView(view) {
    this.view = view === 'top' ? 'top' : 'front';
    this.blendTo = this.view === 'top' ? 1 : 0;
    if (this.blend !== this.blendTo) this.dirty = true;
  }

  // How often to draw. A cap by the clock ("no sooner than 16.7 ms after the last frame") makes an uneven
  // 48 frames a second of a 144 Hz screen and 37 of a 75 Hz one. So the cap counts the screen's own frames:
  // every one of them up to 100 Hz, every second one of a 120 to 165 Hz screen, every third of a 240 Hz one
  // (60 to 100 frames a second, evenly spaced); with the 30 setting, the nearest whole share to 30.
  setFps(fps) { this.fps = fps === 30 ? 30 : 60; this.pace(); }
  setRate(hz) { if (hz > 20 && hz < 1000) { this.hz = hz; this.pace(); } } // main.js measures the screen
  pace() { this.every = Math.max(1, Math.round(this.hz / (this.fps === 30 ? 30 : 72))); }
  // What draws the machine, as the browser names it ('' when it will not say), and whether that is the
  // processor standing in for a graphics card.
  gpu() {
    if (this.gpuName === undefined) {
      const gl = this.renderer.getContext();
      let name = '';
      try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); name = String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || ''); } catch { name = ''; }
      this.gpuName = name;
    }
    return { name: this.gpuName, software: /swiftshader|llvmpipe|softpipe|software|basic render/i.test(this.gpuName) };
  }

  // Slow frames: no shadow, no fill light, one device pixel per page pixel, a third of the particles.
  setLite(on) {
    on = !!on;
    if (on === this.lite) return;
    this.lite = on;
    this.fx.lite = on;
    this.key.castShadow = !on;
    this.fill.visible = !on;
    this.renderer.setPixelRatio(on ? Math.min(1, this.dpr) : this.dpr);
    this.renderer.setSize(this.w, this.h, false);
    this.dirty = true;
  }

  // The colours of a machine on everything.
  style(machine) {
    const pal = this.cabinet.style(machine);
    this.claw.style(pal);
    this.props.style(pal);
  }

  // After a load or a machine change: restyle, forget every prize and effect (update() makes the prizes again).
  sync(game) {
    this.game = game;
    this.style(MACHINES[game.machine] || MACHINES[0]);
    this.prizes.clear();
    this.fx.clear();
    this.props.clear();
    this.show.reset();
    this.quiet = true; // the prizes of a load do not puff up
    this.dirty = true;
  }

  handle(events, game) {
    if (!events.length) return;
    this.game = game;
    this.show.handle(events, game);
  }

  // ---------------------------------------------------------------- the frame
  update(dt, game) {
    this.game = game;
    let changed = false;
    if (this.blend !== this.blendTo) {
      const step = dt / GLIDE;
      this.blend = this.blendTo > this.blend ? Math.min(this.blendTo, this.blend + step) : Math.max(this.blendTo, this.blend - step);
      this.pose();
      changed = true;
    }
    if (this.prizes.update(dt, game, this.show.births, this.quiet)) changed = true;
    this.quiet = false;
    if (this.claw.update(dt, game, this.camera)) changed = true;
    if (this.props.update(dt)) changed = true;
    // `busy`: frames are being drawn for a reason of their own (so a glint may ride along)
    const busy = changed || this.fx.live > 0;
    if (this.show.update(dt, game, busy)) changed = true;
    if (this.fx.update(dt, this.camera)) changed = true;
    if (changed) this.dirty = true;
  }

  // Renders when something changed. main.js calls this once for every frame the screen offers; on a fast
  // screen all but every `every`-th of them are passed over (see setFps).
  draw() {
    this.ticks++;
    if (this.frozen || !this.dirty || this.ticks - this.lastTick < this.every) return;
    this.lastTick = this.ticks;
    this.render();
  }

  render() {
    const r = this.renderer;
    this.dirty = false;
    r.shadowMap.needsUpdate = !this.lite;
    this.fx.sparkMat.uniforms.uScale.value = r.getDrawingBufferSize(this.v2).y / (2 * Math.tan(this.camera.fov / 2 * D));
    r.render(this.scene, this.camera);
    this.frames++;
    this.last.calls = r.info.render.calls;
    this.last.triangles = r.info.render.triangles;
  }

  still(on) { this.frozen = !!on; }
  settle() { this.render(); }
  stats() { return { calls: this.last.calls, triangles: this.last.triangles, frames: this.frames }; }

  // ---------------------------------------------------------------- pointer and points
  // The ray under a pointer position (client pixels). False when the pointer is not on the canvas.
  ray(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    const x = (clientX - rect.left) / rect.width * 2 - 1; const y = 1 - (clientY - rect.top) / rect.height * 2;
    if (x < -1 || x > 1 || y < -1 || y > 1) return false;
    this.ro.copy(this.camera.position);
    this.rd.set(x, y, 0.5).unproject(this.camera).sub(this.ro).normalize();
    return true;
  }

  // Where a click points inside the machine: on the prize under it, else at the height of the pile. Null outside the box.
  pick(clientX, clientY) {
    if (!this.ray(clientX, clientY)) return null;
    const o = this.ro; const d = this.rd;
    // the ray must go through the glass box (a little generous at the sides)
    const lo = [-W - 0.25, 0, -DP - 0.25]; const hi = [W + 0.25, ROOF_Y, DP + 0.25];
    const oo = [o.x, o.y, o.z]; const dd = [d.x, d.y, d.z];
    let t0 = 0; let t1 = Infinity;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(dd[i]) < 1e-9) { if (oo[i] < lo[i] || oo[i] > hi[i]) return null; continue; }
      let a = (lo[i] - oo[i]) / dd[i]; let b = (hi[i] - oo[i]) / dd[i];
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a);
      t1 = Math.min(t1, b);
    }
    if (t0 > t1) return null;
    const hit = this.game ? this.prizes.hit(this.game, o, d) : null;
    let x; let z;
    if (hit) { x = hit.body.x; z = hit.body.z; } else {
      const t = d.y < -1e-6 ? Math.min((0.5 - o.y) / d.y, t1) : t1;
      x = o.x + d.x * t; z = o.z + d.z * t;
    }
    return { x: Math.max(-W, Math.min(W, x)), z: Math.max(-DP, Math.min(DP, z)) };
  }

  // The body under the pointer, or null.
  prizeAt(clientX, clientY) {
    if (!this.game || !this.ray(clientX, clientY)) return null;
    const hit = this.prizes.hit(this.game, this.ro, this.rd);
    return hit ? hit.body : null;
  }

  // Client pixels of a point of the machine, or null when it is behind the camera.
  project(x, y, z) {
    const v = this.v.set(x, y, z).project(this.camera);
    if (v.z > 1 || v.z < -1) return null;
    const rect = this.canvas.getBoundingClientRect();
    return { x: rect.left + (v.x + 1) / 2 * rect.width, y: rect.top + (1 - v.y) / 2 * rect.height };
  }
}
