// The liquid backdrop behind the whole page: a slow domain-warped swirl in grape, magenta and
// violet with hints of cyan and gold. Drawn tiny (about 1/5 of the page) and scaled up by CSS,
// at about 30 frames a second, so it costs almost nothing even without a GPU.
// Moods ('calm' | 'win' | 'big' | 'melt') blend smoothly. Falls back to a slowly shifting
// 2D gradient when WebGL is missing.

const VERT = `
attribute vec2 a;
varying vec2 v;
void main() { v = a * 0.5 + 0.5; gl_Position = vec4(a, 0.0, 1.0); }`;

const FRAG = `
precision mediump float;
varying vec2 v;
uniform float uT;      // flow phase (already scaled by the mood's speed)
uniform float uAspect;
uniform vec3 uMood;    // weights: win, big, melt

float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.1;
    a *= 0.5;
  }
  return s;
}

void main() {
  vec2 p = vec2((v.x - 0.5) * uAspect, v.y - 0.5) * 2.3;
  float t = uT;
  // a slow whirl around the middle, then two rounds of domain warping
  float ang = 0.35 * sin(t * 0.21) + 0.5 * length(p) * sin(t * 0.13 + 1.0);
  p = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * p;
  vec2 q = vec2(fbm(p + vec2(0.0, t * 0.22)), fbm(p + vec2(5.2, 1.3) - t * 0.17));
  vec2 r = vec2(fbm(p + 3.2 * q + vec2(1.7, 9.2) + t * 0.31), fbm(p + 3.2 * q + vec2(8.3, 2.8) - t * 0.26));
  float f = fbm(p + 3.0 * r);

  float win = uMood.x;
  float big = uMood.y;
  float melt = uMood.z;

  // the cool, calm palette
  vec3 grape = vec3(0.070, 0.020, 0.170);
  vec3 violet = vec3(0.300, 0.090, 0.640);
  vec3 magenta = vec3(0.620, 0.060, 0.470);
  vec3 cyan = vec3(0.050, 0.560, 0.720);
  vec3 gold = vec3(0.950, 0.640, 0.130);
  vec3 col = mix(grape, violet, smoothstep(0.25, 0.80, f));
  col = mix(col, magenta, smoothstep(0.35, 0.95, r.x) * 0.80);
  col = mix(col, cyan, pow(smoothstep(0.45, 0.95, q.y), 2.0) * 0.30);
  col += gold * pow(smoothstep(0.55, 0.95, f * r.y * 2.2), 2.0) * 0.20;

  // a big win pours gold in
  vec3 hot = mix(vec3(0.620, 0.070, 0.480), vec3(1.000, 0.640, 0.120), smoothstep(0.42, 0.80, f));
  hot = mix(hot, vec3(1.000, 0.880, 0.450), smoothstep(0.75, 1.00, f * (0.6 + r.x)));
  col = mix(col, hot * 0.74, big * smoothstep(0.22, 0.62, f) * 0.90);

  // a meltdown boils red, orange and yellow
  float lava = smoothstep(0.20, 0.90, f + 0.35 * r.x - 0.15);
  vec3 fire = mix(vec3(0.200, 0.010, 0.030), vec3(0.800, 0.090, 0.030), smoothstep(0.0, 0.5, lava));
  fire = mix(fire, vec3(1.000, 0.450, 0.050), smoothstep(0.45, 0.80, lava));
  fire = mix(fire, vec3(1.000, 0.850, 0.250), smoothstep(0.80, 1.00, lava));
  col = mix(col, fire * 0.66, melt);

  col *= 1.0 + 0.30 * win + 0.10 * big;
  // darker towards the edges, so the panels in the middle keep their contrast
  float d = length(vec2((v.x - 0.5) * 1.15, v.y - 0.5));
  col *= 1.0 - 0.55 * smoothstep(0.25, 0.85, d);
  gl_FragColor = vec4(col, 1.0);
}`;

const SPEED = { calm: 0.22, win: 0.5, big: 1.25, melt: 1.7 };
const FRAME = 1 / 30;

export class Backdrop {
  constructor(canvas) {
    this.canvas = canvas;
    this.mood = 'calm';
    this.strength = 1;
    this.w = { win: 0, big: 0, melt: 0 }; // blended mood weights
    this.phase = Math.random() * 40;
    this.acc = FRAME; // draw the first frame at once
    this.dirty = true;
    this.gl = null;
    this.ctx2d = null;
    this.cssW = 1280; this.cssH = 720;
    this.still = false;
    this.shown = { big: 0, melt: 0 };
    this.initGL();
    if (!this.gl) this.ctx2d = canvas.getContext('2d');
    this.resize(this.cssW, this.cssH);
  }

  initGL() {
    const c = this.canvas;
    let gl = null;
    try {
      const opts = { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'low-power' };
      gl = c.getContext('webgl', opts) || c.getContext('experimental-webgl', opts);
    } catch { gl = null; }
    if (!gl) return;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram();
    if (!vs || !fs) { this.glBroken = true; return; }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { this.glBroken = true; return; }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.uT = gl.getUniformLocation(prog, 'uT');
    this.uAspect = gl.getUniformLocation(prog, 'uAspect');
    this.uMood = gl.getUniformLocation(prog, 'uMood');
    this.gl = gl;
    if (!this.listening) {
      this.listening = true;
      c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.gl = null; });
      c.addEventListener('webglcontextrestored', () => { this.initGL(); this.dirty = true; });
    }
  }

  resize(cssW, cssH) {
    this.cssW = Math.max(1, cssW);
    this.cssH = Math.max(1, cssH);
    // about 1/5 of the page, never more than 320 wide: it is a blur by nature
    const scale = Math.min(0.2, 320 / this.cssW);
    const w = Math.max(64, Math.round(this.cssW * scale));
    const h = Math.max(36, Math.round(this.cssH * scale));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    if (this.gl) this.gl.viewport(0, 0, w, h);
    this.dirty = true;
  }

  setMood(mood, strength = 1) {
    this.mood = SPEED[mood] ? mood : 'calm';
    this.strength = Math.max(0, Math.min(1, strength));
  }

  update(dt) {
    const w = this.w;
    let speed = SPEED.calm;
    for (const k of ['win', 'big', 'melt']) {
      const target = this.mood === k ? this.strength : 0;
      const rate = target > w[k] ? (k === 'win' ? 9 : 3.5) : (k === 'win' ? 2.2 : 0.9);
      w[k] += (target - w[k]) * Math.min(1, dt * rate);
      if (w[k] < 0.002 && target === 0) w[k] = 0;
      speed += (SPEED[k] - SPEED.calm) * w[k];
    }
    this.phase += dt * speed;
    if (this.phase > 4000) this.phase -= 4000;
    this.acc += dt;
  }

  // A machine that cannot keep up even on the lite page (software WebGL takes a few tenths of a
  // second for one of these frames): the swirl stands still and is only drawn again when the
  // mood has clearly changed (a big win, a meltdown and back). Small wins do not move it.
  setStill(on) {
    this.still = !!on;
    this.dirty = true;
  }

  // In still mode: has the mood moved far enough from the picture on the page?
  moved() {
    for (const k of ['big', 'melt']) {
      const d = Math.abs(this.w[k] - this.shown[k]);
      if (d >= 0.25 || (d > 0.02 && (this.w[k] < 0.02 || this.w[k] > 0.98))) return true;
    }
    return false;
  }

  draw() {
    if (this.still ? !this.dirty && !this.moved() : this.acc < FRAME && !this.dirty) return;
    this.acc = 0;
    this.dirty = false;
    const { gl, canvas } = this;
    const win = this.still ? 0 : this.w.win;
    this.shown = { big: this.w.big, melt: this.w.melt };
    if (gl) {
      gl.uniform1f(this.uT, this.phase);
      gl.uniform1f(this.uAspect, canvas.width / canvas.height);
      gl.uniform3f(this.uMood, win, this.w.big, this.w.melt);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else if (this.ctx2d) this.draw2d(win);
  }

  // No WebGL: a few big soft blobs that drift, in the same colours.
  draw2d(win = this.w.win) {
    const ctx = this.ctx2d;
    const W = this.canvas.width; const H = this.canvas.height;
    const { big, melt } = this.w;
    const t = this.phase;
    const lift = 1 + 0.3 * win + 0.1 * big;
    const mix = (a, b, k) => a + (b - a) * k;
    const rgb = (c, a) => `rgba(${Math.round(Math.min(255, c[0] * lift))},${Math.round(Math.min(255, c[1] * lift))},${Math.round(Math.min(255, c[2] * lift))},${a})`;
    const tone = (calm, hot, fire) => [0, 1, 2].map((i) => mix(mix(calm[i], hot[i], big * 0.8), fire[i], melt));
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = rgb(tone([18, 5, 43], [60, 14, 40], [40, 3, 8]), 1);
    ctx.fillRect(0, 0, W, H);
    const blobs = [
      { c: tone([77, 23, 163], [200, 120, 30], [204, 23, 8]), x: 0.3, y: 0.35, r: 0.7, a: 0.55, s: 0.31 },
      { c: tone([158, 15, 120], [217, 50, 160], [255, 115, 13]), x: 0.7, y: 0.6, r: 0.6, a: 0.5, s: 0.23 },
      { c: tone([13, 143, 184], [255, 180, 40], [255, 200, 60]), x: 0.55, y: 0.25, r: 0.4, a: 0.22, s: 0.41 },
    ];
    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i];
      const x = (b.x + 0.18 * Math.sin(t * b.s + i * 2.1)) * W;
      const y = (b.y + 0.16 * Math.cos(t * b.s * 0.8 + i * 1.3)) * H;
      const r = b.r * Math.max(W, H) * 0.6;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgb(b.c, b.a));
      g.addColorStop(1, rgb(b.c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(8,2,20,0)');
    v.addColorStop(1, 'rgba(8,2,20,0.6)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
  }
}
