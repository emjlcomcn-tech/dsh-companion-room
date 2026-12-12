// 房间外的郊区：和地图共用 src/loft-layout.js 的同一份布局数据（地块、道路、树、路灯、住宅）。
// 全部内容放在一个组里，只有 Cozy Loft 主题才显示；cyber 主题继续用原来的塔楼（room.js 的 buildCity）。
//
// ---- 地图坐标 → 房间坐标 的唯一变换（常量都在这里，别处不要再写一遍）----
//   roomX = (mapX - MAP_ORIGIN.x) * MAP_SCALE
//   roomZ = (mapZ - MAP_ORIGIN.z) * MAP_SCALE
// 房间占地 15.6 × 10 m（room.js 的 W / D），它的中心落在地图坐标系里 home 地块（-17, 29）的中心上，
// 所以 MAP_ORIGIN = home 中心 - 房间中心 = (-17 - W/2, 29 - D/2)。
import * as THREE from 'three';
import { buildLoftLayout, LOFT_SEED } from './loft-layout.js';
import { mulberry, loftWindowTex, loftSlateRoofTex, loftSidingTex, loftWetPuddleTex, loftWetStreakTex, loftGlowPoolTex, loftGrateTex, loftHorizonTex } from './tex.js';
import { W, D, WH, LY } from './room.js';
import { TERRACE } from './terrace.js';
import { windSlant } from './tod.js';

export const MAP_SCALE = 1;                      // 1 : 1（米）
export const MAP_ORIGIN = { x: -24.8, z: 24 };   // 房间原点 (0,0) 在地图坐标系里的位置
export const MAP_HOME = { x: -17, z: 29 };       // home 地块在地图坐标系里的中心
export const toRoomX = (mx) => (mx - MAP_ORIGIN.x) * MAP_SCALE;
export const toRoomZ = (mz) => (mz - MAP_ORIGIN.z) * MAP_SCALE;

// 目的地的坐标：和 src/city-map.js 里的 places 一致（那个模块没有导出 places，这里照抄同一份数据）
export const PLACES = {
  home:     { x: -17, z: 29, h: 16 },
  bakery:   { x: -47, z: 0, h: 4.5 },
  garden:   { x: 17, z: 0, h: 2 },
  library:  { x: 17, z: -29, h: 6 },
  office:   { x: -17, z: -29, h: 10 },
  park:     { x: 48, z: 29, h: 2 },
  shopping: { x: -47, z: 29, h: 5.5 },
  cafe:     { x: 17, z: 29, h: 4 },
  cinema:   { x: -17, z: 0, h: 7 },
  gym:      { x: 48, z: -29, h: 6 },
  hospital: { x: -47, z: -29, h: 9 },
};

// 房间 + 露台那块由楼板和露台甲板填：地面、广场、草坪这些平面都得挖掉这块（L 形，三段矩形），
// 不然整块地皮会盖住露台里的泳池（水面 -0.073，地皮 -0.05 / -0.06）。
// 北半段只挖到楼板东沿（W + .25），南半段拆成房间南半段（到 D）与露台两段，避免挖出空洞。
export const FOOTPRINT = [
  { x0: -.1, x1: W + .25, z0: -.1, z1: TERRACE.z + .1 },                 // 房间北半段
  { x0: -.1, x1: TERRACE.x, z0: TERRACE.z - .1, z1: D },                  // 房间南半段：楼板南沿就是 D
  { x0: TERRACE.x, x1: TERRACE.right, z0: TERRACE.z, z1: TERRACE.back },  // 露台
];

// 把一个矩形（x0..x1, z0..z1）按 FOOTPRINT 的三段洞切成若干块，每块都不碰洞
export function clipRect(x0, x1, z0, z1) {
  let rects = [[x0, x1, z0, z1]];
  for (const H of FOOTPRINT) {
    const next = [];
    for (const [a, b, c, d] of rects) {
      if (b <= H.x0 || a >= H.x1 || d <= H.z0 || c >= H.z1) { next.push([a, b, c, d]); continue; }
      const push = (p, q, r, s) => { if (q - p > 1e-4 && s - r > 1e-4) next.push([p, q, r, s]); };
      push(a, Math.min(b, H.x0), c, d);
      push(Math.max(a, H.x1), b, c, d);
      const mx0 = Math.max(a, H.x0), mx1 = Math.min(b, H.x1);
      push(mx0, mx1, c, Math.min(d, H.z0));
      push(mx0, mx1, Math.max(c, H.z1), d);
    }
    rects = next;
  }
  return rects;
}

// 地面和广场这两块大平面挖洞后的矩形（buildLoftExterior 用它，校验脚本也用）
export function footprintPlanes(layout) {
  const gx = toRoomX(-17), gz = toRoomZ(29);
  const px = toRoomX(layout.plaza.x), pz = toRoomZ(layout.plaza.z);
  return {
    ground: clipRect(gx - 310, gx + 310, gz - 310, gz + 310),
    plaza: clipRect(px - layout.plaza.w / 2, px + layout.plaza.w / 2, pz - layout.plaza.d / 2, pz + layout.plaza.d / 2),
  };
}

const HOUSE_COLORS = [0xe6ddcb, 0xd9cdb6, 0xcfc3ae, 0xe0d2bb];
const ROOF_COLORS = [0x3e4852, 0x49515a, 0x36404a, 0x524c48];
const FLOWER_COLORS = [0xd87ca8, 0xe69bc0, 0xc78ad6];
const TREE_GREENS = [0xa3c484, 0x6f945f, 0x3f5c40, 0x87a96a];
const TREE_PINKS = [0xf2b7c8, 0xe7a0c8, 0xd5a4da, 0xf7c6d4];
const CAR_COLORS = [0xb7b8b4, 0x2c3a55, 0xe7e1d6, 0x2f4038, 0x3a3836, 0x8a6344];
const BLOBS = [[0, 2.05, 0, 1.25], [-0.58, 1.72, 0.3, 0.72], [0.5, 1.86, -0.36, 0.78], [0.1, 2.62, 0.18, 0.7]];
const FACES = {
  s: { x: 0, z: 1, rot: 0 },
  n: { x: 0, z: -1, rot: Math.PI },
  e: { x: 1, z: 0, rot: Math.PI / 2 },
  w: { x: -1, z: 0, rot: -Math.PI / 2 },
};
const OPP = { s: 'n', n: 's', e: 'w', w: 'e' };
const GL_V = '#include <common>\nvarying vec3 vW;';
const GL_P = '#include <begin_vertex>\nvec3 p=transformed;\n#ifdef USE_INSTANCING\np=(instanceMatrix*vec4(transformed,1.)).xyz;\n#endif\nvW=(modelMatrix*vec4(p,1.)).xyz;';
const IDENT = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);
const clamp01 = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
};

// 单位尺寸的三棱柱（脊沿 x 方向）。坡面 uv 按斜边长度展开，山墙三角用墙面 uv。
function gableGeometry() {
  const A = [-.5, 0, -.5], B = [-.5, 0, .5], C = [-.5, 1, 0];
  const D = [.5, 0, -.5], E = [.5, 0, .5], F = [.5, 1, 0];
  const slope = Math.hypot(0.5, 1);
  const pos = [], uv = [];
  const tri = (a, b, c, au, bu, cu) => { pos.push(...a, ...b, ...c); uv.push(...au, ...bu, ...cu); };
  tri(A, B, C, [0, 0], [1, 0], [.5, 1]);
  tri(D, F, E, [0, 0], [.5, 1], [1, 0]);
  tri(A, C, F, [0, 0], [0, slope], [1, slope]);
  tri(A, F, D, [0, 0], [1, slope], [1, 0]);
  tri(B, E, F, [0, 0], [1, 0], [1, slope]);
  tri(B, F, C, [0, 0], [1, slope], [0, slope]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function jitterIco(seed) {
  const g = new THREE.IcosahedronGeometry(1, 0);
  const p = g.attributes.position, r = mulberry(seed);
  for (let i = 0; i < p.count; i++) {
    const s = 1 + (r() - 0.5) * 0.24;
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s);
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

export function buildLoftExterior(K, scene, { places = PLACES } = {}) {
  const layout = buildLoftLayout(places);
  const root = new THREE.Group();
  root.name = 'loft exterior';
  root.visible = false;
  root.userData.noNav = true;
  scene.add(root);

  const rnd = mulberry(LOFT_SEED ^ 0x51);
  const uWet = { value: 0 }, uNight = { value: 0 }, uPuddle = { value: null };
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const grass = std({ color: 0x6f8468, roughness: 1 });
  const lawn = std({ color: 0x7d9166, roughness: 1 });
  const road = std({ color: 0x5b636d, roughness: 0.92, envMapIntensity: 1 });
  const paving = std({ color: 0xb3ada4, roughness: 0.9, envMapIntensity: 1 });
  const pathMat = std({ color: 0xc3bcb0, roughness: .95 });
  const hedgeMat = std({ color: 0x4d6a4c, roughness: 1 });
  const trunkMat = std({ color: 0x5b4634, roughness: 1 });
  const foliage = std({ color: 0xffffff, roughness: 1 });
  const wallMat = std({ color: 0xffffff, roughness: .92 });
  const roofMat = std({ color: 0xffffff, roughness: .88 });
  const metal = std({ color: 0x3d4349, roughness: .55, metalness: .5 });
  const lamp = K.glow(0xffd9a0, 2.6, 0);
  lamp.userData.I.dusk = 1.6;
  const bollardGlow = K.glow(0xffc27a, 2.4, 0);
  bollardGlow.userData.I.dusk = 1.4;
  const winMat = K.glow(0xffcf82, 1.6, 0, 0x3b4858);
  winMat.userData.I.dusk = 0.85;
  winMat.roughness = .35;
  const glass = std({ color: 0x9eb4c6, roughness: .12, metalness: .12, transparent: true, opacity: .62, depthWrite: false });
  const rubber = std({ color: 0x1c1e22, roughness: .92 });
  const carPaint = std({ color: 0xffffff, roughness: .5, metalness: .4 });
  const carLamp = K.glow(0xffc48a, 0.7, 0.04);
  const basic = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, ...o });
  const markMat = basic({ color: 0xf4f1ea, opacity: .88, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const grateMat = basic({ color: 0x1a1f26, opacity: .96, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const streakMat = basic({ blending: THREE.AdditiveBlending, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false });
  streakMat.color.setRGB(1.52, .9, .32);
  streakMat.uniforms = { uWet, uNight };
  const poolMat = basic({ color: 0xffc27a, opacity: 0, blending: THREE.AdditiveBlending, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  poolMat.uniforms = { uNight };
  const wetFrag = 'float m=smoothstep(.55,.22,texture2D(uPuddle,vW.xz*.11).r);';
  const seamFrag = 'float g=min(fract(vW.x/1.5),1.-fract(vW.x/1.5)),h=min(fract(vW.z/1.5),1.-fract(vW.z/1.5));diffuseColor.rgb*=mix(.86,1.,smoothstep(0.,.035,min(g,h)));';
  const patch = (mat, id) => {
    mat.customProgramCacheKey = () => id;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uWet = uWet; sh.uniforms.uNight = uNight; sh.uniforms.uPuddle = uPuddle;
      if (id === 'loft-win') {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit;varying float vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit=aLit;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLit;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=vLit;');
        return;
      }
      sh.vertexShader = sh.vertexShader.replace('#include <common>', GL_V).replace('#include <begin_vertex>', GL_P);
      const body = id === 'loft-streak'
        ? '#include <map_fragment>\nvec3 e=normalize(cameraPosition-vW);' + wetFrag + 'diffuseColor.rgb*=uWet*uNight*mix(.65,1.,m)*(1.+.35*pow(1.-max(e.y,0.),2.));'
        : '#include <map_fragment>\n' + wetFrag + 'diffuseColor.rgb*=mix(1.,mix(.8,.62,m),uWet);' + (id === 'loft-pave' ? seamFrag : '');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', GL_V + '\nuniform float uWet;uniform float uNight;uniform sampler2D uPuddle;').replace('#include <map_fragment>', body);
      if (id !== 'loft-streak') sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,mix(.38,.12,m),uWet);');
    };
  };
  patch(road, 'loft-road'); patch(paving, 'loft-pave'); patch(winMat, 'loft-win'); patch(streakMat, 'loft-streak');

  const groups = new Map();
  const instanced = (geo, material, items, { shadow = false, recv = true, ao = false } = {}) => {
    if (!items.length) return null;
    const im = new THREE.InstancedMesh(geo, material, items.length);
    im.castShadow = shadow; im.receiveShadow = recv; im.frustumCulled = false;
    im.userData.noNav = true;
    if (ao) im.userData.noAO = true;
    const m = new THREE.Matrix4();
    items.forEach((it, i) => {
      m.compose(it.pos, it.quat || IDENT, it.scale || ONE);
      im.setMatrixAt(i, m);
      if (it.color) im.setColorAt(i, it.color);
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    root.add(im);
    items.forEach((it, i) => {
      if (!it.key) return;
      let g = groups.get(it.key);
      if (!g) { g = { boxes: [], parts: [], hidden: false }; groups.set(it.key, g); }
      if (it.occ) { if (!g.boxes.length) g.boxes.push(it.occ); }
      else {
        if (!geo.boundingBox) geo.computeBoundingBox();
        g.boxes.push(new THREE.Box3().copy(geo.boundingBox).applyMatrix4(new THREE.Matrix4().compose(it.pos, it.quat || IDENT, it.scale || ONE)));
      }
      g.parts.push({ mesh: im, index: i, matrix: im.instanceMatrix.array.slice(i * 16, i * 16 + 16) });
    });
    return im;
  };
  const yaw = (rad) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rad);
  const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const box = (x, y, z, w, h, d, rot = 0) => ({
    pos: new THREE.Vector3(x, y, z),
    quat: rot ? yaw(rot) : IDENT,
    scale: new THREE.Vector3(w, h, d),
  });
  const color = (hex) => new THREE.Color(hex);
  const clipBoxes = (x, z, w, d, y, h) => clipRect(x - w / 2, x + w / 2, z - d / 2, z + d / 2)
    .map(([a, b, c, e]) => box((a + b) / 2, y, (c + e) / 2, b - a, h, e - c));
  const slab = (arr, x0, x1, z0, z1, top, h) => arr.push(...clipBoxes((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, top - h / 2, h));
  const decal = (x, y, z, w, d, rot = 0) => ({ pos: new THREE.Vector3(x, y, z), quat: rot ? yaw(rot) : IDENT, scale: new THREE.Vector3(w, 1, d) });
  const distHome = (x, z) => Math.hypot(x - 7.8, z - 5);
  const inBox = (x, z, x0, x1, z0, z1) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  const blockedDecal = (x, z) => (x > 7.05 && x < 8.7 && z > 9.9 && z < 12.55)
    || FOOTPRINT.some((h) => x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1);

  const UNIT = new THREE.BoxGeometry(1, 1, 1);
  const THIN = new THREE.BoxGeometry(1, 0.02, 1);
  const PLANE = new THREE.PlaneGeometry(1, 1);
  const GABLE = gableGeometry();
  const ICO = jitterIco(0x51c0ffee);
  const LAMP_ICO = new THREE.IcosahedronGeometry(1, 0);
  const CYL = new THREE.CylinderGeometry(1, 1, 1, 8);
  const WIN = new THREE.PlaneGeometry(1, 1);

  const planes = footprintPlanes(layout);
  const groundItems = [], plazaItems = [];
  for (const [x0, x1, z0, z1] of planes.ground) groundItems.push({ pos: new THREE.Vector3((x0 + x1) / 2, -.06, (z0 + z1) / 2), quat: FLAT, scale: new THREE.Vector3(x1 - x0, z1 - z0, 1) });
  for (const [x0, x1, z0, z1] of planes.plaza) plazaItems.push({ pos: new THREE.Vector3((x0 + x1) / 2, -.05, (z0 + z1) / 2), quat: FLAT, scale: new THREE.Vector3(x1 - x0, z1 - z0, 1) });
  instanced(PLANE, grass, groundItems);
  instanced(PLANE, paving, plazaItems);

  const roads = [], walks = [];
  for (const roadSeg of layout.roads) {
    const half = roadSeg.width / 2;
    if (roadSeg.axis === 'z') {
      roads.push(...clipBoxes(toRoomX(roadSeg.at), toRoomZ((roadSeg.from + roadSeg.to) / 2), roadSeg.width, roadSeg.to - roadSeg.from, -.048, .04));
      walks.push(...clipBoxes(toRoomX(roadSeg.at - half - .7), toRoomZ((roadSeg.from + roadSeg.to) / 2), 1.4, roadSeg.to - roadSeg.from, -.036, .03));
      walks.push(...clipBoxes(toRoomX(roadSeg.at + half + .7), toRoomZ((roadSeg.from + roadSeg.to) / 2), 1.4, roadSeg.to - roadSeg.from, -.036, .03));
    } else {
      roads.push(...clipBoxes(toRoomX((roadSeg.from + roadSeg.to) / 2), toRoomZ(roadSeg.at), roadSeg.to - roadSeg.from, roadSeg.width, -.046, .04));
      walks.push(...clipBoxes(toRoomX((roadSeg.from + roadSeg.to) / 2), toRoomZ(roadSeg.at - half - .7), roadSeg.to - roadSeg.from, 1.4, -.034, .03));
      walks.push(...clipBoxes(toRoomX((roadSeg.from + roadSeg.to) / 2), toRoomZ(roadSeg.at + half + .7), roadSeg.to - roadSeg.from, 1.4, -.034, .03));
    }
  }
  slab(roads, -10, 26.6, 14.1, 20.1, -0.028, 0.04);
  slab(roads, -10, 26.6, -10, -4, -0.028, 0.04);
  slab(roads, -10, -4, -4, 14.1, -0.028, 0.04);
  slab(roads, 20.6, 26.6, -4, 14.1, -0.028, 0.04);
  slab(walks, -4, 20.6, 12.5, 14.1, -0.020, 0.03);
  slab(walks, -4, 20.6, -4, -2.4, -0.020, 0.03);
  slab(walks, -4, -2.4, -2.4, 12.5, -0.020, 0.03);
  slab(walks, 19, 20.6, -2.4, 12.5, -0.020, 0.03);
  slab(walks, -4, 20.6, 13.94, 14.16, -0.015, 0.045);
  slab(walks, -4, 20.6, -4.16, -3.94, -0.015, 0.045);
  slab(walks, -4.16, -3.94, -2.4, 12.5, -0.015, 0.045);
  slab(walks, 20.52, 20.74, -2.4, 12.5, -0.015, 0.045);
  instanced(UNIT, road, roads);
  instanced(UNIT, paving, walks);

  const lawns = [];
  for (const g of layout.gardens) lawns.push(...clipBoxes(toRoomX(g.x), toRoomZ(g.z), g.w, g.d, -.045, .02));
  instanced(UNIT, lawn, lawns);

  const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
  const nearRoadBoxes = [[-10, 26.6, -10, -4], [-10, 26.6, 14.1, 20.1], [-10, -4, -4, 14.1], [20.6, 26.6, -4, 14.1]]
    .map(([x0, x1, z0, z1]) => ({ x0: x0 - 0.3, x1: x1 + 0.3, z0: z0 - 0.3, z1: z1 + 0.3 }));
  const blockers = [...nearRoadBoxes];
  for (const h of layout.houses) {
    if (h.id === 'home') continue;
    const x = toRoomX(h.x), z = toRoomZ(h.z);
    const hw = h.w * 0.56 + 0.35, hd = h.d * 0.56 + 0.35;
    blockers.push({ x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd });
  }
  for (const roadSeg of layout.roads) {
    if (roadSeg.width > 12) continue;
    const half = roadSeg.width / 2 + 0.6;
    if (roadSeg.axis === 'z') {
      const x = toRoomX(roadSeg.at);
      blockers.push({ x0: x - half, x1: x + half, z0: toRoomZ(roadSeg.from), z1: toRoomZ(roadSeg.to) });
    } else {
      const z = toRoomZ(roadSeg.at);
      blockers.push({ x0: toRoomX(roadSeg.from), x1: toRoomX(roadSeg.to), z0: z - half, z1: z + half });
    }
  }
  const cottages = [];
  const cottageSpots = [
    [-6, -15.05, 's'], [10.2, -15.05, 's'], [21.5, -15.2, 's'],
    [-16.7, -13.4, 'e'], [-16.7, -5.5, 'e'],
    [33.15, -12.3, 'w'], [33.15, 15.4, 'w'], [33.3, 22.3, 'w'],
    [2.7, 26.05, 'n'], [24.1, 26.05, 'n'],
  ];
  for (const [bx, bz, front] of cottageSpots) {
    const x = bx + (rnd() - 0.5) * 0.16, z = bz + (rnd() - 0.5) * 0.16;
    const w = 7, d = 5.6, wallH = 2.95 + rnd() * 0.28, roofH = 1.52 + rnd() * 0.28, wall = Math.floor(rnd() * 4);
    const hw = w * 0.56, hd = d * 0.56, porch = 1.05;
    let x0 = x - hw, x1 = x + hw, z0 = z - hd, z1 = z + hd;
    if (front === 's') z1 += porch; else if (front === 'n') z0 -= porch; else if (front === 'e') x1 += porch; else x0 -= porch;
    const fp = { x0, x1, z0, z1 };
    const hitLot = blockers.some((b) => overlaps(fp, b)) || cottages.some((c) => overlaps(fp, c.fp))
      || FOOTPRINT.some((h) => fp.x1 > h.x0 - 1.5 && fp.x0 < h.x1 + 1.5 && fp.z1 > h.z0 - 1.5 && fp.z0 < h.z1 + 1.5);
    if (hitLot) continue;
    cottages.push({ x, z, w, d, wallH, roofH, wall, front, id: 'near-' + cottages.length, fp });
  }

  const hedges = [];
  for (const [hi, h] of layout.hedges.entries()) {
    const x = toRoomX(h.x), z = toRoomZ(h.z), dist = distHome(x, z);
    const hb = { x0: x - h.w / 2, x1: x + h.w / 2, z0: z - h.d / 2, z1: z + h.d / 2 };
    if (dist > 95 || inBox(x, z, -11, 27.6, -11, 21.1)
      || nearRoadBoxes.some((b) => overlaps(hb, b))
      || cottages.some((c) => overlaps(hb, c.fp))) continue;
    for (const piece of clipBoxes(x, z, h.w, h.d, h.h / 2, h.h)) {
      if (dist <= 60) piece.key = 'hedge:' + hi + ':' + hedges.length;
      hedges.push(piece);
    }
  }
  const hedgeRun = (x, z, w, d) => hedges.push(box(x, 0.28, z, w, 0.56, d));
  hedgeRun(8.3, -2, 20.6, 0.42);
  hedgeRun(-2, 5.05, 0.42, 14.1);
  hedgeRun(18.6, 5.05, 0.42, 14.1);
  hedgeRun(2.275, 12.1, 8.55, 0.42);
  hedgeRun(13.875, 12.1, 9.45, 0.42);
  instanced(UNIT, hedgeMat, hedges);

  const paths = [];
  for (const p of layout.paths) {
    const x = toRoomX(p.x), z = toRoomZ(p.z);
    if (inBox(x, z, -11, 27.6, -11, 21.1)) continue;
    paths.push(...clipBoxes(x, z, p.w, p.d, -.024, .02));
  }
  paths.push(...clipBoxes(7.86, 11.3, 1.5, 2.6, -0.024, 0.02));
  instanced(UNIT, pathMat, paths);

  const benches = [];
  for (const b of layout.benches) {
    const x = toRoomX(b.x), z = toRoomZ(b.z);
    if (distHome(x, z) > 95) continue;
    benches.push(...clipBoxes(x, z, 1.5, .42, .22, .1));
  }
  instanced(UNIT, trunkMat, benches);

  const walls = [], roofs = [], windows = [], streaks = [];
  const pushHouse = (spec) => {
    const { x, z, w, d, wallH, roofH, wall = 0, front = 's', id } = spec;
    const dist = distHome(x, z);
    const key = dist <= 60 ? 'house:' + id : null;
    const occ = key ? new THREE.Box3(
      new THREE.Vector3(x - w * 0.7 - 1.8, 0, z - d * 0.7 - 1.8),
      new THREE.Vector3(x + w * 0.7 + 1.8, wallH + roofH + 1.5, z + d * 0.7 + 1.8),
    ) : null;
    const bind = (item) => { if (key) { item.key = key; item.occ = occ; } return item; };
    const variant = Math.abs(Math.round(x * 7 + z * 13)) % 3;
    const ridgeZ = variant === 1;
    const wallColor = color(HOUSE_COLORS[wall % 4]);
    const roofColor = color(ROOF_COLORS[wall % 4]);
    walls.push(bind({ ...box(x, wallH / 2, z, w, wallH, d), color: wallColor }));
    roofs.push(bind({
      pos: new THREE.Vector3(x, wallH, z),
      quat: ridgeZ ? yaw(Math.PI / 2) : IDENT,
      scale: ridgeZ ? new THREE.Vector3(d * 1.12, roofH, w * 1.12) : new THREE.Vector3(w * 1.12, roofH, d * 1.12),
      color: roofColor,
    }));
    const cx = x + w * 0.22, cz = z - d * 0.06, ch = Math.max(0.85, roofH * 1.05), cy = wallH + roofH * 0.28;
    walls.push(bind({ ...box(cx, cy, cz, 0.42, ch, 0.42), color: color(0x6a635c) }));
    walls.push(bind({ ...box(cx, cy + ch / 2 + 0.05, cz, 0.62, 0.1, 0.62), color: color(0x4a453f) }));
    if (variant === 2) {
      const f = FACES[front];
      const px = x + f.x * ((Math.abs(f.x) ? w : 0) / 2 + (f.x ? 0.52 : 0));
      const pz = z + f.z * ((Math.abs(f.z) ? d : 0) / 2 + (f.z ? 0.52 : 0));
      walls.push(bind({ ...box(px, 0.07, pz, f.z ? 1.5 : 0.78, 0.14, f.x ? 1.5 : 0.78), color: color(0xc3bcb0) }));
      for (const s of [-1, 1]) {
        walls.push(bind({
          ...box(px + (f.z ? s * 0.58 : f.x * 0.18), 0.52, pz + (f.x ? s * 0.58 : f.z * 0.18), 0.1, 1.02, 0.1),
          color: color(0x6b5344),
        }));
      }
      roofs.push(bind({
        pos: new THREE.Vector3(px, 1.08, pz),
        quat: f.x ? yaw(Math.PI / 2) : IDENT,
        scale: new THREE.Vector3(1.7, 0.32, 1.05),
        color: roofColor,
      }));
    }
    const tall = wallH > 4.2;
    const ys = tall ? [wallH * 0.34, wallH * 0.72] : [wallH * 0.58];
    let wi = 0;
    for (const name of ['s', 'n', 'e', 'w']) {
      const f = FACES[name];
      const primary = name === front, back = name === OPP[front];
      const cols = primary ? 2 : back ? (tall ? 1 : 2) : 1;
      const rows = tall && (primary || back) ? ys : [ys[ys.length - 1]];
      const span = f.x ? d : w;
      const faceOff = (f.x ? w : d) / 2 + 0.03;
      for (const y of rows) for (let c = 0; c < cols; c++) {
        const u = cols === 1 ? 0 : (c - (cols - 1) / 2) * Math.min(1.15, span * 0.28);
        const n = Math.abs(Math.round(x * 17 + z * 3 + wi * 9));
        windows.push(bind({
          pos: new THREE.Vector3(x + (f.z ? u : f.x * faceOff), y, z + (f.x ? u : f.z * faceOff)),
          quat: f.rot ? yaw(f.rot) : IDENT,
          scale: new THREE.Vector3(0.68, 0.84, 1),
          lit: n % 5 === 0 ? 0.15 : 0.38 + (n % 6) / 5 * 0.62,
        }));
        wi++;
      }
    }
    if (dist <= 50) {
      const f = FACES[front];
      const sx = x + f.x * ((Math.abs(f.x) ? w : 0) / 2 + 2.4);
      const sz = z + f.z * ((Math.abs(f.z) ? d : 0) / 2 + 2.4);
      if (!blockedDecal(sx, sz)) streaks.push(decal(sx, -0.024, sz, 0.8, 2.6, f.x ? Math.PI / 2 : 0));
    }
  };
  for (const [hi, h] of layout.houses.entries()) {
    if (h.id === 'home') continue;
    const x = toRoomX(h.x), z = toRoomZ(h.z);
    if (distHome(x, z) > 95) continue;
    pushHouse({ x, z, w: h.w, d: h.d, wallH: h.wallH, roofH: h.roofH, wall: h.wall ?? 0, front: 's', id: h.id ?? ('lot-' + hi) });
  }
  for (const c of cottages) pushHouse(c);

  const treeHitsCottage = (x, z) => cottages.some((c) => x > c.fp.x0 - 1.2 && x < c.fp.x1 + 1.2 && z > c.fp.z0 - 1.2 && z < c.fp.z1 + 1.2);
  const nearTrunks = [], farTrunks = [], nearLeaves = [], farLeaves = [];
  const skipDecor = (x, z) => z > 11.4 && x > 6.7 && x < 9.05;
  const cluster = (x, z, y) => {
    if (skipDecor(x, z)) return;
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * Math.PI * 2 + (rnd() - 0.5) * 0.4;
      farLeaves.push({
        pos: new THREE.Vector3(x + Math.cos(a) * 0.16, y + (k === 0 ? 0.05 : 0), z + Math.sin(a) * 0.16),
        quat: IDENT, scale: new THREE.Vector3(0.2, 0.16, 0.2), color: color(FLOWER_COLORS[k]),
      });
    }
  };
  const along = (x0, z0, x1, z1, step, fn) => {
    const len = Math.hypot(x1 - x0, z1 - z0) || 1, n = Math.max(1, Math.round(len / step));
    for (let i = 0; i <= n; i++) fn(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n);
  };
  const hedgeLines = [[-2, -2, 18.6, -2], [-2, -2, -2, 12.1], [18.6, -2, 18.6, 12.1], [-2, 12.1, 6.55, 12.1], [9.15, 12.1, 18.6, 12.1]];
  for (const [x0, z0, x1, z1] of hedgeLines) {
    along(x0, z0, x1, z1, 0.85, (x, z) => {
      if (skipDecor(x, z)) return;
      farLeaves.push({ pos: new THREE.Vector3(x, 0.66, z), quat: IDENT, scale: new THREE.Vector3(0.36, 0.2, 0.32), color: color(0x5d8a55) });
    });
    along(x0, z0, x1, z1, 1.6, (x, z) => cluster(x, z, 0.74));
  }
  cluster(6.35, 12.15, 0.78);
  cluster(9.4, 12.15, 0.78);
  for (const [x, z] of [[-2, -2], [18.6, -2], [-2, 12.1], [18.6, 12.1]]) cluster(x, z, 0.8);

  for (const [ti, t] of layout.trees.entries()) {
    const x = toRoomX(t.x), z = toRoomZ(t.z), dist = distHome(x, z);
    if (dist > 95 || inBox(x, z, -11.2, 27.8, -11.2, 21.3) || treeHitsCottage(x, z)) continue;
    const s = t.scale ?? 0.7;
    const near = dist <= 45;
    const key = dist <= 60 ? 'tree:' + ti : null;
    const occ = key ? new THREE.Box3(new THREE.Vector3(x - 1.85 * s, 0, z - 1.85 * s), new THREE.Vector3(x + 1.85 * s, 3.9 * s, z + 1.85 * s)) : null;
    const bind = (item) => { if (key) { item.key = key; item.occ = occ; } return item; };
    const trunks = near ? nearTrunks : farTrunks;
    const leaves = near ? nearLeaves : farLeaves;
    trunks.push(bind({ pos: new THREE.Vector3(x, 1.05 * s, z), quat: IDENT, scale: new THREE.Vector3(0.16 * s, 2.1 * s, 0.16 * s) }));
    const palette = t.blossom ? TREE_PINKS : TREE_GREENS;
    BLOBS.forEach(([dx, dy, dz, r], index) => {
      leaves.push(bind({
        pos: new THREE.Vector3(x + dx * s, dy * s, z + dz * s),
        quat: yaw(((t.rot || 0) + index * 0.17) * Math.PI),
        scale: new THREE.Vector3(r * s, r * 1.05 * s, r * s),
        color: color(palette[index % palette.length]),
      }));
    });
  }
  instanced(CYL, trunkMat, nearTrunks, { shadow: true });
  instanced(CYL, trunkMat, farTrunks);
  instanced(ICO, foliage, nearLeaves, { shadow: true });
  instanced(ICO, foliage, farLeaves);

  const poles = [], heads = [], pools = [];
  const addLamp = (x, z, key) => {
    const occ = new THREE.Box3(new THREE.Vector3(x - 0.45, 0, z - 0.45), new THREE.Vector3(x + 0.45, 4.95, z + 0.45));
    poles.push({ pos: new THREE.Vector3(x, 2.3, z), quat: IDENT, scale: new THREE.Vector3(0.08, 4.6, 0.08), key, occ });
    heads.push({ pos: new THREE.Vector3(x, 4.66, z), quat: IDENT, scale: new THREE.Vector3(0.2, 0.15, 0.2), key, occ });
    pools.push(decal(x, -0.012, z, 2.5, 2.5));
  };
  for (const [li, l] of layout.streetlights.entries()) {
    const x = toRoomX(l.x), z = toRoomZ(l.z), dist = distHome(x, z);
    if (dist > 95) continue;
    addLamp(x, z, dist <= 60 ? 'lamp:' + li : null);
    if (dist <= 50 && !blockedDecal(x, z)) streaks.push(decal(x, -0.024, z, 0.75, 2.4));
  }
  for (const [i, [x, z]] of [[2.6, 13.28], [15.71, 13.3], [20.4, 13.28], [1.8, -3.22], [11.6, -3.22], [19.2, -3.22], [-3.22, 2.2], [-3.22, 8.6], [19.82, 2.4], [19.82, 8.8]].entries()) {
    addLamp(x, z, 'lamp:near-' + i);
    if (z > 10) streaks.push(decal(x, -0.024, 16.2, 0.7, 2.8));
    else if (z < 0) streaks.push(decal(x, -0.024, -6.8, 0.7, 2.8));
    else if (x < 0) streaks.push(decal(-6.6, -0.024, z, 0.7, 2.8, Math.PI / 2));
    else streaks.push(decal(23.2, -0.024, z, 0.7, 2.8, Math.PI / 2));
  }
  const bollardPosts = [], bollardCaps = [];
  for (const [x, z] of [[6.75, 12.1], [8.95, 12.1], [-1.5, -1.55], [18.1, -1.55], [-1.5, 11.6], [18.1, 11.6], [3.4, -1.55], [12.2, -1.55], [17.55, 7.6], [17.55, 10.2], [13.3, 11.5], [16.3, 11.5]]) {
    bollardPosts.push(box(x, 0.28, z, 0.14, 0.56, 0.14));
    bollardCaps.push(box(x, 0.62, z, 0.2, 0.12, 0.2));
    pools.push(decal(x, -0.012, z, 1.55, 1.55));
    if (!blockedDecal(x, z)) streaks.push(decal(x, -0.016, z + 0.35, 0.5, 1.45));
  }
  instanced(CYL, metal, poles);
  instanced(LAMP_ICO, lamp, heads);
  instanced(UNIT, metal, bollardPosts);
  instanced(UNIT, bollardGlow, bollardCaps);

  const bodies = [], cabins = [], wheels = [], carLights = [];
  const wheelX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  const wheelZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  for (const car of [{ x: 0.6, z: 15.35, yaw: 0 }, { x: 12.4, z: 15.35, yaw: 0 }, { x: 20.2, z: 18.55, yaw: Math.PI }, { x: 5.5, z: -6.15, yaw: 0 }, { x: -6.35, z: 3.4, yaw: Math.PI / 2 }, { x: 23.15, z: 4.2, yaw: Math.PI / 2 }]) {
    const alongX = Math.abs(Math.cos(car.yaw)) > 0.5;
    const fx = Math.cos(car.yaw), fz = Math.sin(car.yaw), rx = -fz, rz = fx;
    const paint = color(CAR_COLORS[Math.floor(rnd() * CAR_COLORS.length)]);
    bodies.push({ pos: new THREE.Vector3(car.x, 0.76, car.z), quat: IDENT, scale: new THREE.Vector3(alongX ? 4.15 : 1.72, 0.9, alongX ? 1.72 : 4.15), color: paint });
    cabins.push({ pos: new THREE.Vector3(car.x, 1.42, car.z), quat: IDENT, scale: new THREE.Vector3(alongX ? 2.4 : 1.34, 0.55, alongX ? 1.34 : 2.4) });
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      wheels.push({
        pos: new THREE.Vector3(car.x + fx * a * 1.28 + rx * b * 0.72, 0.3, car.z + fz * a * 1.28 + rz * b * 0.72),
        quat: alongX ? wheelX : wheelZ, scale: new THREE.Vector3(0.32, 0.18, 0.32),
      });
    }
    for (const a of [-1, 1]) for (const b of [-0.55, 0.55]) {
      carLights.push({
        pos: new THREE.Vector3(car.x + fx * a * 1.98 + rx * b, 0.58, car.z + fz * a * 1.98 + rz * b),
        quat: IDENT, scale: new THREE.Vector3(alongX ? 0.12 : 0.2, 0.1, alongX ? 0.2 : 0.12),
      });
    }
  }
  instanced(UNIT, carPaint, bodies, { shadow: true });
  instanced(UNIT, glass, cabins, { recv: false, ao: true });
  instanced(CYL, rubber, wheels);
  instanced(UNIT, carLamp, carLights, { recv: false });

  instanced(UNIT, wallMat, walls, { shadow: true });
  instanced(GABLE, roofMat, roofs, { shadow: true });
  const winMesh = instanced(WIN, winMat, windows, { recv: false });
  if (winMesh) {
    const lit = new Float32Array(windows.length);
    for (let i = 0; i < windows.length; i++) lit[i] = windows[i].lit;
    WIN.setAttribute('aLit', new THREE.InstancedBufferAttribute(lit, 1));
  }

  const marks = [], grates = [];
  const dashesX = (z, x0, x1) => { for (let x = x0; x <= x1; x += 3.2) marks.push(decal(x, -0.025, z, 1.35, 0.14)); };
  const dashesZ = (x, z0, z1) => { for (let z = z0; z <= z1; z += 3.2) marks.push(decal(x, -0.025, z, 0.14, 1.35)); };
  dashesX(17.1, -7, 24); dashesX(-7, -7, 24); dashesZ(-7, -2, 12); dashesZ(23.6, -2, 12);
  for (const [x, z] of [[-5.1, 15.05], [21.5, 15.05], [-5.1, -5.15], [21.5, -5.15]]) grates.push(decal(x, -0.024, z, 0.7, 0.42));
  instanced(THIN, markMat, marks, { recv: false, ao: true });
  instanced(THIN, grateMat, grates, { recv: false, ao: true });
  const streakMesh = instanced(THIN, streakMat, streaks, { recv: false, ao: true });
  const poolMesh = instanced(THIN, poolMat, pools, { recv: false, ao: true });

  const horizonGeo = new THREE.CylinderGeometry(112, 112, 16, 64, 1, true);
  const horizonDayMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.BackSide });
  const horizonNightMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, opacity: 0 });
  const horizonDay = new THREE.Mesh(horizonGeo, horizonDayMat);
  const horizonNight = new THREE.Mesh(horizonGeo, horizonNightMat);
  for (const mesh of [horizonDay, horizonNight]) {
    mesh.position.set(7.8, 7.5, 5);
    mesh.renderOrder = -1;
    mesh.frustumCulled = false;
    mesh.userData.noNav = true;
    mesh.userData.noAO = true;
    root.add(mesh);
  }

  // 雨：落在屋外和露天泳池露台上方；只避开 L 形室内屋顶
  const rainCount = 1100, rainPos = new Float32Array(rainCount * 6), dropBase = [];
  const underRoof = (x, z) => (x > -.6 && x < W + .5 && z > -.6 && z < TERRACE.z + .4)
    || (x > -.6 && x < TERRACE.x + .4 && z >= TERRACE.z && z < D + .4);
  for (let i = 0; i < rainCount; i++) {
    let x, z;
    do { x = toRoomX(-17) + (Math.random() - .5) * 90; z = toRoomZ(29) + (Math.random() - .5) * 90; } while (underRoof(x, z));
    const y = Math.random() * 18, len = .55 + Math.random() * .80;
    dropBase.push({ x, y, z, len });
    rainPos.set([x, y, z, x, y - len, z], i * 6);
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xd6e9ff, transparent: true, opacity: 0, depthWrite: false, fog: true });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.visible = false; rain.frustumCulled = false; rain.userData.noNav = true; rain.userData.noAO = true;
  root.add(rain);

  let weather = null, rainAmount = 0, wet = 0, mode = 'day', overcast = 0;
  const fogTint = new THREE.Color();
  function nightFactor() { return mode === 'night' ? 1 : mode === 'dusk' ? 0.5 : 0; }
  function paintHorizon() {
    const fog = scene.fog && scene.fog.color;
    let t = mode === 'night' ? 0.76 : mode === 'dusk' ? 0.67 : 0.55;
    t = Math.min(0.94, t + overcast * 0.1 + wet * 0.07);
    fogTint.setRGB(1, 1, 1);
    if (fog) fogTint.lerp(fog, t);
    horizonDayMat.color.copy(fogTint);
  }
  horizonDay.onBeforeRender = () => paintHorizon();
  function refreshVisuals() {
    const night = nightFactor();
    uWet.value = wet;
    uNight.value = night;
    road.envMapIntensity = 1 + wet * 0.9;
    paving.envMapIntensity = 1 + wet * 0.9;
    if (streakMesh) streakMesh.visible = wet * night > 0.01;
    if (poolMesh) {
      poolMesh.visible = night > 0.01;
      poolMat.opacity = night >= 1 ? 1 : night > 0 ? 0.5 : 0;
    }
    horizonNight.visible = night > 0.01;
    horizonNightMat.opacity = mode === 'night' ? 0.9 : mode === 'dusk' ? 0.45 : 0;
    paintHorizon();
  }
  function syncRainSegments() {
    const { sx, sz } = windSlant(weather?.wind);
    const p = rainGeo.attributes.position.array;
    for (let k = 0; k < rainCount; k++) {
      const d = dropBase[k], i = k * 6;
      p[i] = d.x; p[i + 1] = d.y; p[i + 2] = d.z;
      p[i + 3] = d.x + sx * d.len; p[i + 4] = d.y - d.len; p[i + 5] = d.z + sz * d.len;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }
  function applyWeather() {
    rainAmount = weather ? (weather.condition === 'rain' ? clamp01(weather.intensity ?? 1) : 0) : 0;
    wet = rainAmount;
    rainMat.opacity = .52 * rainAmount;
    rain.visible = rainAmount > .02;
    rainGeo.setDrawRange(0, Math.round(rainCount * rainAmount) * 2);
    syncRainSegments();
    grass.color.setHex(0x6f8468).lerp(new THREE.Color(0x4d5e49), wet * .5);
    lawn.color.setHex(0x7d9166).lerp(new THREE.Color(0x5b6b4b), wet * .5);
    hedgeMat.color.setHex(0x4d6a4c).lerp(new THREE.Color(0x3c5340), wet * .45);
    refreshVisuals();
  }
  K.tickers.push((dt) => {
    if (!root.visible || !rain.visible) return;
    for (let k = 0; k < rainCount; k++) {
      const d = dropBase[k];
      d.y -= dt * 17;
      if (d.y < -.5) d.y += 19;
    }
    syncRainSegments();
  });

  // ---- 镜头遮挡：挡在镜头和房间之间的住宅、树、树篱、路灯临时藏起来 ----
  // 判定和 room.js 里塔楼的隐藏一样：镜头进了屋子的范围就什么都不藏；
  // 否则包围盒包住镜头，或者挡在镜头到屋里 27 个参考点的连线上，就藏。
  const apartment = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(TERRACE.right, WH, TERRACE.back));
  const sightlines = [];
  for (const x of [.1, W / 2, TERRACE.right - .1]) {
    for (const z of [.1, D / 2, TERRACE.back - .1]) {
      for (const y of [.35, LY + .65, WH - .10]) {
        sightlines.push({ point: new THREE.Vector3(x, y, z), ray: new THREE.Ray(), length: 0 });
      }
    }
  }
  const lastEye = new THREE.Vector3(Infinity, Infinity, Infinity);
  const intersection = new THREE.Vector3();
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const saved = new THREE.Matrix4();
  function hideInFront(eye) {
    const inside = apartment.containsPoint(eye);
    if (!inside) for (const line of sightlines) {
      line.ray.set(eye, line.ray.direction.subVectors(line.point, eye).normalize());
      line.length = line.point.distanceToSquared(eye);
    }
    for (const g of groups.values()) {
      const inFront = !inside && (g.boxes.some((b) => b.containsPoint(eye)) || sightlines.some(({ ray, length }) => (
        g.boxes.some((b) => ray.intersectBox(b, intersection) && intersection.distanceToSquared(eye) < length)
      )));
      if (g.hidden === inFront) continue;
      g.hidden = inFront;
      for (const p of g.parts) {
        p.mesh.setMatrixAt(p.index, inFront ? ZERO : saved.fromArray(p.matrix, 0));
        p.mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  let texReady = false;
  function ensureTextures() {
    if (texReady) return;
    texReady = true;
    uPuddle.value = loftWetPuddleTex();
    const slate = loftSlateRoofTex(), siding = loftSidingTex(), winTex = loftWindowTex(), htex = loftHorizonTex();
    if (siding.map) wallMat.map = siding.map;
    if (siding.roughnessMap) wallMat.roughnessMap = siding.roughnessMap;
    if (slate.map) roofMat.map = slate.map;
    if (slate.normalMap) { roofMat.normalMap = slate.normalMap; roofMat.normalScale = new THREE.Vector2(.55, .55); }
    if (slate.roughnessMap) roofMat.roughnessMap = slate.roughnessMap;
    if (winTex.map) { winMat.map = winTex.map; winMat.color.setHex(0xffffff); }
    if (winTex.emissiveMap) winMat.emissiveMap = winTex.emissiveMap;
    const gTex = loftGrateTex();
    if (gTex) { grateMat.map = gTex; grateMat.color.setHex(0xffffff); }
    const sTex = loftWetStreakTex();
    if (sTex) streakMat.map = sTex;
    const pTex = loftGlowPoolTex();
    if (pTex) poolMat.map = pTex;
    if (htex.day) horizonDayMat.map = htex.day;
    if (htex.night) horizonNightMat.map = htex.night;
    for (const m of [wallMat, roofMat, winMat, grateMat, streakMat, poolMat, horizonDayMat, horizonNightMat]) m.needsUpdate = true;
  }

  refreshVisuals();

  return {
    root,
    layout,
    setVisible(on) { if (on) ensureTextures(); root.visible = !!on; if (on && Number.isFinite(lastEye.x)) hideInFront(lastEye); },
    setMode(next) { mode = next === 'night' || next === 'dusk' ? next : 'day'; refreshVisuals(); },
    setOvercast(next) { overcast = clamp01(next); refreshVisuals(); },
    setWeather(next) { weather = next || null; applyWeather(); },
    updateCutaway(eye) {
      if (!eye || lastEye.distanceToSquared(eye) < 1e-6) return;
      lastEye.copy(eye);
      if (root.visible) hideInFront(eye);
    },
  };
}
