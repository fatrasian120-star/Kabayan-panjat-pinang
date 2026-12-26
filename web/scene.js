// "Kabayan Panjat Pinang" (episode 4)
import * as THREE from 'three';
import {surface, kindOf, bladeGeo, foliage, makePost} from './hd.js';

const W = 1080, H = 1920, INK = '#1b1622';
const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setSize(W, H); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const OUT = document.createElement('canvas'); OUT.width = W; OUT.height = H;
const camera = new THREE.PerspectiveCamera(42, W / H, .05, 600);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = k => { k = clamp(k); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const rnd = s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src; });

// ---------------------------------------------------------------- bahan
const grad = new THREE.DataTexture(new Uint8Array([70, 140, 232, 255]), 4, 1, THREE.RedFormat); grad.needsUpdate = true;
const MC = new Map();
const mat = (color, o = {}) => { const key = color + JSON.stringify(o); if (!MC.has(key)) MC.set(key, surface(color, kindOf(color), o)); return MC.get(key); };
const inkMat = new THREE.MeshBasicMaterial({color: INK, side: THREE.BackSide});
function mesh(geo, m, parent = scene, x = 0, y = 0, z = 0, cast = true) {
  const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o;
}
const hull = o => o;
function inkHull(o, t) {   // garis tinta: cangkang terbalik
  const g = o.geometry.clone(); g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * t, p.getY(i) + n.getY(i) * t, p.getZ(i) + n.getZ(i) * t);
  o.add(new THREE.Mesh(g, inkMat)); return o;
}
const box = (w, h, d, m, p, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, p, x, y, z);
const cyl = (r0, r1, h, m, p, x, y, z, n = 10) => mesh(new THREE.CylinderGeometry(r0, r1, h, n), m, p, x, y, z);
const ball = (r, m, p, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = mesh(new THREE.SphereGeometry(r, 16, 12), m, p, x, y, z); o.scale.set(sx, sy, sz); return o; };
const group = (p = scene, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
function rod(a, b, r, m, p) { const d = b.clone().sub(a), o = cyl(r, r, d.length(), m, p, 0, 0, 0, 8); o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o; }
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// ---------------------------------------------------------------- karakter 3D (bentuk, baju, wajah dari kit)
function profile(im, unitW, unitH, ox, oy) {
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, im.width, im.height).data, ppu = im.width / unitW, rows = [];
  for (let y = 0; y < im.height; y++) { let a = -1, b = -1; for (let x = 0; x < im.width; x++) if (d[(y * im.width + x) * 4 + 3] > 140) { if (a < 0) a = x; b = x; }
    if (a >= 0 && b - a > 3) rows.push({y: y / ppu - oy, cx: (a + b) / 2 / ppu - ox, a: (b - a) / 2 / ppu}); }
  const avg = (x, y) => { const i = (Math.round(y) * im.width + Math.round(x)) * 4; return `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`; };
  return {rows, at: (ux, uy) => avg((ux + ox) * ppu, (uy + oy) * ppu)};
}
function loft(rows, depth, unitW, unitH, ox, oy, F) {   // mesh dari siluet: koordinat lokal (x, F - y, z)
  const N = 26, S = 36, pick = [];
  for (let i = 0; i <= N; i++) pick.push(rows[Math.round(i / N * (rows.length - 1))]);
  const pos = [], uv = [], front = [], back = [];
  pick.forEach(r => { for (let s = 0; s <= S; s++) { const th = s / S * Math.PI * 2, x = r.cx + r.a * .97 * Math.cos(th), z = r.a * depth * Math.sin(th);
    pos.push(x, F - r.y, z); uv.push((x + ox) / unitW, 1 - (r.y + oy) / unitH); } });
  for (let i = 0; i < N; i++) for (let s = 0; s < S; s++) { const a = i * (S + 1) + s, b = a + 1, c = a + S + 1, d = c + 1; (s < S / 2 ? front : back).push(a, b, c, b, d, c); }
  for (const i of [0, N]) { const r = pick[i], base = i * (S + 1), ci = pos.length / 3; pos.push(r.cx, F - r.y + (i ? -.06 : .06), 0); uv.push((r.cx + ox) / unitW, 1 - (r.y + oy) / unitH);
    for (let s = 0; s < S; s++) { const t = i ? [ci, base + s, base + s + 1] : [ci, base + s + 1, base + s]; (s < S / 2 ? front : back).push(...t); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([...front, ...back]); g.addGroup(0, front.length, 0); g.addGroup(front.length, back.length, 1); g.computeVertexNormals();
  const p = g.attributes.position; g.userData.center = V(0, (p.getY(0) + p.getY(p.count - 3)) / 2, 0); return g;
}
function outline(g, t) {
  const c = g.userData.center, o = g.clone(); o.clearGroups(); const p = o.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)).sub(c), l = v.length() || 1; v.multiplyScalar(1 + t / l).add(c); p.setXYZ(i, v.x, v.y, v.z); }
  return new THREE.Mesh(o, inkMat);
}
const EXPR = ['smirk', 'sly', 'laugh', 'grin', 'shock', 'shout', 'rage', 'sad'];
function ik(root, tg, a, b, pole, max = 1.15) {
  const d = tg.clone().sub(root); let L = d.length() || 1e-4; const u = d.clone().divideScalar(L);
  const k = Math.min(Math.max(1, L / (a + b)), max); a *= k; b *= k; if (L > a + b) L = a + b;
  const x = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - x * x));
  const n = pole.clone().addScaledVector(u, -pole.dot(u)).normalize();
  return [root.clone().addScaledVector(u, x).addScaledVector(n, h), root.clone().addScaledVector(u, L)];
}
class Actor {
  static async make(role, H_, seed) {
    const a = new Actor(), d = `assets/${role}/`, m = await (await fetch(d + 'meta.json')).json(), G = m.geom;
    const body = await img(d + 'body.png'), head = await img(d + 'head.png');
    const F = G.feet, u = H_ / (F + 1.05); Object.assign(a, {m, G, F, u, seed, face: {}});
    for (const e of EXPR) for (const v of ['', '_t', '_b']) { const t = new THREE.Texture(await img(`${d}f_${e}${v}.png`)); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8; a.face[e + v] = t; }
    a.root = group(scene); a.tilt = group(a.root); a.rig = group(a.tilt); a.root.scale.setScalar(u);
    const tex = im => { const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8; return t; };
    const toon = o => new THREE.MeshToonMaterial({gradientMap: grad, ...o});
    const emis = t => toon({map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .07});
    // badan
    const pb = profile(body, m.body.w, m.body.h, m.body.w / 2, m.body.oy);
    const bg = loft(pb.rows, .74, m.body.w, m.body.h, m.body.w / 2, m.body.oy, F);
    { const u_ = bg.attributes.uv, mid = (a.G.bx || 0) / m.body.w + .5; for (let i = 0; i < u_.count; i++) u_.setX(i, mid + (u_.getX(i) - mid) * .86); }
    a.hipY = F - G.hips[1]; a.cx = G.bx || 0;
    a.torso = group(a.rig, 0, a.hipY, 0); const inner = group(a.torso, -a.cx, -a.hipY, 0);
    const bm = new THREE.Mesh(bg, [emis(tex(body)), mat(m.colors.sleeve)]); bm.castShadow = true; inner.add(bm, outline(bg, .07));
    // kepala
    const ph = profile(head, m.head_c, m.head_c, m.head_c / 2, m.head_c / 2);
    const hg = loft(ph.rows, .93, m.head_c, m.head_c, m.head_c / 2, m.head_c / 2, 0);
    const skin = ph.at(.1, .2);
    a.head = group(a.torso, 0, F - G.neck[1] - a.hipY, 0); const hh = group(a.head, -G.neck[0], G.neck[1], 0);
    const skinM = toon({color: skin, emissive: skin, emissiveIntensity: .07}); const hm = new THREE.Mesh(hg, [skinM, skinM]); hm.castShadow = true; hh.add(hm, outline(hg, .075)); a.headMesh = hm;
    const fg = hg.clone(); fg.clearGroups(); fg.setIndex(Array.from(hg.index.array).slice(0, hg.groups[0].count));
    const fp = fg.attributes.position; for (let i = 0; i < fp.count; i++) fp.setXYZ(i, fp.getX(i) * 1.012, fp.getY(i) * 1.012, fp.getZ(i) * 1.02 + .012);
    a.faceMat = new THREE.MeshBasicMaterial({map: a.face.smirk, transparent: true, depthWrite: false, color: '#ffffff'});
    a.faceMesh = new THREE.Mesh(fg, a.faceMat); a.faceMesh.renderOrder = 2; hh.add(a.faceMesh);
    a.headTop = hh; a.skin = skin;
    // tangan & kaki (bertulang, dibentuk ulang tiap frame)
    a.limbs = [0, 1, 2, 3].map(() => { const o = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({color: INK})); o.castShadow = true; o.frustumCulled = false; a.rig.add(o); return o; });
    a.hands = [0, 1].map(() => ball(.17, new THREE.MeshBasicMaterial({color: INK}), a.rig, 0, 0, 0));
    a.feet = [0, 1].map(() => ball(.22, new THREE.MeshBasicMaterial({color: INK}), a.rig, 0, 0, 0, 1.15, .6, 1.6));
    a.joints = Array.from({length: 8}, (_, i) => ball(i < 4 ? .092 : .112, new THREE.MeshBasicMaterial({color: INK}), a.rig, 0, 0, 0));
    return a;
  }
  limb(i, p0, p1, p2, r) {
    const d = p2.clone().sub(p0).normalize(), k = Math.min(p0.distanceTo(p1), p1.distanceTo(p2)) * .25;
    const c = new THREE.CurvePath();
    c.add(new THREE.CubicBezierCurve3(p0, p0.clone().lerp(p1, .4), p1.clone().addScaledVector(d, -k), p1));
    c.add(new THREE.CubicBezierCurve3(p1, p1.clone().addScaledVector(d, k), p2.clone().lerp(p1, .4), p2));
    this.limbs[i].geometry.dispose(); this.limbs[i].geometry = new THREE.TubeGeometry(c, 20, r, 8, false);
  }
  apply(s, t) {
    const G = this.G, F = this.F, ph = this.seed * 1.7;
    this.root.position.set(s.x, s.y, s.z); this.root.rotation.y = s.yaw;
    this.tilt.position.set(0, Math.abs(s.lie), 0); this.tilt.rotation.z = -s.lie * Math.PI / 2;
    const breathe = Math.sin(t * 2.6 + ph), hipY = this.hipY - s.crouch + s.hop;
    this.torso.position.set(s.sway, hipY, 0); this.torso.rotation.set(s.lean, s.twist, s.side + .015 * Math.sin(t * 1.7 + ph));
    this.torso.scale.set(1 - .008 * breathe, 1 + .016 * breathe + s.squash, 1);
    this.head.rotation.set(s.hp + .025 * Math.sin(t * 2.1 + ph), s.hy + .05 * Math.sin(t * .9 + ph), s.hr + .03 * Math.sin(t * 1.4 + ph));
    this.root.updateMatrixWorld(true);
    const toRig = v => this.rig.worldToLocal(this.torso.localToWorld(v));
    const knees = [];
    [[G.hipL, s.fl, -1], [G.hipR, s.fr, 1]].forEach(([hp, f, sg], i) => {
      const p0 = toRig(V(hp[0] - this.cx, .12, 0));
      const tg = V(sg * .44 + f[0], .13 + f[1], f[2]);
      const [kn, ft] = ik(p0, tg, 1.17, 1.12, V(sg * .3, 0, 1));
      knees.push(kn); this.limb(2 + i, p0, kn, ft, .112);
      this.joints[4 + i * 2].position.copy(p0); this.joints[5 + i * 2].position.copy(kn);
      this.feet[i].position.set(ft.x, ft.y - .01, ft.z + .16);
    });
    [[G.shL, s.hl, -1, s.tl, s.wl, s.bl, s.bwl, s.kl], [G.shR, s.hr_, 1, s.tr, s.wr, s.br, s.bwr, s.kr]].forEach(([sh, h, sg, world, w, body_, bw, knee], i) => {
      const base = V(sg * (G.bw * .97 - .03), (F - sh[1]) - this.hipY, 0);   // bahu tepat di sisi badan
      const p0 = toRig(base.clone().add(V(sg * .08, 0, 0)));
      const local = base.clone().add(V(h[0], h[1], h[2]));
      if (Math.abs(local.x) < G.bw + .3 && local.z < .95 && local.y > -.1 && local.y < 1.9) local.z = .95;   // jangan tembus badan
      const tg = toRig(local);
      if (bw > 0) tg.lerp(toRig(V(...body_)), bw);
      if (knee > 0) tg.lerp(knees[i].clone().add(V(0, .05, .14)), knee);
      let max = 1.15; if (w > 0 && world) { tg.lerp(this.rig.worldToLocal(world.clone()), w); max = 1.6; }
      const [el, hd] = ik(p0, tg, .84, .8, V(sg, -.3, -.12), max);
      this.limb(i, p0, el, hd, .092); this.hands[i].position.copy(hd);
      this.joints[i * 2].position.copy(p0); this.joints[i * 2 + 1].position.copy(el);
    });
    let e = s.face, v = '';
    const blink = ((t * 24 + this.seed * 29) % (60 + this.seed % 4 * 11)) < 3;
    if (s.talk) v = s.talk > 1 ? '_t' : ''; else if (blink && !['laugh', 'grin'].includes(e)) v = '_b';
    this.faceMat.map = this.face[e + v]; this.faceMat.color.copy(FACE_TINT);
    this.root.updateMatrixWorld(true);
  }
  hand(i) { return this.hands[i].getWorldPosition(V(0, 0, 0)); }
}
const FACE_TINT = new THREE.Color('#ffffff');

// ---------------------------------------------------------------- pose & lintasan
const BASE = {face: 'smirk', lean: 0, side: 0, twist: 0, sway: 0, crouch: 0, hop: 0, squash: 0, lie: 0, hp: 0, hy: 0, hr: 0,
  hl: [-.35, -1.45, .15], hr_: [.35, -1.45, .15], fl: [0, 0, 0], fr: [0, 0, 0], bl: [-.3, .6, .9], br: [.3, .6, .9], bwl: 0, bwr: 0, kl: 0, kr: 0};
const P = o => ({...BASE, ...o});
function mix(a, b, k) {
  const r = {};
  for (const key in b) r[key] = typeof b[key] === 'number' ? lerp(a[key], b[key], k) : Array.isArray(b[key]) ? b[key].map((v, i) => lerp(a[key][i], v, k)) : (k > .35 ? b[key] : a[key]);
  return r;
}
function poseAt(keys, t) {   // [mulai, pose, lama_transisi]
  let i = 0; while (i < keys.length - 1 && t >= keys[i + 1][0]) i++;
  const [t0, p, d = .28] = keys[i]; if (!i) return {...p};
  const k = seg(t, t0, t0 + d), over = k < 1 ? Math.sin(k * Math.PI) * .12 : 0;
  return mix(keys[i - 1][1], p, clamp(ease(k) + over, 0, 1.12));
}
function pathAt(keys, t) {   // [t, x, z, yaw, y]
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], k = seg(t, a[0], b[0]), e = ease(k);
  return {x: lerp(a[1], b[1], e), z: lerp(a[2], b[2], e), yaw: lerp(a[3], b[3], ease(clamp(k * 2.5))), y: lerp(a[4] || 0, b[4] || 0, e)};
}


function instanced(geo, material, n, place, cast = false) {
  const m = new THREE.InstancedMesh(geo, material, n), d = new THREE.Object3D(); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false;
  for (let i = 0; i < n; i++) { place(d, i, m); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }
  scene.add(m); return m;
}
function tuftGeo(blades, h, spread, w) {
  const v = [], c = [];
  for (let b = 0; b < blades; b++) { const a = b * 2.4, r = spread * (b % 3) / 2, x = Math.cos(a) * r, z = Math.sin(a) * r, hh = h * (.7 + .3 * rnd(b)), lx = Math.cos(a) * h * .35, lz = Math.sin(a) * h * .2;
    v.push(x - w, 0, z, x + w, 0, z, x + lx, hh, z + lz); c.push(.55, .55, .55, .55, .55, .55, 1.15, 1.15, 1.15); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => [0, .8, .6][i % 3]), 3)); return g;
}
const leafMat = color => new THREE.MeshStandardMaterial({color, vertexColors: true, side: THREE.DoubleSide, roughness: .72, envMapIntensity: .5, emissive: color, emissiveIntensity: .1});
function frond(len, wid, color, parent) {   // daun melengkung
  const N = 14, v = [], c = [];
  const pt = (i, s) => { const k = i / N, w = wid * Math.sin(Math.PI * Math.min(.96, k * .92 + .04)) * (i % 2 ? 1 : .72); return [k * len, Math.sin(k * 2.4) * len * .28 - k * k * len * .3, s * w]; };
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) { v.push(...pt(i, 0), ...pt(i + 1, 0), ...pt(i, s), ...pt(i, s), ...pt(i + 1, 0), ...pt(i + 1, s)); for (let j = 0; j < 6; j++) { const k = s > 0 ? 1.1 : .82; c.push(k, k, k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals();
  return mesh(g, leafMat(color), parent);
}
const sway = [];
const sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight('#b8d8ff', '#7a5a34', 1), rim = new THREE.DirectionalLight('#bfe0ff', 1.0);
let post = null;
rim.position.set(6, 4, -8);
const U = {bulbs: [], lights: [], gondolas: []};
const glow = (hex, k = 2.4) => new THREE.MeshBasicMaterial({color: new THREE.Color(hex).multiplyScalar(k)});
const BULB = {};
function bulb(p, x, y, z, hex, r = .06) { const m = BULB[hex] || (BULB[hex] = glow(hex, 2.2)); const o = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), m); o.position.set(x, y, z); p.add(o); return o; }
const COL = ['#ffd24a', '#ff4a5a', '#4ad8ff', '#6aff7a', '#ff7ae0', '#fff2d0'];
function stripes(a, b, n = 12) { const t = canvasTex(256, 64, g => { for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * 256 / n, 0, 256 / n + 1, 64); } }); t.wrapS = THREE.RepeatWrapping; return new THREE.MeshStandardMaterial({map: t, roughness: .8, side: THREE.DoubleSide}); }
function signTex(text, bg, fg, w = 1024, h = 256, size = 120) { return canvasTex(w, h, g => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 14; g.strokeRect(18, 18, w - 36, h - 36); g.fillStyle = fg; g.font = `900 ${size}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 6); }); }
function sign(p, tex_, w, h, x, y, z) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({map: tex_, side: THREE.DoubleSide, color: '#e8e8e8'})); o.position.set(x, y, z); p.add(o); return o; }
function deco() { return U.deco || (U.deco = group(scene)); }
const CR = {tex: [], meta: null, cards: [], fw: [], beams: [], swing: null};
let SOFT = null;
const mix3 = (a, b, k) => V(...a).lerp(V(...b), ease(k) * .65 + k * .35);
function person(i, x, z, h = 1.62, o = {}) {
  const ph = h * 7.8 / 5.95, k = i % CR.tex.length, geo = new THREE.PlaneGeometry(ph * 6 / 7.8, ph);
  geo.translate(0, ph * (CR.meta.foot[k] - .5), 0);
  const m = new THREE.MeshBasicMaterial({map: CR.tex[k], alphaTest: .5, side: THREE.DoubleSide});
  const c = new THREE.Mesh(geo, m); (o.parent || scene).add(c); c.position.set(x, o.y || 0, z); if (o.flip) c.scale.x = -1;
  CR.cards.push({c, m, tint: o.tint || '#a890a8', sil: !!o.sil});
  if (!o.parent && !o.y) { const sh = new THREE.Mesh(new THREE.PlaneGeometry(h * .55, h * .35), new THREE.MeshBasicMaterial({map: SOFT, transparent: true, depthWrite: false})); sh.rotation.x = -Math.PI / 2; sh.position.set(x, .03, z); scene.add(sh); }
  return c;
}
function bunting(a, b, n, sag, off = 0) {
  let prev = a;
  for (let i = 1; i <= n; i++) { const k = i / n, p = a.clone().lerp(b, k); p.y -= Math.sin(k * Math.PI) * sag; rod(prev, p, .006, '#d8d0e0', deco()).castShadow = false;
    const mid = prev.clone().add(p).multiplyScalar(.5), d = p.clone().sub(prev), g = new THREE.BufferGeometry(); const hw = d.clone().multiplyScalar(.36);
    g.setFromPoints([mid.clone().sub(hw), mid.clone().add(hw), mid.clone().add(V(0, -.24, 0))]); g.computeVertexNormals();
    mesh(g, mat(COL[(i + off) % COL.length], {side: THREE.DoubleSide, emissive: COL[(i + off) % COL.length], emissiveIntensity: .18}), deco(), 0, 0, 0, false); prev = p; }
}
function accessories() {
  const k = U.kab, a = U.abah;
  // Kabayan: ikat kepala batik + sarung diselempangkan
  const ik_ = group(k.headTop, k.G.neck[0] * 0, 0, 0);
  const band = mesh(new THREE.TorusGeometry(.9, .15, 10, 36), '#5a3418', ik_, 0, .66, 0); band.rotation.x = Math.PI / 2; band.scale.set(1.02, .98, 1.4);
  for (let i = 0; i < 18; i++) { const an = i / 18 * 6.283; ball(.05, '#e8c87a', ik_, Math.cos(an) * 1.05, .66, Math.sin(an) * 1.0); }
  const top = ball(.72, '#6a3e1c', ik_, 0, .8, -.04, 1.12, .48, 1.05); inkHull(top, .05);
  for (const [x, r] of [[.7, -.7], [.95, -1.2]]) { const c = mesh(new THREE.ConeGeometry(.18, .6, 8), '#5a3418', ik_, x, .98, -.45); c.rotation.z = r; }
  const sarungTex = canvasTex(128, 32, g => { g.fillStyle = '#2c6a5a'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#d8c060'; for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 3, 32); g.fillStyle = '#a83c2c'; g.fillRect(0, 8, 128, 4); g.fillRect(0, 22, 128, 4); });
  sarungTex.wrapS = sarungTex.wrapT = THREE.RepeatWrapping; sarungTex.repeat.set(3, 1);
  const sm = new THREE.MeshToonMaterial({map: sarungTex, gradientMap: grad});
  const sar = mesh(new THREE.TorusGeometry(.54, .13, 10, 40), sm, k.torso, 0, .2, 0); sar.rotation.x = Math.PI / 2; sar.scale.set(1.04, .8, 1.25);   // sarung dililit di pinggang (tidak memotong lengan)
  // Abah: peci hitam + sarung di pinggang
  const pc = group(a.headTop, 0, .98, -.04); inkHull(cyl(.66, .76, .62, '#1c1a24', pc, 0, .08, 0, 28), .05); pc.scale.set(1.08, 1, 1); pc.rotation.z = -.05;
  const s2 = sarungTex.clone(); s2.repeat.set(5, 3); s2.needsUpdate = true;
  const low = mesh(new THREE.CylinderGeometry(.74, .9, 1.25, 26, 1, true), new THREE.MeshToonMaterial({map: s2, gradientMap: grad, side: THREE.DoubleSide, color: '#e8c0a0'}), a.torso, 0, -.45, 0); low.scale.z = .75; inkHull(low, .02);
}
function setPose(a, o, t = 1.3) { a.apply({...BASE, x: 0, y: 0, z: 0, yaw: 0, talk: 0, ...o}, t); }
function toLocal(a, o, w) { a.root.position.set(o.x, o.y, o.z); a.root.rotation.y = o.yaw; a.tilt.rotation.z = 0; a.tilt.position.set(0, 0, 0); a.root.updateMatrixWorld(true); return a.rig.worldToLocal(w.clone()); }
// ================================================================ lapangan 17-an
const PZ = -3, PH = 8.6;            // tiang pinang: posisi z dan tinggi
const TIKAR = V(3.1, 0, .9);
const flags = [], hoppers = [], kites = [], clouds = [];
function cloud(x, y, z, s) { const c = group(scene, x, y, z); c.scale.setScalar(s); for (let j = 0; j < 6; j++) ball(1.3 - Math.abs(j - 2.5) * .24, mat('#ffffff', {emissive: '#8a98a8'}), c, (j - 2.5) * 1.1, rnd(x + j) * .6, 0, 1, .7, 1).castShadow = false; clouds.push(c); }
function palm(x, z, h) { const top = V(x + .4, h, z); rod(V(x, 0, z), top, .16, '#9a7a50', scene);
  for (let j = 0; j < 9; j++) { const a = j * .7; const m1 = top.clone().add(V(Math.cos(a), .35, Math.sin(a))), m2 = top.clone().add(V(Math.cos(a) * 2.1, -.45, Math.sin(a) * 2.1)); rod(top, m1, .08, '#3f8a34', scene); rod(m1, m2, .06, '#4c9a38', scene); foliage(scene, m1.x, m1.y - .1, m1.z, .45, '#4c9a38', 14, j * 31 + Math.round(x)); } }
function house(x, z, ry, wall, roof) { const h = group(scene, x, 0, z); h.rotation.y = ry;
  box(3.4, 1.9, 2.4, wall, h, 0, .95, 0); box(.7, 1.3, .06, '#7a4a24', h, 0, .65, 1.23); for (const sx of [-1.1, 1.1]) { box(.7, .7, .06, '#5a3a20', h, sx, 1.1, 1.22); box(.56, .56, .08, '#3a7aa0', h, sx, 1.1, 1.23); }
  const sh = new THREE.Shape(); sh.moveTo(-2.2, 0); sh.lineTo(2.2, 0); sh.lineTo(0, 1.4); sh.closePath();
  mesh(new THREE.ExtrudeGeometry(sh, {depth: 3, bevelEnabled: false}), roof, h, 0, 1.9, -1.5);
  rod(V(1.9, 0, 1.6), V(1.9, 2.6, 1.6), .03, '#c9a04e', h); box(.6, .2, .02, '#d8242c', h, 2.22, 2.45, 1.6); box(.6, .2, .02, '#ffffff', h, 2.22, 2.25, 1.6); }
function prizes(g) {
  const R = 1.35;
  mesh(new THREE.TorusGeometry(R, .07, 8, 40), '#c9903e', g, 0, 0, 0).rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; rod(V(0, 0, 0), V(Math.cos(a) * R, 0, Math.sin(a) * R), .04, '#c9903e', g); }
  const hang = (x, z, len, f) => { const p = group(g, x, 0, z); rod(V(0, 0, 0), V(0, -len, 0), .012, '#f4f0e8', p); const q = group(p, 0, -len, 0); f(q); return p; };
  // kipas angin: hadiah utama
  U.fan = hang(1.35, -.3, .35, q => { mesh(new THREE.TorusGeometry(.46, .03, 8, 36), '#e8eef4', q, 0, -.45, .1); for (let i = 0; i < 10; i++) { const a = i * .628; rod(V(0, -.45, .12), V(Math.cos(a) * .46, -.45 + Math.sin(a) * .46, .1), .008, '#d8e0e8', q); }
    const bl = U.blades = group(q, 0, -.45, .02); for (let i = 0; i < 3; i++) { const b = group(bl); b.rotation.z = i * 2.094; ball(.2, '#3ab0e8', b, 0, .22, 0, .7, 1.1, .18); } ball(.09, '#2460b0', q, 0, -.45, .12); box(.1, .4, .08, '#e8eef4', q, 0, -1.05, 0); cyl(.22, .28, .09, '#2f7ad8', q, 0, -1.28, 0, 20); });
  hang(-1.15, .7, .4, q => { cyl(.3, .26, .32, '#c8d0d8', q, 0, -.16, 0, 24); cyl(.32, .32, .05, '#a8b0b8', q, 0, .03, 0, 24); ball(.06, '#22222c', q, 0, .09, 0); });
  hang(0, 1.35, 1.25, q => { const c = mesh(new THREE.ConeGeometry(.42, .34, 8), '#f0b020', q, 0, 0, 0); c.rotation.y = .4; rod(V(0, .2, 0), V(0, -.6, 0), .022, '#8a5a2c', q); });
  hang(-.6, -1.2, .5, q => box(.55, .55, .45, '#e8424a', q, 0, -.27, 0));
  hang(1.25, -.45, .7, q => box(.42, .6, .1, '#8a5ae0', q, 0, -.3, 0));
  hang(-1.3, -.3, .55, q => { for (const sx of [-.28, .28]) mesh(new THREE.TorusGeometry(.2, .03, 8, 24), '#22222c', q, sx, -.3, 0); rod(V(-.28, -.3, 0), V(0, -.08, 0), .03, '#e8242c', q); rod(V(0, -.08, 0), V(.28, -.3, 0), .03, '#e8242c', q); rod(V(-.28, -.3, 0), V(.28, -.3, 0), .025, '#e8242c', q); });
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; hang(Math.cos(a) * R, Math.sin(a) * R, .1 + (i % 3) * .06, q => mesh(new THREE.ConeGeometry(.08, .26, 5), ['#e8242c', '#ffffff', '#ffd23c'][i % 3], q, 0, -.12, 0).rotation.x = Math.PI); }
  // bendera merah putih di puncak
  rod(V(0, 0, 0), V(0, 1.3, 0), .03, '#e8e0d0', g); const f = group(g, 0, 1.05, 0); box(.8, .24, .02, '#d8242c', f, .42, .12, 0); box(.8, .24, .02, '#ffffff', f, .42, -.12, 0); flags.push(f);
}
function buildWorld() {
  scene.add(sun, sun.target, hemi, rim);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, {left: -12, right: 12, top: 14, bottom: -12, near: 1, far: 70}); sun.shadow.bias = -.0003; sun.shadow.normalBias = .03;
  U.sky = new THREE.ShaderMaterial({side: THREE.BackSide, depthWrite: false, fog: false, uniforms: {top: {value: new THREE.Color('#3a86d8')}, hor: {value: new THREE.Color('#d8f0ff')}},
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 d; uniform vec3 top,hor; void main(){ float y=max(d.y,0.); gl_FragColor=vec4(mix(hor,top,pow(clamp(y*2.2,0.,1.),.6)),1.);\n#include <colorspace_fragment>\n}'});
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(280, 32, 24), U.sky));
  U.sunball = new THREE.Mesh(new THREE.SphereGeometry(7, 32, 24), glow('#fff2a0', 1.5)); U.sunball.material.fog = false; scene.add(U.sunball);
  for (let i = 0; i < 11; i++) cloud(-44 + i * 9, 20 + rnd(i) * 14, -60 - rnd(i + 2) * 25, 1 + rnd(i + 4));
  for (const [x, z, r, h, c] of [[-40, -90, 34, 24, '#5a8ab0'], [8, -110, 46, 33, '#4a7aa8'], [55, -88, 32, 19, '#6a9ac0'], [-75, -70, 30, 15, '#6a9a8a']]) mesh(new THREE.ConeGeometry(r, h, 48), c, scene, x, h / 2 - 1, z, false);
  const gr = mesh(new THREE.PlaneGeometry(240, 240), '#7aa84a', scene, 0, -.02, -40, false); gr.rotation.x = -Math.PI / 2;
  const fd = mesh(new THREE.CircleGeometry(12, 56), '#c49a64', scene, 0, .004, -1, false); fd.rotation.x = -Math.PI / 2;
  const mud = mesh(new THREE.CircleGeometry(1.7, 32), '#8a6038', scene, 0, .01, PZ, false); mud.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 60; i++) { const x = -26 + (i % 10) * 5.6, z = -24 - Math.floor(i / 10) * 4.2; const p = mesh(new THREE.PlaneGeometry(5.2, 3.8), ['#d8b83a', '#8ab83a', '#e8c848', '#6aa83a'][Math.floor(rnd(i) * 4)], scene, x, .02, z, false); p.rotation.x = -Math.PI / 2; }
  instanced(bladeGeo(5, .2, .07, .013), leafMat('#5a9a3a'), 2600, (d, i) => { const an = rnd(i) * 6.283, r = 11.6 + rnd(i + 1) * 8; d.position.set(Math.cos(an) * r, 0, -1 + Math.sin(an) * r); d.scale.setScalar(.7 + rnd(i + 2)); d.rotation.y = rnd(i + 3) * 6; });
  instanced(new THREE.DodecahedronGeometry(.05, 0), mat('#c8b090'), 700, (d, i) => { d.position.set(-8 + rnd(i) * 16, .01, -10 + rnd(i + 1) * 20); d.scale.set(1, .5, 1).multiplyScalar(.3 + rnd(i + 2)); d.rotation.y = i; }, true);
  instanced(new THREE.PlaneGeometry(.09, .06), new THREE.MeshStandardMaterial({color: '#ffffff', side: THREE.DoubleSide}), 420, (d, i, m) => { d.position.set(-7 + rnd(i + 8) * 14, .02, -9 + rnd(i + 9) * 16); d.rotation.set(-Math.PI / 2, 0, rnd(i) * 6); m.setColorAt(i, new THREE.Color(['#d8242c', '#ffffff', '#ffd23c'][i % 3])); });
  [[-13, -13, 6], [-9, -19, 7], [10, -18, 6.6], [14, -11, 5.8], [-15, -3, 6.2], [15, -2, 5.6], [2, -22, 7], [-4, -23, 6]].forEach(a => palm(...a));
  house(-11.5, -9, .7, '#e0bc7a', '#b8482c'); house(11.5, -9.5, -.7, '#bfe0d0', '#8a4a80'); house(-6, -17.5, .2, '#f0e0c0', '#2f7ac8'); house(6.5, -17, -.2, '#f4c8a0', '#3a8a5a'); house(-15, 3, 1.3, '#d8d0f0', '#c8682a'); house(15.5, 3.5, -1.3, '#f0d890', '#a83c4a');
  // tiang pinang berminyak
  const pole = cyl(.19, .26, PH, '#a8743c', scene, 0, PH / 2, PZ, 24);
  const oil = new THREE.MeshStandardMaterial({color: '#5a3812', roughness: .06, metalness: .45, transparent: true, opacity: .8});
  for (let i = 0; i < 46; i++) { const y = .5 + rnd(i) * (PH - 1), a = -1.2 + rnd(i + 3) * 2.4 + 1.57, r = .265 - y / PH * .07; const o = ball(.038, oil, scene, Math.cos(a) * r, y, PZ + Math.sin(a) * r, .8, 1.6 + rnd(i + 5) * 3, .45); o.castShadow = false; }
  for (let y = .7; y < PH; y += .72) mesh(new THREE.TorusGeometry(.262 - y / PH * .068, .014, 6, 28), '#6a4420', scene, 0, y, PZ).rotation.x = Math.PI / 2;
  U.drips = Array.from({length: 7}, () => ball(.045, oil, scene, 0, 0, 0, .8, 1.7, .8));
  U.prizes = group(scene, 0, PH + .15, PZ); prizes(U.prizes);
  // gapura merah putih
  { const g = group(scene, 0, 0, -10.5); for (const sx of [-4.2, 4.2]) { for (let i = 0; i < 8; i++) box(.6, .55, .5, i % 2 ? '#f4f0e8' : '#d8242c', g, sx, .28 + i * .55, 0); ball(.36, '#e8b83a', g, sx, 4.7, 0); }
    box(9.4, .9, .16, '#d8242c', g, 0, 4.2, 0); sign(g, signTex('DIRGAHAYU INDONESIA', '#d8242c', '#ffffff', 1536, 192, 108), 8.4, .84, 0, 4.2, .1); }
  // panggung hiburan + MC + pengeras suara
  { const g = group(scene, -6.4, 0, -4.6); g.rotation.y = .6; box(4.2, .8, 2.4, '#8a5c32', g, 0, .4, 0); box(4.3, .5, .05, '#d8242c', g, 0, .45, 1.22);
    for (const sx of [-2, 2]) rod(V(sx, .8, -1), V(sx, 3.6, -1), .07, '#c9a04e', g); box(4.3, 1.1, .08, '#2f6ac8', g, 0, 3.0, -1.02); sign(g, signTex('PANGGUNG 17-AN', '#2f6ac8', '#ffe060', 1024, 224, 100), 3.8, .84, 0, 3.0, -.96);
    for (const sx of [-1.75, 1.75]) { box(.6, 1.0, .5, '#2a2630', g, sx, 1.3, .6); for (const y of [1.1, 1.55]) { const c = cyl(.19, .19, .05, '#6a6a78', g, sx, y, .86, 20); c.rotation.x = Math.PI / 2; } }
    person(3, -.5, .3, 1.7, {parent: g, y: .8, tint: '#f0e4e0'}); person(11, .7, -.2, 1.6, {parent: g, y: .8, tint: '#f0e4e0'});
    rod(V(-.15, .8, .7), V(-.15, 1.75, .7), .02, '#c8ccd8', g); ball(.08, '#22222c', g, -.15, 1.8, .7);
    for (const [sx, r] of [[.9, .3], [1.3, .22]]) { const d = cyl(r, r, .34, '#a8542c', g, sx, 1.05, .6, 20); d.rotation.z = .25; cyl(r * .92, r * .92, .02, '#f4e8c8', g, sx - .04, 1.23, .6, 20); } }
  // tenda warung dan minuman
  const tenda = (x, z, ry, label, a, b) => { const g = group(scene, x, 0, z); g.rotation.y = ry; box(2.0, .85, .8, a, g, 0, .42, 0); box(2.1, .08, .9, '#d8a860', g, 0, .89, 0); for (const sx of [-1, 1]) rod(V(sx, .85, -.4), V(sx, 2.4, -.4), .04, '#8a5a2c', g);
    const rf = mesh(new THREE.BoxGeometry(2.5, .07, 1.5), stripes(a, b, 10), g, 0, 2.45, -.05); rf.rotation.x = .18; sign(g, signTex(label, b, a, 512, 150, 78), 1.8, .5, 0, .47, .42);
    for (let i = 0; i < 6; i++) cyl(.1, .08, .24, ['#e8424a', '#ffb020', '#6ad86a', '#ff7ae0'][i % 4], g, -.7 + i * .28, 1.05, .1, 14); person(7 + Math.abs(Math.round(x)), 0, -.55, 1.7, {parent: g, tint: '#e8d4c8'}); };
  tenda(6.6, -4.2, -.6, 'ES CENDOL', '#2f8a5a', '#fff0c8'); tenda(7.8, .2, -1.1, 'GORENGAN', '#c8342c', '#ffe060'); tenda(-7.8, 1.0, 1.1, 'CILOK', '#8a4ac8', '#f8e870');
  // lomba kerupuk
  { const g = group(scene, -4.1, 0, .2); g.rotation.y = .5; for (const sx of [-1.3, 1.3]) rod(V(sx, 0, 0), V(sx, 2.3, 0), .05, '#c9a04e', g); rod(V(-1.3, 2.3, 0), V(1.3, 2.3, 0), .025, '#8a6a3a', g);
    U.krupuk = [-.8, 0, .8].map((x, i) => { const k = group(g, x, 2.3, 0); rod(V(0, 0, 0), V(0, -.72, 0), .006, '#f4f0e8', k); mesh(new THREE.TorusGeometry(.14, .06, 6, 14), '#f8e0a8', k, 0, -.88, 0); ball(.1, '#f8e8c0', k, 0, -.88, 0, 1, 1, .3); person(i * 5 + 1, x, -.18, 1.35, {parent: g, tint: '#f0e4e0'}); return k; }); }
  // lomba balap karung
  const sackM = surface('#d9bd86', 'cloth');
  for (let i = 0; i < 3; i++) { const g = group(scene, 4.6 + i * .9, 0, -1.6 - i * .5); person(i * 7 + 2, 0, 0, 1.45, {parent: g, tint: '#f0e4e0'}); const s = mesh(new THREE.CylinderGeometry(.34, .27, .68, 16), sackM, g, 0, .34, .04); s.scale.z = .7; mesh(new THREE.TorusGeometry(.34, .03, 6, 20), '#8a4a24', g, 0, .68, .04).rotation.x = Math.PI / 2; hoppers.push(g); }
  // tikar, nasi liwet di daun pisang, bakul
  { const g = group(scene, TIKAR.x, 0, TIKAR.z); const tk = canvasTex(256, 256, c => { c.fillStyle = '#c84a3a'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 256; i += 32) { c.fillStyle = '#e8c878'; c.fillRect(i, 0, 8, 256); c.fillStyle = 'rgba(40,90,70,.7)'; c.fillRect(0, i, 256, 8); } });
    const m = mesh(new THREE.PlaneGeometry(4.2, 2.7), new THREE.MeshStandardMaterial({map: tk, roughness: .95}), g, 0, .025, 0, false); m.rotation.x = -Math.PI / 2;
    const leaf = mesh(new THREE.CircleGeometry(.55, 24), '#3f8a34', g, -.1, .045, .7, false); leaf.rotation.x = -Math.PI / 2; leaf.scale.set(1.5, .75, 1); box(1.5, .006, .02, '#a8d870', g, -.1, .052, .7);
    ball(.27, mat('#fffbe8', {emissive: '#5a5a40'}), g, -.1, .07, .7, 1.4, .62, 1); for (let i = 0; i < 40; i++) ball(.028, mat('#fffef4', {emissive: '#66664c'}), g, -.1 + (rnd(i) - .5) * .68, .13 + rnd(i + 1) * .09 - Math.abs(rnd(i) - .5) * .12, .7 + (rnd(i + 2) - .5) * .4);
    for (const [x, z] of [[.38, .6], [.45, .82]]) ball(.1, '#c87830', g, x, .1, z, 1.5, .7, .9); for (const [x, z] of [[-.58, .66], [-.52, .86]]) ball(.07, '#d8342c', g, x, .08, z, 2, .6, .6); for (let i = 0; i < 4; i++) ball(.06, '#e8a050', g, -.3 + i * .14, .08, .98, 1.2, .5, 1);
    cyl(.24, .19, .22, '#c9a04e', g, -.85, .14, .55, 20); cyl(.09, .1, .36, '#c8d0d8', g, .95, .2, .5, 16); for (const x of [.72, 1.18]) cyl(.07, .06, .13, '#f4f0e8', g, x, .09, .78, 14); }
  // daun pisang untuk mengipasi
  U.leaf = group(scene); { const l = ball(.34, '#4c9a38', U.leaf, 0, .42, 0, .8, 1.45, .07); rod(V(0, -.05, 0), V(0, .9, .03), .022, '#a8d870', U.leaf); for (let i = 0; i < 7; i++) { rod(V(0, .12 + i * .1, .035), V(.22, .2 + i * .1, .035), .006, '#8ac860', U.leaf); rod(V(0, .12 + i * .1, .035), V(-.22, .2 + i * .1, .035), .006, '#8ac860', U.leaf); } U.leaf.visible = false; }
  // kipas anyaman Abah
  U.hfan = group(scene); { const f = mesh(new THREE.CircleGeometry(.24, 20), mat('#d8b060', {side: THREE.DoubleSide}), U.hfan, 0, .34, 0); f.scale.y = .9; rod(V(0, -.05, 0), V(0, .16, 0), .02, '#8a5a2c', U.hfan); U.hfan.visible = false; }
  // bendera, umbul-umbul, layangan
  const poles = [[-8, 3], [8, 3], [-9.5, -6], [9.5, -6], [-4.5, -9.8], [4.5, -9.8]];
  for (const [x, z] of poles) { rod(V(x, 0, z), V(x, 3.9, z), .05, '#c9a04e', scene); ball(.09, '#e8b83a', scene, x, 3.95, z); }
  [[0, 2], [2, 4], [1, 3], [3, 5], [4, 5]].forEach(([a, b], i) => bunting(V(poles[a][0], 3.85, poles[a][1]), V(poles[b][0], 3.85, poles[b][1]), 26, .5, i));
  for (const [x, z] of [[-3.6, -7.5], [3.6, -7.5], [-9, -2], [9.4, -2.5], [-5, -10], [5, -10]]) { rod(V(x, 0, z), V(x, 4.6, z), .035, '#8a6a3a', scene); const f = group(scene, x, 3.2, z); box(.46, 1.3, .02, '#d8242c', f, x > 0 ? -.25 : .25, .65, 0); box(.46, 1.3, .02, '#ffffff', f, x > 0 ? -.25 : .25, -.65, 0); flags.push(f); }
  for (const [x, y, z, c] of [[-13, 15, -30, '#e8424a'], [11, 18, -34, '#ffd23c'], [5, 12.5, -26, '#2f9ad8']]) { const k = group(scene, x, y, z); const d = mesh(new THREE.OctahedronGeometry(1, 0), c, k, 0, 0, 0, false); d.scale.set(.75, 1, .05); let p = V(0, -1, 0); for (let i = 1; i < 9; i++) { const q = V(Math.sin(i) * .25, -1 - i * .45, 0); rod(p, q, .012, '#4a4450', k); box(.22, .06, .02, '#ffffff', k, q.x, q.y, 0); p = q; } kites.push(k); }
}
function buildCrowd() {
  SOFT = canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 3, 32, 32, 31); r.addColorStop(0, 'rgba(30,16,4,.45)'); r.addColorStop(1, 'rgba(30,16,4,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const T = '#f0e4e0';
  // lingkaran penonton mengelilingi pinang (depan tiang dibiarkan kosong)
  for (let i = 0; i < 46; i++) { const x = -5.6 + rnd(i + 21) * 11.2, z = -5.2 - rnd(i + 63) * 3.6; person(i * 11 + 3, x, z, 1.45 + rnd(i) * .35, {tint: '#e4d8d8', flip: i % 3 === 0}); }
  [[-2.3,-2.6],[-2.9,-3.6],[2.4,-2.9],[3.1,-3.8],[-3.3,-2.0],[3.5,-2.2],[-5.6,-.8],[5.6,.6],[-5.8,3.4],[6.2,3.0],[-4.6,-2.6],[4.3,-4.6],[-2.2,-4.6],[2.1,-4.5]].forEach(([x, z], i) => person(i * 5 + 2, x, z, 1.55 + rnd(i) * .2, {tint: T, flip: i % 2 === 0}));
  [[-1.9,-2.2],[2.0,-2.1],[-4.9,1.9],[5.3,1.8],[-1.6,-4.4],[1.4,-4.7]].forEach(([x, z], i) => person([0, 15, 1, 11, 9, 17][i], x, z, .98 + rnd(i + 3) * .12, {tint: T}));
  for (let i = 0; i < 70; i++) person(i * 13 + 5, -18 + rnd(i + 5) * 36, -12 - rnd(i + 9) * 6, 1.5 + rnd(i + 2) * .3, {tint: '#b8b8d0'});
}
function updateCrowd(cam, t, cheer, tint) {
  const w = V(0, 0, 0), q = new THREE.Quaternion(), tc = new THREE.Color(tint);
  for (const {c, m, tint: base} of CR.cards) {
    if (c.userData.y0 === undefined) c.userData.y0 = c.position.y; const k = c.id % 17;
    c.position.y = c.userData.y0 + (cheer ? .16 * Math.abs(Math.sin(t * 8 + k)) : .035 * Math.max(0, Math.sin(t * 4 + k * 1.7)));
    c.getWorldPosition(w); c.parent.getWorldQuaternion(q); c.rotation.set(cam.y > 7 && c.parent === scene ? -Math.min(1.3, Math.atan2(cam.y - 1, Math.hypot(cam.x - w.x, cam.z - w.z))) * (t > 35.2 && t < 36.2 ? 1 : 0) : 0, Math.atan2(cam.x - w.x, cam.z - w.z), 0, 'YXZ'); c.quaternion.premultiply(q.invert()); m.color.set(base).multiply(tc); }
}

// ================================================================ pakaian tambahan
function extraAccessories() {
  const hm = new THREE.MeshToonMaterial({color: '#33222a', gradientMap: grad, side: THREE.DoubleSide, emissive: '#140a10'});
  const batik = (bg, fg) => { const t = canvasTex(128, 64, g => { g.fillStyle = bg; g.fillRect(0, 0, 128, 64); g.fillStyle = fg; for (let y = 8; y < 64; y += 16) for (let x = (y % 32) / 2; x < 128; x += 16) { g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 2); return new THREE.MeshToonMaterial({map: t, gradientMap: grad, side: THREE.DoubleSide}); };
  const skirt = (a, m) => { const sk = mesh(new THREE.CylinderGeometry(.5, .76, 1.3, 26, 1, true), m, a.torso, 0, -.4, 0); sk.scale.z = .75; return sk; };
  const it = U.iteung, em = U.emak;
  const part = (a, m, ps, pl, ts, tl, r) => { const o = mesh(new THREE.SphereGeometry(r, 36, 24, ps, pl, ts, tl), m, a.headTop, 0, .03, -.04); o.scale.set(1.08, 1.08, 1.04); return o; };
  part(it, hm, Math.PI / 2 + 1.05, Math.PI * 2 - 2.1, 0, 2.35, 1.1); part(it, hm, 0, Math.PI * 2, 0, .72, 1.14);
  for (const sg of [-1, 1]) ball(.3, hm, it.headTop, sg * .93, -.35, .12, .65, 2.1, .9); ball(.51, hm, it.headTop, 0, .75, -.85);
  const fl = group(it.headTop, .95, .7, .75); for (let i = 0; i < 6; i++) { const a = i * 1.047; ball(.17, '#fff6f0', fl, Math.cos(a) * .2, Math.sin(a) * .2, 0, 1, 1, .5); } ball(.12, '#ffc820', fl, 0, 0, .08);
  U.skirtI = skirt(it, batik('#5a2448', '#e8b860'));
  const km = new THREE.MeshToonMaterial({color: '#e8682a', gradientMap: grad, side: THREE.DoubleSide, emissive: '#2a1004'});
  part(em, km, Math.PI / 2 + .95, Math.PI * 2 - 1.9, 0, 2.55, 1.13); part(em, km, 0, Math.PI * 2, 0, .74, 1.17);
  ball(.3, km, em.headTop, 0, -1.02, .5, 1.5, .8, .7);
  U.skirtE = skirt(em, batik('#2a3a6a', '#f0e0a0'));
  const pc = group(U.rt.headTop, 0, .98, -.04); inkHull(cyl(.66, .76, .6, '#1c1a24', pc, 0, .08, 0, 28), .05);
  const cap = group(U.udin.headTop, 0, .8, -.04); inkHull(ball(.78, '#e8e0d0', cap, 0, 0, 0, 1.15, .55, 1.05), .05); box(.9, .07, .5, '#d8342c', cap, 0, -.02, .85);
}

// ================================================================ animasi
let ENV = [];
const LINES = {abah: [[13.0, 14.75], [48.45, 50.3]], kabayan: [[18.0, 20.55], [35.3, 37.2], [52.9, 57.6]], iteung: [[41.8, 44.2]]};
const mouth = (name, s, t) => { if (!LINES[name].some(([a, b]) => t >= a && t < b)) return; const e = ENV[Math.floor(t * 30 + 1e-6)] || 0; s.talk = e > .16 ? (Math.floor(t * 9.6) % 3 ? 2 : 1) : 1; s.hp = (s.hp || 0) + (e - .3) * .12; s.squash = (s.squash || 0) + e * .02; };
const tone = (a, hex, k) => { if (!a.skinBase) { a.headMesh.material = a.headMesh.material.map(x => x.clone()); a.skinBase = a.headMesh.material[0].color.clone(); }
  for (const x of a.headMesh.material) { x.color.copy(a.skinBase).lerp(new THREE.Color(hex), k); x.emissive.copy(x.color); } };
const poleX = y => .42 - y * .006;
// Kabayan memeluk tiang pada ketinggian y
function climb(a, y, t, o = {}, ph = 0) {
  const s = {x: poleX(y) + .1, y, z: PZ + .1, yaw: -.3};
  const W = (x, yy, z) => V(x, y + yy, PZ + z);
  const foot = (p, sg) => { const l = toLocal(a, s, p); return [l.x - sg * .44, l.y - .13, l.z]; };
  const k = .13 * Math.sin(ph);
  setPose(a, {...s, lean: .06, side: .08, fl: foot(W(-.1, .22 + k, .27), -1), fr: foot(W(.1, .42 - k, .24), 1), wl: 1, wr: 1, tl: W(-.2, 1.22 + k, .2), tr: W(.1, .8 - k, .3), face: 'smirk', ...o}, t);
}
// duduk bersila di tikar
const sit = o => ({crouch: 1.45, fl: [.75, .12, 1.0], fr: [-.75, .02, 1.15], hl: [-.3, -1.0, .75], hr_: [.3, -1.0, .75], ...o});
window.renderAt = t => {
  const k = U.kab, a = U.abah, it = U.iteung, em = U.emak, rt = U.rt, mu = U.udin, all = [k, a, it, em, rt, mu];
  for (const c of all) c.root.visible = false;
  for (const o of [U.q, U.bang, U.leaf, U.hfan, U.bite, ...U.stars, ...U.drops, ...U.dust, ...U.confetti]) o.visible = false;
  const hw = c => c.head.getWorldPosition(V(0, 0, 0));
  const pop = (o, a_, b_, pos, sz) => { if (t < a_ || t >= b_) return; o.visible = true; const g = seg(t, a_, a_ + .2), s_ = sz * (ease(g) + Math.sin(g * 3.14) * .4); o.position.copy(pos); o.scale.set(s_, s_, 1); };
  const spark = (c, n, r, sz) => U.stars.slice(0, n).forEach((o, i) => { const an = i / n * 6.283 + t * 1.6; o.visible = true; o.position.set(c.x + Math.cos(an) * r, c.y + Math.sin(an * 1.3) * r * .7, c.z + Math.sin(an) * .3); o.scale.setScalar(Math.max(.001, sz * Math.abs(Math.sin(t * 5 + i)))); });
  const sweat = c => { const h = hw(c); U.drops.forEach((o, i) => { const age = (t * 1.4 + i / 4) % 1, sg = i % 2 ? 1 : -1; o.visible = true; o.position.set(h.x + sg * (.34 + age * .25), h.y + .22 - age * age * .5, h.z + .34); }); };
  const vis = (...c) => c.forEach(x => x.root.visible = true);
  let cam, look, fov = 44;
  const shot = (t0, t1, p0, l0, p1, l1, f) => { const u = seg(t, t0, t1); cam = mix3(p0, p1, u); look = mix3(l0, l1, u); fov = f; };

  // ---------- suasana: siang terik lalu sore
  const dusk = ease(seg(t, 38.5, 43.5));
  U.sky.uniforms.top.value.set('#3a86d8').lerp(new THREE.Color('#5a3a8a'), dusk); U.sky.uniforms.hor.value.set('#d8f0ff').lerp(new THREE.Color('#ff9a5a'), dusk);
  sun.color.set('#fff0d0').lerp(new THREE.Color('#ff8a3a'), dusk); sun.intensity = lerp(2.9, 2.2, dusk);
  hemi.color.set('#bcd8ff').lerp(new THREE.Color('#c890c0'), dusk); hemi.groundColor.set('#8a6a3a'); hemi.intensity = 1.15;
  rim.color.set('#cfe6ff').lerp(new THREE.Color('#ffb060'), dusk); rim.intensity = .7;
  scene.environmentIntensity = .85;
  FACE_TINT.set('#f4ece8').lerp(new THREE.Color('#e8c0a8'), dusk);
  U.sunball.position.set(lerp(40, 70, dusk), lerp(85, 16, dusk), -190);
  scene.fog = new THREE.Fog(new THREE.Color('#cfe6f6').lerp(new THREE.Color('#e8906a'), dusk), 45, 215);
  flags.forEach((f, i) => f.rotation.y = .3 * Math.sin(t * 3 + i));
  kites.forEach((o, i) => { o.rotation.z = .2 * Math.sin(t * 1.3 + i * 2); o.position.x += 0; o.rotation.y = .3 * Math.sin(t * .8 + i); });
  hoppers.forEach((g, i) => { const u = (t * .9 + i * .33) % 1; g.position.y = .38 * Math.sin(u * Math.PI); g.position.x = 4.6 + i * .9 + .5 * Math.sin(t * .5 + i); });
  U.krupuk.forEach((o, i) => o.rotation.z = .3 * Math.sin(t * 3.2 + i * 2));
  U.blades.rotation.z = t * 9;
  U.prizes.rotation.y = .06 * Math.sin(t * .9);
  U.drips.forEach((o, i) => { const u = (t * .22 + i / 7) % 1, y = PH - .4 - u * (PH - .8), an = 1.57 + (rnd(i) - .5) * 1.6, r = .275 - y / PH * .065; o.position.set(Math.cos(an) * r, y, PZ + Math.sin(an) * r); });
  for (const x of [k, a, it, em]) tone(x, '#ff9a80', 0);
  U.skirtI.visible = U.skirtE.visible = true; U.prizes.visible = !(t >= 35.25 && t < 36.2);

  const cheer = (t >= 31.2 && t < 34.0) || t >= 57.6 || (t >= 27.2 && t < 31.2);
  // ---------- tokoh di tikar
  const mat_ = (o = {}) => {
    const X = TIKAR.x, Z = TIKAR.z;
    const q = {em: sit({x: X - 1.45, z: Z - .35, yaw: .38, face: 'grin', hr: -.06}), a: sit({x: X - .52, z: Z - .1, yaw: .12, face: 'smirk'}), it: sit({x: X + .52, z: Z - .1, yaw: -.12, face: 'grin', hr: .08}), k: sit({x: X + 1.45, z: Z - .35, yaw: -.38, face: 'smirk'})};
    for (const key in o) Object.assign(q[key], o[key]);
    return q;
  };
  const seated = (q, t_) => { for (const [c, key] of [[em, 'em'], [a, 'a'], [it, 'it'], [k, 'k']]) if (q[key]) { vis(c); setPose(c, {...q[key], y: 0}, t_); } U.skirtI.visible = U.skirtE.visible = false; };
  const hfan = () => { U.hfan.visible = true; U.hfan.position.copy(a.hand(1)).add(V(0, -.04, .04)); U.hfan.rotation.z = .45 * Math.sin(t * 11); };
  const fanArm = {hr_: [.5 + .14 * Math.sin(t * 11), -.3, .95]};
  const ST = V(-1.35, 0, -.6);   // tempat berdiri dekat pinang

  if (t < 2.92) {          // lapangan siang yang panas
    vis(mu); setPose(mu, {x: -1.1, z: -2.3, yaw: .6, face: 'sad', hp: -.3, hr_: [-.2, .35, .85]}, t);
    shot(0, 2.92, [3.0, 9.5, 17], [0, 3.6, -5], [1.0, 5.0, 12.5], [0, 4.0, -4], 50);
  } else if (t < 8.5) {    // duduk di tikar
    const q = mat_({a: fanArm}); if (t > 6.2) { for (const key in q) { q[key].hp = -.26; q[key].face = key === 'k' ? 'smirk' : 'grin'; } }
    seated(q, t); hfan(); sweat(a);
    if (t < 6.0) shot(2.92, 6.0, [TIKAR.x - 1.3, 2.4, 9.8], [TIKAR.x - .25, 1.25, .6], [TIKAR.x + .9, 2.2, 9.4], [TIKAR.x + .15, 1.25, .7], 46);
    else shot(6.0, 8.5, [TIKAR.x + .2, 2.2, 10.2], [2.8, 2.0, -1], [TIKAR.x + .4, 2.9, 11.6], [2.3, 3.4, -2], 50);
  } else if (t < 11.96) {  // hadiah kipas angin di puncak
    const u = ease(seg(t, 8.5, 10.3));
    cam = V(lerp(2.6, 2.0, u), lerp(2.4, 8.4, u), lerp(8.5, 2.6, u)); look = V(lerp(0, .9, u), lerp(2.2, 8.1, u), lerp(PZ, PZ - .2, u)); fov = 46;
    if (t > 10.2) spark(V(1.35, PH - .55, PZ - .1), 9, .75, .26);
  } else if (t < 14.79) {  // Abah menunjuk
    const up = ease(seg(t, 12.1, 12.5));
    const q = mat_({a: {hr_: [lerp(.5, -.75, up), lerp(-.6, 1.25, up), .75], hy: lerp(.1, .42, up), face: 'laugh', hp: -.05}, k: {face: 'smirk', hy: -.4}, it: {hy: -.2}});
    mouth('abah', q.a, t); seated(q, t);
    shot(11.96, 14.79, [TIKAR.x - 1.3, 1.7, 6.0], [TIKAR.x - .2, 1.2, .8], [TIKAR.x - 1.0, 1.55, 5.0], [TIKAR.x - .35, 1.25, .8], 43);
  } else if (t < 20.64) {  // Kabayan berdiri, sok jago
    const up = ease(seg(t, 15.4, 16.2)), b = Math.abs(Math.sin(t * 6));
    const q = mat_({it: {hy: .5, face: t > 16.5 ? 'laugh' : 'grin', hp: -.14}, a: {hy: .35, face: 'grin', hp: -.1}, em: {hy: .4}});
    delete q.k; mouth('kabayan', q.a.never || {}, t); seated(q, t); U.skirtI.visible = U.skirtE.visible = false;
    vis(k); const s = {x: TIKAR.x + 1.75, z: TIKAR.z - .25, yaw: -.3, face: 'grin', crouch: lerp(1.45, 0, up), fl: [.75 * (1 - up), .12 * (1 - up), 1.0 * (1 - up)], fr: [-.75 * (1 - up), 0, 1.15 * (1 - up)], lean: -.14 * up, hp: -.1,
      hl: [.3, -.5 - .1 * b, .95], hr_: t > 18.0 ? [.95, .65 + .2 * b, .35] : [-.25, -.45, .95]};
    mouth('kabayan', s, t); setPose(k, s, t);
    if (t > 17.6) spark(hw(k).add(V(0, .2, 0)), 7, .65, .2);
    shot(14.79, 20.64, [TIKAR.x + .2, 1.3, 6.8], [TIKAR.x + 1.1, 1.3, .7], [TIKAR.x + 1.0, 1.1, 5.4], [TIKAR.x + 1.3, 1.6, .7], 45);
  } else if (t < 22.95) {  // pinang penuh oli
    vis(k, mu); const u = seg(t, 20.64, 22.95);
    setPose(k, {x: .8, z: PZ + .65, yaw: -.75, face: t < 21.9 ? 'grin' : 'shock', hy: -.1, hp: -.1, lean: t > 21.9 ? -.12 : .1, hr_: t < 21.9 ? [-.75, -.4, .8] : [.4, -1.3, .3]}, t);
    setPose(mu, {x: -1.25, z: PZ + .35, yaw: .75, face: 'grin', hr_: [.5, -.5, .9]}, t);
    cam = V(lerp(1.7, 1.2, u), lerp(2.4, 1.8, u), lerp(3.0, 2.0, u)); look = V(.35, 1.5, PZ + .3); fov = 46;
    pop(U.q, 22.0, 22.9, hw(k).add(V(.55, .55, 0)), .4);
  } else if (t < 27.06) {  // naik sedikit, merosot, dua kali
    vis(k, mu, rt);
    const y = t < 23.9 ? 1.9 * ease(seg(t, 23.0, 23.85)) : t < 24.8 ? 1.9 * (1 - Math.pow(seg(t, 23.98, 24.42), 2)) : t < 26.0 ? 2.7 * ease(seg(t, 24.8, 25.95)) : 2.7 * (1 - Math.pow(seg(t, 26.08, 26.6), 2));
    const slide = (t >= 23.95 && t < 24.6) || (t >= 26.05 && t < 26.8);
    climb(k, y, t, {face: slide ? 'shock' : 'smirk', hp: slide ? -.2 : -.1, hop: 0}, slide ? 0 : t * 11);
    setPose(mu, {x: -1.15, z: PZ + .3, yaw: .7, face: slide ? 'laugh' : 'grin', hl: [-.3, .1, 1.0], hr_: [.3, .1, 1.0], hp: -.2}, t);
    setPose(rt, {x: 1.9, z: PZ - .1, yaw: -.6, face: slide ? 'laugh' : 'smirk', hr_: [.6, slide ? .6 : -1.2, .5], hp: -.15}, t);
    for (const [at] of [[24.38], [26.56]]) if (t >= at && t < at + .5) U.dust.forEach((o, i) => { const g = (t - at) / .5, an = i / U.dust.length * 6.283; o.visible = true; o.position.set(.45 + Math.cos(an) * g * 1.1, .12 + g * .25, PZ + .2 + Math.sin(an) * g * .8); o.scale.setScalar(.45 * (1 - g) + .1); });
    if (slide) pop(U.bang, t < 25 ? 24.0 : 26.1, t < 25 ? 24.75 : 27.0, V(1.35, y + 2.2, PZ + .4), .5);
    shot(22.95, 27.06, [2.2, 2.3, 4.0], [0, 1.9, PZ], [-1.0, 1.9, 3.3], [.1, 2.1, PZ], 46);
  } else if (t < 32.02) {  // pantang menyerah, sampai puncak
    vis(k, mu); const u = seg(t, 27.3, 31.6), y = lerp(0, PH - 2.1, u * .85 + .15 * ease(u));
    climb(k, y, t, {face: u < .9 ? 'rage' : 'laugh', hp: -.16}, t * 9); if (u < .9) sweat(k);
    setPose(mu, {x: -1.15, z: PZ + .3, yaw: .7, face: 'laugh', hl: [-.6, 1.0, .3], hr_: [.6, 1.0, .3], hp: -.3, hop: .12 * Math.abs(Math.sin(t * 9))}, t);
    cam = V(lerp(2.6, 1.9, u), y + lerp(2.6, 2.3, u), lerp(2.6, 3.0, u)); look = V(.25, y + 1.4, PZ); fov = 50;
  } else if (t < 35.25) {  // di puncak, lalu melihat ke bawah
    vis(k); const y = PH - 2.1, down = t >= 33.7, b = Math.abs(Math.sin(t * 8));
    climb(k, y, t, down ? {face: 'shock', hp: .38, hy: .15} : {face: 'laugh', wr: 0, hr_: [.9, .8 + .25 * b, .45], hp: -.1});
    if (!down) { spark(hw(k), 9, .9, .24); shot(32.02, 33.7, [.4, PH + .2, 3.6], [.4, PH - .7, PZ], [1.1, PH, 3.0], [.45, PH - .7, PZ], 46); }
    else { shot(33.7, 35.25, [1.0, PH - .4, .5], [.5, PH - .75, PZ], [.9, PH - .5, -.2], [.5, PH - .75, PZ], 42); pop(U.bang, 34.2, 35.2, hw(k).add(V(-.55, .55, 0)), .35); }
  } else if (t < 37.21) {  // tinggi sekali
    vis(k, mu, rt, a); const y = PH - 2.1;
    setPose(mu, {x: -1.4, z: PZ + .9, yaw: .5, face: 'grin', hp: -.55, hr_: [.6, 1.0, .5]}, t); setPose(rt, {x: 1.7, z: PZ + .6, yaw: -.5, face: 'smirk', hp: -.55}, t); setPose(a, {x: .2, z: PZ + 2.4, yaw: 0, face: 'shock', hp: -.6}, t);
    const s = {face: 'sad', hp: .2}; mouth('kabayan', s, t); climb(k, y, t, {...s, face: s.talk ? 'shock' : 'sad'}); tone(k, '#9ab8e8', .5); sweat(k);
    if (t < 36.2) { const u = seg(t, 35.25, 36.2); cam = V(1.15, PH + lerp(1.4, 1.9, u), PZ - 1.0); look = V(0, lerp(2.0, 0, u), PZ + 1.0); fov = 62; }
    else shot(36.2, 37.21, [1.3, PH - .5, -.1], [.45, PH - .8, PZ], [.9, PH - .65, -.7], [.5, PH - .75, PZ], 40);
  } else if (t < 41.78) {  // cuma memeluk pinang sampai sore
    vis(k); const y = PH - 2.1; climb(k, y, t, {face: 'sad', hp: .25, side: .22, hr: .3, sway: .012 * Math.sin(t * 30)}); tone(k, '#9ab8e8', .4);
    const u = seg(t, 37.21, 41.78); cam = V(lerp(.6, 2.4, u), PH + lerp(-.6, -.2, u), lerp(2.0, 5.6, u)); look = V(.5, PH - lerp(.7, .9, u), PZ); fov = 48;
  } else if (t < 44.23) {  // Iteung berteriak
    vis(it, a); const b = Math.abs(Math.sin(t * 10));
    const s = {x: -.7, z: .2, yaw: .5, face: 'shout', hp: -.45, lean: -.1, hl: [-.05, .2, .95], hr_: [.05, .2, .95], hop: .03 * b}; mouth('iteung', s, t); s.face = s.talk ? 'laugh' : 'grin'; setPose(it, s, t);
    setPose(a, {x: 1.5, z: -.4, yaw: -.4, face: 'grin', hr_: [.2, -.8, .9], hp: -.3}, t);
    shot(41.78, 44.23, [-.2, 1.5, 4.9], [-.45, 1.9, 0], [-.5, 1.25, 3.9], [-.55, 2.1, 0], 46);
  } else if (t < 48.29) {  // sroooot! langsung makan
    if (t < 45.15) { vis(k); const u = seg(t, 44.3, 44.95), y = (PH - 2.1) * (1 - u * u); climb(k, y, t, {face: 'laugh', hp: -.2});
      cam = V(2.6, lerp(PH - .4, 2.2, ease(u)), 3.4); look = V(.25, y + 1.0, PZ); fov = 52;
      if (t > 44.92) U.dust.forEach((o, i) => { const g = seg(t, 44.92, 45.3), an = i / U.dust.length * 6.283; o.visible = true; o.position.set(.45 + Math.cos(an) * (.45 + g * 1.0), .15 + g * .3, PZ + .2 + Math.sin(an) * g); o.scale.setScalar(.55 * (1 - g) + .12); }); }
    else { const chew = Math.abs(Math.sin(t * 9));
      const q = mat_({k: {x: TIKAR.x + .1, z: TIKAR.z - .15, yaw: -.05, face: chew > .6 ? 'laugh' : 'grin', hr_: [-.05, -.75 + .45 * chew, 1.0], hl: [-.15, -1.1, .95], hp: .16 - .12 * chew, lean: .16, squash: .03 * chew},
        a: {x: TIKAR.x - 1.05, face: 'shock', yaw: .55, hy: .3}, it: {x: TIKAR.x + 1.25, face: 'laugh', yaw: -.4}, em: {x: TIKAR.x - 2.0, face: 'smirk'}});
      seated(q, t); U.bite.visible = true; U.bite.position.copy(k.hand(1)).add(V(0, .06, .08));
      shot(45.15, 48.29, [TIKAR.x + 1.3, 2.3, 7.0], [TIKAR.x - .2, .9, .8], [TIKAR.x + .5, 1.6, 5.0], [TIKAR.x, 1.0, .9], 45);
      pop(U.bang, 45.2, 46.2, hw(k).add(V(.7, .55, 0)), .35); }
  } else if (t < 50.32) {  // Abah melotot
    const q = mat_({a: {x: TIKAR.x - .75, yaw: .5, face: 'rage', hr_: [-.7, 1.1, .7], hy: .25, lean: .1}, k: {x: TIKAR.x + .55, yaw: -.3, face: 'grin', hr_: [-.1, -.6, 1.0]}, it: {x: TIKAR.x + 1.6, face: 'grin', hy: -.3}, em: {x: TIKAR.x - 1.8, face: 'smirk', hy: .4}});
    mouth('abah', q.a, t); if (q.a.talk) q.a.face = 'shout'; seated(q, t); tone(a, '#ff5a40', .45);
    shot(48.29, 50.32, [TIKAR.x - 1.2, 1.5, 5.4], [TIKAR.x - .55, 1.3, .8], [TIKAR.x - .9, 1.35, 4.1], [TIKAR.x - .7, 1.4, .8], 43);
    pop(U.q, 49.4, 50.3, hw(a).add(V(-.55, .55, 0)), .4);
  } else {                 // kipas sementara, lalu penutup
    const wave = Math.sin(t * 7.5), end = t >= 57.6, take = seg(t, 50.9, 51.5);
    const q = mat_({a: {x: TIKAR.x - .75, yaw: .5, face: end ? 'laugh' : t < 52.8 ? 'shock' : 'smirk', hr: .06 * wave},
      k: {x: TIKAR.x + .55, yaw: -.42, face: end ? 'laugh' : 'grin', hr_: take < 1 ? [.6, -1.1, .9] : [-.6 + .2 * wave, -.25 + .3 * wave, .95], hl: t > 55.4 ? [-.1, -.8 + .4 * Math.abs(Math.sin(t * 8)), 1.0] : [-.3, -1.1, .8]},
      it: {x: TIKAR.x + 1.7, face: t > 54 ? 'laugh' : 'grin', hy: -.3}, em: {x: TIKAR.x - 1.9, face: end || t > 55.5 ? 'laugh' : 'grin', hy: .35}});
    if (end) for (const key in q) q[key].hop = .08 * Math.abs(Math.sin(t * 10 + key.length));
    mouth('kabayan', q.k, t); seated(q, t);
    U.leaf.visible = true;
    if (take < 1) { U.leaf.position.set(TIKAR.x + 1.25, .12, TIKAR.z + .5).lerp(k.hand(1), ease(take)); U.leaf.rotation.set(-1.4 * (1 - take), 0, .5); }
    else { U.leaf.position.copy(k.hand(1)).add(V(0, -.05, .06)); U.leaf.rotation.set(0, -.3, .75 + .35 * wave); }
    if (t < 52.85) shot(50.32, 52.85, [TIKAR.x + 1.1, 1.8, 7.0], [TIKAR.x, 1.15, .8], [TIKAR.x + .4, 1.6, 5.8], [TIKAR.x - .1, 1.2, .8], 45);
    else if (!end) shot(52.85, 57.6, [TIKAR.x + 1.5, 1.45, 4.6], [TIKAR.x + .2, 1.2, .8], [TIKAR.x - .3, 1.7, 6.2], [TIKAR.x - .1, 1.15, .8], 45);
    else { shot(57.6, 59.2, [TIKAR.x + 1.0, 2.6, 8.6], [TIKAR.x - .8, 1.6, -.5], [TIKAR.x + 2.0, 6.0, 14.5], [.4, 3.6, -3], 50);
      U.confetti.forEach((o, i) => { const u = (t * .55 + rnd(i)) % 1; o.visible = true; o.position.set(-3 + rnd(i + 1) * 9 + Math.sin(t * 3 + i) * .2, 6 - u * 5.8, -1 + rnd(i + 2) * 4); o.rotation.set(t * 4 + i, t * 3, i); }); }
  }

  // guncangan kamera saat jatuh
  for (const [at, amp] of [[24.42, .09], [26.6, .11], [44.95, .14]]) if (t > at && t < at + .4) { const f = 1 - (t - at) / .4; cam.x += Math.sin(t * 70) * amp * f; cam.y += Math.cos(t * 60) * amp * f; }
  cam.x += .012 * Math.sin(t * 1.3); cam.y += .008 * Math.sin(t);
  camera.fov = fov; camera.position.copy(cam); camera.lookAt(look); camera.updateProjectionMatrix();
  sun.position.set(-7, 15, 10); sun.target.position.set(look.x, look.y > 4 ? look.y : 0, Math.max(look.z, -9)); sun.position.add(sun.target.position);
  updateCrowd(cam, t, cheer, new THREE.Color('#ffffff').lerp(new THREE.Color('#e0a890'), dusk));
  post(scene, camera, cam.distanceTo(look), 1.13);
  const g2 = OUT.getContext('2d'); g2.filter = 'contrast(1.05)'; g2.drawImage(renderer.domElement, 0, 0); g2.filter = 'none';
  const vg = g2.createRadialGradient(W / 2, H * .46, H * .28, W / 2, H * .5, H * .66); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,12,24,.28)'); g2.fillStyle = vg; g2.fillRect(0, 0, W, H);
  return OUT.toDataURL('image/jpeg', .94);
};

window.boot = async env => {
  ENV = env || [];
  CR.meta = await (await fetch('assets/crowd/crowd.json')).json();
  for (let i = 0; i < CR.meta.foot.length; i++) { const t = new THREE.Texture(await img(`assets/crowd/c${String(i).padStart(2, '0')}.png`)); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8; CR.tex.push(t); }
  SOFT = canvasTex(8, 8, () => {});
  SOFT = canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 3, 32, 32, 31); r.addColorStop(0, 'rgba(30,16,4,.45)'); r.addColorStop(1, 'rgba(30,16,4,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  buildWorld(); buildCrowd(); post = makePost(renderer, W, H);
  { const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), U.sky)); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, .1, 100).texture; }
  U.kab = await Actor.make('hand2', 1.68, 2); U.abah = await Actor.make('x31', 1.74, 5); U.iteung = await Actor.make('iteung', 1.6, 7); U.emak = await Actor.make('emak', 1.58, 11); U.rt = await Actor.make('buyer', 1.72, 9); U.udin = await Actor.make('hand3', 1.7, 3);
  accessories(); extraAccessories();
  const sym = ch => { const o = new THREE.Sprite(new THREE.SpriteMaterial({map: canvasTex(128, 128, g => { g.font = '900 112px sans-serif'; g.textAlign = 'center'; g.lineWidth = 14; g.strokeStyle = INK; g.strokeText(ch, 64, 106); g.fillStyle = '#ffd83c'; g.fillText(ch, 64, 106); }), depthTest: false, fog: false})); scene.add(o); o.layers.set(1); return o; };
  U.bite = ball(.09, mat('#fffbe8', {emissive: '#5a5a40'}), scene, 0, 0, 0, 1.2, .9, 1);
  U.q = sym('?'); U.bang = sym('!!'); U.stars = Array.from({length: 12}, () => sym('\u2726'));
  U.drops = Array.from({length: 4}, () => { const o = mesh(new THREE.SphereGeometry(.055, 10, 8), new THREE.MeshBasicMaterial({color: '#8ad8ff'}), scene, 0, 0, 0, false); o.scale.set(.8, 1.4, .8); o.layers.set(1); return o; });
  U.dust = Array.from({length: 14}, () => ball(.3, new THREE.MeshBasicMaterial({color: '#e8cfa8', transparent: true, opacity: .75}), scene, 0, 0, 0));
  U.confetti = Array.from({length: 90}, (_, i) => mesh(new THREE.PlaneGeometry(.12, .08), new THREE.MeshBasicMaterial({color: ['#d8242c', '#ffffff', '#ffd23c'][i % 3], side: THREE.DoubleSide}), scene, 0, 0, 0, false));
};
window.ready = true;
