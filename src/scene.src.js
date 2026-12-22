// 첫 화면의 3D 공사 현장. 모양은 모두 코드로 만들고 바깥 모델 파일은 쓰지 않는다.
// 고친 뒤에는 src 폴더에서 npm install, npm run build 를 실행한다. 결과는 www/scene.js 이다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const { Group, Mesh, Vector3, Color } = THREE;
const C = { crane: 0xf2b01e, teal: 0x0f6a68, deep: 0x123c44, cream: 0xf1ead9, concrete: 0xb9b6ad, dirt: 0xb08a5e, steel: 0x8d979b, dark: 0x23292c, orange: 0xe8662a, wood: 0xc79a5f, plank: 0xd8b27a };
const W = 7, D = 5.2, FH = 1.55;   // 짓는 건물의 너비, 깊이, 한 층 높이

// floors: 층수, wall: 벽돌 색, front: 1층 간판 글자. 비우면 가게 없이 짓는다.
export function start(canvas, { sign = '', still = false, onLost, cover = () => 0, above = () => 0, floors = 4, wall = '#b9654a', front = '1층 상가' } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(27, 1, 1, 160); scene.fog = new THREE.Fog(0xe6e3d6, 40, 92);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.05).texture; scene.environmentIntensity = 0.3; pm.dispose();
  const small = Math.min(innerWidth, innerHeight) < 600;
  let seed = 11; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* 도구 */
  const mats = new Map();
  const mat = (color, rough = 0.85, extra) => { const k = color + '/' + rough + JSON.stringify(extra || 0); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra })); return mats.get(k); };
  const M = (m) => (m && m.isMaterial ? m : mat(m));
  const world = new Group(); scene.add(world);
  const add = (g, m, x, y, z, p = world, cast = true) => { const o = new Mesh(g, M(m)); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; p.add(o); return o; };
  const tiled = new Set();   // 벽돌처럼 무늬 크기가 일정해야 하는 재질
  const box = (w, h, d, m, x, y, z, p, cast) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (tiled.has(m)) { const a = g.attributes, u = a.uv; for (let i = 0; i < u.count; i++) { const X = a.position.getX(i), Y = a.position.getY(i), Z = a.position.getZ(i); if (Math.abs(a.normal.getX(i)) > 0.5) u.setXY(i, Z, Y); else if (Math.abs(a.normal.getY(i)) > 0.5) u.setXY(i, X, Z); else u.setXY(i, X, Y); } }
    return add(g, m, x, y, z, p, cast);
  };
  const soft = (w, h, d, m, x, y, z, p, r = 0.05) => add(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m, x, y, z, p);
  const tube = (r, h, m, x, y, z, p, n = 14, r2 = r) => add(new THREE.CylinderGeometry(r2, r, h, n), m, x, y, z, p);
  const UP = new Vector3(0, 1, 0);
  const bar = (a, b, t, m, p, cast = true) => { const d = b.clone().sub(a), o = box(t, d.length(), t, m, 0, 0, 0, p, cast); o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(UP, d.normalize()); return o; };
  const v = (x, y, z) => new Vector3(x, y, z);
  const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const board = (w, h, bg, ink, lines, px = 256) => new THREE.MeshStandardMaterial({ roughness: 0.7, map: paint(Math.round(w * px), Math.round(h * px), (g, cw, ch) => { g.fillStyle = bg; g.fillRect(0, 0, cw, ch); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [t, y, s, c] of lines) { if (c) g.fillStyle = c; g.font = `900 ${s * ch}px "Gothic A1","Pretendard Variable",sans-serif`; g.fillText(t, cw / 2, y * ch, cw * 0.92); } }) });
  const glowMap = paint(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.4)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });

  // 밤에 켜지는 것
  const nights = [];
  const lit = (color, day, power) => { const m = new THREE.MeshStandardMaterial({ color: day, emissive: color, emissiveIntensity: 0, roughness: 0.25, metalness: 0.1 }); nights.push((n) => { m.emissiveIntensity = power * n; }); return m; };
  const halo = (x, y, z, size, color, p = world, k = 0.6) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false })); s.position.set(x, y, z); s.scale.setScalar(size); p.add(s); nights.push((n) => { s.material.opacity = k * n; s.visible = n > 0.01; }); };
  const lightAt = (x, y, z, color, power, far) => { const l = new THREE.PointLight(color, 0, far, 1.5); l.position.set(x, y, z); scene.add(l); nights.push((n) => { l.intensity = power * n; }); };

  // 공사 단계에 따라 나타나고 사라지는 것. a 에서 나타나 b 에서 사라진다. from 은 들어오는 방향
  const parts = [];
  const part = (a, b = 99, from = [0, 0, 0], at = [0, 0, 0]) => { const g = new Group(); g.position.set(...at); world.add(g); parts.push({ g, a, b, from, at, pop: !from[0] && !from[1] && !from[2] }); return g; };

  /* 하늘과 빛 */
  const sky = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { n: { value: 0 } }, vertexShader: 'varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying float h;uniform float n;vec3 g(vec3 a,vec3 b,vec3 c){return h<.16?mix(a,b,smoothstep(-.1,.16,h)):mix(b,c,smoothstep(.16,.62,h));}void main(){vec3 d=g(vec3(.95,.90,.80),vec3(.70,.84,.87),vec3(.33,.60,.72)),k=g(vec3(.33,.26,.34),vec3(.13,.18,.30),vec3(.03,.06,.13));gl_FragColor=vec4(mix(d,k,n),1.);}' });
  const dome = new Mesh(new THREE.SphereGeometry(110, 32, 20), sky); dome.frustumCulled = false; scene.add(dome);
  const hemi = new THREE.HemisphereLight(0xdcecf2, 0xa88c68, 1.7), sun = new THREE.DirectionalLight(0xfff0d2, 3); scene.add(hemi, sun, sun.target);
  sun.position.set(13, 21, 13); sun.castShadow = true; sun.shadow.mapSize.set(small ? 1536 : 3072, small ? 1536 : 3072); sun.shadow.radius = 3; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.035; Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -14, near: 1, far: 60 });

  /* 땅: 터를 판 자리는 뚫어 둔다 */
  const speck = (base, n, a) => paint(512, 512, (g) => { g.fillStyle = base; g.fillRect(0, 0, 512, 512); for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${R() > 0.5 ? '255,240,210' : '60,35,15'},${R() * a})`; const s = 1 + R() * 5; g.beginPath(); g.ellipse(R() * 512, R() * 512, s * 1.6, s, R() * 3, 0, 7); g.fill(); } });
  const tile = (t, r) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(r, r); return t; };
  const dirt = new THREE.MeshStandardMaterial({ map: tile(speck('#b38d62', 2600, 0.16), 0.16), roughness: 1 }), clay = new THREE.MeshStandardMaterial({ map: tile(speck('#94683f', 2600, 0.2), 0.25), roughness: 1 });
  const flat = (shape, m, y) => { const o = add(new THREE.ShapeGeometry(shape), m, 0, y, 0, world, false); o.rotation.x = -Math.PI / 2; return o; };
  const rect = (x0, x1, z0, z1) => { const s = new THREE.Shape(); s.moveTo(x0, -z1).lineTo(x1, -z1).lineTo(x1, -z0).lineTo(x0, -z0).closePath(); return s; };
  const land = rect(-70, 70, -70, 70); land.holes.push(rect(-9, 8.6, -7, 5.4)); flat(land, 0xa9b48b, -0.02);
  const lot = rect(-9, 8.6, -7, 5.4); lot.holes.push(rect(-4, 4, -3.1, 3.1)); flat(lot, dirt, 0);
  const asphalt = mat(0x5c6165, 0.95), walk = mat(0xcfc9bc, 0.95), white = mat(0xf4f1e8, 0.8);
  box(140, 0.04, 5, asphalt, 0, 0, 9.3, world, false); box(4.6, 0.04, 78, asphalt, 12.6, 0, -32, world, false);
  soft(140, 0.14, 1.2, walk, 0, 0.03, 6.1, world, 0.03); soft(1.3, 0.14, 62, walk, 9.5, 0.03, -25.6, world, 0.03); soft(140, 0.14, 1.4, walk, 0, 0.03, 12.6, world, 0.03);
  for (let i = -14; i < 15; i++) if (i !== 5) box(1.3, 0.01, 0.1, white, i * 2.5, 0.03, 9.3, world, false);
  for (let i = 0; i < 6; i++) box(0.34, 0.012, 2, white, 10.9 + i * 0.66, 0.03, 7.9, world, false);
  for (let i = 0; i < 9; i++) box(0.09, 0.012, 1.2, white, 12.6, 0.03, 4 - i * 2.6, world, false);
  // 바퀴 자국
  for (const z of [3.9, 4.6]) for (let i = 0; i < 46; i++) box(0.12, 0.012, 0.24, 0x8d6a45, -5.6 + i * 0.25, 0.006, z, world, false);

  /* 터 파기 */
  const pit = part(-1, 0.14, [0, -0.01, 0]);
  box(8, 0.1, 6.2, clay, 0, -1.62, 0, pit, false);
  for (const s of [-1, 1]) { box(8, 1.6, 0.08, clay, 0, -0.82, s * 3.1, pit, false); box(0.08, 1.6, 6.2, clay, s * 4, -0.82, 0, pit, false); }
  for (let i = 0; i <= 10; i++) for (const s of [-1, 1]) { box(0.1, 1.95, 0.12, C.steel, -4 + i * 0.8, -0.62, s * 3.02, pit); }
  for (let i = 1; i < 8; i++) for (const s of [-1, 1]) box(0.12, 1.95, 0.1, C.steel, s * 3.92, -0.62, -3.1 + i * 0.78, pit);
  for (let j = 0; j < 6; j++) { for (const s of [-1, 1]) { box(8, 0.2, 0.05, j % 2 ? C.wood : 0xb98c52, 0, -1.4 + j * 0.24, s * 3.06, pit, false); box(0.05, 0.2, 6.2, j % 2 ? C.wood : 0xb98c52, s * 3.96, -1.4 + j * 0.24, 0, pit, false); } }
  const rust = mat(0x9a5530, 0.7, { metalness: 0.3 });
  for (let i = 0; i < 27; i++) box(0.035, 0.035, 5.6, rust, -3.7 + i * 0.22, -1.44, 0, pit); for (let i = 0; i < 25; i++) box(6, 0.035, 0.035, rust, -0.85, -1.4, -2.75 + i * 0.23, pit);
  for (const x of [-3.1, -1, 1.1]) for (const z of [-2.1, 0, 2.1]) for (let k = 0; k < 6; k++) box(0.035, 1.5, 0.035, rust, x + (k % 3 - 1) * 0.13, -0.75, z + (k < 3 ? 0.12 : -0.12), pit);
  // 사다리와 난간
  for (const s of [-0.16, 0.16]) { const l = box(0.05, 2.3, 0.05, C.crane, -2.2 + s, -0.55, 2.75, pit); l.rotation.x = 0.16; } for (let i = 0; i < 8; i++) box(0.32, 0.035, 0.04, C.crane, -2.2, -1.45 + i * 0.27, 2.9 - i * 0.043, pit);
  for (const [x0, z0, x1, z1] of [[-4.25, 3.35, -2.6, 3.35], [-1.8, 3.35, 3, 3.35], [-4.25, -3.35, -4.25, 3.35], [-4.25, -3.35, 4.25, -3.35]]) { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.1); for (let i = 0; i <= n; i++) box(0.05, 0.6, 0.05, C.orange, x0 + (x1 - x0) * i / n, 0.3, z0 + (z1 - z0) * i / n, pit); for (const y of [0.32, 0.58]) bar(v(x0, y, z0), v(x1, y, z1), 0.035, C.cream, pit); }

  /* 뼈대: 층마다 기둥, 보, 바닥 */
  const conc = new THREE.MeshStandardMaterial({ map: tile(speck('#bdbab1', 1300, 0.07), 0.3), roughness: 0.95 }), Y = (i) => 0.12 + i * FH;
  const base = part(0.05, 99, [0, -1.7, 0]); box(8, 1.7, 6.2, conc, 0, -0.76, 0, base);
  const px = [-3.2, -1.07, 1.07, 3.2], pz = [-2.3, 0, 2.3];
  for (let i = 0; i < floors; i++) {
    const at = 0.16 + (i / floors) * 0.66, f = part(at, 99, [0, 2.6, 0]), y = Y(i);
    for (const x of px) for (const z of pz) box(0.3, FH - 0.16, 0.3, conc, x, y + (FH - 0.16) / 2, z, f);
    for (const z of pz) box(W - 0.3, 0.22, 0.24, conc, 0, y + FH - 0.26, z, f); for (const x of px) box(0.24, 0.22, D - 0.3, conc, x, y + FH - 0.26, 0, f);
    box(W, 0.17, D, conc, 0, y + FH - 0.085, 0, f); box(1.3, FH, 1.2, conc, -2, y + FH / 2, -1.6, f);
    // 동바리와 난간
    const props = part(at + 0.06, 1.2 + i * 0.12, [0, 0.01, 0]); if (i > 0) for (let a = 0; a < 6; a++) for (let b = 0; b < 3; b++) box(0.05, FH - 0.2, 0.05, a % 2 ? C.crane : C.steel, -2.7 + a * 1.08, y + FH / 2 - 0.1, -1.2 + b * 1.3, props);
    const mess = part(at + 0.12, 1.3 + i * 0.12); for (let k = 0; k < 3; k++) { const x = -2.4 + R() * 4.6, z = 0.6 + R() * 1.4; k === 0 ? soft(0.7, 0.3, 0.45, 0xb9654a, x, y + FH + 0.16, z, mess) : box(1.2, 0.09, 0.36, C.plank, x, y + FH + 0.05, z, mess); }
  }
  const top = Y(floors), tips = part(0.9, 1.16, [0, 0.8, 0]);
  for (const x of px) for (const z of pz) for (let k = 0; k < 6; k++) box(0.032, 0.62, 0.032, rust, x + (k % 3 - 1) * 0.1, top + 0.3, z + (k < 3 ? 0.1 : -0.1), tips);
  for (const x of [px[1], px[2]]) { box(0.36, 0.7, 0.05, C.plank, x, top + 0.35, 2.5, tips); box(0.36, 0.7, 0.05, C.plank, x, top + 0.35, 2.1, tips); box(0.05, 0.7, 0.36, C.plank, x + 0.2, top + 0.35, 2.3, tips); }
  for (let i = 0; i < 12; i++) box(2.6, 0.035, 0.035, rust, 0.3, top + 0.05 + (i % 3) * 0.036, -0.7 + (i / 3 | 0) * 0.05, tips);

  /* 비계와 안전망: 앞쪽과 오른쪽 */
  const pipe = mat(0xa7b0b3, 0.45, { metalness: 0.55 }), net = new THREE.MeshStandardMaterial({ color: 0x1d8a80, transparent: true, opacity: 0.5, roughness: 0.95, side: THREE.DoubleSide, depthWrite: false });
  for (let i = 0; i <= floors; i++) {
    const s = part(0.24 + (i / floors) * 0.68, 2.08 + (floors - i) * 0.07, [0, 1.6, 0]), y0 = i ? Y(i) - 0.1 : 0, h = i === floors ? 0.95 : i ? FH : FH + 0.02, y1 = y0 + h;
    for (const z of [3.05, 3.62]) for (let k = 0; k <= 6; k++) box(0.05, h, 0.05, pipe, -3.75 + k * 1.3, y0 + h / 2, z, s);
    for (const x of [3.98, 4.55]) for (let k = 0; k <= 4; k++) box(0.05, h, 0.05, pipe, x, y0 + h / 2, -2.6 + k * 1.3, s);
    for (const dy of i === floors ? [0.45, 0.85] : [0.5, 0.9]) { box(8.3, 0.04, 0.04, pipe, 0.4, y0 + dy, 3.64, s); box(0.04, 0.04, 6.3, pipe, 4.57, y0 + dy, 0.5, s); }
    if (i < floors) { box(8.3, 0.05, 0.5, C.plank, 0.4, y1 - 0.02, 3.33, s); box(0.5, 0.05, 5.8, C.plank, 4.27, y1 - 0.02, 0.2, s); for (const k of [0, 3]) { bar(v(-3.75 + k * 1.3, y0, 3.67), v(-2.45 + k * 1.3, y1, 3.67), 0.035, C.orange, s); } bar(v(4.6, y0, i % 2 ? 1.3 : -1.3), v(4.6, y1, i % 2 ? 0 : 0), 0.035, C.orange, s); }
    if (i < floors) { const n = part(i < floors - 2 ? 0.66 + i * 0.08 : 1.04 + i * 0.05, 2.06 + (floors - i) * 0.07, [0, 0.01, 0]); const a = add(new THREE.PlaneGeometry(i % 2 ? 5.15 : 7.75, FH - 0.06), net, i % 2 ? 1.45 : 0.15, y0 + FH / 2, 3.7, n, false), b = add(new THREE.PlaneGeometry(6.2, FH - 0.06), net, 4.63, y0 + FH / 2, 0.55, n, false); b.rotation.y = Math.PI / 2; a.receiveShadow = b.receiveShadow = false; }
  }
  const banner = part(1.1, 2.06, [0, -1.2, 0]); add(new THREE.PlaneGeometry(4.4, 1.1), board(4.4, 1.1, '#f6f0e0', '#123c44', [[sign, 0.54, 0.62]]), 0.6, Y(floors - 1) + 0.7, 3.74, banner, false);

  /* 외벽과 창 */
  const brick = new THREE.MeshStandardMaterial({ roughness: 0.9, map: tile(paint(512, 512, (g) => { const c = new Color(wall); g.fillStyle = '#d9cdbb'; g.fillRect(0, 0, 512, 512); for (let y = 0; y < 16; y++) for (let x = -1; x < 8; x++) { const k = c.clone().offsetHSL((R() - 0.5) * 0.02, 0, (R() - 0.5) * 0.09); g.fillStyle = '#' + k.getHexString(); g.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28); } }), 0.55) });
  tiled.add(brick).add(conc);
  const frame = mat(0x20343a, 0.5), stone = mat(0xe6dfcf, 0.85), panes = Array.from({ length: 4 }, (_, i) => lit(0xffc77a, [0x7fa3ab, 0x6d929c, 0x8fb0b4, 0x64868f][i], i === 3 ? 0.03 : 1.1)), shop = lit(0xffc77a, 0xa9b9ae, 1.25);
  const side = (len, holes, i, parent, glassParent, first) => {
    const s = new THREE.Shape(); s.moveTo(-len / 2, 0).lineTo(len / 2, 0).lineTo(len / 2, FH).lineTo(-len / 2, FH).closePath();
    for (const [x, y, w, h] of holes) { const p = new THREE.Path(); p.moveTo(x - w / 2, y).lineTo(x + w / 2, y).lineTo(x + w / 2, y + h).lineTo(x - w / 2, y + h).closePath(); s.holes.push(p); }
    add(new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: false }), brick, 0, 0, 0, parent);
    for (const [x, y, w, h] of holes) {
      box(w, h, 0.03, first ? shop : panes[(R() * 4) | 0], x, y + h / 2, 0.05, glassParent, false); box(w, 0.06, 0.1, frame, x, y + h - 0.03, 0.1, glassParent); box(w, 0.06, 0.1, frame, x, y + 0.03, 0.1, glassParent);
      const n = Math.max(1, Math.round(w / 0.75)); for (let k = 0; k <= n; k++) box(0.055, h, 0.1, frame, x - w / 2 + 0.028 + k * (w - 0.055) / n, y + h / 2, 0.1, glassParent);
      if (!first) { soft(w + 0.18, 0.07, 0.16, stone, x, y - 0.02, 0.25, parent, 0.02); box(w + 0.1, 0.1, 0.05, stone, x, y + h + 0.05, 0.23, parent); }
    }
  };
  for (let i = 0; i < floors; i++) {
    const w = part(1.12 + (i / floors) * 0.62, 99, [0, -0.5, 0]), g = part(1.26 + (i / floors) * 0.62, 99, [0, 0.4, 0]), last = i === floors - 1 && floors > 2, y = Y(i);
    const F = i === 0 ? [[-2.2, 0.02, 1.9, 1.2], [0.05, 0.02, 1.9, 1.2], [2.45, 0.02, 1.25, 1.2]] : last ? [[-0.95, 0.2, 4.3, 1.1], [2.35, 0.2, 1.4, 1.1]] : [[-2.35, 0.34, 1.3, 0.92], [0, 0.34, 1.3, 0.92], [2.35, 0.34, 1.3, 0.92]];
    const S = i === 0 ? [[-0.95, 0.02, 2.4, 1.2], [1.55, 0.34, 0.9, 0.88]] : last ? [[-0.6, 0.2, 3, 1.1]] : [[-1.45, 0.34, 1.1, 0.92], [0.55, 0.34, 1.1, 0.92]];
    for (const [len, holes, x, z, a] of [[W + 0.44, F, 0, D / 2, 0], [D, S, W / 2, 0, Math.PI / 2], [W + 0.44, F.slice(0, 1), 0, -D / 2, Math.PI], [D, [], -W / 2, 0, -Math.PI / 2]]) { const p = new Group(), q = new Group(); for (const [o, par] of [[p, w], [q, g]]) { o.position.set(x, y, z); o.rotation.y = a; par.add(o); } side(len, holes, i, p, q, i === 0); }
    box(W + 0.62, 0.1, D + 0.62, stone, 0, y + FH - 0.05, 0, w);
    if (i > 0 && !last) { soft(1.7, 0.08, 0.62, stone, 2.35, y + 0.05, D / 2 + 0.5, g); for (let k = 0; k < 9; k++) box(0.03, 0.42, 0.03, frame, 1.56 + k * 0.197, y + 0.28, D / 2 + 0.78, g); box(1.64, 0.04, 0.05, frame, 2.35, y + 0.5, D / 2 + 0.78, g); for (const x of [1.54, 3.16]) box(0.04, 0.04, 0.5, frame, x, y + 0.5, D / 2 + 0.54, g); }
  }
  // 옥상
  const roof = part(1.86, 99, [0, -0.7, 0]); for (const s of [-1, 1]) { box(W + 0.44, 0.55, 0.2, brick, 0, top + 0.27, s * (D / 2 + 0.12), roof); box(0.2, 0.55, D + 0.4, brick, s * (W / 2 + 0.12), top + 0.27, 0, roof); box(W + 0.62, 0.08, 0.34, stone, 0, top + 0.58, s * (D / 2 + 0.12), roof); box(0.34, 0.08, D + 0.62, stone, s * (W / 2 + 0.12), top + 0.58, 0, roof); }
  box(2, 1.2, 1.7, brick, -2, top + 0.6, -1.4, roof); box(2.2, 0.1, 1.9, stone, -2, top + 1.24, -1.4, roof);
  const leaf = [0x4f8a4f, 0x3f7845, 0x6ea35a];
  const bush = (x, y, z, k, p) => { for (let i = 0; i < 7; i++) add(new THREE.IcosahedronGeometry((0.13 + R() * 0.1) * k, 1), leaf[i % 3], x + (R() - 0.5) * 0.42 * k, y + R() * 0.2 * k, z + (R() - 0.5) * 0.3 * k, p); };
  const garden = part(2.42, 99); for (const x of [0.4, 1.7, 2.9]) { soft(0.95, 0.24, 0.42, 0x8a5b39, x, top + 0.7, 2.15, garden); bush(x, top + 0.9, 2.15, 1, garden); } tube(0.03, 1.2, C.dark, 1.6, top + 0.7, 0.4, garden); add(new THREE.ConeGeometry(0.95, 0.38, 8), C.cream, 1.6, top + 1.42, 0.4, garden); for (const s of [-1, 1]) soft(0.7, 0.1, 0.6, C.wood, 1.6 + s * 0.85, top + 0.3, 0.4, garden);

  /* 다 지은 뒤 */
  const done = part(2.36, 99, [0, -0.3, 0]); box(17.6, 0.1, 12.4, new THREE.MeshStandardMaterial({ roughness: 0.95, map: tile(paint(512, 512, (g) => { g.fillStyle = '#b8b0a0'; g.fillRect(0, 0, 512, 512); for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) { g.fillStyle = `hsl(38,${14 + R() * 6}%,${76 + R() * 7}%)`; g.fillRect(x * 128 + (y % 2) * 64 + 2, y * 64 + 2, 124, 60); } }), 4) }), -0.2, 0.02, -0.8, done, false);
  const lawn = (x, z, w, d) => { soft(w, 0.2, d, 0xcfc7b6, x, 0.1, z, done); box(w - 0.2, 0.06, d - 0.2, 0x7fa75c, x, 0.2, z, done, false); }; lawn(-6.3, -1, 3.4, 8); lawn(6.8, -3.6, 2.2, 5);
  const tree = (x, z, k, p, y = 0) => { tube(0.12 * k, 1.7 * k, 0x7a5638, x, y + 0.85 * k, z, p, 8, 0.07 * k); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? 0.55 * k : 0; add(new THREE.IcosahedronGeometry((0.5 + R() * 0.24) * k, 1), leaf[i % 3], x + Math.cos(a) * r, y + (1.85 + R() * 0.75) * k, z + Math.sin(a) * r, p); } };
  const green = part(2.52, 99); tree(-6.4, 1.6, 1.15, green, 0.1); tree(-6.2, -2.6, 1.3, green, 0.1); tree(6.8, -4.8, 1.2, green, 0.1); tree(6.8, -2.2, 1, green, 0.1); tree(-3.6, 4.6, 0.95, green); for (let i = 0; i < 7; i++) bush(5.95 + (i % 2) * 1.4, 0.28, -5.6 + i * 0.7, 1, green); for (let i = 0; i < 8; i++) bush(-5 - (i % 3) * 0.9, 0.28, -4.4 + i, 1.1, green);
  const open = part(2.6, 99, [0, 0.35, 0]);
  if (front) { soft(3.9, 0.36, 0.1, C.deep, -1.08, Y(0) + 1.4, D / 2 + 0.3, open); add(new THREE.PlaneGeometry(3.5, 0.3), board(3.5, 0.3, '#123c44', '#f6f0e0', [[front, 0.55, 0.78]]), -1.08, Y(0) + 1.4, D / 2 + 0.36, open, false);
  for (let i = 0; i < 12; i++) { const a = box(0.33, 0.03, 0.75, i % 2 ? C.cream : C.teal, -2.9 + i * 0.332, Y(0) + 1.14, D / 2 + 0.6, open); a.rotation.x = 0.38; }
  for (const x of [-2.6, -0.4]) { tube(0.32, 0.05, C.cream, x, 0.68, 3.9, open, 24); tube(0.03, 0.6, C.dark, x, 0.38, 3.9, open); for (const s of [-1, 1]) { tube(0.16, 0.05, C.wood, x + s * 0.5, 0.45, 3.95, open, 18); tube(0.03, 0.38, C.dark, x + s * 0.5, 0.25, 3.95, open); } } }
  soft(1.5, 0.08, 0.9, stone, 2.45, Y(0) + 1.32, D / 2 + 0.55, open);
  for (const x of [1.65, 3.3]) { tube(0.17, 0.4, 0xa45b3c, x, 0.27, 3.1, open, 16, 0.22); bush(x, 0.62, 3.1, 0.9, open); }
  halo(-1, 1.2, 3.6, 5.5, 0xffb45e, open, 0.3); halo(2.45, 1.2, 3.4, 2.4, 0xffc77a, open, 0.35);

  /* 타워크레인 */
  const cr = part(-1, 2.3, [0, -18, 0], [-5.4, 0, -3.7]), cy = mat(C.crane, 0.55), CH = Math.max(9.2, top + 3.3), JIB = 12.6;
  soft(2.4, 0.5, 2.4, conc, 0, 0.25, 0, cr);
  for (const a of [-1, 1]) for (const b of [-1, 1]) box(0.13, CH, 0.13, cy, a * 0.42, CH / 2, b * 0.42, cr);
  const steps = Math.round(CH / 0.84); for (let i = 0; i < steps; i++) { const y0 = i * CH / steps, y1 = (i + 1) * CH / steps, f = i % 2 ? 1 : -1; for (const s of [-1, 1]) { bar(v(-0.42 * f, y0, s * 0.42), v(0.42 * f, y1, s * 0.42), 0.06, cy, cr); bar(v(s * 0.42, y0, -0.42 * f), v(s * 0.42, y1, 0.42 * f), 0.06, cy, cr); box(0.84, 0.05, 0.05, cy, 0, y1, s * 0.42, cr); box(0.05, 0.05, 0.84, cy, s * 0.42, y1, 0, cr); } }
  const slew = new Group(); slew.position.y = CH; cr.add(slew); tube(0.62, 0.3, C.dark, 0, 0.12, 0, slew, 24);
  for (const s of [-1, 1]) box(JIB, 0.1, 0.1, cy, JIB / 2, 0.42, s * 0.36, slew); box(JIB - 0.4, 0.1, 0.1, cy, JIB / 2 - 0.2, 1.05, 0, slew);
  for (let i = 0; i < 15; i++) { const x = i * JIB / 15, x2 = x + JIB / 15, m = (x + x2) / 2; for (const s of [-1, 1]) { bar(v(x, 0.42, s * 0.36), v(m, 1.05, 0), 0.05, cy, slew); bar(v(m, 1.05, 0), v(x2, 0.42, s * 0.36), 0.05, cy, slew); } box(0.05, 0.05, 0.72, cy, x2 - 0.02, 0.42, 0, slew); }
  for (const s of [-1, 1]) { box(3.9, 0.12, 0.12, cy, -1.95, 0.42, s * 0.36, slew); for (const s2 of [-1, 1]) bar(v(s2 * 0.4, 0.3, s * 0.36), v(0, 3, 0), 0.09, cy, slew); } soft(0.9, 1.3, 0.95, conc, -3.4, 0.05, 0, slew); soft(0.7, 0.6, 0.6, C.steel, -2.2, 0.75, 0, slew);
  bar(v(0, 2.95, 0), v(JIB * 0.72, 1.08, 0), 0.04, C.dark, slew); bar(v(0, 2.95, 0), v(-3.6, 0.5, 0), 0.04, C.dark, slew);
  soft(0.75, 0.85, 0.7, C.cream, 0.75, -0.12, 0.72, slew, 0.08); box(0.04, 0.5, 0.56, frame, 1.13, 0, 0.72, slew); box(0.6, 0.5, 0.04, frame, 0.78, 0, 1.08, slew);
  const flag = add(new THREE.PlaneGeometry(2.6, 0.5), board(2.6, 0.5, '#123c44', '#f6f0e0', [[sign, 0.55, 0.72]]), 3.4, 0.72, 0.43, slew, false); flag.material.side = THREE.DoubleSide;
  const red = lit(0xff3b22, 0xb23a28, 4); for (const [x, y] of [[JIB, 0.6], [0, 3.1], [-3.9, 0.6]]) { add(new THREE.SphereGeometry(0.09, 10, 8), red, x, y, 0, slew, false); halo(x, y, 0, 1.2, 0xff4a30, slew, 0.7); }
  const trolley = new Group(); slew.add(trolley); soft(0.6, 0.16, 0.9, C.dark, 0, 0.32, 0, trolley);
  const ropes = new Group(); trolley.add(ropes); for (const s of [-1, 1]) { const r = box(0.03, 1, 0.03, C.dark, 0, -0.5, s * 0.14, ropes); r.receiveShadow = false; } ropes.position.y = 0.3;
  const hook = new Group(); trolley.add(hook); soft(0.3, 0.36, 0.42, cy, 0, 0, 0, hook); add(new THREE.TorusGeometry(0.12, 0.035, 8, 18, 4.6), C.dark, 0, -0.32, 0, hook);
  const loads = [0, 1, 2].map(() => { const g = new Group(); hook.add(g); return g; });
  const sling = (g, w, y) => { for (const s of [-1, 1]) bar(v(0, -0.3, 0), v(s * w, y, 0), 0.025, C.dark, g); };
  for (let i = 0; i < 14; i++) box(3, 0.05, 0.05, rust, 0, -1.05 - (i / 5 | 0) * 0.055, -0.14 + (i % 5) * 0.065, loads[0]); sling(loads[0], 0.9, -1.02);
  for (let i = 0; i < 4; i++) box(1.9, 0.06, 0.9, C.plank, 0, -1.06 - i * 0.075, 0, loads[1]); sling(loads[1], 0.8, -1.03);
  box(1.1, 0.08, 0.9, C.wood, 0, -1.5, 0, loads[2]); box(1, 0.6, 0.8, brick, 0, -1.16, 0, loads[2]); sling(loads[2], 0.5, -0.87);

  /* 탈것 */
  const tyre = mat(0x1f2224, 0.9), glassy = mat(0x2d434c, 0.2, { metalness: 0.4 });
  const wheel = (x, z, r, p) => { const t = tube(r, 0.26, tyre, x, r + 0.02, z, p, 20); t.rotation.x = Math.PI / 2; const h = tube(r * 0.5, 0.28, C.steel, x, r + 0.02, z, p, 12); h.rotation.x = Math.PI / 2; };
  const beam = lit(0xffeec4, 0xf6efd9, 3), tail = lit(0xff3a1e, 0xa52d1d, 1.6);
  const truck = (p, color, len) => { soft(len, 0.16, 0.9, C.dark, 0, 0.62, 0, p); soft(1.05, 1.15, 1.25, color, len / 2 - 0.25, 1.15, 0, p, 0.12); box(0.04, 0.5, 1.05, glassy, len / 2 + 0.285, 1.4, 0, p); box(0.6, 0.46, 1.27, glassy, len / 2 - 0.15, 1.4, 0, p); box(0.06, 0.2, 1.2, C.dark, len / 2 + 0.28, 0.72, 0, p); for (const s of [-1, 1]) { box(0.05, 0.14, 0.22, beam, len / 2 + 0.3, 0.9, s * 0.45, p, false); box(0.05, 0.12, 0.18, tail, -len / 2 - 0.01, 0.66, s * 0.38, p, false); for (const x of [len / 2 - 0.35, -len / 2 + 0.4, -len / 2 + 1.15]) wheel(x, s * 0.56, 0.36, p); } };
  const dump = part(-1, 0.18, [30, 0, 0], [0.6, 0, 8]); truck(dump, 0x2f7d8c, 4.2); { const s = new THREE.Shape(); s.moveTo(-1.35, 0).lineTo(1.25, 0).lineTo(1.25, 0.8).lineTo(-1.6, 0.8).closePath(); const b = add(new THREE.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: false }), 0x2f7d8c, -0.75, 0.74, -0.65, dump); for (let i = -2; i < 3; i++) box(0.07, 0.72, 1.38, 0x24626e, -0.75 + i * 0.5, 1.13, 0, dump); for (let i = 0; i < 12; i++) add(new THREE.IcosahedronGeometry(0.28 + R() * 0.15, 0), clay, -1.7 + R() * 1.9, 1.55 + R() * 0.14, (R() - 0.5) * 0.8, dump); }
  const mixer = part(0.16, 1.1, [-32, 0, 0], [-1.4, 0, 8]); truck(mixer, C.cream, 4.4); const drum = new Group(); drum.position.set(-0.55, 1.55, 0); drum.rotation.z = 0.2 + Math.PI / 2; mixer.add(drum); { const pts = [[0.001, -1.3], [0.42, -1.3], [0.72, -0.55], [0.72, 0.1], [0.34, 1.2], [0.28, 1.22]].map((p) => new THREE.Vector2(...p)); add(new THREE.LatheGeometry(pts, 28), C.teal, 0, 0, 0, drum).rotation.x = Math.PI; for (let k = 0; k < 2; k++) for (let i = 0; i < 18; i++) { const t = i / 18, y = -1 + t * 1.9, r = (y < -0.1 ? 0.725 : 0.725 - (y + 0.1) * 0.36) + 0.01, a = t * 7 + k * Math.PI, m = box(0.16, 0.15, 0.03, C.cream, Math.cos(a) * r, -y * 1 , Math.sin(a) * r, drum); m.rotation.y = Math.PI / 2 - a; } } bar(v(-2.1, 0.7, 0.4), v(-2.3, 1.9, 0), 0.09, C.dark, mixer); bar(v(-2.1, 0.7, -0.4), v(-2.3, 1.9, 0), 0.09, C.dark, mixer); bar(v(-2.35, 1.6, 0), v(-2.9, 0.8, 0), 0.2, C.steel, mixer);
  const flatbed = part(1.12, 2.14, [-32, 0, 0], [-0.8, 0, 8]); truck(flatbed, 0xd2553a, 4.6); box(3.2, 0.1, 1.35, C.wood, -0.7, 0.78, 0, flatbed); for (const s of [-1, 1]) { const rack = bar(v(-2, 0.8, s * 0.55), v(-2, 1.95, s * 0.12), 0.07, C.dark, flatbed); bar(v(0.5, 0.8, s * 0.55), v(0.5, 1.95, s * 0.12), 0.07, C.dark, flatbed); for (let i = 0; i < 2; i++) { const w = box(1.15, 0.95, 0.06, glassy, -1.45 + i * 1.3, 1.35, s * 0.42, flatbed); w.rotation.x = -s * 0.36; const f = box(1.22, 0.07, 0.09, C.cream, -1.45 + i * 1.3, 1.8, s * 0.26, flatbed); box(1.22, 0.07, 0.09, C.cream, -1.45 + i * 1.3, 0.9, s * 0.6, flatbed); } }
  const car = part(2.55, 99, [-34, 0, 0], [3.4, 0, 8]); soft(2.7, 0.55, 1.15, 0x2c6f86, 0, 0.55, 0, car, 0.18); soft(1.5, 0.5, 1.02, glassy, -0.12, 1, 0, car, 0.18); soft(1.1, 0.08, 0.9, 0x2c6f86, -0.12, 1.26, 0, car); for (const s of [-1, 1]) { for (const x of [-0.85, 0.85]) wheel(x, s * 0.48, 0.27, car); box(0.05, 0.12, 0.24, beam, 1.34, 0.62, s * 0.36, car, false); box(0.05, 0.1, 0.24, tail, -1.34, 0.64, s * 0.36, car, false); }

  // 굴착기
  const ex = part(-1, 0.12, [16, 0, 0], [5.75, 0, 0.9]); ex.rotation.y = Math.PI;
  for (const s of [-1, 1]) { soft(2.1, 0.5, 0.42, tyre, 0, 0.27, s * 0.62, ex, 0.22); for (let i = 0; i < 5; i++) { const w = tube(0.15, 0.46, C.steel, -0.72 + i * 0.36, 0.25, s * 0.62, ex, 12); w.rotation.x = Math.PI / 2; } }
  const exTop = new Group(); exTop.position.y = 0.55; ex.add(exTop); const exc = mat(0xea8a1f, 0.5); tube(0.45, 0.14, C.dark, 0, 0.02, 0, exTop, 20); soft(1.75, 0.5, 1.35, exc, -0.25, 0.34, 0, exTop, 0.1); soft(0.6, 0.6, 1.3, C.dark, -0.95, 0.42, 0, exTop, 0.1); soft(0.8, 0.95, 0.62, exc, 0.18, 0.95, 0.34, exTop, 0.08); box(0.62, 0.55, 0.64, glassy, 0.24, 1.08, 0.34, exTop); box(0.05, 0.6, 0.5, glassy, 0.585, 1.02, 0.34, exTop);
  const boom = new Group(); boom.position.set(0.5, 0.45, -0.28); exTop.add(boom); { const s = new THREE.Shape(); s.moveTo(0, -0.12).lineTo(1.15, 0.5).lineTo(2.35, 0.32).lineTo(2.38, 0.5).lineTo(1.1, 0.86).lineTo(0, 0.18).closePath(); add(new THREE.ExtrudeGeometry(s, { depth: 0.26, bevelEnabled: false }), exc, 0, 0, -0.13, boom); bar(v(0.25, -0.25, 0), v(1.1, 0.5, 0), 0.1, C.steel, boom); }
  const stick = new Group(); stick.position.set(2.32, 0.42, 0); boom.add(stick); soft(0.24, 1.9, 0.2, exc, 0, -0.72, 0, stick); bar(v(-0.35, 0.28, 0), v(-0.02, 0.05, 0), 0.09, C.steel, stick);
  const bucket = new Group(); bucket.position.set(0, -1.62, 0); stick.add(bucket); { const s = new THREE.Shape(); s.moveTo(0.12, 0.05).lineTo(0.16, -0.4).lineTo(-0.2, -0.62).lineTo(-0.58, -0.45).lineTo(-0.5, -0.05).lineTo(-0.1, 0.08).closePath(); add(new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: false }), C.dark, 0, 0, -0.3, bucket); for (let i = 0; i < 4; i++) box(0.2, 0.05, 0.08, C.steel, -0.66, -0.42, -0.24 + i * 0.16, bucket); add(new THREE.IcosahedronGeometry(0.27, 0), clay, -0.24, -0.02, 0, bucket); }
  const pile = part(-1, 0.2, [0, -1.6, 0]); for (const [x, z, k] of [[6.4, 3.7, 1.2], [7.3, 3.1, 0.9], [5.6, 4.3, 0.7]]) { const c = add(new THREE.ConeGeometry(1.15 * k, 1.05 * k, 14, 3), clay, x, 0.5 * k, z, pile), p = c.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.5 * k) { p.setX(i, p.getX(i) * (0.9 + R() * 0.2)); p.setZ(i, p.getZ(i) * (0.9 + R() * 0.2)); } c.geometry.computeVertexNormals(); }

  /* 현장 사무실, 울타리, 자재 */
  const OUT = 2.32, siteStuff = part(-1, OUT, [0, -3.6, 0]);
  const office = new Group(); office.position.set(6.7, 0, -3.7); siteStuff.add(office); const warm = lit(0xffd28a, 0x54707a, 1.5);
  for (const [y, c] of [[0.08, C.cream], [1.5, C.teal]]) { soft(2.1, 1.4, 4.2, c, 0, y + 0.72, 0, office); for (let i = 0; i < 20; i++) box(0.04, 1.16, 0.09, c === C.cream ? 0xe0d7c3 : 0x0c5a58, 1.06, y + 0.72, -1.95 + i * 0.205, office, false); for (const z of [-1.2, 0.7]) { box(0.06, 0.62, 0.95, 0xf7f3e8, 1.08, y + 0.86, z, office); box(0.07, 0.5, 0.82, warm, 1.09, y + 0.86, z, office, false); } box(0.7, 1.05, 0.05, 0x3a5a5e, -0.3, y + 0.62, 2.12, office); box(0.6, 0.5, 0.05, warm, 0.55, y + 0.88, 2.12, office, false); }
  add(new THREE.PlaneGeometry(1.9, 0.3), board(1.9, 0.3, '#123c44', '#f6f0e0', [['현장 사무실', 0.55, 0.72]]), 0, 2.82, 2.14, office, false); for (let i = 0; i < 7; i++) box(0.62, 0.05, 0.24, C.steel, -1.42 + i * 0.0, 0.2 + i * 0.2, 3.7 - i * 0.24, office).position.x = -0.3; box(0.05, 0.05, 1.9, C.crane, 0.02, 1.35, 3, office).rotation.x = 0.7; box(1.9, 0.06, 0.5, C.steel, 0, 1.52, 2.3, office); halo(0, 2.4, 2.4, 2.2, 0xffc77a, office, 0.4);
  // 울타리: 뒤, 왼쪽, 앞
  const fence = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 0.9), a = -Math.atan2(z1 - z0, x1 - x0); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, p = box(L / n - 0.03, 1.45, 0.06, i % 4 === 3 ? C.cream : C.teal, x0 + (x1 - x0) * t, 0.78, z0 + (z1 - z0) * t, siteStuff); p.rotation.y = a; const q = box(0.07, 1.6, 0.1, C.steel, x0 + (x1 - x0) * i / n, 0.8, z0 + (z1 - z0) * i / n, siteStuff); q.rotation.y = a; } };
  fence(-8.8, -6.8, 8.4, -6.8); fence(-8.8, 5.2, -8.8, -6.8); fence(-8.8, 5.2, -4.4, 5.2);
  const cone = (x, z, p) => { box(0.3, 0.04, 0.3, C.orange, x, 0.04, z, p); add(new THREE.ConeGeometry(0.12, 0.44, 14), C.orange, x, 0.27, z, p); tube(0.085, 0.09, C.cream, x, 0.29, z, p, 14, 0.063); };
  for (const x of [3.2, 4.4, 5.6, 6.8, 8]) { for (const s of [-1, 1]) box(0.05, 0.75, 0.05, C.steel, x + s * 0.5, 0.4, 5.2, siteStuff); for (const y of [0.35, 0.65]) for (let i = 0; i < 5; i++) box(0.21, 0.17, 0.05, i % 2 ? C.cream : C.orange, x - 0.42 + i * 0.21, y, 5.2, siteStuff); } for (const x of [-4, -3.3, 2.5]) cone(x, 5.25, siteStuff); for (const [x, z] of [[3.4, 7.1], [-2.8, 7.1], [-4, 7.3]]) cone(x, z, siteStuff);
  const info = new Group(); info.position.set(1.4, 0, 5.15); siteStuff.add(info); soft(1.9, 1.3, 0.08, C.deep, 0, 1.25, 0, info); for (const s of [-1, 1]) box(0.08, 1.4, 0.08, C.steel, s * 0.75, 0.6, -0.05, info); add(new THREE.PlaneGeometry(1.76, 1.16), board(1.76, 1.16, '#f6f0e0', '#123c44', [['공사 안내', 0.2, 0.17], ['상가주택 새로 짓기', 0.45, 0.115], [`지상 ${floors}층`, 0.62, 0.115], [sign, 0.84, 0.15, '#0f6a68']]), 0, 1.25, 0.05, info, false);
  // 자재 놓는 곳
  const yard = new Group(); yard.position.set(-2.7, 0, 4.25); siteStuff.add(yard); for (let i = 0; i < 16; i++) box(3, 0.05, 0.05, rust, 0, 0.12 + (i / 6 | 0) * 0.055, -0.2 + (i % 6) * 0.07, yard); for (const x of [-1, 1]) box(0.1, 0.1, 0.8, C.wood, x, 0.05, 0, yard);
  for (let i = 0; i < 3; i++) { const x = -6.4 + i * 1.15, z = 3.6; box(0.95, 0.1, 0.85, C.wood, x, 0.05, z, siteStuff); box(0.86, 0.42 + (i % 2) * 0.24, 0.76, i === 1 ? conc : brick, x, 0.32 + (i % 2) * 0.12, z, siteStuff); }
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) { const t = add(new THREE.CylinderGeometry(0.17, 0.17, 2.2, 16, 1, true), mat(C.concrete, 0.9, { side: THREE.DoubleSide }), 5.2 + i * 0.36 + r * 0.18, 0.18 + r * 0.31, -1.1, siteStuff); t.rotation.x = Math.PI / 2; }
  const toilet = soft(0.72, 1.5, 0.72, 0x3f8fae, 5.2, 0.76, -5.9, siteStuff); soft(0.8, 0.14, 0.8, C.cream, 5.2, 1.56, -5.9, siteStuff); box(0.04, 1.15, 0.5, 0x347a95, 5.57, 0.72, -5.9, siteStuff);
  // 작업등
  const lampPost = (x, z, turn, p) => { const g = new Group(); g.position.set(x, 0, z); g.rotation.y = turn; p.add(g); soft(0.9, 0.5, 0.7, C.crane, 0, 0.4, 0, g); tube(0.05, 3.6, C.steel, 0, 2.2, 0, g); box(1.1, 0.07, 0.07, C.steel, 0, 3.95, 0, g); const m = lit(0xfff0cc, 0xf3eee0, 5); for (const s of [-0.36, 0.36]) { soft(0.46, 0.34, 0.12, C.dark, s, 4.05, 0.05, g); box(0.38, 0.26, 0.02, m, s, 4.05, 0.12, g, false); halo(s, 4.05, 0.25, 2.2, 0xffe2ad, g, 0.75); } };
  lampPost(8.1, 3.2, -1.1, siteStuff); lampPost(-4.9, 3.1, 0.7, siteStuff); lightAt(6.6, 4.6, 3.2, 0xffdca0, 60, 17); lightAt(-3.6, 3.8, 5.2, 0xffcf8c, 34, 13); lightAt(1, 1.4, 5.2, 0xffb45e, 14, 8);

  /* 사람 */
  const people = [];
  const person = (p, x, y, z, turn, vest = C.orange, hat = C.crane, reach = 0) => {
    const g = new Group(); g.position.set(x, y, z); g.rotation.y = turn; p.add(g); const pants = 0x33424b, skin = 0xe2b08a;
    for (const s of [-1, 1]) { soft(0.11, 0.36, 0.13, pants, s * 0.075, 0.19, 0, g, 0.04); soft(0.12, 0.07, 0.2, C.dark, s * 0.075, 0.035, 0.03, g, 0.03); }
    soft(0.31, 0.36, 0.19, vest, 0, 0.53, 0, g, 0.07); if (hat) { box(0.045, 0.34, 0.2, 0xf7ecb8, -0.08, 0.53, 0, g, false); box(0.045, 0.34, 0.2, 0xf7ecb8, 0.08, 0.53, 0, g, false); }
    for (const s of [-1, 1]) { const a = soft(0.085, 0.34, 0.1, vest, s * 0.2, 0.54, 0.03, g, 0.04); if (reach && s > 0) { a.position.set(0.21, 0.68, 0.12); a.rotation.x = -2.2; } else a.rotation.x = -0.25; }
    add(new THREE.SphereGeometry(0.105, 14, 10), skin, 0, 0.81, 0, g); if (hat) { add(new THREE.SphereGeometry(0.125, 16, 8, 0, 7, 0, 1.6), hat, 0, 0.83, 0, g); tube(0.15, 0.02, hat, 0, 0.835, 0.02, g, 16); } else add(new THREE.SphereGeometry(0.115, 14, 8, 0, 7, 0, 1.7), 0x3a2a22, 0, 0.83, -0.015, g);
    people.push({ g, turn, t: R() * 9, y }); return g;
  };
  const a0 = part(-1, 0.13, [0, 0.01, 0]); person(a0, -1.6, -1.38, 1.1, 0.8); person(a0, 0.3, -1.38, -1, 2.2, C.teal, C.cream); person(a0, 1.2, -1.38, 1.9, -0.6);
  const ground = part(-1, OUT, [0, 0.01, 0]); person(ground, -0.6, 0, 4.4, -0.7, C.teal, C.cream, 1); person(ground, 7.7, 0, -0.6, 0.9); person(ground, 3.8, 0.1, 6.1, 0.4, C.orange, C.crane, 1);
  const a1 = part(0.92, 1.2, [0, 0.01, 0]); person(a1, -0.2, top, 1.7, 0.4, C.orange, C.crane, 1); person(a1, 1.7, top, 0.6, -1.2, C.teal, C.cream); person(a1, -1.8, top, 2, 0.9); const a1b = part(0.6, 1.3, [0, 0.01, 0]); person(a1b, 2.1, Y(1), 1.6, 0.6);
  const a2 = part(1.2, 2.08, [0, 0.01, 0]); person(a2, -0.6, Y(2) - 0.06, 3.33, 3.14); person(a2, 2.9, Y(1) - 0.06, 3.33, 3, C.teal, C.cream, 1); person(a2, 4.27, Y(Math.min(3, floors)) - 0.06, 0.8, -1.57);
  const a3 = part(2.64, 99, [0, 0.01, 0]); person(a3, 1.3, 0.07, 4.5, 0.9, C.teal, C.cream, 1); person(a3, 2.05, 0.07, 4.75, -0.9, 0x8a4d63, 0); person(a3, 2.5, 0.07, 4.45, -1.2, 0xe9e2d2, 0); person(a3, -2.2, 0.07, 4.5, 0.5, 0x4c7a9c, 0);

  /* 주변 동네 */
  const dark = mat(0x5d747c, 0.3, { metalness: 0.2 });
  const house = (x, z, w, d, h, color, turn = 0, gable = true) => {
    const g = new Group(); g.position.set(x, 0, z); g.rotation.y = turn; world.add(g); box(w, h, d, color, 0, h / 2, 0, g); const glow = lit(0xffbf70, 0x5d747c, 0.95);
    if (gable) { const s = new THREE.Shape(); s.moveTo(-d / 2 - 0.25, 0).lineTo(d / 2 + 0.25, 0).lineTo(0, d * 0.34).closePath(); add(new THREE.ExtrudeGeometry(s, { depth: w + 0.4, bevelEnabled: false }), [0x8c5a48, 0x6b6f74, 0x7a4f42][(R() * 3) | 0], -w / 2 - 0.2, h, 0, g).rotation.y = Math.PI / 2; } else { box(w + 0.2, 0.3, d + 0.2, 0xded6c6, 0, h + 0.1, 0, g); soft(1.2, 0.9, 1.2, 0x8d9698, w * 0.2, h + 0.7, -d * 0.1, g); tube(0.42, 0.8, 0x5b8fb0, -w * 0.25, h + 0.65, 0, g, 18); }
    for (let y = 1; y < h - 0.6; y += 1.55) { for (let i = 0; i * 1.45 < w - 1; i++) { box(0.84, 0.9, 0.05, 0xf4efe2, -w / 2 + 0.85 + i * 1.45, y, d / 2, g, false); box(0.7, 0.76, 0.07, R() > 0.45 ? glow : dark, -w / 2 + 0.85 + i * 1.45, y, d / 2, g, false); } for (let i = 0; i * 1.45 < d - 1; i++) { box(0.05, 0.9, 0.84, 0xf4efe2, w / 2, y, -d / 2 + 0.85 + i * 1.45, g, false); box(0.07, 0.76, 0.7, R() > 0.45 ? glow : dark, w / 2, y, -d / 2 + 0.85 + i * 1.45, g, false); } }
  };
  house(-13.6, -10.5, 6.5, 6, 6.4, 0xd9b99a); house(-5.6, -12, 6.4, 6, 8, 0xc9cfc6, 0, false); house(2.2, -12.6, 6.4, 6, 5, 0xe3cfa6); house(18.4, -4, 5.6, 7, 6.6, 0xc7b7a4, 0, false); house(18, -13.4, 5.6, 7, 8.2, 0xd8c7b6); house(6.6, -21, 5, 6, 7.6, 0xbfc7c9, 0, false); house(-16, 0.6, 6, 7.4, 5, 0xc8a98f); house(-3, -22, 8, 6, 9.6, 0xd6d0c0, 0, false); house(-21, -16, 7, 7, 9, 0xc3bfb2, 0, false); house(27, -10, 7, 7, 9, 0xcdbfae, 0, false);
  for (const [x, z, k] of [[-10.8, -5, 1.2], [-11, 4, 1.05], [-19.6, 5, 1.2], [14.9 + 0.6, 1.8, 1.05], [15.6, -8.6, 1.25], [15.6, -19, 1.2], [-1.6, -9.2, 1], [6.6, -9.4, 1.1], [-9.6, -9, 1.2], [21, 5.4, 1.2]]) tree(x, z, k, world);
  const streetLamp = (x, z, s) => { tube(0.06, 3.7, 0x33474c, x, 1.85, z, world, 10, 0.045); box(0.06, 0.06, 0.9, 0x33474c, x, 3.7, z + s * 0.4, world); const m = lit(0xffe0a6, 0xf0ead9, 4); soft(0.2, 0.08, 0.5, 0x33474c, x, 3.72, z + s * 0.9, world); box(0.15, 0.03, 0.4, m, x, 3.66, z + s * 0.9, world, false); halo(x, 3.6, z + s * 0.9, 2.6, 0xffcf8a, world, 0.65); };
  streetLamp(-7, 6.2, 1); streetLamp(6.9, 6.2, 1); streetLamp(-16, 6.2, 1); streetLamp(15.8, 5.6, 1);
  const wirePole = [v(9.6, 0, -9.6), v(9.6, 0, -22), v(9.6, 0, -35)]; wirePole.forEach((p) => { tube(0.12, 6.4, 0x9b958a, p.x, 3.2, p.z, world, 12, 0.08); box(1.3, 0.09, 0.09, 0x6b655c, p.x, 6, p.z, world); }); for (let i = 0; i < 2; i++) for (const s of [-0.55, 0.55]) { const a = wirePole[i], b = wirePole[i + 1]; add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map((t) => v(a.x + s, 6.08 - Math.sin(t * Math.PI) * 0.55, a.z + (b.z - a.z) * t))), 16, 0.016, 4), C.dark, 0, 0, 0, world, false); }
  // 구름
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, fog: false }), clouds = [[-26, 21, -48, 1.5], [6, 25, -54, 1.9], [30, 19, -46, 1.3], [-52, 25, -44, 1.7]].map(([x, y, z, k]) => { const g = new Group(); g.position.set(x, y, z); for (let i = 0; i < 6; i++) { const m = new Mesh(new THREE.IcosahedronGeometry((1.3 + R() * 1.1) * k, 2), cloudMat); m.position.set((i - 2.5) * 1.5 * k, R() * 0.9 * k, R() * k); m.scale.y = 0.62; g.add(m); } scene.add(g); return g; });
  nights.push((n) => { cloudMat.opacity = 0.9 - 0.82 * n; });

  /* 같은 재질끼리 합쳐 휴대폰의 부담을 줄인다 */
  world.updateMatrixWorld(true);
  const own = new Set([...parts.map((p) => p.g), slew, trolley, ropes, hook, ...loads, drum, exTop, boom, stick, bucket, ...people.map((p) => p.g)]);
  const bake = (root) => {
    const groups = new Map(), inv = root.matrixWorld.clone().invert();
    (function walk(n) { if (n !== root && own.has(n)) return; if (n.isMesh) { const k = n.material.uuid + n.castShadow; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(n); } n.children.forEach(walk); })(root);
    for (const list of groups.values()) { if (list.length < 2) continue; const gs = list.map((m) => { const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.clearGroups(); return g.applyMatrix4(m.matrixWorld.clone().premultiply(inv)); }); const o = new Mesh(mergeGeometries(gs), list[0].material); o.castShadow = list[0].castShadow; o.receiveShadow = list[0].receiveShadow; list.forEach((m) => { m.removeFromParent(); m.geometry.dispose(); }); gs.forEach((g) => g.dispose()); root.add(o); }
  };
  own.forEach(bake); bake(world);
  renderer.shadowMap.autoUpdate = false;

  /* 움직임 */
  let P = still ? 1 : 0.02, goal = 1, N = 0, night = 0, yaw = 0, pitch = 0, wantYaw = 0, wantPitch = 0, hoverX = 0, hoverY = 0, intro = still ? 1 : 0, time = 3, last = 0, raf = 0, visible = true, dead = false, wide = true, tick = 0, dist = 34, quality = 1, slow = 0;
  const S = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
  const pose = () => {
    for (const p of parts) { const k = Math.min(p.a < 0 ? 1 : S((P - p.a) / 0.11), 1 - S((P - p.b) / 0.11)); p.g.visible = k > 0.002; p.g.position.set(p.at[0] + p.from[0] * (1 - k), p.at[1] + p.from[1] * (1 - k), p.at[2] + p.from[2] * (1 - k)); if (p.pop) p.g.scale.set(1, Math.max(0.01, k), 1); }
  };
  const angle = (x, z) => Math.atan2(-(z + 3.7), x + 5.4), reach = (x, z) => Math.hypot(z + 3.7, x + 5.4);
  const from = [angle(-2.7, 4.25), reach(-2.7, 4.25)], to = [angle(1.6, 0.4), reach(1.6, 0.4)];
  const craneAt = (t) => {   // 자재를 걸고, 올리고, 돌리고, 내려놓고 돌아온다
    const u = (t % 22) / 22, low = CH - 1.4, high = CH - 0.32 - (P < 0.14 ? 2.6 : top + 2.6), deck = CH - 0.32 - (P < 0.14 ? 0.1 : Math.max(0.2, Math.min(1, P / 0.85)) * top + 1.6), travel = Math.min(high, 5);
    const up = S(u / 0.16), turn = S((u - 0.14) / 0.24), put = S((u - 0.38) / 0.12), lift = S((u - 0.54) / 0.1), back = S((u - 0.62) / 0.22), down = S((u - 0.84) / 0.14);
    slew.rotation.y = mix(mix(from[0], to[0], turn), from[0], back); trolley.position.x = mix(mix(from[1], to[1], turn), from[1], back);
    const r = mix(mix(mix(mix(low, travel, up), deck, put), travel, lift), low, down); ropes.scale.y = Math.max(0.3, r); hook.position.y = 0.3 - Math.max(0.3, r) - 0.15; hook.rotation.y = Math.sin(t * 0.7) * 0.18; hook.rotation.z = Math.sin(t * 1.7) * 0.03;
    const kind = P < 0.9 ? 0 : P < 1.3 ? 1 : 2; loads.forEach((g, i) => { g.visible = i === kind && u < 0.52; });
  };
  const dig = (t) => { const u = (t % 9) / 9, a = S(u / 0.25), b = S((u - 0.3) / 0.2), c = S((u - 0.55) / 0.12), d = S((u - 0.75) / 0.25); exTop.rotation.y = mix(0, 1.9, b) - 1.9 * d; boom.rotation.z = mix(0.02, -0.24, a) + 0.4 * b - 0.18 * d; stick.rotation.z = mix(0.55, -0.15, a) + 0.3 * b + 0.4 * d * 1; bucket.rotation.z = mix(0.5, -0.5, a) + 1.3 * c - 0.8 * d; };
  const lights = () => {
    sky.uniforms.n.value = N; scene.fog.color.set(0xe6e3d6).lerp(new Color(0x2a2f45), N); hemi.intensity = mix(1.7, 0.75, N); hemi.color.set(0xdcecf2).lerp(new Color(0x7d93c9), N); hemi.groundColor.set(0xa88c68).lerp(new Color(0x3b3444), N); sun.intensity = mix(3, 0.7, N); sun.color.set(0xfff0d2).lerp(new Color(0x8fa9e6), N); scene.environmentIntensity = mix(0.3, 0.12, N); nights.forEach((f) => f(N));
  };
  const place = () => { const e = 1 - Math.pow(1 - intro, 3), a = 0.6 + yaw - (1 - e) * 0.35, p = 0.27 + pitch + (1 - e) * 0.1, r = dist + (1 - e) * 5, y = wide ? 5.3 : 4.9; camera.position.set(Math.sin(a) * Math.cos(p) * r, y + Math.sin(p) * r, Math.cos(a) * Math.cos(p) * r); camera.lookAt(0, y, 0); };
  const step = (dt) => {
    time += dt; intro = Math.min(1, intro + dt / 2.8); const gap = goal - P, moving = Math.abs(gap) > 0.0005; P = Math.abs(gap) < dt * 0.42 ? goal : P + Math.sign(gap) * dt * (0.42 + Math.abs(gap) * 0.25);
    const k = 1 - Math.exp(-dt * 6); yaw += (wantYaw + hoverX * 0.05 - yaw) * k; pitch += (wantPitch + hoverY * 0.025 - pitch) * k;
    if (Math.abs(night - N) > 0.001) { N += (night - N) * (1 - Math.exp(-dt * 2.6)); if (Math.abs(night - N) < 0.004) N = night; lights(); }
    craneAt(time); dig(time); drum.rotation.x = 0; drum.children.forEach((c) => { c.rotation.y = time * 1.1; }); people.forEach((p) => { p.g.rotation.y = p.turn + Math.sin(time * 0.7 + p.t) * 0.28; p.g.position.y = p.y + Math.abs(Math.sin(time * 1.6 + p.t)) * 0.014; }); clouds.forEach((c, i) => { c.position.x += dt * (0.22 + i * 0.05); if (c.position.x > 62) c.position.x = -62; });
    if (moving) pose();
    if (moving || tick++ % (small ? 4 : 2) === 0) renderer.shadowMap.needsUpdate = true;
  };
  const draw = () => { if (!dead) { place(); renderer.render(scene, camera); } };
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; wide = w > 860; const hidden = Math.min(h * 0.6, cover()), head = wide ? 0 : above(), a = w / h, free = Math.max(h * 0.25, h - hidden - head);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, wide ? 1.6 : 1.8) * quality); renderer.setSize(w, h, false); camera.aspect = a; camera.fov = 27;
    dist = wide ? Math.max(35 / (free / h), 62 / a) : Math.max(24 / (free / h), 33 / a); scene.fog.near = dist + 8; scene.fog.far = dist + 62;   // 아래 칸에 가리지 않는 자리에 현장이 들어오게 한다
    camera.setViewOffset(w, h, wide ? -w * 0.2 : 0, (hidden - head) / 2, w, h); camera.updateProjectionMatrix(); renderer.shadowMap.needsUpdate = true; draw();
  };
  const loop = (now) => { raf = 0; const gap = last ? now - last : 16, dt = Math.min(0.05, gap / 1000); last = now; slow = gap > 38 && gap < 180 ? slow + 1 : Math.max(0, slow - 0.2); if (slow > 24 && quality > 0.55) { quality *= 0.8; slow = 0; resize(); } step(dt); draw(); wake(); };
  const wake = () => { if (!still && visible && !dead && !document.hidden && !raf) raf = requestAnimationFrame(loop); };
  const now = () => { P = goal; N = night; intro = 1; yaw = wantYaw; pitch = wantPitch; pose(); lights(); step(0); pose(); renderer.shadowMap.needsUpdate = true; draw(); };
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw: wantYaw, pitch: wantPitch, id: e.pointerId }; if (e.pointerType === 'mouse') canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); if (drag && drag.id === e.pointerId) { wantYaw = Math.max(-0.75, Math.min(0.6, drag.yaw - (e.clientX - drag.x) / r.width * 1.8)); if (e.pointerType === 'mouse') wantPitch = Math.max(-0.14, Math.min(0.4, drag.pitch + (e.clientY - drag.y) / r.height * 0.8)); if (still) now(); } else if (e.pointerType === 'mouse' && !still) { hoverX = -((e.clientX - r.left) / r.width - 0.5) * 2; hoverY = ((e.clientY - r.top) / r.height - 0.5) * 2; } });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, () => { drag = null; });
  canvas.addEventListener('webglcontextlost', () => { dead = true; if (onLost) onLost(); });
  document.addEventListener('visibilitychange', () => { last = 0; wake(); }); new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = 0; wake(); }).observe(canvas); new ResizeObserver(resize).observe(canvas);
  pose(); lights(); resize(); if (still) now(); else wake();
  return {
    stage(i) { goal = i; if (still) now(); else wake(); },
    night(on) { night = on ? 1 : 0; if (still) now(); else wake(); return on; },
    // 사진 찍기. 사례 그림과 대신 보여줄 그림을 만들 때만 쓴다.
    shot(w, h, { stage = 3, dark = 0, a = 0.6, p = 0.27, r = 30, x = 0, y = 4, t = 8, ox = 0 } = {}) { goal = stage; night = dark; time = t; now(); renderer.setPixelRatio(1); renderer.setSize(w * 2, h * 2, false); camera.aspect = w / h; camera.clearViewOffset(); if (ox) camera.setViewOffset(w, h, ox * w, 0, w, h); camera.updateProjectionMatrix(); camera.position.set(x + Math.sin(a) * Math.cos(p) * r, y + Math.sin(p) * r, Math.cos(a) * Math.cos(p) * r); camera.lookAt(x, y, 0); renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(canvas, 0, 0, w, h); resize(); return c.toDataURL('image/jpeg', 0.88); },
    stop() { dead = true; cancelAnimationFrame(raf); renderer.dispose(); },
    get info() { return [renderer.info.render.calls, renderer.info.render.triangles, P, N]; },
  };
}
