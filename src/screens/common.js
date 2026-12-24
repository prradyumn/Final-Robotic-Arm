import * as THREE from 'three';
import gsap from 'gsap';
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const deg = (r) => (r * 180) / Math.PI;
export const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Two-link inverse kinematics in the arm's side plane, elbow up. Returns degrees or null if out of reach.
export function ik(L1, L2, x, y, up = true) {
  const d = Math.hypot(x, y);
  const c = (d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2);
  if (c > 1 || c < -1) return null;
  const t2 = (up ? -1 : 1) * Math.acos(c);
  const t1 = Math.atan2(y, x) - Math.atan2(L2 * Math.sin(t2), L1 + L2 * Math.cos(t2));
  return { shoulder: deg(t1), elbow: deg(t2) };
}
// A promise you can resolve from outside.
export function signal() { let resolve; const p = new Promise((r) => (resolve = r)); p.resolve = resolve; return p; }
// Small 3D props.
export function inhaler() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.6, 24), new THREE.MeshPhysicalMaterial({ color: 0x5bb8f0, roughness: 0.4, clearcoat: 0.6 }));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.5, 24), new THREE.MeshPhysicalMaterial({ color: 0xf0644a, roughness: 0.4 }));
  cap.position.y = 1.0; g.add(body, cap); return g;
}
// A painted cross on white, for medicine crates and the clinic sign.
let _cross = null;
function crossTex() {
  if (_cross) return _cross;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#fff8ec'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#e0392a'; g.fillRect(24, 10, 16, 44); g.fillRect(10, 24, 44, 16);
  _cross = new THREE.CanvasTexture(c); _cross.colorSpace = THREE.SRGBColorSpace; return _cross;
}
const wood = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
// A wooden medicine crate: planked body, dark corner battens, a red-cross label.
export function crate(size = 2.2) {
  const g = new THREE.Group(), h = size * 0.8;
  g.add(new THREE.Mesh(new THREE.BoxGeometry(size, h, size), wood(0xb07a42)));
  const bat = wood(0x5c3a1e);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, h + 0.04, 0.22), bat); b.position.set(x * (size / 2 - 0.08), 0, z * (size / 2 - 0.08)); g.add(b); }
  for (const y of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(size + 0.04, 0.2, size + 0.04), bat); b.position.y = y * (h / 2 - 0.1); g.add(b); }
  const label = new THREE.Mesh(new THREE.PlaneGeometry(size * 0.5, size * 0.5), new THREE.MeshStandardMaterial({ map: crossTex(), roughness: 0.7 }));
  label.position.z = size / 2 + 0.02; g.add(label);
  return g;
}
// The fallen market stall Anaya is trapped under (S4). Local units: Anaya's cut-out is 6.5 tall with her feet at
// the origin and her picture in the z = 0 plane; scale the group for the street (92 cm girl → ×14.15).
// The roof slab lies from a broken pole on the left (high) down onto a tipped crate on the right, pressing over
// her back; her face stays clear under its left end, and the striped awning hangs behind her as the dark inside.
// Story shots only (the street): the bench task shows Anaya alone (Prady, 24 Dec). deep: real depth; else thin
// cut-out layers (unused for now; on a bench keep it within ~17 cm of the shoulder, clear of Mk1's 20 cm tip).
let _stripe = null, _plank = null;
function stallTex() {
  if (_stripe) return [_stripe, _plank];
  const a = document.createElement('canvas'); a.width = 64; a.height = 4;
  const x = a.getContext('2d'); x.fillStyle = '#efe2c6'; x.fillRect(0, 0, 64, 4); x.fillStyle = '#d2412f'; x.fillRect(0, 0, 32, 4);
  _stripe = new THREE.CanvasTexture(a); _stripe.wrapS = _stripe.wrapT = THREE.RepeatWrapping; _stripe.colorSpace = THREE.SRGBColorSpace;
  const b = document.createElement('canvas'); b.width = 128; b.height = 32;
  const y = b.getContext('2d'); y.fillStyle = '#8a5a32'; y.fillRect(0, 0, 128, 32);
  for (let i = 0; i < 4; i++) { y.fillStyle = ['#94633a', '#7d5130', '#9a6a40', '#83562f'][i]; y.fillRect(0, i * 8 + 1, 128, 6); }
  y.fillStyle = '#3d2614'; for (let i = 0; i < 5; i++) y.fillRect(0, i * 8, 128, 1.2);
  y.fillRect(40, 0, 2, 32); y.fillRect(97, 0, 2, 32);   // nails / butt joints
  _plank = new THREE.CanvasTexture(b); _plank.colorSpace = THREE.SRGBColorSpace;
  return [_stripe, _plank];
}
export function fallenStall({ deep = false } = {}) {
  const g = new THREE.Group(), [stripe, plank] = stallTex();
  const D = (thin, real) => (deep ? real : thin);
  // the awning hanging behind her: the dark inside of the stall
  const sh = new THREE.Shape([new THREE.Vector2(-2.9, 0), new THREE.Vector2(-2.9, 7.9), new THREE.Vector2(5.4, 2.9), new THREE.Vector2(5.4, 0)]);
  const cloth = new THREE.MeshStandardMaterial({ map: stripe, color: 0x6f6470, roughness: 0.95, side: THREE.DoubleSide });
  const back = new THREE.Mesh(new THREE.ShapeGeometry(sh), cloth);
  back.geometry.attributes.uv.array.forEach((v, i, arr) => { arr[i] = v * (i % 2 ? 0.25 : 0.55); });   // stripes ~1.8 units apart
  back.position.z = D(-1.9, -2.6); g.add(back);
  // the broken pole that still props the left end up
  const poleM = new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.85 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 8.3, 10), poleM);
  pole.position.set(-3.2, 4.1, D(0.8, 1.2)); pole.rotation.z = -0.05; g.add(pole);
  const tipP = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.7, 6), poleM); tipP.position.set(-3.0, 8.5, pole.position.z); tipP.rotation.z = -0.5; g.add(tipP);   // splintered top
  // the tipped crate on the right that the slab came down on
  const cr = new THREE.Group(), cw = D(0.3, 2.6);
  const crM = new THREE.MeshStandardMaterial({ color: 0xa9733f, roughness: 0.85 }), bat = new THREE.MeshStandardMaterial({ color: 0x5c3a1e, roughness: 0.9 });
  cr.add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.7, cw), crM));
  for (const yy of [-0.95, 0, 0.95]) { const s = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.14, cw + 0.02), bat); s.position.y = yy; cr.add(s); }
  cr.position.set(4.6, 1.3, D(0.75, 0.4)); cr.rotation.z = -0.12; g.add(cr);
  // the roof slab: planks, the awning still nailed on top, pressing down over her back
  const a0 = new THREE.Vector2(-3.3, 8.7), a1 = new THREE.Vector2(5.7, 3.2), mid = a0.clone().add(a1).multiplyScalar(0.5), len = a0.distanceTo(a1) + 0.4;
  const slab = new THREE.Group();
  const sd = D(0.3, 4);
  const planks = new THREE.Mesh(new THREE.BoxGeometry(len, 0.7, sd), [0, 0, 0, 0, 0, 0].map(() => new THREE.MeshStandardMaterial({ map: plank, roughness: 0.85 })));
  const topCloth = new THREE.Mesh(new THREE.BoxGeometry(len + 0.3, 0.32, sd + 0.1), new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.9 }));
  topCloth.position.y = 0.48; topCloth.material.map = stripe.clone(); topCloth.material.map.repeat.set(len / 1.8, 1); topCloth.material.map.needsUpdate = true;
  const flap = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.6), cloth.clone()); flap.material.map = stripe.clone(); flap.material.map.repeat.set(1.2, 1); flap.material.map.needsUpdate = true; flap.material.color.set(0xd8cfc8);
  flap.position.set(len / 2 - 0.4, -0.9, sd / 2 + 0.02); flap.rotation.z = 0.35;   // a torn corner of awning hanging off the low end
  slab.add(planks, topCloth, flap);
  slab.position.set(mid.x, mid.y, D(0.85, -0.5)); slab.rotation.z = Math.atan2(a1.y - a0.y, a1.x - a0.x);
  g.add(slab);
  // a few tomatoes and onions spilled on the ground in front
  const veg = [[-1.9, 0.3, 0xd23a2a], [-1.3, 0.26, 0xc8452c], [-4.2, 0.28, 0x9a4a7a], [6.6, 0.3, 0xd23a2a]];
  for (const [vx, r, c] of veg) { const v = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 })); v.position.set(vx, r, D(0.95, 1.8)); g.add(v); }
  g.userData.slab = slab;
  // the vendor lifts it: the roof swings up on the pole and the crate rocks back
  g.userData.lift = (dur = 1.2, onUpdate) => {
    gsap.to(slab.rotation, { z: slab.rotation.z + 0.42, duration: dur, ease: 'power2.out', onUpdate });
    gsap.to(slab.position, { y: slab.position.y + 2.2, x: slab.position.x - 0.6, duration: dur, ease: 'power2.out' });
    gsap.to(cr.rotation, { z: 0, duration: dur * 0.8, ease: 'back.out(2)' });
  };
  return g;
}
// A short steel I-beam: the beam that pinned the rickshaw driver.
export function ibeam(len = 3, hgt = 2.2, w = 1.8) {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x8f96a3, metalness: 0.8, roughness: 0.45 });
  const fl = new THREE.BoxGeometry(len, 0.3, w);
  const top = new THREE.Mesh(fl, m); top.position.y = hgt / 2 - 0.15;
  const bot = new THREE.Mesh(fl, m); bot.position.y = -hgt / 2 + 0.15;
  const web = new THREE.Mesh(new THREE.BoxGeometry(len, hgt - 0.6, 0.3), m);
  const rust = new THREE.Mesh(new THREE.BoxGeometry(len * 0.4, 0.31, w * 0.6), new THREE.MeshStandardMaterial({ color: 0x7a4a2c, roughness: 0.9 }));
  rust.position.set(len * 0.15, hgt / 2 - 0.14, 0.1);
  g.add(top, bot, web, rust);
  return g;
}
// The roadside clinic: plaster walls, a teal roof slab, a red-cross sign and a door.
export function clinic(w, hgt, d) {
  const g = new THREE.Group();
  const walls = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), new THREE.MeshStandardMaterial({ color: 0xe3d5bd, roughness: 0.9 }));
  walls.position.y = hgt / 2;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.5, d + 0.8), new THREE.MeshStandardMaterial({ color: 0x1fa898, roughness: 0.6 }));
  roof.position.y = hgt + 0.25;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshStandardMaterial({ map: crossTex(), roughness: 0.6 }));
  sign.position.set(0, hgt * 0.68, d / 2 + 0.02);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3, 0.2), new THREE.MeshStandardMaterial({ color: 0x137a6e, roughness: 0.6 }));
  door.position.set(0, 1.5, d / 2 + 0.05);
  g.add(walls, roof, sign, door);
  return g;
}
export function block(w, hgt, d, color) { return new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), new THREE.MeshStandardMaterial({ color, roughness: 0.8 })); }
