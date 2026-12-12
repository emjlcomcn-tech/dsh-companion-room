// Cozy Loft 主题外壳：cyber（默认，只有原来的幕墙）/ cozy（Cozy Loft 外壳 GLB）
// 公开面：mountTheme(scene, facades) → { cut(pos), layout(theme) }
// 挂 window.taRoomShell（状态）、window.taRoomTheme（当前主题）、window.taSetRoomTheme(切主题)
// 支持 ?roomTheme=cyber|cozy 预览；房间 API 上的 roomThemeFromLayout(theme) 用布局里带的主题
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { W, D, WH } from './room.js';
import * as TX from './tex.js';
import { overcastGrade } from './tod.js';

export const SHELL_URL = '/r3d/loft-shell.glb';
export const SHELL_PARTS = ['N', 'S', 'E', 'W', 'Roof'];

// 外壳的内表面在房间坐标里的位置：四面墙比房间的墙线往屋里 0.1m（露台那侧没有墙）
export const SHELL_FACE = { north: 0.10, south: 9.90, west: 0.10, east: 15.50 };

// 外壳的窗洞（房间坐标，和外壳 GLB 里的洞口一一对应）
// 都是 [u0, u1, y0, y1]：west / east 的 u 是 z，north / south 的 u 是 x
export const SHELL_OPENINGS = {
  west: [[1.15, 2.35, .45, 4.6], [3.3, 9.3, 3.0, 4.7], [6.35, 7.15, 1.45, 2.25]],
  north: [[1.4, 5.4, 3.0, 4.7], [6.15, 15.55, .04, 5.51]],
  east: [[.02, 5.99, .04, 5.51]],
  south: [[7.15, 8.55, 0, 2.75], [8.95, 11.25, .95, 2.75]],
};

// 南墙真正透光的四块玻璃（不含胡桃木门扇、门框和横窗中梃）
export const SOUTH_GLASS = [
  [8.21, 8.49, .03, 2.32],     // 大门东侧采光条
  [7.21, 8.49, 2.38, 2.69],    // 大门上方气窗
  [9.01, 10.075, 1.01, 2.69],  // 餐桌横窗左扇
  [10.125, 11.19, 1.01, 2.69], // 餐桌横窗右扇
];

// 外壳的屋顶（L 形，露台上方露天）：[x0, x1, z0, z1]
export const SHELL_ROOF = [[-0.1, 15.7, -0.1, 6.19], [-0.1, 11.84, 6.19, 10.1]];

// 屋面梁的位置（暖灯贴着梁打）
export const SHELL_BEAMS = [.45, 2.55, 4.65, 6.75, 8.85, 10.95, 12.55, 14.35];

// 饰面：按材质名上色（外壳自带贴图，这里只调底色和粗糙度；Glass 不动，保留透明）
const FINISH = {
  Plaster: { color: 0xf4e8d8, roughness: 1 },   // 暖粉笔色墙面
  WoodSlat: { color: 0xd8c6ae, roughness: .9 },
  WoodWarm: { color: 0xd9c19c, roughness: 1 },   // 哑光橡木搁板
  DoorWalnut: { color: 0x8f6646, roughness: .62 },
};

// 四盏暖色射灯：[x, y, z, 角度, 目标点]，贴在屋面梁下面往上打
const WARM_LIGHTS = [
  [6.75, 4.55, 1.5, .95, [6.75, 5.28, 1.5]],
  [8.85, 4.55, 1.5, .95, [8.85, 5.28, 1.5]],
  [10.95, 4.55, 1.5, .95, [10.95, 5.28, 1.5]],
  [8.85, 4.55, 3.4, .88, [8.85, 5.28, 3.4]],
];
const WARM_COLOR = 16764826;

// 外壳的窗洞在世界坐标里的四角（光柱按这个算）
export function shellOpenings() {
  const out = [];
  // 四角是 [x, y, u]：u 是这面墙上的水平坐标（x = 常量的墙用 z，z = 常量的墙用 x）
  const face = (place, u0, u1, y0, y1, inward) => {
    const corners = [[u0, y0], [u1, y0], [u1, y1], [u0, y1]]
      .map(([u, y]) => place(u, y))
      .map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    out.push({ corners, inward: new THREE.Vector3(inward[0], inward[1], inward[2]) });
  };
  // x = 常量的墙（west / east），水平坐标是 z
  const faceX = (x, u0, u1, y0, y1, inward) => face((u, y) => [x, y, u], u0, u1, y0, y1, inward);
  // z = 常量的墙（north / south），水平坐标是 x
  const faceZ = (z, u0, u1, y0, y1, inward) => face((u, y) => [u, y, z], u0, u1, y0, y1, inward);
  for (const [u0, u1, y0, y1] of SHELL_OPENINGS.west) faceX(SHELL_FACE.west, u0, u1, y0, y1, [1, 0, 0]);
  for (const [u0, u1, y0, y1] of SHELL_OPENINGS.north) faceZ(SHELL_FACE.north, u0, u1, y0, y1, [0, 0, 1]);
  for (const [u0, u1, y0, y1] of SHELL_OPENINGS.east) faceX(SHELL_FACE.east, u0, u1, y0, y1, [-1, 0, 0]);
  for (const [u0, u1, y0, y1] of SOUTH_GLASS) faceZ(SHELL_FACE.south, u0, u1, y0, y1, [0, 0, -1]);
  return out;
}

// 按材质名套饰面：暖粉笔色墙面、哑光橡木搁板、屋面梁换成木纹的 BeamDark 副本
function applyFinish(root) {
  let beamBase = null;
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of list) {
      if (!m || !m.name) continue;
      const f = FINISH[m.name];
      if (f) {
        m.color.setHex(f.color);
        if (f.roughness != null) m.roughness = f.roughness;
        m.needsUpdate = true;
      }
      if (m.name === 'BeamDark' && !beamBase) beamBase = m;
    }
  });
  const roof = root.getObjectByName('Cozy_Roof');
  if (roof && beamBase) {
    const grain = beamBase.clone();
    const wood = TX.wood({ tone: [.54, .39, .26], rows: 2, seed: 41, size: 512, gap: 0, vary: .1, gloss: .36, grainStrength: .72 });
    grain.map = wood.map; grain.normalMap = wood.normalMap; grain.roughnessMap = wood.roughnessMap;
    grain.color.setHex(0xc0ab90);
    grain.roughness = 1;
    grain.needsUpdate = true;
    roof.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'BeamDark') o.material = grain; });
  }
}

// 外壳玻璃上的雨痕：铺在外侧玻璃/窗框之外（排除磨砂浴窗），按 mesh.visible 开关（避免 GTAOPass 黑块）。
function addShellRain(parts) {
  const base = TX.rainStreaks(), out = [];
  const add = (node, w, h, pos, rotY) => {
    const t = base.clone();
    t.repeat.set(w / 1.2, h / 2.4); t.needsUpdate = true;
    const m = new THREE.MeshBasicMaterial({ map: t, color: 0xd8ecff, transparent: true, opacity: .65, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.y = rotY;
    mesh.renderOrder = 4;
    mesh.visible = false;
    mesh.userData.noAO = true;
    mesh.userData.noNav = true;
    node.add(mesh);
    out.push(mesh);
  };
  for (const [u0, u1, y0, y1] of SHELL_OPENINGS.west.slice(0, 2)) add(parts.W, u1 - u0, y1 - y0, [-.106, (y0 + y1) / 2, (u0 + u1) / 2], Math.PI / 2);
  for (const [u0, u1, y0, y1] of SHELL_OPENINGS.north) add(parts.N, u1 - u0, y1 - y0, [(u0 + u1) / 2, (y0 + y1) / 2, -.068], 0);
  for (const [u0, u1, y0, y1] of SHELL_OPENINGS.east) add(parts.E, u1 - u0, y1 - y0, [15.668, (y0 + y1) / 2, (u0 + u1) / 2], Math.PI / 2);
  for (const [u0, u1, y0, y1] of SOUTH_GLASS) add(parts.S, u1 - u0, y1 - y0, [(u0 + u1) / 2, (y0 + y1) / 2, 10.068], 0);
  return out;
}

export function mountTheme(scene, facades) {
  const w = window, query = new URLSearchParams(location.search).get('roomTheme');
  const valid = (t) => t === 'cyber' || t === 'cozy';
  const preview = valid(query) ? query : null, initial = w.taRoomTheme;
  let selected = valid(initial), root = null, camera = null, currentMode = 'night', currentOvercast = 0, readyPromise = Promise.resolve();
  const state = w.taRoomShell = { theme: 'cyber', phase: 'idle', active: false, cut: {}, error: '', rain: [] };
  const parts = {};
  // 剖切：按相机位置决定哪几面该藏起来
  function cut(pos) {
    camera = pos;
    if (!pos) return;
    const flags = { N: pos.z >= -.04, S: pos.z <= D + .1, E: pos.x <= W + .1, W: pos.x >= -.04, Roof: pos.y < WH };
    const [west, north, east, corner] = facades;
    west.visible = !state.active && flags.W; north.visible = !state.active && flags.N;
    east.visible = !state.active && flags.E; corner.visible = north.visible || east.visible;
    if (root) for (const key in flags) parts[key].visible = flags[key];
    state.cut = flags;
  }
  // 暖灯：直接实例化 SpotLight，在 cozy 的白天调暗、黄昏/夜晚亮起
  const warm = [];
  function lights(on) {
    if (on && !warm.length) WARM_LIGHTS.forEach(([x, y, z, a, to], k) => {
      const l = new THREE.SpotLight(WARM_COLOR, 9, 8, a, .9, 1.7);
      l.name = 'taCozyLight' + k; l.castShadow = false;
      l.position.set(x, y, z);
      const t = new THREE.Object3D(); t.position.set(to[0], to[1], to[2]); l.target = t;
      scene.add(l, t); warm.push(l, t);
    });
    const beamI = overcastGrade(currentOvercast, currentMode).beam;
    for (const o of warm) {
      o.visible = on;
      if (o.isSpotLight) o.intensity = on ? beamI : 0;
    }
    state.lights = warm.length;
  }
  function sync() {
    state.active = !!root && state.theme === 'cozy';
    if (root) root.visible = state.active;
    lights(state.active);
    cut(camera);
    w.taRoomThemeChanged?.(state.theme);
  }
  function set(t) {
    if (!valid(t)) return;
    state.theme = w.taRoomTheme = t; sync();
    if (t !== 'cozy' || root || state.phase === 'loading') return;
    state.phase = 'loading'; state.error = '';
    readyPromise = Promise.resolve().then(() => new GLTFLoader().loadAsync(SHELL_URL)).then(({ scene: s }) => {
      let meshes = 0; s.traverse((n) => { if (n.isMesh) { meshes++; n.receiveShadow = true; n.castShadow = true; } });
      for (const k of SHELL_PARTS) { parts[k] = s.getObjectByName('Cozy_' + k); if (!parts[k]) throw new Error('Missing Cozy_' + k); }
      if (!meshes) throw new Error('Empty loft shell');
      applyFinish(s);
      state.rain = addShellRain(parts);
      s.userData.noNav = true; s.visible = false; scene.add(s); root = s; state.phase = 'ready'; sync();
    }).catch((e) => { state.phase = 'error'; state.error = String(e.message || e); state.theme = w.taRoomTheme = 'cyber'; sync(); });
  }
  w.taSetRoomTheme = (t) => { if (valid(t)) { selected = true; set(t); } };
  set(preview || (selected ? initial : 'cyber'));
  return {
    cut,
    layout(t) { if (!selected && !preview && valid(t)) set(t); },
    setMode(m) { currentMode = m || 'night'; lights(state.active); },
    setOvercast(oc) { const v = oc || 0; if (v === currentOvercast) return; currentOvercast = v; lights(state.active); },
    ready: () => readyPromise,
  };
}
