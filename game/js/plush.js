// The plush kit: every prize is a round squishy plush built in code from a few soft shapes.
// looks.js holds one small function per prize that calls the Kit below; docs/PLUSH.md is the guide.
//
// Plush space: the body is a ball of radius 1 at the origin (the physics treats a prize as that ball),
// +y is up, +z is the face (the plush looks at +z), +x is the viewer's right when the plush faces you.
// Everything of one plush is merged into ONE geometry with vertex colours, so a plush costs at most
// three draw calls (soft cloth, shiny bits, glowing bits), and plushes of the same prize share it.

import * as THREE from '../vendor/three/three.module.js';
import { LOOKS } from './looks.js';

const D = Math.PI / 180;
const MATS = ['soft', 'shiny', 'glow'];
const tmpColor = new THREE.Color();

function euler(rot) { return rot ? new THREE.Euler(rot[0] * D, rot[1] * D, rot[2] * D, 'YXZ') : new THREE.Euler(); }
const vec = (v) => (Array.isArray(v) ? new THREE.Vector3(v[0], v[1], v[2]) : new THREE.Vector3(v, v, v));

export class Kit {
  constructor() {
    this.parts = []; // { geo, matrix, color, mat }
    this.finish = 'soft'; // what `mat` means when a part does not say
  }

  // ---------------------------------------------------------------- low level
  // Adds a shape. `o`: { rot: [x, y, z] degrees (applied y, then x, then z), mat: 'soft' | 'shiny' | 'glow' }.
  add(geo, pos, scale, color, o = {}) {
    const m = new THREE.Matrix4().compose(vec(pos), new THREE.Quaternion().setFromEuler(euler(o.rot)), vec(scale));
    const part = { geo, matrix: m, color, mat: o.mat || this.finish };
    this.parts.push(part);
    return part;
  }

  // A point on the body ball: `lon` degrees around (0 = the face, 90 = the plush's +x side, 180 = the back),
  // `lat` degrees up from the equator, `r` how far out (1 = the surface).
  at(lon, lat, r = 1) {
    const cl = Math.cos(lat * D);
    return [Math.sin(lon * D) * cl * r, Math.sin(lat * D) * r, Math.cos(lon * D) * cl * r];
  }

  // ---------------------------------------------------------------- shapes
  // A ball or an egg: `s` is a radius or [rx, ry, rz].
  ball(pos, s, color, o = {}) { return this.add(sphere(o.seg || (Math.max(...[].concat(s)) > 0.45 ? 20 : 12)), pos, s, color, o); }
  // The body: a ball of radius 1 (squash it a little with `s` if you like, keep it near 1).
  body(color, s = 1, o = {}) { return this.add(sphere(28), [0, 0, 0], s, color, o); }
  // A cone: base radius `r`, height `h`, the tip points up (+y) before `rot`. `pos` is the centre of its base.
  cone(pos, r, h, color, o = {}) { return this.add(coneGeo(o.r2 || 0), pos, [r, h, r], color, o); }
  // A tube with rounded ends (a limb, a horn, a stick): from `pos` up (+y) by `h` before `rot`, radius `r`.
  tube(pos, r, h, color, o = {}) { return this.add(capsule(Math.max(0.01, h / r)), pos, [r, r, r], color, o); }
  // A doughnut lying flat (in the xz plane) before `rot`: ring radius `R`, thickness radius `r`. `o.arc` degrees for a part of it.
  ring(pos, R, r, color, o = {}) { return this.add(torus(r / R, o.arc || 360), pos, [R, R, R], color, o); }
  // A box with soft edges, [w, h, d] full sizes.
  box(pos, size, color, o = {}) { return this.add(roundBox(), pos, size, color, o); }
  // A thin disc lying flat (in the xz plane) before `rot`: radius `r` or [rx, rz], thickness `t`.
  disc(pos, r, t, color, o = {}) { const rr = [].concat(r); return this.add(discGeo(), pos, [rr[0], t, rr[1] || rr[0]], color, o); }

  // ---------------------------------------------------------------- on the body
  // A patch of colour that hugs the body: a zone of a slightly bigger ball around the direction (lon, lat).
  // `size` is its half angle in degrees (90 = half the body), `from` cuts a hole in the middle (a ring).
  // `lift` is how far it stands off the cloth (1.012: sewn on; 1.06: a thick patch). `s` squashes it like the body.
  cap(lon, lat, size, color, o = {}) {
    const geo = zone(o.from || 0, size);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...this.at(lon, lat)));
    const sc = vec(o.s || 1).multiplyScalar(o.lift || 1.012);
    const m = new THREE.Matrix4().makeScale(sc.x, sc.y, sc.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q));
    const part = { geo, matrix: m, color, mat: o.mat || this.finish };
    this.parts.push(part);
    return part;
  }
  // A band around the body between two latitudes (a stripe, a belt, a waterline).
  band(lat0, lat1, color, o = {}) {
    const geo = zone(90 - lat1, 90 - lat0);
    const sc = vec(o.s || 1).multiplyScalar(o.lift || 1.012);
    const m = new THREE.Matrix4().makeScale(sc.x, sc.y, sc.z);
    if (o.rot) m.multiply(new THREE.Matrix4().makeRotationFromEuler(euler(o.rot)));
    const part = { geo, matrix: m, color, mat: o.mat || this.finish };
    this.parts.push(part);
    return part;
  }
  // A flat oval sewn onto the body at (lon, lat): `w` wide, `h` tall, standing `out` off the surface. `o.turn` rolls it (degrees).
  patch(lon, lat, w, h, color, o = {}) {
    const out = o.out || 0.05;
    return this.add(sphere(12), this.at(lon, lat, (o.r || 1) - 0.04 + out * 0.5), [w / 2, h / 2, out + 0.04], color, { rot: [-lat, lon, o.turn || 0], mat: o.mat });
  }

  // Everything added inside `fn` is also added mirrored to the other side (x flipped): ears, eyes, arms.
  mirror(fn) {
    const start = this.parts.length;
    fn();
    const flip = new THREE.Matrix4().makeScale(-1, 1, 1);
    for (let i = start, n = this.parts.length; i < n; i++) {
      const p = this.parts[i];
      this.parts.push({ geo: p.geo, matrix: flip.clone().multiply(p.matrix), color: p.color, mat: p.mat, flipped: !p.flipped });
    }
  }
  // Everything added inside `fn` is moved, turned and scaled as one piece (a hat, a head, an accessory).
  group(pos, rot, scale, fn) {
    const start = this.parts.length;
    fn();
    const m = new THREE.Matrix4().compose(vec(pos), new THREE.Quaternion().setFromEuler(euler(rot)), vec(scale == null ? 1 : scale));
    for (let i = start; i < this.parts.length; i++) this.parts[i].matrix = m.clone().multiply(this.parts[i].matrix);
  }

  // ---------------------------------------------------------------- faces (all sit on the body ball of radius `o.r` or 1)
  // Inside `fn`, x is right, y is up along the surface and z points out of the body at (lon, lat): draw a face flat.
  face(lon, lat, r, fn) { this.group(this.at(lon, lat, r), [-lat, lon, 0], 1, fn); }
  // In a face: a stitched curve, part of a circle around (cx, cy) with radius R from angle a0 to a1
  // (degrees, 0 = right, 90 = up, so 200..340 is a smile and 20..160 an arch).
  stitch(cx, cy, R, thick, a0, a1, color, o = {}) {
    const m = new THREE.Matrix4().makeTranslation(cx, cy, o.z || 0).multiply(new THREE.Matrix4().makeRotationZ(a0 * D)).multiply(new THREE.Matrix4().makeScale(R, R, R));
    const part = { geo: arcGeo(thick / R, a1 - a0), matrix: m, color, mat: o.mat || this.finish };
    this.parts.push(part);
    return part;
  }
  // In a face: a straight stitch centred on (cx, cy), `len` long, turned `angle` degrees from upright.
  bar(cx, cy, len, thick, angle, color, o = {}) {
    const k = Math.max(0.01, len / thick);
    const m = new THREE.Matrix4().makeTranslation(cx, cy, o.z || 0).multiply(new THREE.Matrix4().makeRotationZ(angle * D))
      .multiply(new THREE.Matrix4().makeScale(thick, thick, thick)).multiply(new THREE.Matrix4().makeTranslation(0, -k / 2, 0));
    const part = { geo: capsule(k), matrix: m, color, mat: o.mat || this.finish };
    this.parts.push(part);
    return part;
  }

  // Two eyes. style: 'dot' (black bead with a shine), 'big' (bead with two shines), 'sleepy' (closed, curve down),
  // 'happy' (closed, curve up), 'button' (a sewn button), 'angry' (bead under a slanted brow), 'x' (two stitches), 'glow' (a lit bead).
  // o: { gap: degrees from the middle (20), lat: degrees up (12), size (0.11), color, r: radius of the ball they sit on (1) }.
  eyes(style = 'dot', o = {}) {
    const gap = o.gap == null ? 20 : o.gap; const lat = o.lat == null ? 12 : o.lat;
    this.mirror(() => this.eye(style, gap, lat, o.size || 0.11, o.color || '#1b1420', o.r || 1));
  }
  // One eye at (lon, lat): for a cyclops, a wink, or eyes on a head that is not the body.
  eye(style, lon, lat, size = 0.11, color = '#1b1420', r = 1) {
    this.face(lon, lat, r, () => {
      const th = size * 0.26;
      if (style === 'sleepy') { this.stitch(0, size * 0.5, size, th, 215, 325, color, { z: 0.015 }); return; }
      if (style === 'happy') { this.stitch(0, -size * 0.5, size, th, 35, 145, color, { z: 0.015 }); return; }
      if (style === 'x') { for (const a of [45, -45]) this.bar(0, 0, size * 1.7, th, a, color, { z: 0.015 }); return; }
      if (style === 'button') {
        this.disc([0, 0, 0.01], size * 1.15, size * 0.4, color, { rot: [90, 0, 0], mat: 'shiny' });
        this.mirror(() => this.ball([size * 0.36, 0, size * 0.2], size * 0.17, '#f4ead8'));
        return;
      }
      const glow = style === 'glow';
      this.ball([0, 0, 0], [size, size * 1.12, size * 0.7], color, { mat: glow ? 'glow' : 'shiny' });
      if (!glow) {
        this.ball([size * 0.32, size * 0.42, size * 0.5], size * 0.3, '#ffffff', { mat: 'glow' });
        if (style === 'big') this.ball([-size * 0.32, -size * 0.3, size * 0.56], size * 0.16, '#ffffff', { mat: 'glow' });
      }
      if (style === 'angry') this.bar(-size * 0.1, size * 1.25, size * 2.2, size * 0.24, -65, color, { z: size * 0.55 });
    });
  }
  // Rosy cheeks. o: { gap (34), lat (-4), size (0.16), r }.
  blush(color = '#ff8fb0', o = {}) {
    const gap = o.gap == null ? 34 : o.gap; const lat = o.lat == null ? -4 : o.lat; const size = o.size || 0.16;
    this.mirror(() => this.patch(gap, lat, size * 2, size * 1.3, color, { out: 0.02, r: o.r || 1 }));
  }
  // A mouth under the eyes. style: 'smile', 'cat' (a w), 'open' (a happy open mouth), 'o' (surprised), 'line', 'frown',
  // 'fangs' (smile with two teeth), 'tongue' (smile with a tongue out), 'grin' (wide with teeth).
  // o: { lat (-6), lon (0), size (0.13), color, r }.
  mouth(style = 'smile', o = {}) {
    const lat = o.lat == null ? -6 : o.lat; const size = o.size || 0.13;
    const color = o.color || '#1b1420';
    const th = size * 0.2;
    this.face(o.lon || 0, lat, (o.r || 1) + 0.012, () => {
      if (style === 'smile' || style === 'fangs' || style === 'tongue') this.stitch(0, size * 0.55, size, th, 205, 335, color);
      if (style === 'frown') this.stitch(0, -size * 1.2, size, th, 35, 145, color);
      if (style === 'cat') this.mirror(() => this.stitch(size * 0.5, 0, size * 0.5, th, 180, 360, color));
      if (style === 'line') this.bar(0, 0, size * 1.8, th, 90, color);
      if (style === 'o') this.ball([0, -size * 0.2, 0], [size * 0.5, size * 0.62, size * 0.2], color, { mat: 'shiny' });
      if (style === 'open') {
        this.ball([0, -size * 0.2, -0.02], [size, size * 0.78, size * 0.3], '#7a1f3a', { mat: 'shiny' });
        this.ball([0, -size * 0.58, 0.0], [size * 0.6, size * 0.34, size * 0.3], '#ff7a9a');
      }
      if (style === 'grin') {
        const w = size * 1.5;
        this.ball([0, -size * 0.2, -0.02], [w, size * 0.72, size * 0.28], '#ffffff', { mat: 'shiny' });
        this.bar(0, -size * 0.2, w * 1.7, th * 0.6, 90, color, { z: size * 0.27 });
        for (const x of [-0.5, 0, 0.5]) this.bar(x * w, -size * 0.2, size * 1.1, th * 0.5, 0, color, { z: size * 0.25 });
      }
      if (style === 'fangs') this.mirror(() => this.cone([size * 0.45, -size * 0.3, 0.01], size * 0.2, size * 0.5, '#ffffff', { rot: [0, 0, 180], mat: 'shiny' }));
      if (style === 'tongue') this.ball([size * 0.15, -size * 0.78, 0.0], [size * 0.42, size * 0.55, size * 0.2], '#ff6f91');
    });
  }
  // A little nose (a bead). o: { lat (3), lon, size (0.07), r }: on a muzzle ball give its radius as `r`.
  nose(color = '#1b1420', o = {}) {
    const size = o.size || 0.07; const lat = o.lat == null ? 3 : o.lat;
    this.ball(this.at(o.lon || 0, lat, (o.r || 1) + size * 0.3), [size * 1.25, size, size * 0.8], color, { mat: 'shiny', rot: [-lat, o.lon || 0, 0] });
  }
  // Three whiskers a side. o: { lat (-2), gap (30), len (0.42), r }.
  whiskers(color = '#ffffff', o = {}) {
    const lat = o.lat == null ? -2 : o.lat; const gap = o.gap == null ? 30 : o.gap; const len = o.len || 0.42;
    this.mirror(() => this.face(gap, lat, (o.r || 1) - 0.01, () => { for (const a of [-16, 0, 16]) this.bar(len / 2 * Math.cos(a * D), len / 2 * Math.sin(a * D), len, 0.014, a - 90, color); }));
  }
}


// ---------------------------------------------------------------- shared unit shapes (built once)
const cache = new Map();
function memo(key, make) { let g = cache.get(key); if (!g) { g = make(); cache.set(key, g); } return g; }
const sphere = (seg) => memo(`s${seg}`, () => new THREE.SphereGeometry(1, seg, Math.max(6, Math.round(seg * 0.7))));
const coneGeo = (r2) => memo(`c${r2}`, () => new THREE.CylinderGeometry(r2, 1, 1, 14, 1).translate(0, 0.5, 0));
const capsule = (ratio) => { const k = Math.round(ratio * 4) / 4; return memo(`t${k}`, () => new THREE.CapsuleGeometry(1, k, 4, 10).translate(0, k / 2, 0)); };
const torus = (ratio, arc) => { const k = Math.round(ratio * 50) / 50; return memo(`r${k}_${arc}`, () => new THREE.TorusGeometry(1, Math.max(0.02, k), 8, Math.max(8, Math.round(arc / 12)), arc * D).rotateX(Math.PI / 2)); };
const arcGeo = (ratio, arc) => { const k = Math.max(0.02, Math.round(ratio * 50) / 50); const a = Math.round(arc); return memo(`a${k}_${a}`, () => new THREE.TorusGeometry(1, k, 6, Math.max(6, Math.round(a / 14)), a * D)); };
const discGeo = () => memo('d', () => new THREE.CylinderGeometry(1, 1, 1, 18, 1));
const zone = (a0, a1) => memo(`z${a0}_${a1}`, () => new THREE.SphereGeometry(1, 28, Math.max(3, Math.round((a1 - a0) / 9)), 0, Math.PI * 2, a0 * D, (a1 - a0) * D));
const roundBox = () => memo('b', () => {
  // a box whose corners are pulled in: cheap and soft enough for toast, robots and crates
  const g = new THREE.BoxGeometry(1, 1, 1, 4, 4, 4);
  const p = g.attributes.position; const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const inner = v.clone().clampScalar(-0.34, 0.34);
    v.sub(inner).normalize().multiplyScalar(0.16).add(inner);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
});

// ---------------------------------------------------------------- merging
// Bakes the parts into one geometry with a group per material kind.
function bake(parts) {
  const pos = []; const nor = []; const col = [];
  const groups = [];
  const v = new THREE.Vector3(); const n = new THREE.Vector3(); const nm = new THREE.Matrix3();
  MATS.forEach((mat, mi) => {
    const start = pos.length / 3;
    for (const part of parts) {
      if (part.mat !== mat) continue;
      const g = part.geo;
      const P = g.attributes.position; const N = g.attributes.normal; const idx = g.index;
      nm.getNormalMatrix(part.matrix);
      tmpColor.set(part.color);
      const flip = part.matrix.determinant() < 0;
      const count = idx ? idx.count : P.count;
      for (let i = 0; i < count; i += 3) {
        for (let k = 0; k < 3; k++) {
          const j = flip ? 2 - k : k;
          const vi = idx ? idx.getX(i + j) : i + j;
          v.fromBufferAttribute(P, vi).applyMatrix4(part.matrix);
          n.fromBufferAttribute(N, vi).applyMatrix3(nm).normalize();
          pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); col.push(tmpColor.r, tmpColor.g, tmpColor.b);
        }
      }
    }
    const count = pos.length / 3 - start;
    if (count) groups.push({ start, count, materialIndex: mi });
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  for (const g of groups) geo.addGroup(g.start, g.count, g.materialIndex);
  geo.computeBoundingSphere();
  return geo;
}

const geos = new Map();
// The geometry of a prize (built once, shared). `info.finish` is 'soft', 'gold' or 'pearl'.
export function plushGeometry(id) {
  let hit = geos.get(id);
  if (!hit) {
    const look = LOOKS[id];
    const kit = new Kit();
    let finish = 'soft';
    if (look) {
      const res = look(kit) || {};
      finish = res.finish || 'soft';
    } else {
      kit.body('#c9c9d6'); kit.eyes('dot'); kit.mouth('line'); // a prize without a look yet: a grey ball with a face
    }
    hit = { geo: bake(kit.parts), finish, triangles: 0 };
    hit.triangles = hit.geo.attributes.position.count / 3;
    geos.set(id, hit);
  }
  return hit;
}

// ---------------------------------------------------------------- materials (shared by every plush)
let mats = null;
function materials() {
  if (mats) return mats;
  // cloth: matte, with a soft rim of light like short fuzz catching it
  const fuzz = (m, amount) => {
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         float fuzzRim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.4);
         totalEmissiveRadiance += diffuseColor.rgb * fuzzRim * ${amount.toFixed(2)};`,
      );
    };
    return m;
  };
  const soft = fuzz(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }), 0.42);
  const shiny = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.05 });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const gold = fuzz(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.85, emissive: 0x4a3200, emissiveIntensity: 0.55 }), 0.5);
  const pearl = fuzz(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.25, emissive: 0x33223f, emissiveIntensity: 0.5 }), 0.9);
  mats = { soft: [soft, shiny, glow], gold: [gold, shiny, glow], pearl: [pearl, shiny, glow] };
  return mats;
}

// A mesh of the prize, radius 1 (scale it to the prize's size). Geometry and materials are shared: do not dispose them.
export function makePlush(id) {
  const g = plushGeometry(id);
  const mesh = new THREE.Mesh(g.geo, materials()[g.finish] || materials().soft);
  mesh.userData.prize = id;
  return mesh;
}

export { THREE };
