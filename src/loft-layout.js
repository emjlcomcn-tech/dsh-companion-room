// 郊区布局：地图和房间外景共用的一份数据。
// 坐标沿用地图坐标系（米，+x 向东，+z 向南），全部由固定种子生成，重复调用结果完全一致。
// 这个模块是纯数据，不依赖 three.js，Node 里可以直接 import。

export const LOFT_SEED = 20261211;

// 固定种子随机数（和 tex.js 里的 mulberry 同一套算法，但这里自带一份，模块不依赖贴图工具）。
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 地块：和城市里那圈石板方块同尺寸，loft 只是把上面的高楼换成低层住宅。
export const PARCEL = { w: 23.8, d: 21 };

// 路网：和 city-scenery 里画出来的街道一致，房间外景照着长。
export const ROADS = [
  { axis: 'z', at: -64, from: -147, to: -47, width: 6.1 },
  { axis: 'z', at: -32, from: -147, to: -47, width: 6.1 },
  { axis: 'z', at: 0, from: -147, to: -47, width: 6.1 },
  { axis: 'z', at: 32.5, from: -147, to: -47, width: 6.1 },
  { axis: 'z', at: 62, from: -147, to: -47, width: 6.1 },
  { axis: 'x', at: -44, from: -177, to: -65, width: 6.8 },
  { axis: 'x', at: -14.5, from: -177, to: -65, width: 6.8 },
  { axis: 'x', at: 14.5, from: -177, to: -65, width: 6.8 },
  { axis: 'x', at: 44, from: -177, to: -65, width: 6.8 },
  { axis: 'x', at: -69, from: -66, to: 66, width: 6.6 },
  { axis: 'x', at: -97, from: -66, to: 66, width: 6.6 },
  { axis: 'x', at: 67, from: -66, to: 66, width: 6.6 },
  { axis: 'x', at: 95, from: -66, to: 66, width: 6.6 },
  { axis: 'z', at: 122, from: -110, to: 110, width: 39 },
];

// 中间那片大广场（城市的路面区），loft 里留着当小区空地。
export const PLAZA = { x: 0, z: 0, w: 130, d: 94 };

// 每个目的地的低层做法：两层小楼、一层平房、带雨棚的小店。
const SPOTS = {
  home:     { kind: 'house',  storeys: 2, w: 10.6, d: 8.2, wallH: 5.4, roofH: 2.0, wall: 0, sign: '小屋', chimney: true },
  bakery:   { kind: 'shop',   storeys: 1, w: 9.4,  d: 7.4, wallH: 3.1, roofH: 1.7, wall: 1, sign: '面包店', chimney: true },
  garden:   { kind: 'garden', storeys: 0, w: 0,    d: 0,   wallH: 0,   roofH: 0,   wall: 0, sign: '' },
  library:  { kind: 'shop',   storeys: 1, w: 10.4, d: 7.8, wallH: 3.3, roofH: 1.8, wall: 2, sign: '图书室' },
  office:   { kind: 'house',  storeys: 2, w: 9.4,  d: 7.6, wallH: 5.2, roofH: 1.9, wall: 3, sign: '工作室', chimney: true },
  park:     { kind: 'park',   storeys: 0, w: 0,    d: 0,   wallH: 0,   roofH: 0,   wall: 0, sign: '' },
  shopping: { kind: 'shop',   storeys: 1, w: 9.8,  d: 7.6, wallH: 3.2, roofH: 1.7, wall: 1, sign: '街边小店' },
  cafe:     { kind: 'shop',   storeys: 1, w: 9.0,  d: 7.2, wallH: 3.0, roofH: 1.7, wall: 0, sign: '咖啡馆' },
  cinema:   { kind: 'hall',   storeys: 1, w: 12.4, d: 8.6, wallH: 3.7, roofH: 2.1, wall: 2, sign: '小电影院' },
  gym:      { kind: 'hall',   storeys: 1, w: 11.4, d: 8.2, wallH: 3.5, roofH: 2.0, wall: 3, sign: '健身房' },
  hospital: { kind: 'clinic', storeys: 2, w: 10.8, d: 8.4, wallH: 5.4, roofH: 2.0, wall: 3, sign: '医院', chimney: true },
};
const DEFAULT_SPOT = { kind: 'house', storeys: 1, w: 9.2, d: 7.4, wallH: 3.1, roofH: 1.8, wall: 0, sign: '' };

// 街区空地：城市里原来是装饰塔楼的位置，loft 里换成普通住宅。
const LOTS = [
  ...[-103, -85, -69, -48, -27, -7, 13, 34, 54].flatMap(x => [-54, -80, -107].map(z => ({ x, z }))),
  ...[-92, -75, 112, 130, 150].flatMap(x => [-33, -10, 12, 35, 58].map(z => ({ x, z }))),
  ...[-53, -33, -12, 10, 30, 51].flatMap(x => [55, 78].map(z => ({ x, z }))),
];

export function buildLoftLayout(places) {
  const random = mulberry32(LOFT_SEED);
  const range = (lo, hi) => lo + (hi - lo) * random();
  const entries = Object.entries(places || {});
  const parcels = [], houses = [], gardens = [], hedges = [], paths = [];
  const trees = [], streetlights = [], benches = [], parkedCars = [];
  const heights = {};

  const centers = entries.map(([id, place]) => ({ id, x: place.x, z: place.z }));
  const onRoad = (x, z, pad = 0) => ROADS.some(road => (road.axis === 'z'
    ? Math.abs(x - road.at) < road.width / 2 + pad && z > road.from - pad && z < road.to + pad
    : Math.abs(z - road.at) < road.width / 2 + pad && x > road.from - pad && x < road.to + pad));
  const nearRiver = (x, z, pad = 0) => x > 63 - pad && x < 106 + pad;
  const inPlaza = (x, z, pad = 0) => Math.abs(x - PLAZA.x) < PLAZA.w / 2 + pad && Math.abs(z - PLAZA.z) < PLAZA.d / 2 + pad;
  const nearPlace = (x, z, pad = 0) => centers.some(c => Math.abs(x - c.x) < 13 + pad && Math.abs(z - c.z) < 11.5 + pad);

  // 1. 目的地地块：沿用城市那圈石板方块的尺寸，房子换成低层。
  for (const [id, place] of entries) {
    const spec = SPOTS[id] || DEFAULT_SPOT;
    const parcel = { id, kind: spec.kind, x: place.x, z: place.z, w: PARCEL.w, d: PARCEL.d };
    parcels.push(parcel);
    if (spec.kind === 'park' || spec.kind === 'garden') {
      heights[id] = Number.isFinite(place.h) ? place.h : 2;
      gardens.push({ id, kind: spec.kind, x: place.x, z: place.z, w: PARCEL.w, d: PARCEL.d });
      continue;
    }
    const house = {
      id, kind: spec.kind, sign: spec.sign, wall: spec.wall, storeys: spec.storeys, chimney: !!spec.chimney,
      x: place.x + range(-.8, .8), z: place.z + range(-1.6, -.6),
      w: spec.w, d: spec.d, wallH: spec.wallH, roofH: spec.roofH, height: spec.wallH + spec.roofH,
      yard: { x: place.x, z: place.z, w: PARCEL.w, d: PARCEL.d },
    };
    houses.push(house);
    heights[id] = house.height;
    gardens.push({ id, kind: 'yard', x: place.x, z: place.z, w: PARCEL.w, d: PARCEL.d, house: id });
    hedges.push({ x: place.x, z: place.z + PARCEL.d / 2 - .9, w: PARCEL.w - 1.4, h: .62, d: .9 });
    paths.push({ x: house.x, z: house.z + house.d / 2 + 1.7, w: 1.5, d: 3.2 });
    trees.push({ x: place.x - 7.4, z: place.z + 7.4, scale: range(.62, .86), rot: random(), kind: 'garden', blossom: id === 'home' || random() < .22 });
    trees.push({ x: place.x + 7.6, z: place.z + 7.8, scale: range(.62, .86), rot: random(), kind: 'garden', blossom: id !== 'home' && random() < .22 });
    if (spec.kind === 'shop') benches.push({ x: house.x - house.w / 2 - 1.7, z: house.z + house.d / 2 + 1.1 });
  }

  // 2. 街区里的普通住宅：位置取自城市装饰塔楼那一圈，落在路上的就不要了。
  for (const lot of LOTS) {
    const x = lot.x + range(-1.6, 1.6), z = lot.z + range(-1.6, 1.6);
    if (onRoad(x, z, 3) || nearRiver(x, z, 2) || inPlaza(x, z, 4) || nearPlace(x, z, 2)) continue;
    const storeys = random() < .32 ? 2 : 1;
    const w = range(7.6, 10.2), d = range(6.4, 8.4);
    const wallH = storeys === 2 ? range(5.0, 5.6) : range(2.9, 3.3);
    const roofH = range(1.6, 2.1);
    const house = {
      id: null, kind: 'house', sign: '', wall: Math.floor(random() * 4), storeys, chimney: random() < .45,
      x, z, w, d, wallH, roofH, height: wallH + roofH,
      yard: { x, z, w: w + 5.4, d: d + 5.4 },
    };
    houses.push(house);
    gardens.push({ id: null, kind: 'yard', x, z, w: w + 5.4, d: d + 5.4, house: null });
    hedges.push({ x, z: z + d / 2 + 2.4, w: w + 4.2, h: .58, d: .8 });
    paths.push({ x, z: z + d / 2 + 1.3, w: 1.3, d: 2.4 });
    trees.push({ x: x - w / 2 - 1.9, z: z + d / 2 + 1.6, scale: range(.55, .8), rot: random(), kind: 'garden', blossom: random() < .22 });
    if (random() < .6) trees.push({ x: x + w / 2 + 2.1, z: z + d / 2 + 1.9, scale: range(.55, .8), rot: random(), kind: 'garden', blossom: random() < .22 });
  }

  // 3. 行道树和路灯：贴着住宅街的路沿，长街一段一盏；跳过交叉路口和小屋占地。
  const onOtherRoad = (x, z, selfRoad, pad = 1.0) => ROADS.some(r => r !== selfRoad && (r.axis === 'z'
    ? Math.abs(x - r.at) < r.width / 2 + pad && z > r.from - pad && z < r.to + pad
    : Math.abs(z - r.at) < r.width / 2 + pad && x > r.from - pad && x < r.to + pad));
  const inHomeFootprint = (x, z, pad = 0.8) => (x > -24.9 - pad && x < -9.0 + pad && z > 23.9 - pad && z < 30.3 + pad)
    || (x > -24.9 - pad && x < -7.5 + pad && z >= 30.3 - pad && z < 35.1 + pad);
  for (const road of ROADS) {
    if (road.width > 12) continue;
    const offset = road.width / 2 + .6;
    let step = 0;
    for (let t = road.from + 8; t <= road.to - 8; t += 11) {
      for (const side of [-1, 1]) {
        const x = road.axis === 'z' ? road.at + side * offset : t;
        const z = road.axis === 'z' ? t : road.at + side * offset;
        if (nearRiver(x, z, 1) || onOtherRoad(x, z, road, 1.0) || inHomeFootprint(x, z, 0.8)) continue;
        if (centers.some(c => Math.hypot(x - c.x, z - c.z) < 4.5)) continue;
        trees.push({ x, z, scale: range(.52, .78), rot: random(), kind: 'street' });
        const lx = x + (road.axis === 'z' ? side * .6 : 0), lz = z + (road.axis === 'x' ? side * .6 : 0);
        if (step % 3 === 1 && !nearRiver(lx, lz, 1) && !onOtherRoad(lx, lz, road, 0.8) && !inHomeFootprint(lx, lz, 0.8)) {
          streetlights.push({ x: lx, z: lz, y: 0, key: 'warm' });
        }
        step++;
      }
    }
  }

  // 4. 居民区路边停泊的静止小车（避开主干道行驶车道、路口、河岸、广场与地块中心）。
  for (const road of ROADS) {
    if (road.width > 12) continue;
    if (road.axis === 'x' && Math.abs(Math.abs(road.at) - 14.5) < 1) continue;
    const laneOffset = road.width / 2 - 1.05;
    for (let t = road.from + 12; t <= road.to - 12 && parkedCars.length < 11; t += 24) {
      const side = (parkedCars.length % 2 === 0) ? 1 : -1;
      const x = road.axis === 'z' ? road.at + side * laneOffset : t;
      const z = road.axis === 'z' ? t : road.at + side * laneOffset;
      if (Math.abs(z + 14.5) < 4.5 || Math.abs(z - 14.5) < 4.5) continue;
      if (nearRiver(x, z, 3) || inHomeFootprint(x, z, 2.5) || inPlaza(x, z, 2) || nearPlace(x, z, 1)) continue;
      if (onOtherRoad(x, z, road, 4.5)) continue;
      if (parkedCars.some((c) => Math.hypot(c.x - x, c.z - z) < 12)) continue;
      parkedCars.push({ x, z, yaw: road.axis === 'x' ? 0 : Math.PI / 2, colorIndex: Math.floor(random() * 3) });
    }
  }

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const house of houses) {
    minX = Math.min(minX, house.x - house.w / 2); maxX = Math.max(maxX, house.x + house.w / 2);
    minZ = Math.min(minZ, house.z - house.d / 2); maxZ = Math.max(maxZ, house.z + house.d / 2);
  }
  for (const tree of trees) {
    minX = Math.min(minX, tree.x); maxX = Math.max(maxX, tree.x);
    minZ = Math.min(minZ, tree.z); maxZ = Math.max(maxZ, tree.z);
  }

  return {
    seed: LOFT_SEED,
    roads: ROADS.map(road => ({ ...road })),
    plaza: { ...PLAZA },
    parcels, houses, gardens, hedges, paths, trees, streetlights, benches, parkedCars,
    heights,
    bounds: { minX, maxX, minZ, maxZ },
  };
}
