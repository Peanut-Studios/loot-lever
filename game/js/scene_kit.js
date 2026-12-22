// The scene's building kit: a Merger that bakes many simple shapes into ONE geometry with vertex
// colours (so the whole cabinet is a handful of draw calls), the colours of a machine, and the
// few small textures the scene uses (two matcaps and a sprite sheet, all painted on canvases).
//
// A part's colour is a role ('body', 'trim', 'neon' ... see `palette`) or a fixed '#hex'.
// `paint(baked, pal)` writes the colours again, so a machine change costs one buffer upload.

import { THREE } from './plush.js';

const D = Math.PI / 180;
const vec = (v) => (Array.isArray(v) ? new THREE.Vector3(v[0], v[1], v[2]) : new THREE.Vector3(v, v, v));
const quat = (rot) => new THREE.Quaternion().setFromEuler(rot ? new THREE.Euler(rot[0] * D, rot[1] * D, rot[2] * D, 'YXZ') : new THREE.Euler());

// ---------------------------------------------------------------- unit shapes (built once)
const cache = new Map();
const memo = (key, make) => { let g = cache.get(key); if (!g) { g = make(); cache.set(key, g); } return g; };
const boxGeo = () => memo('box', () => new THREE.BoxGeometry(1, 1, 1));
const planeGeo = (rows = 1) => memo(`pl${rows}`, () => new THREE.PlaneGeometry(1, 1, 1, rows));
const sphereGeo = (seg) => memo(`s${seg}`, () => new THREE.SphereGeometry(1, seg, Math.max(5, Math.round(seg * 0.7))));
const cylGeo = (seg, r2, open) => memo(`c${seg}_${r2}_${open}`, () => new THREE.CylinderGeometry(r2, 1, 1, seg, 1, !!open));
const torusGeo = (ratio, seg, arc) => memo(`t${ratio}_${seg}_${arc}`, () => new THREE.TorusGeometry(1, ratio, 8, seg, arc * D));

// A box with rounded edges and corners, [w, h, d] full sizes, edge radius `r`, `k` steps per edge.
export function rboxGeo(w, h, d, r, k = 2) {
  const n = 2 * k + 1;
  const g = new THREE.BoxGeometry(1, 1, 1, n, n, n);
  const P = g.attributes.position; const N = g.attributes.normal;
  const half = [w / 2, h / 2, d / 2];
  r = Math.min(r, half[0], half[1], half[2]);
  // the grid lines of the box: k steps in each rounded edge, one flat stretch in the middle
  const line = (t, hf) => { const i = Math.round((t + 0.5) * n); return i <= k ? -hf + r * (i / k) : hf - r * ((n - i) / k); };
  const v = new THREE.Vector3(); const inner = new THREE.Vector3(); const lim = new THREE.Vector3(half[0] - r, half[1] - r, half[2] - r);
  for (let i = 0; i < P.count; i++) {
    v.set(line(P.getX(i), half[0]), line(P.getY(i), half[1]), line(P.getZ(i), half[2]));
    inner.copy(v).clamp(lim.clone().negate(), lim);
    v.sub(inner);
    if (v.lengthSq() > 1e-12) { v.normalize(); N.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(r); }
    v.add(inner);
    P.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

// ---------------------------------------------------------------- the merger
export class Merger {
  constructor() { this.parts = []; this.lid = false; } // while `lid` is on, new parts belong to the lid (roof, marquee): the top view leaves it out

  // Adds a shape. o: { rot: [x, y, z] degrees, alpha, lid, uv: [u0, v0, u1, v1] (where its 0..1 uv goes on the sheet),
  //   shade: (x, y, z) => multiplier of the colour at that point (world), fade: (x, y, z) => multiplier of alpha (shape space),
  //   skip: (nx, ny, nz) => true to leave out triangles facing that way (world) }.
  add(geo, pos, scale, color, o = {}) {
    const matrix = new THREE.Matrix4().compose(vec(pos), quat(o.rot), vec(scale));
    const part = { geo, matrix, color, alpha: o.alpha == null ? 1 : o.alpha, shade: o.shade, fade: o.fade, uv: o.uv, skip: o.skip, lid: o.lid == null ? this.lid : o.lid };
    this.parts.push(part);
    return part;
  }
  box(pos, size, color, o) { return this.add(boxGeo(), pos, size, color, o); }
  rbox(pos, size, r, color, o = {}) { return this.add(rboxGeo(size[0], size[1], size[2], r, o.k || 2), pos, 1, color, o); }
  // A cylinder standing on y before `rot`: radius `r` (top radius o.r2 as a share of it), height `h`, centred on `pos`.
  cyl(pos, r, h, color, o = {}) { return this.add(cylGeo(o.seg || 16, o.r2 == null ? 1 : o.r2, o.open), pos, [r, h, r], color, o); }
  ball(pos, s, color, o = {}) { return this.add(sphereGeo(o.seg || 12), pos, s, color, o); }
  // A doughnut standing in the xy plane before `rot`.
  torus(pos, R, r, color, o = {}) { return this.add(torusGeo(Math.round(r / R * 100) / 100, o.seg || 24, o.arc || 360), pos, R, color, o); }
  // A flat rectangle facing +z before `rot`, [w, h].
  quad(pos, size, color, o = {}) { return this.add(planeGeo(o.rows || 1), pos, [size[0], size[1], 1], color, o); }
  // A round tube through points (a smooth curve).
  tube(points, r, color, o = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map(vec));
    return this.add(new THREE.TubeGeometry(curve, o.steps || 16, r, o.seg || 8, false), [0, 0, 0], 1, color, o);
  }
  // A strip of light for fake glow: `size` is [length, width] in the plane that `o.rot` turns; bright along the middle,
  // fading to nothing across the width.
  halo(pos, size, color, alpha, o = {}) {
    return this.quad(pos, size, color, { ...o, rows: 2, alpha, fade: (x, y) => 1 - Math.abs(y) * 2 });
  }
  // A soft round pool of light, lying in the xy plane before `rot`.
  pool(pos, size, color, alpha, o = {}) {
    const g = memo('pool', () => new THREE.CircleGeometry(0.5, 20));
    return this.add(g, pos, [size[0], size[1], 1], color, { ...o, alpha, fade: (x, y) => 1 - Math.min(1, Math.hypot(x, y) * 2) });
  }
  // Everything added inside `fn` is moved, turned and scaled as one piece.
  group(pos, rot, scale, fn) {
    const start = this.parts.length;
    fn();
    const m = new THREE.Matrix4().compose(vec(pos), quat(rot), vec(scale == null ? 1 : scale));
    for (let i = start; i < this.parts.length; i++) this.parts[i].matrix = m.clone().multiply(this.parts[i].matrix);
  }
  // One geometry of all parts. o: { uv, alpha }. Returns { geo, ranges, shade, low } for `paint`;
  // `low` is the number of vertices that are not part of the lid (they come first).
  bake(o = {}) {
    const pos = []; const nor = []; const uvs = []; const alpha = []; const shade = [];
    const ranges = [];
    const v = new THREE.Vector3(); const n = new THREE.Vector3(); const nm = new THREE.Matrix3();
    const tri = [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]];
    let low = 0;
    for (const lid of [false, true]) {
      for (const part of this.parts) {
        if (part.lid !== lid) continue;
        const g = part.geo;
        const P = g.attributes.position; const N = g.attributes.normal; const U = g.attributes.uv; const idx = g.index;
        nm.getNormalMatrix(part.matrix);
        const flip = part.matrix.determinant() < 0;
        const count = idx ? idx.count : P.count;
        const start = pos.length / 3;
        const uv = part.uv || [0, 0, 1, 1];
        for (let i = 0; i < count; i += 3) {
          let facing = 0;
          for (let k = 0; k < 3; k++) {
            const j = flip ? 2 - k : k;
            const vi = idx ? idx.getX(i + j) : i + j;
            const t = tri[k];
            v.fromBufferAttribute(P, vi);
            t[8] = part.fade ? Math.max(0, part.fade(v.x, v.y, v.z)) : 1;
            v.applyMatrix4(part.matrix);
            n.fromBufferAttribute(N, vi).applyMatrix3(nm).normalize();
            t[0] = v.x; t[1] = v.y; t[2] = v.z; t[3] = n.x; t[4] = n.y; t[5] = n.z;
            t[6] = U ? uv[0] + U.getX(vi) * (uv[2] - uv[0]) : 0; t[7] = U ? uv[1] + U.getY(vi) * (uv[3] - uv[1]) : 0;
            t[9] = part.shade ? part.shade(v.x, v.y, v.z) : 1;
            if (part.skip && part.skip(n.x, n.y, n.z)) facing++;
          }
          if (facing === 3) continue;
          for (const t of tri) { pos.push(t[0], t[1], t[2]); nor.push(t[3], t[4], t[5]); uvs.push(t[6], t[7]); alpha.push(part.alpha * t[8]); shade.push(t[9]); }
        }
        ranges.push({ start, count: pos.length / 3 - start, color: part.color });
      }
      if (!lid) low = pos.length / 3;
    }
    const geo = new THREE.BufferGeometry();
    const size = o.alpha ? 4 : 3;
    const col = new Float32Array(pos.length / 3 * size);
    if (o.alpha) for (let i = 0; i < alpha.length; i++) col[i * 4 + 3] = alpha[i];
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, size));
    if (o.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeBoundingSphere();
    return { geo, ranges, shade: new Float32Array(shade), low, all: pos.length / 3 };
  }
}

// ---------------------------------------------------------------- colours
const fixed = new Map();
const INK = new THREE.Color('#150a2e');
const WHITE = new THREE.Color('#ffffff');
// The colour roles of a machine, from MACHINES[i].colors. `hue` (0..1) turns them all (the mythic rainbow).
export function palette(colors, hue = 0) {
  const c = (hex) => { const k = new THREE.Color(hex); if (hue) k.offsetHSL(hue, 0, 0); return k; };
  const body = c(colors.body); const trim = c(colors.trim); const neon = c(colors.neon);
  const floor = c(colors.floor).multiplyScalar(0.8); // a little under white, so shadows and white plush show on it
  const mix = (a, b, t) => a.clone().lerp(b, t);
  return {
    body, bodyDark: mix(body, INK, 0.38), bodyDeep: mix(body, INK, 0.7), bodyLight: mix(body, WHITE, 0.28),
    trim, trimDark: mix(trim, INK, 0.3),
    floor, floorAlt: mix(floor, body, 0.16),
    neon, neonSoft: mix(neon, WHITE, 0.45), neonDim: mix(neon, INK, 0.55),
    back1: mix(body, INK, 0.5), back2: mix(body, INK, 0.64),
  };
}
// Writes the colours of a baked geometry: role colours from `pal`, anything else is a fixed '#hex'.
export function paint(baked, pal) {
  const attr = baked.geo.attributes.color;
  const a = attr.array; const size = attr.itemSize; const shade = baked.shade;
  for (const r of baked.ranges) {
    let c = pal[r.color];
    if (!c) { c = fixed.get(r.color); if (!c) { c = new THREE.Color(r.color); fixed.set(r.color, c); } }
    for (let i = r.start, end = r.start + r.count; i < end; i++) {
      const s = shade[i];
      a[i * size] = c.r * s; a[i * size + 1] = c.g * s; a[i * size + 2] = c.b * s;
    }
  }
  attr.needsUpdate = true;
}

// ---------------------------------------------------------------- textures
function canvasOf(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function textureOf(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Chrome as a matcap: a bright sky, a dark horizon, a lilac floor and one hot spot. No lights, no reflections to render.
export function chromeMatcap() {
  const S = 128; const c = canvasOf(S, S); const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, S);
  [[0, '#ffffff'], [0.2, '#e6f3ff'], [0.42, '#9fb4e6'], [0.5, '#2b2152'], [0.56, '#3d2f6e'], [0.74, '#a48fd6'], [0.9, '#f1d9ff'], [1, '#ffffff']].forEach(([t, col]) => sky.addColorStop(t, col));
  g.fillStyle = sky; g.fillRect(0, 0, S, S);
  const spot = g.createRadialGradient(S * 0.34, S * 0.24, 0, S * 0.34, S * 0.24, S * 0.2);
  spot.addColorStop(0, 'rgba(255,255,255,1)'); spot.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = spot; g.fillRect(0, 0, S, S);
  const pink = g.createRadialGradient(S * 0.86, S * 0.66, 0, S * 0.86, S * 0.66, S * 0.3);
  pink.addColorStop(0, 'rgba(255,110,220,0.7)'); pink.addColorStop(1, 'rgba(255,110,220,0)');
  g.fillStyle = pink; g.fillRect(0, 0, S, S);
  const teal = g.createRadialGradient(S * 0.1, S * 0.62, 0, S * 0.1, S * 0.62, S * 0.26);
  teal.addColorStop(0, 'rgba(70,235,255,0.6)'); teal.addColorStop(1, 'rgba(70,235,255,0)');
  g.fillStyle = teal; g.fillRect(0, 0, S, S);
  return textureOf(c);
}

// Glossy toy plastic as a matcap, in greys: up to GLOSS_T it shades the part's own colour, above it is white shine.
export const GLOSS_T = 0.8;
export function glossMatcap() {
  const S = 128; const c = canvasOf(S, S); const g = c.getContext('2d');
  const grey = (v, a = 1) => `rgba(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)},${a})`;
  g.fillStyle = grey(0.5); g.fillRect(0, 0, S, S);
  const body = g.createRadialGradient(S * 0.42, S * 0.34, S * 0.05, S * 0.5, S * 0.5, S * 0.62);
  body.addColorStop(0, grey(0.8)); body.addColorStop(0.45, grey(0.76)); body.addColorStop(0.8, grey(0.62)); body.addColorStop(1, grey(0.5));
  g.fillStyle = body; g.fillRect(0, 0, S, S);
  // light from below and behind on the rim, like a lit arcade floor
  const rim = g.createRadialGradient(S * 0.5, S * 0.5, S * 0.36, S * 0.5, S * 0.5, S * 0.52);
  rim.addColorStop(0, grey(0.74, 0)); rim.addColorStop(1, grey(0.74, 0.75));
  g.fillStyle = rim; g.fillRect(0, S * 0.5, S, S * 0.5);
  // a broad sheen and a small hot spot, upper left
  g.save(); g.translate(S * 0.36, S * 0.25); g.rotate(-0.5); g.scale(1.9, 1);
  const sheen = g.createRadialGradient(0, 0, 0, 0, 0, S * 0.13);
  sheen.addColorStop(0, grey(1, 1)); sheen.addColorStop(0.35, grey(1, 0.75)); sheen.addColorStop(1, grey(1, 0));
  g.fillStyle = sheen; g.fillRect(-S, -S, S * 2, S * 2);
  g.restore();
  return textureOf(c);
}

// The sprite sheet: 4 x 2 cells. dot (soft ball of light), star (a four-point sparkle), ring (a soft glowing ring),
// reticle (a dark soft shadow with a bright ring and ticks), streak (a soft vertical line), puff (a soft cloud).
export const CELLS = { dot: 0, star: 1, ring: 2, reticle: 3, streak: 4, puff: 5 };
export function cellUV(ix) { const x = ix % 4; const y = Math.floor(ix / 4); return [x / 4, 1 - (y + 1) / 2, (x + 1) / 4, 1 - y / 2]; }
export function spriteSheet() {
  const S = 128; const c = canvasOf(S * 4, S * 2); const g = c.getContext('2d');
  const cell = (ix, draw) => { g.save(); g.translate((ix % 4) * S + S / 2, Math.floor(ix / 4) * S + S / 2); draw(); g.restore(); };
  const glow = (r, stops) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); stops.forEach(([t, a]) => q.addColorStop(t, `rgba(255,255,255,${a})`)); g.fillStyle = q; g.fillRect(-S / 2, -S / 2, S, S); };
  cell(CELLS.dot, () => glow(S * 0.48, [[0, 1], [0.25, 0.75], [0.6, 0.2], [1, 0]]));
  cell(CELLS.star, () => {
    glow(S * 0.3, [[0, 0.9], [0.5, 0.25], [1, 0]]);
    g.fillStyle = '#fff';
    for (const [len, wide] of [[S * 0.47, S * 0.055], [S * 0.3, S * 0.04]]) {
      for (let a = 0; a < 4; a++) {
        g.beginPath(); g.moveTo(0, -len); g.quadraticCurveTo(wide * 0.4, -wide * 0.4, wide, 0); g.lineTo(-wide, 0); g.quadraticCurveTo(-wide * 0.4, -wide * 0.4, 0, -len); g.fill();
        g.rotate(Math.PI / 2);
      }
      g.rotate(Math.PI / 4);
    }
  });
  cell(CELLS.ring, () => {
    for (const [a, w] of [[0.07, 0.15], [0.16, 0.08], [1, 0.032]]) { g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = S * w; g.beginPath(); g.arc(0, 0, S * 0.36, 0, 7); g.stroke(); }
  });
  cell(CELLS.reticle, () => {
    const q = g.createRadialGradient(0, 0, 0, 0, 0, S * 0.46);
    q.addColorStop(0, 'rgba(0,0,0,0.5)'); q.addColorStop(0.55, 'rgba(0,0,0,0.38)'); q.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = q; g.fillRect(-S / 2, -S / 2, S, S);
    g.strokeStyle = '#fff'; g.lineWidth = S * 0.05; g.beginPath(); g.arc(0, 0, S * 0.3, 0, 7); g.stroke();
    g.lineWidth = S * 0.045; g.lineCap = 'round';
    for (let a = 0; a < 4; a++) { g.beginPath(); g.moveTo(0, -S * 0.2); g.lineTo(0, -S * 0.41); g.stroke(); g.rotate(Math.PI / 2); }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, S * 0.05, 0, 7); g.fill();
  });
  cell(CELLS.streak, () => {
    const q = g.createLinearGradient(-S * 0.5, 0, S * 0.5, 0);
    q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.35, 'rgba(255,255,255,0.35)'); q.addColorStop(0.5, 'rgba(255,255,255,1)'); q.addColorStop(0.65, 'rgba(255,255,255,0.35)'); q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q;
    // row by row, fading out at both ends
    for (let y = 0; y < S; y++) { g.globalAlpha = Math.min(1, Math.min(y, S - 1 - y) / (S * 0.3)); g.fillRect(-S / 2, y - S / 2, S, 1); }
  });
  cell(CELLS.puff, () => {
    for (const [x, y, r] of [[0, 0, 0.3], [-0.16, 0.06, 0.2], [0.17, 0.05, 0.22], [0.02, -0.14, 0.2]]) {
      const q = g.createRadialGradient(x * S, y * S, 0, x * S, y * S, r * S);
      q.addColorStop(0, 'rgba(255,255,255,0.7)'); q.addColorStop(0.6, 'rgba(255,255,255,0.3)'); q.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = q; g.fillRect(-S / 2, -S / 2, S, S);
    }
  });
  return textureOf(c);
}

// A flat square showing one cell of the sprite sheet (a decal: reticle, rings, beams). 1 x 1, facing +z.
const cellGeos = new Map();
export function cellGeometry(ix) {
  let g = cellGeos.get(ix);
  if (!g) {
    g = new THREE.PlaneGeometry(1, 1);
    const [u0, v0, u1, v1] = cellUV(ix); const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    cellGeos.set(ix, g);
  }
  return g;
}
export function decal(sheet, cell, { additive = false, depthTest = true, color = '#ffffff' } = {}) {
  const mat = new THREE.MeshBasicMaterial({ map: sheet, transparent: true, depthWrite: false, depthTest, toneMapped: false, color, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  const m = new THREE.Mesh(cellGeometry(cell), mat);
  m.visible = false;
  return m;
}

// ---------------------------------------------------------------- materials shared by the cabinet, the claw and the props
export function makeMaterials() {
  const gloss = new THREE.MeshMatcapMaterial({ matcap: glossMatcap(), vertexColors: true, toneMapped: false });
  // the grey matcap shades the part's colour; its brightest part adds white shine on top (plain matcaps can only darken)
  const T = (GLOSS_T ** 2.2).toFixed(3);
  gloss.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      'vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;',
      `float glossV = matcapColor.g;
       vec3 outgoingLight = diffuseColor.rgb * min(glossV / ${T}, 1.0) + vec3(max(glossV - ${T}, 0.0) / (1.0 - ${T})) * 0.85;`,
    );
  };
  const chrome = new THREE.MeshMatcapMaterial({ matcap: chromeMatcap(), vertexColors: true, toneMapped: false });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const lit = new THREE.MeshLambertMaterial({ vertexColors: true });
  const light = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  return { gloss, chrome, glow, lit, light };
}
