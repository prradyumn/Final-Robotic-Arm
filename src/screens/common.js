import * as THREE from 'three';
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
