// 地图图层：两个重叠的盒子顶面一样高时，深度测试的胜负会随视角变化，路面看起来一条条地闪。
// city 与 loft 都不允许出现异色或同色 ROAD 共面顶面，四条横向街道抬到 -0.290 显示。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildCityScenery } from '../src/city-scenery.js'
import { places } from '../src/city-map.js'
import { ROADS, buildLoftLayout } from '../src/loft-layout.js'
import { DUSK_SUN_DIR } from '../src/tod.js'

// 贴图工具要用 canvas 2D，这里给一个够用的桩：只要建图、取渐变、画字都不报错。
globalThis.document = {
  createElement: () => {
    const canvas = { width: 0, height: 0 }
    canvas.getContext = () => new Proxy({}, {
      get: (target, prop) => {
        if (prop === 'createImageData' || prop === 'getImageData') {
          return (x, y, w, h) => ({ data: new Uint8ClampedArray((w || x) * (h || y) * 4), width: w || x, height: h || y })
        }
        if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => ({ addColorStop() {} })
        if (prop === 'canvas') return canvas
        return () => {}
      },
      set: () => true,
    })
    return canvas
  },
}

const ROAD = '66707a'

// 场景里所有单位立方体实例：颜色、顶面高度、占地范围。
function boxes(style, mode = null) {
  const scenery = buildCityScenery(places, { low: false, style })
  if (mode) scenery.setMode(mode)
  scenery.update(0, false) // 把车摆到车道上，免得它们全叠在原点
  scenery.scene.updateMatrixWorld(true)
  const out = []
  const m = new THREE.Matrix4(), w = new THREE.Matrix4()
  const p = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion()
  scenery.scene.traverse((obj) => {
    if (!obj.isInstancedMesh) return
    const geo = obj.geometry
    if (!geo.boundingBox) geo.computeBoundingBox()
    const bb = geo.boundingBox
    const unit = Math.abs(bb.max.x - bb.min.x - 1) < 1e-6
      && Math.abs(bb.max.y - bb.min.y - 1) < 1e-6
      && Math.abs(bb.max.z - bb.min.z - 1) < 1e-6
    if (!unit) return
    const color = obj.material.color.getHexString()
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, m)
      w.multiplyMatrices(obj.matrixWorld, m)
      w.decompose(p, q, s)
      if (Math.abs(q.x) > 1e-6 || Math.abs(q.z) > 1e-6) continue // 只看没转过的盒子
      out.push({
        color,
        top: p.y + s.y / 2,
        x0: p.x - s.x / 2, x1: p.x + s.x / 2,
        z0: p.z - s.z / 2, z1: p.z + s.z / 2,
      })
    }
  })
  return out
}

// 占地重叠、顶面相差不到 5mm 的盒子对（异色，或同为 ROAD 材质的共面路面）：这些就是会闪的共面。
function coplanarPairs(list, { includeSameRoad = false } = {}) {
  const pairs = []
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]
      if (a.color === b.color && !(includeSameRoad && a.color === ROAD)) continue
      const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)
      const oz = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0)
      if (ox <= 0.05 || oz <= 0.05) continue
      if (Math.abs(a.top - b.top) > 0.005) continue
      pairs.push({ a, b })
    }
  }
  return pairs
}

const describe = ({ a, b }) =>
  '#' + a.color + ' top=' + a.top.toFixed(3) + ' x[' + a.x0.toFixed(1) + ',' + a.x1.toFixed(1) + '] z[' + a.z0.toFixed(1) + ',' + a.z1.toFixed(1) + ']'
  + ' 与 #' + b.color + ' top=' + b.top.toFixed(3) + ' x[' + b.x0.toFixed(1) + ',' + b.x1.toFixed(1) + '] z[' + b.z0.toFixed(1) + ',' + b.z1.toFixed(1) + ']'

test('city 与 loft 地图都没有异色或同色道路的共面顶面', () => {
  for (const style of ['city', 'loft']) {
    const pairs = coplanarPairs(boxes(style), { includeSameRoad: true })
    assert.deepEqual(pairs.map(describe), [], style + ' 不应有共面')
  }
})

test('外围道路与四条横向街道：city 与 loft 统一抬高 1cm，横向街道在 -0.290 可见', () => {
  for (const style of ['city', 'loft']) {
    const roads = boxes(style).filter((b) => b.color === ROAD)
    const northTops = roads
      .filter((b) => Math.abs(b.z0 + 147) < 0.01 && Math.abs(b.z1 + 47) < 0.01)
      .map((b) => Number(b.top.toFixed(3)))
    assert.equal(northTops.length, 5, style + '：北半应该有五条纵向路')
    assert.deepEqual([...new Set(northTops)], [-0.3], style + '：北半纵向路的顶面高度')
    const eastTops = roads
      .filter((b) => Math.abs(b.x0 - 102.5) < 0.01 && Math.abs(b.x1 - 141.5) < 0.01)
      .map((b) => Number(b.top.toFixed(3)))
    assert.deepEqual(eastTops, [-0.29], style + '：河东大路的顶面高度')
    for (const z of [-97, -69, 67, 95]) {
      const h = roads.filter((b) => Math.abs((b.z0 + b.z1) / 2 - z) < 0.05 && Math.abs((b.x1 - b.x0) - 132) < 0.1)
      assert.equal(h.length, 1, style + '：横向街道 z=' + z)
      assert.equal(Number(h[0].top.toFixed(3)), -0.29, style + '：横向街道 z=' + z + ' 顶面应在 -0.29')
    }
  }
})

test('instance() 双键合批：loft 地图树使用球冠几何且与树篱盒子分开', () => {
  const { scene } = buildCityScenery(places, { low: false, style: 'loft' })
  const foliageMeshes = []
  scene.traverse((obj) => {
    if (obj.isInstancedMesh && obj.material?.color?.getHexString() === '537b5f') foliageMeshes.push(obj)
  })
  assert.ok(foliageMeshes.some((m) => m.geometry.type === 'IcosahedronGeometry'), 'loft 树冠应使用 IcosahedronGeometry')
  assert.ok(foliageMeshes.some((m) => m.geometry.type === 'BoxGeometry'), 'loft 树篱应保留 BoxGeometry')
})

test('loft-layout 道路跨度对齐地图，行道树与路灯不落入路口或小屋占地', () => {
  for (const r of ROADS.filter((r) => r.axis === 'z' && r.width < 12)) {
    assert.equal(r.from, -147)
    assert.equal(r.to, -47)
  }
  for (const r of ROADS.filter((r) => r.axis === 'x' && Math.abs(r.at) <= 44)) {
    assert.equal(r.from, -177)
    assert.equal(r.to, -65)
  }
  const layout = buildLoftLayout(places)
  const inHome = (x, z) => (x > -25.6 && x < -8.3 && z > 23.2 && z < 31.0) || (x > -25.6 && x < -6.8 && z >= 29.6 && z < 35.8)
  for (const t of layout.trees) {
    assert.equal(inHome(t.x, t.z), false, `tree at (${t.x}, ${t.z}) inside home footprint`)
    if (t.kind === 'street') {
      const hitRoads = ROADS.filter((r) => (r.axis === 'z'
        ? Math.abs(t.x - r.at) < r.width / 2 + 0.5 && t.z > r.from - 0.5 && t.z < r.to + 0.5
        : Math.abs(t.z - r.at) < r.width / 2 + 0.5 && t.x > r.from - 0.5 && t.x < r.to + 0.5))
      assert.equal(hitRoads.length, 0, `street tree at (${t.x}, ${t.z}) overlaps road`)
    }
  }
  for (const l of layout.streetlights) {
    assert.equal(inHome(l.x, l.z), false, `lamp at (${l.x}, ${l.z}) inside home footprint`)
  }
})

test('地图雨天：夜云不泛白、缺省 intensity=1、风斜角联动与减弱动效下仍可见', () => {
  const s = buildCityScenery(places, { low: false, style: 'loft' })
  let rain = null
  s.scene.traverse((o) => { if (o.isLineSegments) rain = o })
  assert.ok(rain, '应存在地图雨 LineSegments')

  // 夜间多云保持深色，不向白天浅灰泛白
  s.setMode('night')
  s.setWeather({ condition: 'rain', cloud: 0.9, wind: { dir: 90, speed: 12 } })
  assert.ok(s.scene.background.r < 0.08 && s.scene.background.g < 0.08 && s.scene.background.b < 0.15,
    '夜间雨天背景应保持深邃夜色，实际 RGB=' + JSON.stringify(s.scene.background))
  assert.ok(rain.material.uniforms.opacity.value > 0.35, '缺省 intensity 应按 1 处理')
  assert.ok(rain.geometry.drawRange.count > 0)
  assert.ok(Math.abs(rain.material.uniforms.wind.value.x) > 0.25, '风速应写入雨丝风斜角 uniform')

  // prefers-reduced-motion (moving = false) 时雨滴仍保持可见且时间静止
  s.update(3.5, false)
  assert.equal(rain.visible, true)
  assert.equal(rain.material.uniforms.time.value, 0)

  // city 晴天昼夜基线色保持不变
  const c = buildCityScenery(places, { low: false, style: 'city' })
  c.setMode('day')
  assert.equal(c.scene.background.getHex(), 0xd9e6f1)
  c.setMode('night')
  assert.equal(c.scene.background.getHex(), 0x192342)
})

test('地图黄昏：loft 在 day/dusk/night 无共面且对齐房间太阳方向，city 收到 dusk 强制回退为 night', () => {
  const loft = buildCityScenery(places, { low: false, style: 'loft' })
  let loftSun = null
  loft.scene.traverse((o) => { if (o.isDirectionalLight) loftSun = o })
  assert.ok(loftSun)
  for (const mode of ['day', 'dusk', 'night']) {
    assert.deepEqual(coplanarPairs(boxes('loft', mode), { includeSameRoad: true }).map(describe), [], `loft (${mode}) 不应有共面`)
  }
  loft.setMode('dusk')
  const actualDir = loftSun.target.position.clone().sub(loftSun.position).normalize()
  const expectedDir = new THREE.Vector3(...DUSK_SUN_DIR).normalize()
  assert.ok(actualDir.dot(expectedDir) > 0.999, 'loft 地图黄昏太阳方向应与房间 DUSK_SUN_DIR 一致')
  assert.equal(loft.scene.background.getHex(), 0x5c5368)

  // city 收到 dusk 时必须完全等同于 night
  const cityA = buildCityScenery(places, { low: false, style: 'city' })
  const cityB = buildCityScenery(places, { low: false, style: 'city' })
  cityA.setMode('night')
  cityB.setMode('dusk')
  assert.equal(cityB.scene.background.getHex(), cityA.scene.background.getHex())
  let sunA = null, sunB = null
  cityA.scene.traverse((o) => { if (o.isDirectionalLight) sunA = o })
  cityB.scene.traverse((o) => { if (o.isDirectionalLight) sunB = o })
  assert.deepEqual(sunB.position.toArray(), sunA.position.toArray())
  assert.equal(sunB.intensity, sunA.intensity)
})

test('loft 地图雨天阴沉分级：rain 压低日光/天光与天空亮度，city 与 loft clear 保持基线不变', () => {
  const lightsOf = (scene) => {
    let sun = null, sky = null
    scene.traverse((o) => {
      if (o.isDirectionalLight) sun = o
      else if (o.isHemisphereLight) sky = o
    })
    assert.ok(sun, '应存在 DirectionalLight sun')
    assert.ok(sky, '应存在 HemisphereLight sky')
    return { sun, sky }
  }
  const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b

  const loft = buildCityScenery(places, { low: false, style: 'loft' })
  const { sun: loftSun, sky: loftSky } = lightsOf(loft.scene)

  loft.setMode('day')
  loft.setWeather({ condition: 'clear', intensity: 0, cloud: 0 })
  assert.equal(loftSun.intensity, 2.85)
  assert.equal(loftSky.intensity, 2.0)
  assert.equal(loft.scene.background.getHex(), 0xd9e6f1)

  loft.setWeather({ condition: 'cloudy', intensity: 0, cloud: 0.9 })
  const cloudySun = loftSun.intensity
  const cloudySky = loftSky.intensity
  const cloudyLum = lum(loft.scene.background)

  loft.setWeather({ condition: 'rain', intensity: 1, cloud: 0.9 })
  assert.ok(loftSun.intensity <= 0.5 * cloudySun, `rain sun=${loftSun.intensity} should be <= 0.5 * cloudy=${cloudySun}`)
  assert.ok(loftSky.intensity < cloudySky, `rain sky=${loftSky.intensity} should be < cloudy=${cloudySky}`)
  assert.ok(lum(loft.scene.background) < cloudyLum, `rain sky lum=${lum(loft.scene.background)} should be < cloudy=${cloudyLum}`)

  const city = buildCityScenery(places, { low: false, style: 'city' })
  const { sun: citySun } = lightsOf(city.scene)
  city.setMode('day')
  city.setWeather({ condition: 'cloudy', intensity: 0, cloud: 0.9 })
  const cityCloudyBg = city.scene.background.getHex()
  city.setWeather({ condition: 'rain', intensity: 1, cloud: 0.9 })
  assert.equal(citySun.intensity, 2.85 * (1 - 0.52 * 0.9))
  assert.equal(city.scene.background.getHex(), cityCloudyBg)
})

test('loft 夜景立体微缩景观：午夜蓝夜空地面、水面 loft uniform、樱花与木屋顶材质、且在 dusk/night 无共面', () => {
  const loft = buildCityScenery(places, { low: false, style: 'loft' })
  const city = buildCityScenery(places, { low: false, style: 'city' })

  const findWater = (scene) => {
    let water = null
    scene.traverse((o) => { if (o.isMesh && o.material?.uniforms?.loft) water = o })
    return water
  }
  const loftWater = findWater(loft.scene)
  const cityWater = findWater(city.scene)
  assert.ok(loftWater && cityWater)
  assert.equal(loftWater.material.uniforms.loft.value, 1)
  assert.equal(cityWater.material.uniforms.loft.value, 0)

  // 日间樱花粉叶与 Cozy Loft 深暖木屋顶（IcosahedronGeometry / gable BufferGeometry）
  let hasDayBlossom = false
  let hasDayHomeRoof = false
  loft.scene.traverse((o) => {
    if (!o.isInstancedMesh) return
    const hex = o.material?.color?.getHex()
    if (hex === 0xe89eb8 && o.geometry.type === 'IcosahedronGeometry') hasDayBlossom = true
    if (hex === 0x8c6241 && o.geometry.type === 'BufferGeometry') hasDayHomeRoof = true
  })
  assert.ok(hasDayBlossom, 'loft 日间应渲染樱花粉叶 (0xe89eb8)')
  assert.ok(hasDayHomeRoof, 'loft 日间应渲染 Cozy Loft 木屋顶 (0x8c6241)')

  // 切换到夜色：午夜蓝天空与地面、樱花转夜樱粉 (0xf09ec4)、水面保持 loft=1
  loft.setMode('night')
  assert.equal(loft.scene.background.getHex(), 0x111a34)
  assert.equal(loftWater.material.uniforms.loft.value, 1)
  let hasNightBlossom = false
  let hasNightLand = false
  loft.scene.traverse((o) => {
    if (!o.isInstancedMesh) return
    const hex = o.material?.color?.getHex()
    if (hex === 0xf09ec4 && o.geometry.type === 'IcosahedronGeometry') hasNightBlossom = true
    if (hex === 0x1b2948 && o.geometry.type === 'BoxGeometry') hasNightLand = true
  })
  assert.ok(hasNightBlossom, 'loft 夜间樱花应切换为 0xf09ec4')
  assert.ok(hasNightLand, 'loft 夜间地面应切换为午夜蓝 0x1b2948')

  // 运行时 setStyle 切换也会同步更新 water.uniforms.loft
  city.setStyle('loft')
  assert.equal(cityWater.material.uniforms.loft.value, 1)
  city.setStyle('city')
  assert.equal(cityWater.material.uniforms.loft.value, 0)
})

test('loft 模式下动态车流 autos 仍随 update(t, true) 正常行驶', () => {
  const loft = buildCityScenery(places, { low: false, style: 'loft' })
  let autoBody = null
  loft.scene.traverse((o) => {
    if (o.isInstancedMesh && o.count === 5 && o.material?.color?.getHex() === 0x8797ad) {
      autoBody = o
    }
  })
  assert.ok(autoBody, '应存在动态车流 autoBody InstancedMesh')
  const m0 = new THREE.Matrix4()
  const m2 = new THREE.Matrix4()
  const p0 = new THREE.Vector3()
  const p2 = new THREE.Vector3()
  loft.update(0, true)
  autoBody.getMatrixAt(0, m0)
  p0.setFromMatrixPosition(m0)
  loft.update(2, true)
  autoBody.getMatrixAt(0, m2)
  p2.setFromMatrixPosition(m2)
  assert.ok(Math.abs(p2.x - p0.x) > 1, `loft 模式下车流位置应随时间变化: t=0 x=${p0.x}, t=2 x=${p2.x}`)
})

test('loft 夜景微缩景观打磨：月光强度、灯笼辉光、招牌自发光、浅绿树冠与车流对比色', () => {
  const lightsOf = (scene) => {
    let sun = null, sky = null
    scene.traverse((o) => {
      if (o.isDirectionalLight) sun = o
      else if (o.isHemisphereLight) sky = o
    })
    return { sun, sky }
  }

  const loft = buildCityScenery(places, { low: false, style: 'loft' })
  const city = buildCityScenery(places, { low: false, style: 'city' })
  const { sun: loftSun, sky: loftSky } = lightsOf(loft.scene)
  const { sun: citySun, sky: citySky } = lightsOf(city.scene)

  // 夜色晴天：loft 提高月光与天光基线，city 保持 1.27 / 0.67 不变
  loft.setMode('night')
  loft.setWeather({ condition: 'clear', intensity: 0, cloud: 0 })
  assert.ok(Math.abs(loftSky.intensity - 1.88) < 1e-6)
  assert.ok(Math.abs(loftSun.intensity - 1.28) < 1e-6)

  city.setMode('night')
  city.setWeather({ condition: 'clear', intensity: 0, cloud: 0 })
  assert.ok(Math.abs(citySky.intensity - 1.27) < 1e-6)
  assert.ok(Math.abs(citySun.intensity - 0.67) < 1e-6)

  // 检验 loft 夜间材质：灯笼自发光、招牌柔光、浅绿树冠、樱花自发光、路灯地面光晕、车辆对比色
  let lantern = null
  let blossom = null
  let foliageLight = null
  let homeRoof = null
  let fence = null
  let slide = null
  let autoBody = null
  const loftSignMats = []
  const loftHaloMats = []

  loft.scene.traverse((o) => {
    const mat = o.material
    if (!mat) return
    if (o.isInstancedMesh) {
      const hex = mat.color?.getHex()
      if (hex === 0xfff2cc) lantern = mat
      if (hex === 0xf09ec4 && o.geometry.type === 'IcosahedronGeometry') blossom = mat
      if (hex === 0x5e8e52 && o.geometry.type === 'IcosahedronGeometry') foliageLight = mat
      if (hex === 0x9c6e46 && o.geometry.type === 'BufferGeometry') homeRoof = mat
      if (hex === 0x826a52 && o.geometry.type === 'BoxGeometry') fence = mat
      if (hex === 0xe65c4f) slide = mat
      if (o.count === 5 && hex === 0xdce4f0) autoBody = mat
      if (mat.blending === THREE.AdditiveBlending && Math.abs(mat.opacity - 0.56) < 1e-6) {
        loftHaloMats.push(mat)
      }
    } else if (o.isMesh && o.geometry?.type === 'PlaneGeometry' && mat.emissive?.getHex() === 0xffe2b0) {
      loftSignMats.push(mat)
    }
  })

  assert.ok(lantern && Math.abs(lantern.emissiveIntensity - 2.35) < 1e-6, '夜间 loftLantern 应高亮度触发 Bloom')
  assert.ok(blossom && Math.abs(blossom.emissiveIntensity - 0.32) < 1e-6, '夜间樱花应有柔粉自发光')
  assert.ok(foliageLight, '应存在浅绿上层树冠 loftFoliageLight (0x5e8e52)')
  assert.ok(homeRoof, '夜间 Cozy Loft 屋顶应提亮为 0x9c6e46')
  assert.ok(fence, '夜间围栏应提亮为 0x826a52')
  assert.ok(slide, '公园滑梯应使用亮红色 0xe65c4f')
  assert.ok(autoBody, 'loft 模式下动态车体应切换为高对比银白 0xdce4f0')
  assert.ok(loftSignMats.length >= 8 && loftSignMats.every((m) => Math.abs(m.emissiveIntensity - 0.45) < 1e-6), '夜间店铺招牌应带 0.45 暖背光')
  assert.ok(loftHaloMats.length > 0, '夜间地面光晕不透明度应提升至 0.56')

  // 黄昏与日间切换校验
  loft.setMode('dusk')
  assert.ok(Math.abs(lantern.emissiveIntensity - 1.45) < 1e-6)
  assert.ok(Math.abs(blossom.emissiveIntensity - 0.16) < 1e-6)
  assert.equal(foliageLight.color.getHex(), 0x57804d)
  assert.equal(homeRoof.color.getHex(), 0x7d573a)
  assert.ok(loftSignMats.every((m) => Math.abs(m.emissiveIntensity - 0.25) < 1e-6))

  loft.setMode('day')
  assert.ok(Math.abs(lantern.emissiveIntensity - 0.08) < 1e-6)
  assert.equal(blossom.emissiveIntensity, 0)
  assert.equal(foliageLight.color.getHex(), 0x6ba05e)
  assert.equal(homeRoof.color.getHex(), 0x8c6241)
  assert.ok(loftSignMats.every((m) => m.emissiveIntensity === 0))

  // city 车体颜色与动态行驶不受影响
  city.setMode('night')
  let cityAutoBody = null
  city.scene.traverse((o) => {
    if (o.isInstancedMesh && o.count === 5 && o.material?.color?.getHex() === 0x8797ad) cityAutoBody = o
  })
  assert.ok(cityAutoBody, 'city 模式下车体颜色应保持 0x8797ad')
})

test('loft home 采用真实 L 形平顶白墙与夜间青蓝发光泳池', () => {
  const loft = buildCityScenery(places, { low: false, style: 'loft' })
  let poolMat = null, plasterMat = null
  loft.scene.traverse((o) => {
    const mat = o.material
    if (!o.isInstancedMesh || !mat) return
    const hex = mat.color?.getHex()
    if (hex === 0x4ca9c4) poolMat = mat
    if (hex === 0xf0ebe1) plasterMat = mat
  })
  assert.ok(poolMat && plasterMat, 'loft home 应存在白墙材质 (0xf0ebe1) 与露台泳池 (0x4ca9c4)')
  loft.setMode('day')
  assert.ok(Math.abs(poolMat.emissiveIntensity - 0.12) < 1e-6)
  loft.setMode('night')
  assert.equal(plasterMat.color.getHex(), 0xd6cfc4)
  assert.ok(poolMat.emissiveIntensity > 1.0, '夜间泳池水底灯应明显亮起')
})

test('loft 跨河桥去赛博拱架且切换风格可见性互斥，并包含东岸临河小屋', () => {
  const tubeOwners = (scene) => {
    const owners = []
    scene.traverse((o) => {
      if (o.isMesh && o.geometry?.type === 'TubeGeometry') owners.push(o)
    })
    return owners
  }
  const isEffectivelyVisible = (obj) => {
    let cur = obj
    while (cur) {
      if (!cur.visible) return false
      cur = cur.parent
    }
    return true
  }

  const loft = buildCityScenery(places, { low: false, style: 'loft' })
  assert.equal(tubeOwners(loft.scene).length, 0, 'loft 模式初始化不应构建赛博金属桥拱 TubeGeometry')

  // 确认存在东岸临河小屋草坪/屋墙 (x > 106, < 130)
  const eastBoxes = boxes('loft', 'night').filter((b) => b.x0 > 106 && b.x1 < 130 && b.top > 0.01)
  assert.ok(eastBoxes.length > 0, 'loft 模式应渲染东岸临河小屋与路缘院落')

  // city 保留 2 道金属桥拱，且运行时 setStyle 互斥显隐
  const city = buildCityScenery(places, { low: false, style: 'city' })
  const cityArches = tubeOwners(city.scene)
  assert.equal(cityArches.length, 2, 'city 模式应保留 2 道跨河金属桥拱')
  assert.ok(cityArches.every(isEffectivelyVisible))

  city.setStyle('loft')
  assert.equal(cityArches.some(isEffectivelyVisible), false, '切换到 loft 后桥拱应隐藏')
  city.setStyle('city')
  assert.ok(cityArches.every(isEffectivelyVisible), '切回 city 后桥拱应恢复显示')
})
