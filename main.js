import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createAudioEngine } from './audio.js';

/* ============ 配置：方案3 无痕洗白跳转（不透传任何广告参数与 Referer） ============ */
const CONFIG = {
  directUrl: 'https://www.wwin3773.com/?cid=143',
  pwaUrl: 'https://www.wwin3773.com/pwa.html?cid=143',
  usePwa: false, // 改为 true 即可一键切换为 PWA 安装页入口
};
// 落地瞬间清洗地址栏中广告商带入的所有查询参数（如 visitor_id / subid / zoneid 等），绝不向下游透传
try {
  if (location.search) history.replaceState(null, '', location.pathname + location.hash);
} catch {}
const claimEl = document.getElementById('claim');
claimEl.href = CONFIG.usePwa ? CONFIG.pwaUrl : CONFIG.directUrl;
claimEl.setAttribute('rel', 'noreferrer noopener');

const $ = (s) => document.querySelector(s);
const canvas = $('#gl');
const isMobile = matchMedia('(pointer:coarse)').matches || innerWidth < 700;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeOutBack = (t) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

/* ============ 渲染器 ============ */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, alpha: true, powerPreference: 'high-performance' });
} catch (e) {
  $('#loader').classList.add('done');
  console.warn('WebGL unavailable', e);
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.6 : 2));
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x1a1252, 0.009);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.38;

const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
const world = new THREE.Group();
scene.add(world);

/* ============ 灯光 ============ */
scene.add(new THREE.HemisphereLight(0x8c7bff, 0x6a2a3e, 0.45));
const key = new THREE.DirectionalLight(0xffd9a0, 1.7);
key.position.set(-6, 14, 10);
key.castShadow = true;
key.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
Object.assign(key.shadow.camera, { left: -10, right: 10, top: 10, bottom: -4, near: 1, far: 40 });
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
scene.add(key);
const rim = new THREE.DirectionalLight(0x5a7dff, 1.6);
rim.position.set(8, 6, -10); scene.add(rim);
const warm = new THREE.PointLight(0xffa640, 22, 14, 1.6);
warm.position.set(0, 2.2, 3.5); scene.add(warm);
const gold = new THREE.PointLight(0xffd36a, 0, 16, 1.5);
gold.position.set(0, 3, 1.2); scene.add(gold);

/* ============ 材质 ============ */
const M = {
  green: new THREE.MeshStandardMaterial({ color: 0x0d5a3a, metalness: 0.55, roughness: 0.32 }),
  greenDark: new THREE.MeshStandardMaterial({ color: 0x083d28, metalness: 0.5, roughness: 0.4 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xffc23a, metalness: 1, roughness: 0.22 }),
  goldSoft: new THREE.MeshStandardMaterial({ color: 0xd9a22c, metalness: 1, roughness: 0.38 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xc8ccd6, metalness: 1, roughness: 0.28 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x0a1220, metalness: 0.6, roughness: 0.5 }),
};
const glowMat = (hex, k = 2.5) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false }); return m; };
const shadowAll = (o, cast = true, recv = false) => o.traverse((c) => { if (c.isMesh) { c.castShadow = cast; c.receiveShadow = recv; } });
const pickables = [];

/* ============ 画布贴图 ============ */
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const radialTex = (stops) => canvasTex(128, 128, (g, w, h) => {
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  stops.forEach(([o, c]) => r.addColorStop(o, c)); g.fillStyle = r; g.fillRect(0, 0, w, h);
});

/* ============ 地面广场 ============ */
{
  const stones = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#1a1030'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const l = 22 + Math.random() * 14;
      g.fillStyle = `hsl(${255 + Math.random() * 30},${30 + Math.random() * 15}%,${l}%)`;
      const ox = (y % 2) * 32;
      g.beginPath(); g.roundRect(x * 64 + ox + 3, y * 64 + 3, 58, 58, 9); g.fill();
    }
  }, [22, 22]);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64),
    new THREE.MeshStandardMaterial({ map: stones, color: 0x9a86d6, roughness: 0.32, metalness: 0.25 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; world.add(floor);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(22, 12),
    new THREE.MeshBasicMaterial({ map: radialTex([[0, '#ffb04acc'], [0.5, '#ff7a3a44'], [1, '#0000']]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  glow.rotation.x = -Math.PI / 2; glow.position.set(0, 0.02, 0.5); world.add(glow);
}

/* ============ 远景：教堂 / 房屋 / 山 / 星空 ============ */
{
  const far = new THREE.Group(); far.position.z = -17; world.add(far);
  const wallMats = [0xc96a3a, 0xe3a64a, 0xb34a52, 0xd9873c, 0x8a4a7a].map((c) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).multiplyScalar(.5), roughness: 0.9, metalness: 0 }));
  const winMat = glowMat(0xffb44a, 1.6);
  for (let i = -12; i <= 12; i++) {
    const w = rand(2.2, 3.4), h = rand(2.4, 5);
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 2.4), wallMats[Math.abs(i * 7) % 5]);
    b.position.set(i * 3.1 + rand(-.3, .3), h / 2, rand(-1, 1)); far.add(b);
    const nw = Math.floor(w / 1.1);
    for (let k = 0; k < nw; k++) for (let r = 0; r < Math.floor((h - .6) / 1.5); r++) {
      if (Math.random() < 0.25) continue;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(.42, .7), winMat);
      win.position.set(b.position.x - w / 2 + .55 + k * 1.05, 1 + r * 1.5, b.position.z + 1.21); far.add(win);
    }
  }
  // 教堂
  const stone = new THREE.MeshStandardMaterial({ color: 0x8a7258, roughness: 0.85 });
  const dome = new THREE.MeshStandardMaterial({ color: 0xe8c36a, metalness: .7, roughness: .35 });
  const church = new THREE.Group();
  const nave = new THREE.Mesh(new THREE.BoxGeometry(7, 5, 5), stone); nave.position.y = 2.5; church.add(nave);
  for (const sx of [-2.2, 2.2]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(1.7, 10, 1.7), stone); t.position.set(sx, 5, 2.6); church.add(t);
    const d = new THREE.Mesh(new THREE.SphereGeometry(1.05, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), dome); d.position.set(sx, 10, 2.6); church.add(d);
    const sp = new THREE.Mesh(new THREE.ConeGeometry(.2, 1.6, 8), dome); sp.position.set(sx, 11.7, 2.6); church.add(sp);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(.5, 1.2), winMat); w.position.set(sx, 8.2, 3.46); church.add(w);
  }
  const cd = new THREE.Mesh(new THREE.SphereGeometry(2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), dome); cd.position.y = 5; church.add(cd);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.4), winMat); door.position.set(0, 1.4, 2.52); church.add(door);
  church.position.set(-17, 0, -3); church.scale.setScalar(.85); far.add(church);
  // 山
  const mt = new THREE.MeshBasicMaterial({ color: 0x1a1450, fog: false });
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(rand(10, 16), rand(8, 14), 5), mt);
    m.position.set(-45 + i * 18 + rand(-3, 3), 3, -60); m.scale.z = .3; world.add(m);
  }
  // 星
  const N = 700, p = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const a = rand(0, Math.PI * 2), e = rand(.1, 1.1), r = 90;
    p[i * 3] = Math.cos(a) * Math.cos(e) * r; p[i * 3 + 1] = Math.sin(e) * r * .8 + 6; p[i * 3 + 2] = -Math.abs(Math.sin(a)) * Math.cos(e) * r - 10;
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xfff1c4, size: 0.5, sizeAttenuation: true, fog: false, transparent: true, opacity: .85 }));
  world.add(stars);
}

/* ============ 主机器 ============ */
const machine = new THREE.Group(); world.add(machine);
const BELT_Y = 0.9;

// 传送带底座
{
  const base = new THREE.Mesh(new RoundedBoxGeometry(12, 0.78, 2.5, 4, 0.12), M.green);
  base.position.set(0, 0.5, 0); machine.add(base);
  for (const z of [-1.28, 1.28]) {
    const rail = new THREE.Mesh(new RoundedBoxGeometry(12.2, 0.22, 0.2, 3, 0.07), M.gold);
    rail.position.set(0, 0.86, z); machine.add(rail);
  }
  // 装饰面板（前脸）
  const flower = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#08301f'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffc23a'; g.lineWidth = 6; g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, 24); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.roundRect(20, 20, w - 40, h - 40, 16); g.stroke();
    g.save(); g.translate(w / 2, h / 2); g.fillStyle = '#ffc23a'; g.strokeStyle = '#ffe28a';
    for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.ellipse(0, -54, 17, 44, 0, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#08301f'; g.beginPath(); g.arc(0, 0, 22, 0, 7); g.fill(); g.fillStyle = '#ffe28a'; g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill(); g.restore();
    g.strokeStyle = '#ffc23a'; g.lineWidth = 4;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w / 2 + s * 90, h / 2); g.bezierCurveTo(w / 2 + s * 130, h / 2 - 50, w / 2 + s * 170, h / 2 + 50, w / 2 + s * 215, h / 2); g.stroke(); }
  });
  const pm = new THREE.MeshStandardMaterial({ map: flower, metalness: .5, roughness: .4, emissive: 0xffffff, emissiveMap: flower, emissiveIntensity: .12 });
  for (const x of [-2.9, 0, 2.9]) {
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(x === 0 ? 3.2 : 2.2, x === 0 ? 0.62 : 0.62), pm);
    pl.position.set(x, 0.5, 1.26); machine.add(pl);
  }
  for (const x of [-5.4, -2, 2, 5.4]) {
    const leg = new THREE.Mesh(new RoundedBoxGeometry(.7, .45, 2.1, 3, .08), M.gold);
    leg.position.set(x, .22, 0); machine.add(leg);
  }
}
// 滚轮
const rollers = [];
{
  const geo = new THREE.CylinderGeometry(0.12, 0.12, 2.0, 14); geo.rotateX(Math.PI / 2);
  const N = 40;
  for (let i = 0; i < N; i++) {
    const r = new THREE.Mesh(geo, M.steel); r.position.set(-5.85 + i * (11.7 / (N - 1)), BELT_Y - 0.12, 0);
    r.castShadow = false; machine.add(r); rollers.push(r);
  }
}
// 立柱 + 顶梁
{
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(new RoundedBoxGeometry(1.15, 4.0, 1.9, 4, 0.14), M.green); p.position.set(sx * 2.75, 2.35, 0); machine.add(p);
    const stripe = new THREE.Mesh(new RoundedBoxGeometry(.18, 3.5, 1.95, 2, .05), M.gold); stripe.position.set(sx * 2.75 - sx * .35, 2.35, 0); machine.add(stripe);
    const base = new THREE.Mesh(new RoundedBoxGeometry(1.5, .4, 2.2, 3, .08), M.gold); base.position.set(sx * 2.75, .98, 0); machine.add(base);
  }
  const beam = new THREE.Mesh(new RoundedBoxGeometry(6.9, 1.35, 1.9, 5, 0.2), M.green); beam.position.set(0, 4.7, 0); machine.add(beam);
  const trim = new THREE.Mesh(new RoundedBoxGeometry(7.1, .16, 2.0, 3, .05), M.gold); trim.position.set(0, 4.02, 0); machine.add(trim);
  const trim2 = trim.clone(); trim2.position.y = 5.38; machine.add(trim2);
  // 铆钉
  const rv = new THREE.SphereGeometry(.07, 8, 8);
  const inst = new THREE.InstancedMesh(rv, M.gold, 80); let n = 0; const d = new THREE.Object3D();
  for (const sx of [-1, 1]) for (let k = 0; k < 8; k++) { d.position.set(sx * 2.75 + sx * .35, 1.5 + k * .42, .97); d.updateMatrix(); inst.setMatrixAt(n++, d.matrix); }
  for (let k = 0; k < 14; k++) for (const z of [.98]) { d.position.set(-3.1 + k * .48, 4.45, z); d.updateMatrix(); inst.setMatrixAt(n++, d.matrix); d.position.y = 4.95; d.updateMatrix(); inst.setMatrixAt(n++, d.matrix); }
  inst.count = n; machine.add(inst);
  // 顶部活塞缸
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(.85, .95, 1.5, 32), M.gold); cyl.position.set(0, 6.15, 0); machine.add(cyl);
  for (const y of [5.6, 6.1, 6.7]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(.93, .07, 10, 40), M.goldSoft); ring.rotation.x = Math.PI / 2; ring.position.set(0, y, 0); machine.add(ring); }
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.gold); cap.position.set(0, 6.9, 0); machine.add(cap);
  // 小气缸
  const c2 = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, 1.2, 16), M.steel); c2.position.set(2.0, 5.95, 0); machine.add(c2);
  const c3 = c2.clone(); c3.position.set(-2.0, 5.95, 0); machine.add(c3);
  // 前面板 + 3 灯
  const panel = new THREE.Mesh(new RoundedBoxGeometry(2.2, .72, .2, 3, .08), M.dark); panel.position.set(0, 4.7, 1.0); machine.add(panel);
  const frame = new THREE.Mesh(new RoundedBoxGeometry(2.4, .9, .12, 3, .06), M.gold); frame.position.set(0, 4.7, .93); machine.add(frame);
}
const lamps = [];
for (let i = -1; i <= 1; i++) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(.1, 16, 16), glowMat(0x39ffc8, 2.4)); m.position.set(i * .55, 4.7, 1.12); machine.add(m); lamps.push(m);
}
// 金管
{
  const pts = [[-2.9, 4.9], [-3.8, 5.0], [-4.7, 4.5], [-4.95, 3.5], [-4.95, 2.6], [-4.6, 1.85], [-3.8, 1.5], [-3.2, 1.5]].map(([x, y]) => new THREE.Vector3(x, y, .1));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.26, 20, false), M.gold); machine.add(tube);
  for (const t of [0.04, 0.3, 0.62, 0.96]) {
    const p = curve.getPoint(t), tan = curve.getTangent(t);
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(.4, .4, .12, 24), M.goldSoft);
    fl.position.copy(p); fl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan); machine.add(fl);
  }
}
// 齿轮
function makeGear(r, teeth, depth, mat) {
  const s = new THREE.Shape(), step = Math.PI * 2 / teeth, ri = r * .84;
  const prof = [[ri, 0], [r, .18], [r, .5], [ri, .68]];
  for (let i = 0; i < teeth; i++) {
    prof.forEach(([rad, f], j) => {
      const an = (i + f) * step, x = Math.cos(an) * rad, y = Math.sin(an) * rad;
      (i === 0 && j === 0) ? s.moveTo(x, y) : s.lineTo(x, y);
    });
  }
  s.closePath();
  const hole = new THREE.Path(); hole.absarc(0, 0, r * .2, 0, Math.PI * 2, true); s.holes.push(hole);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, h = new THREE.Path(); h.absarc(Math.cos(a) * r * .55, Math.sin(a) * r * .55, r * .14, 0, Math.PI * 2, true); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: .04, bevelThickness: .04, bevelSegments: 2, curveSegments: 24 });
  g.translate(0, 0, -depth / 2);
  const m = new THREE.Mesh(g, mat);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * .26, r * .26, depth + .16, 20), M.goldSoft); hub.rotation.x = Math.PI / 2; m.add(hub);
  m.castShadow = true; return m;
}
const gear1 = makeGear(1.2, 16, .32, M.gold), gear2 = makeGear(.75, 10, .32, M.goldSoft);
gear1.position.set(4.05, 3.15, .55); gear2.position.set(4.95, 1.7, .55);
gear1.rotation.z = .1; gear2.rotation.z = .1 + Math.PI / 10;
machine.add(gear1, gear2);
{ // 齿轮背板
  const bp = new THREE.Mesh(new RoundedBoxGeometry(3.2, 3.6, .3, 3, .1), M.greenDark); bp.position.set(4.55, 2.5, .15); machine.add(bp);
}
shadowAll(machine, true, true);
rollers.forEach((r) => { r.castShadow = false; });

// 冲压头
const press = new THREE.Group(); machine.add(press);
const PRESS_UP = 3.75, PRESS_DOWN = 2.34;
{
  const plate = new THREE.Mesh(new RoundedBoxGeometry(2.9, 0.46, 1.55, 4, .1), M.gold); press.add(plate);
  const under = new THREE.Mesh(new RoundedBoxGeometry(2.5, .14, 1.3, 3, .05), M.goldSoft); under.position.y = -.28; press.add(under);
  const pist = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, 2.6, 24), M.steel); pist.position.y = 1.5; press.add(pist);
  for (const x of [-1.05, 1.05]) { const rod = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 2.6, 12), M.steel); rod.position.set(x, 1.5, .0); press.add(rod); }
  shadowAll(press, true, false);
  press.position.y = PRESS_UP;
}
pickables.push(machine);

/* ============ 礼物 ============ */
const GIFT_COLORS = [[0xd8232a, 0xffc23a], [0x1f7ad9, 0xfff2a8], [0x8a2be2, 0xffd36a], [0x0fa070, 0xff5a7a], [0xff6a1f, 0xffe28a]];
function makeGift(bodyHex, ribbonHex) {
  const g = new THREE.Group();
  const bm = new THREE.MeshStandardMaterial({ color: bodyHex, metalness: .25, roughness: .35 });
  const rm = new THREE.MeshStandardMaterial({ color: ribbonHex, metalness: .9, roughness: .25 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(1.4, 1.0, 1.4, 4, .07), bm); body.position.y = .5; g.add(body);
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(.26, 1.0, 1.43), rm); r1.position.y = .5; g.add(r1);
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(1.43, 1.0, .26), rm); r2.position.y = .5; g.add(r2);
  const lid = new THREE.Group(); lid.position.y = 1.0; g.add(lid);
  const l = new THREE.Mesh(new RoundedBoxGeometry(1.52, .28, 1.52, 3, .06), bm); l.position.y = .14; lid.add(l);
  const l1 = new THREE.Mesh(new THREE.BoxGeometry(.26, .3, 1.55), rm); l1.position.y = .14; lid.add(l1);
  const l2 = new THREE.Mesh(new THREE.BoxGeometry(1.55, .3, .26), rm); l2.position.y = .14; lid.add(l2);
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(.24, .075, 10, 24), rm);
    loop.scale.set(1, 1.35, .7); loop.position.set(s * .28, .43, 0); loop.rotation.z = s * -.95; lid.add(loop);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(.13, 14, 14), rm); knot.position.y = .36; lid.add(knot);
  shadowAll(g, true, true);
  g.userData = { bm, rm, lid };
  return g;
}
const gifts = [];
const SPACING = 4.0, LOOP = 12.0, SPEED = 1.15;
for (let i = 0; i < 3; i++) {
  const c = GIFT_COLORS[i]; const g = makeGift(c[0], c[1]);
  g.userData.idx = i; g.userData.ci = i; g.userData.prevX = 0; machine.add(g); gifts.push(g); pickables.push(g);
}
// 彩蛋大礼物（点击触发）
const mega = makeGift(0xffc23a, 0xd8232a); mega.scale.setScalar(0); mega.visible = false; machine.add(mega); pickables.push(mega);
mega.userData.bm.metalness = 1; mega.userData.bm.roughness = .2;
mega.userData.bm.emissive = new THREE.Color(0x553300); 

/* ============ 彩旗 / 灯串 / 皮纳塔 / 一品红 ============ */
const swayers = [];
function papelTex(hex) {
  return canvasTex(256, 330, (g, w, h) => {
    g.fillStyle = hex; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(22 + i * 42, h - 4, 21, 0, Math.PI * 2); g.fill(); }
    g.save(); g.translate(w / 2, h / 2 + 6);
    for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.ellipse(0, -60, 14, 34, 0, 0, 7); g.fill(); g.beginPath(); g.arc(0, -108, 7, 0, 7); g.fill(); }
    g.beginPath(); g.arc(0, 0, 16, 0, 7); g.fill(); g.restore();
    for (const [x, y] of [[40, 100], [216, 100], [40, 240], [216, 240]]) { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-9, -9, 18, 18); g.restore(); }
    for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(30 + i * 33, 54, 5, 0, 7); g.fill(); }
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#ffffff30'; g.fillRect(0, 0, w, 22);
  });
}
{
  const cols = ['#e8263a', '#27b04a', '#a62fd0', '#ffb320', '#1c9ad6', '#ff6aa0'];
  const mats = cols.map((c) => new THREE.MeshBasicMaterial({ map: papelTex(c), transparent: true, alphaTest: .4, side: THREE.DoubleSide, color: 0xffffff, fog: false }));
  const L = 10.5, yTop = 8.9, sag = 1.9;
  const line = (x) => yTop - sag * (1 - (x / L) ** 2);
  const lineMat = new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: .8 });
  const mk = (zz, off) => {
    const pts = []; for (let i = 0; i <= 60; i++) { const x = -L + i / 60 * 2 * L; pts.push(new THREE.Vector3(x, line(x) + off, zz)); }
    world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
  };
  mk(-2.2, 0); mk(-.2, -.6);
  const NF = 15;
  for (let i = 0; i < NF; i++) {
    const x = -L + .7 + i * ((2 * L - 1.4) / (NF - 1));
    const pivot = new THREE.Group(); pivot.position.set(x, line(x), -2.2);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.62), mats[i % cols.length]); f.position.y = -.81; pivot.add(f);
    world.add(pivot); swayers.push({ o: pivot, ph: i * .7, amp: .09 });
  }
  // 灯串
  const lc = [0xffd36a, 0xff6a6a, 0x6affb0, 0x6ab4ff, 0xffa8ff];
  const bulb = new THREE.SphereGeometry(.12, 10, 10);
  const mats2 = lc.map((c) => glowMat(c, 3.2));
  for (let i = 0; i < 44; i++) {
    const x = -L + i / 43 * 2 * L;
    const b = new THREE.Mesh(bulb, mats2[i % 5]); b.position.set(x, line(x) - .6 - Math.sin(i * 1.7) * 0.02 - .12, -.2); world.add(b);
    if (!isMobile && i % 6 === 0) { /* 少量真实灯光太贵，靠辉光 */ }
  }
}
// 皮纳塔
const pinata = new THREE.Group(); world.add(pinata);
{
  const cols = [0xff3b6b, 0xffc21a, 0x25c4ff, 0x39d96a, 0xb04cff, 0xff7a1f, 0xff3b6b];
  const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: .6, metalness: .1, emissive: c, emissiveIntensity: .12 });
  const core = new THREE.Mesh(new THREE.SphereGeometry(.62, 24, 16), mat(0xff3b6b)); core.scale.z = .75; pinata.add(core);
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2;
    const arm = new THREE.Group(); arm.rotation.z = a;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(.34, 1.25, 14), mat(cols[i])); cone.position.y = .95; cone.scale.z = .75; arm.add(cone);
    for (let k = 0; k < 4; k++) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(.045, .02, .62, 5), mat([0xff4fa0, 0xffe040, 0x40e0ff, 0xffffff][k]));
      t.position.set((k - 1.5) * .06, 1.65, 0); t.rotation.z = (k - 1.5) * .12; arm.add(t);
    }
    pinata.add(arm);
  }
  const str = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 4, 6), new THREE.MeshBasicMaterial({ color: 0xffe9a8 })); str.position.y = 3.2; pinata.add(str);
  shadowAll(pinata, true, false);
  pinata.userData.home = new THREE.Vector3(7.4, 5.4, 1.2);
  pinata.position.copy(pinata.userData.home); pinata.scale.setScalar(.95);
}
// 一品红
function makePoinsettia(x, z, s) {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xd2182c, roughness: .6, emissive: 0x4a0008 });
  const grn = new THREE.MeshStandardMaterial({ color: 0x14733a, roughness: .7 });
  for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + r * .4; const arm = new THREE.Group(); arm.rotation.y = a;
    const pet = new THREE.Mesh(new THREE.SphereGeometry(.5, 10, 8), r ? red : grn); pet.scale.set(1.2, .12, .46); pet.position.set(.55 + r * .1, .12 + r * .12, 0); pet.rotation.z = .25 + r * .25; arm.add(pet); g.add(arm);
  }
  for (let i = 0; i < 6; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(.07, 6, 6), glowMat(0xffd23a, 1.3)); d.position.set(Math.cos(i) * .12, .45, Math.sin(i) * .12); g.add(d); }
  g.position.set(x, 0, z); g.scale.setScalar(s); shadowAll(g, true, false); world.add(g);
}
makePoinsettia(7.3, 3.6, 1.2); makePoinsettia(8.8, 1.8, .9); makePoinsettia(-6.8, 4.0, 1.0); makePoinsettia(-8.4, 2.2, .8);

/* ============ 粒子：灰尘 / 火花 / 彩带 ============ */
const dustN = isMobile ? 160 : 380;
const dust = (() => {
  const pos = new Float32Array(dustN * 3), vel = new Float32Array(dustN);
  for (let i = 0; i < dustN; i++) { pos.set([rand(-14, 14), rand(0, 11), rand(-6, 6)], i * 3); vel[i] = rand(.1, .35); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: .09, color: 0xffd98a, transparent: true, opacity: .7, depthWrite: false, blending: THREE.AdditiveBlending, map: radialTex([[0, '#fff'], [1, '#0000']]) }));
  world.add(pts); return { pts, pos, vel };
})();

const SPARK_N = 260;
const sparks = (() => {
  const pos = new Float32Array(SPARK_N * 3), col = new Float32Array(SPARK_N * 3), vel = new Float32Array(SPARK_N * 3), life = new Float32Array(SPARK_N);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: .34, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: radialTex([[0, '#fff'], [.4, '#ffd36a'], [1, '#0000']]), toneMapped: false }));
  pts.frustumCulled = false; world.add(pts); return { pts, pos, col, vel, life, head: 0 };
})();
function burstSparks(x, y, z, n = 60, speed = 6) {
  for (let i = 0; i < n; i++) {
    const k = sparks.head++ % SPARK_N, a = rand(0, Math.PI * 2), u = rand(-.2, 1), s = rand(speed * .3, speed);
    sparks.pos.set([x + rand(-.8, .8), y, z + rand(-.4, .4)], k * 3);
    sparks.vel.set([Math.cos(a) * s * (1 - u * .4), Math.max(0.4, u) * s * .9 + 1, Math.sin(a) * s * .5 + 1.4], k * 3);
    sparks.life[k] = rand(.5, 1);
  }
}
const CONF_N = isMobile ? 260 : 520;
const confetti = (() => {
  const geo = new THREE.PlaneGeometry(.16, .1);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), CONF_N);
  mesh.frustumCulled = false;
  const pal = [0xff3b6b, 0xffc21a, 0x25c4ff, 0x39d96a, 0xb04cff, 0xff7a1f, 0xffffff].map((c) => new THREE.Color(c));
  const d = { mesh, p: new Float32Array(CONF_N * 3), v: new Float32Array(CONF_N * 3), r: new Float32Array(CONF_N * 3), rv: new Float32Array(CONF_N * 3), life: new Float32Array(CONF_N), head: 0, dummy: new THREE.Object3D() };
  for (let i = 0; i < CONF_N; i++) { mesh.setColorAt(i, pal[i % 7]); d.dummy.scale.setScalar(0); d.dummy.updateMatrix(); mesh.setMatrixAt(i, d.dummy.matrix); }
  world.add(mesh); return d;
})();
function burstConfetti(x, y, z, n = 140, power = 9) {
  for (let i = 0; i < n; i++) {
    const k = confetti.head++ % CONF_N, a = rand(0, Math.PI * 2), s = rand(power * .3, power);
    confetti.p.set([x, y, z], k * 3);
    confetti.v.set([Math.cos(a) * s * .8, rand(.5, 1) * power * 1.1, Math.sin(a) * s * .6 + 2], k * 3);
    confetti.r.set([rand(0, 6), rand(0, 6), rand(0, 6)], k * 3);
    confetti.rv.set([rand(-12, 12), rand(-12, 12), rand(-12, 12)], k * 3);
    confetti.life[k] = rand(2.4, 4);
  }
}

/* ============ 揭晓：光束 + 光芒 ============ */
const reveal = new THREE.Group(); reveal.visible = false; machine.add(reveal);
const beamMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  uniforms: { uO: { value: 0 }, uT: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec2 vUv; uniform float uO,uT; void main(){float a=pow(vUv.y,1.6)*(0.75+0.25*sin(vUv.x*60.+uT*3.));gl_FragColor=vec4(vec3(1.,.78,.3)*a*1.2,a*uO);}',
});
{
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.6, .7, 11, 40, 1, true), beamMat); beam.position.y = 6.2; reveal.add(beam);
  const rays = canvasTex(512, 512, (g, w, h) => {
    g.translate(w / 2, h / 2);
    for (let i = 0; i < 18; i++) { g.rotate(Math.PI / 9); const gr = g.createLinearGradient(0, 0, 0, -250); gr.addColorStop(0, '#fff6c8ee'); gr.addColorStop(1, '#ffc23a00'); g.fillStyle = gr; g.beginPath(); g.moveTo(-9, 0); g.lineTo(0, -250); g.lineTo(9, 0); g.fill(); }
    const r = g.createRadialGradient(0, 0, 0, 0, 0, 120); r.addColorStop(0, '#fffbe0'); r.addColorStop(1, '#ffc23a00'); g.fillStyle = r; g.fillRect(-256, -256, 512, 512);
  });
  var raySprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: rays, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, fog: false }));
  raySprite.scale.setScalar(13); raySprite.position.y = 2.2; reveal.add(raySprite);
}

/* ============ 音效（WebAudio 沉浸音效引擎，含圣诞八音盒 BGM + 机械氛围 + 全套动作音效） ============ */
const soundBtn = $('#sound');
const sfx = createAudioEngine(soundBtn);
soundBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  sfx.toggle();
});

/* ============ 交互状态机 ============ */
const state = { mode: 'idle', t: 0, shake: 0, fadeGifts: 1, impacted: false, dropHissed: false, lidPopped: false, pressVel: 0, megaScale: 0, lidVy: 0, lidSpin: 0, lidOff: 0, fountain: 0 };
let hasInteracted = false;
const hint = $('#hint');
setTimeout(() => hint.classList.add('show'), 4500);

function activate() {
  if (state.mode !== 'idle') return;
  sfx.unlock();
  hasInteracted = true; hint.classList.remove('show');
  state.mode = 'mega'; state.t = 0; state.impacted = false; state.dropHissed = false; state.lidPopped = false; state.fountain = 0;
  mega.visible = true; mega.scale.setScalar(0); mega.userData.lid.position.set(0, 1.0, 0); mega.userData.lid.rotation.set(0, 0, 0);
  state.lidOff = 0; state.lidVy = 0;
  sfx.click();
  sfx.megaStart();
}
function closeModal() {
  const m = $('#modal'); if (m.open) m.close();
  if (state.mode !== 'closing' && state.mode !== 'idle') sfx.close();
  state.mode = 'closing'; state.t = 0;
}
$('#go').addEventListener('mouseenter', () => sfx.hover());
$('#go').addEventListener('click', () => { sfx.unlock(); activate(); });
$('#again').addEventListener('click', () => { sfx.click(); closeModal(); });
$('#claim').addEventListener('mouseenter', () => sfx.hover());
$('#claim').addEventListener('click', () => sfx.click());
$('#modal').addEventListener('cancel', (e) => { e.preventDefault(); closeModal(); });
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });

/* 指针 */
const ptr = { x: 0, y: 0, sx: 0, sy: 0, dx: 0 };
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let wasHoveringMachine = false;
addEventListener('pointermove', (e) => { ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = e.clientY / innerHeight * 2 - 1; if (e.pointerType === 'mouse') hoverTest(e); });
function pick(e) {
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  return ray.intersectObjects(pickables, true).length > 0;
}
function hoverTest(e) {
  if (e.target === canvas) {
    const hit = pick(e);
    canvas.classList.toggle('hover', hit);
    if (hit && !wasHoveringMachine) sfx.hover();
    wasHoveringMachine = hit;
  } else {
    wasHoveringMachine = false;
  }
}
canvas.addEventListener('pointerdown', (e) => { sfx.unlock(); if (pick(e)) activate(); });

/* ============ 响应式取景 ============ */
const LOOK = new THREE.Vector3(0, 3.4, 0);
let camDist = 20, baseFov = 34;
function resize() {
  const w = innerWidth, h = innerHeight, a = w / h;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = a;
  if (a >= 1.15) {                      // 桌面：文字在左，机器偏右
    baseFov = 34; camera.fov = baseFov;
    const t = Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
    camDist = Math.max(5.9 / t, 8.6 / (t * a));
    const shift = a > 1.5 ? .15 : .2;
    camera.setViewOffset(w, h, -w * shift, h * .02, w, h);
  } else {                              // 竖屏：文字在上，机器居中偏下
    baseFov = 44; camera.fov = baseFov;
    const t = Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
    camDist = Math.max(6.4 / t, 7.0 / (t * a));
    camera.setViewOffset(w, h, 0, -h * (a < .6 ? .03 : .02), w, h);
  }
  camera.updateProjectionMatrix();
}

/* ============ 后处理 ============ */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), isMobile ? .32 : .4, .5, 1.05);
composer.addPass(bloom);
composer.addPass(new OutputPass());
addEventListener('resize', resize); resize();

/* ============ 主循环 ============ */
const clock = new THREE.Clock(); let T = 0, intro = 0, beltPhase = 0;
const tmp = new THREE.Object3D(), up = new THREE.Vector3();
let plateY = PRESS_UP, lastStampGift = -1, stampCool = 0, wasUnder = false, gearTickAcc = 0;

function updatePress(dt, targetY, kDown = 16, kUp = 9) {
  const k = targetY < plateY ? kDown : kUp;
  plateY += (targetY - plateY) * (1 - Math.exp(-k * dt));
  press.position.y = plateY;
}

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05); T += dt; stampCool -= dt;
  intro = Math.min(1, intro + dt / 2.6); const ie = 1 - Math.pow(1 - intro, 3);

  // ---- 相机
  ptr.sx += (ptr.x - ptr.sx) * (1 - Math.exp(-4 * dt)); ptr.sy += (ptr.y - ptr.sy) * (1 - Math.exp(-4 * dt));
  const yaw = ptr.sx * .2 + (1 - ie) * .7, pitch = ptr.sy * .06;
  const d = camDist * (1 + (1 - ie) * .45);
  camera.position.set(LOOK.x + Math.sin(yaw) * d, 5.2 + pitch * 14 + (1 - ie) * 3, LOOK.z + Math.cos(yaw) * d);
  if (state.shake > 0.001) { camera.position.x += rand(-1, 1) * state.shake; camera.position.y += rand(-1, 1) * state.shake; state.shake *= Math.exp(-7 * dt); }
  camera.lookAt(LOOK);

  // ---- 传送带 / 礼物
  const beltK = state.mode === 'idle' || state.mode === 'closing' ? 1 : state.mode === 'mega' ? 0.25 : 0.12;
  beltPhase += SPEED * dt * beltK;
  rollers.forEach((r) => { r.rotation.z = -beltPhase / .12; });

  const showNormal = state.mode === 'idle' || state.mode === 'closing';
  state.fadeGifts += ((showNormal ? 1 : 0) - state.fadeGifts) * (1 - Math.exp(-6 * dt));

  let nearest = 99;
  gifts.forEach((g, i) => {
    let x = ((i * SPACING + beltPhase + LOOP / 2) % LOOP + LOOP) % LOOP - LOOP / 2;
    if (x < g.userData.prevX - 1) { g.userData.ci = (g.userData.ci + 3) % GIFT_COLORS.length; const c = GIFT_COLORS[g.userData.ci]; g.userData.bm.color.setHex(c[0]); g.userData.rm.color.setHex(c[1]); }
    g.userData.prevX = x;
    g.position.set(x, BELT_Y, 0);
    const edge = smooth(5.6, 4.6, Math.abs(x));
    // 压扁耦合：冲压头底面
    const plateBottom = plateY - .23;
    let sy = 1;
    if (Math.abs(x) < 2.1) sy = clamp((plateBottom - BELT_Y) / 1.42, .62, 1);
    g.scale.set((1 + (1 - sy) * .35) * edge * state.fadeGifts, sy * edge * state.fadeGifts, (1 + (1 - sy) * .35) * edge * state.fadeGifts);
    g.rotation.y = Math.sin(T * .8 + i) * .08;
    g.visible = g.scale.x > .01;
    if (Math.abs(x) < Math.abs(nearest)) nearest = x;
  });

  // ---- 冲压头逻辑
  if (state.mode === 'idle' || state.mode === 'closing') {
    const under = Math.abs(nearest) < .45 && state.fadeGifts > .8;
    if (under && !wasUnder) sfx.pressHiss(false);
    wasUnder = under;
    updatePress(dt, under ? PRESS_DOWN : PRESS_UP);
    if (plateY < PRESS_DOWN + .22 && stampCool <= 0 && state.fadeGifts > .8) {
      stampCool = 1.2; state.shake = Math.max(state.shake, .035);
      burstSparks(0, BELT_Y + .9, 1, 26, 4.5); sfx.stamp(false);
    }
  } else {
    wasUnder = false;
  }

  // ---- 彩蛋序列
  if (state.mode === 'mega') {
    state.t += dt; const t = state.t;
    const sc = t < .7 ? easeOutBack(clamp(t / .7, 0, 1)) * 1.12 : 1.12;
    state.megaScale = sc;
    let squash = 1;
    mega.position.set(0, BELT_Y, 0);
    if (t < 1.0) updatePress(dt, PRESS_UP + .35, 8, 8);
    else if (t < 1.5) {
      if (!state.dropHissed) { state.dropHissed = true; sfx.pressHiss(true); }
      updatePress(dt, PRESS_DOWN - .02, 22, 9);
      if (!state.impacted && plateY < PRESS_DOWN + .3) {
        state.impacted = true; state.shake = .16; burstSparks(0, BELT_Y + 1.1, 1, 120, 9); burstConfetti(0, BELT_Y + 1.5, 1, 160, 10);
        sfx.stamp(true); hasInteracted = true;
      }
      squash = clamp((plateY - .23 - BELT_Y) / (1.42 * 1.12), .6, 1);
    } else {
      updatePress(dt, PRESS_UP + .6, 8, 5);
      const lt = t - 1.5;
      if (lt < .05 && !state.lidPopped) { state.lidPopped = true; state.lidVy = 9; state.lidSpin = rand(-4, 4); sfx.lidPop(); reveal.visible = true; }
      state.lidVy -= 14 * dt; state.lidOff += state.lidVy * dt;
      const lid = mega.userData.lid; lid.position.y = 1.0 + Math.max(0, state.lidOff);
      lid.position.x = Math.sin(lt * 2) * state.lidOff * .15; lid.rotation.z += state.lidSpin * dt * (state.lidOff > 0 ? 1 : 0);
      if (state.lidOff < -.0 && state.lidVy < 0) { state.lidOff = 0; state.lidVy *= -.35; state.lidSpin *= .5; }
      // 喷泉
      state.fountain += dt;
      if (lt < 1.8 && Math.floor(state.fountain * 40) !== Math.floor((state.fountain - dt) * 40)) {
        burstConfetti(0, BELT_Y + 1.4, .4, 6, 8); burstSparks(0, BELT_Y + 1.4, .4, 3, 6);
        if (Math.random() < 0.35) sfx.sparkle();
      }
      beamMat.uniforms.uO.value = Math.min(1, lt / .6) * .55; gold.intensity = 90 * Math.min(1, lt / .5);
      raySprite.material.opacity = Math.min(1, lt / .6); raySprite.material.rotation += dt * .45;
      raySprite.scale.setScalar(13 + Math.sin(T * 4) * .6);
      if (lt > 2.1) { state.mode = 'modal'; sfx.fanfare(); $('#modal').showModal(); }
    }
    mega.scale.set(sc * (1 + (1 - squash) * .35), sc * squash, sc * (1 + (1 - squash) * .35));
  } else if (state.mode === 'modal') {
    updatePress(dt, PRESS_UP + .6, 8, 5);
    beamMat.uniforms.uO.value = .55 + Math.sin(T * 3) * .08; raySprite.material.rotation += dt * .45;
    if (Math.random() < .3) burstConfetti(rand(-.3, .3), BELT_Y + 1.4, .4, 3, 8);
  }
  if (state.mode === 'closing') {
    state.t += dt;
    const k = Math.max(0, 1 - state.t / .5);
    mega.scale.setScalar(state.megaScale * k); beamMat.uniforms.uO.value *= k; raySprite.material.opacity *= k; gold.intensity *= k;
    if (state.t > .55) { state.mode = 'idle'; mega.visible = false; reveal.visible = false; state.lidPopped = false; state.lidOff = 0; gold.intensity = 0; beamMat.uniforms.uO.value = 0; raySprite.material.opacity = 0; }
  }
  beamMat.uniforms.uT.value = T;

  // ---- 齿轮 / 指示灯 / 摇摆
  const gs = dt * 1.1 * (state.mode === 'idle' ? 1 : .5);
  gear1.rotation.z += gs; gear2.rotation.z -= gs * (16 / 10);
  gearTickAcc += gs;
  if (gearTickAcc >= Math.PI / 8) { gearTickAcc -= Math.PI / 8; sfx.gearTick(); }
  lamps.forEach((l, i) => { const on = .5 + .5 * Math.sin(T * 3 - i * 1.1); l.material.color.setRGB(.2 + on * .5, 1 * (.9 + on * 1.6), .78 * (.9 + on * 1.6)); });
  swayers.forEach((s) => { s.o.rotation.z = Math.sin(T * 1.3 + s.ph) * s.amp; s.o.rotation.x = Math.sin(T * .9 + s.ph * 1.3) * .06; });
  pinata.rotation.z = Math.sin(T * 1.1) * .13; pinata.rotation.y = Math.sin(T * .7) * .4;
  pinata.position.x = pinata.userData.home.x + Math.sin(T * 1.1) * .15;
  warm.intensity = 22 + Math.sin(T * 2.2) * 3;

  // ---- 粒子
  {
    const p = dust.pos; for (let i = 0; i < dustN; i++) { p[i * 3 + 1] += dust.vel[i] * dt; p[i * 3] += Math.sin(T * .5 + i) * .15 * dt; if (p[i * 3 + 1] > 11) { p[i * 3 + 1] = 0; } }
    dust.pts.geometry.attributes.position.needsUpdate = true;
  }
  {
    const { pos, vel, life, col } = sparks;
    for (let i = 0; i < SPARK_N; i++) {
      if (life[i] <= 0) { col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; continue; }
      life[i] -= dt * 1.1; vel[i * 3 + 1] -= 11 * dt; pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      if (pos[i * 3 + 1] < .05) { pos[i * 3 + 1] = .05; vel[i * 3 + 1] *= -.4; }
      const l = Math.max(0, life[i]); col[i * 3] = 2.2 * l; col[i * 3 + 1] = 1.6 * l; col[i * 3 + 2] = .55 * l;
    }
    sparks.pts.geometry.attributes.position.needsUpdate = true; sparks.pts.geometry.attributes.color.needsUpdate = true;
  }
  {
    const c = confetti, dm = c.dummy;
    for (let i = 0; i < CONF_N; i++) {
      if (c.life[i] <= 0) { continue; }
      c.life[i] -= dt;
      c.v[i * 3 + 1] -= 9 * dt; c.v[i * 3] *= (1 - .6 * dt); c.v[i * 3 + 2] *= (1 - .6 * dt);
      if (c.v[i * 3 + 1] < -2.2) c.v[i * 3 + 1] = -2.2 + Math.sin(T * 8 + i) * .3;
      c.p[i * 3] += c.v[i * 3] * dt; c.p[i * 3 + 1] += c.v[i * 3 + 1] * dt; c.p[i * 3 + 2] += c.v[i * 3 + 2] * dt;
      if (c.p[i * 3 + 1] < .06) { c.p[i * 3 + 1] = .06; c.v[i * 3 + 1] = 0; c.v[i * 3] *= .8; c.rv[i * 3] = c.rv[i * 3 + 1] = c.rv[i * 3 + 2] = 0; }
      c.r[i * 3] += c.rv[i * 3] * dt; c.r[i * 3 + 1] += c.rv[i * 3 + 1] * dt; c.r[i * 3 + 2] += c.rv[i * 3 + 2] * dt;
      dm.position.set(c.p[i * 3], c.p[i * 3 + 1], c.p[i * 3 + 2]); dm.rotation.set(c.r[i * 3], c.r[i * 3 + 1], c.r[i * 3 + 2]);
      dm.scale.setScalar(c.life[i] > .4 ? 1.2 : Math.max(0, c.life[i] / .4) * 1.2); dm.updateMatrix(); c.mesh.setMatrixAt(i, dm.matrix);
    }
    c.mesh.instanceMatrix.needsUpdate = true;
  }

  composer.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(() => { frame(); setTimeout(() => $('#loader').classList.add('done'), 350); });
window.__scene = { activate, state, sfx }; // 调试用
