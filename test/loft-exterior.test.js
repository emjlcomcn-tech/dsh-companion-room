import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { Kit } from '../src/kit.js'
import { buildLoftExterior, FOOTPRINT, clipRect } from '../src/loft-exterior.js'
import { W, D, T } from '../src/room.js'
import { TERRACE, POOL } from '../src/terrace.js'

// 矩形减法：从 rects 中挖去所有 covers 后，计算剩余未覆盖的 2D 面积。
function subtractRects(rects, covers) {
  let rem = rects.map((r) => [r.x0, r.x1, r.z0, r.z1])
  for (const [cx0, cx1, cz0, cz1] of covers) {
    const next = []
    for (const [a, b, c, d] of rem) {
      if (b <= cx0 || a >= cx1 || d <= cz0 || c >= cz1) {
        next.push([a, b, c, d])
        continue
      }
      const push = (p, q, r, s) => { if (q - p > 1e-9 && s - r > 1e-9) next.push([p, q, r, s]) }
      push(a, Math.min(b, cx0), c, d)
      push(Math.max(a, cx1), b, c, d)
      const mx0 = Math.max(a, cx0), mx1 = Math.min(b, cx1)
      push(mx0, mx1, c, Math.min(d, cz0))
      push(mx0, mx1, Math.max(c, cz1), d)
    }
    rem = next
  }
  return rem
}

test('FOOTPRINT 挖洞区域严格等于房间楼板与露台的并集（未盖住面积 = 0）', () => {
  const covers = [
    [-T, W + T, -T, TERRACE.z],         // 房间北半段楼板
    [-T, TERRACE.x, TERRACE.z, D],      // 房间南半段楼板（南沿到 D）
    [TERRACE.x, TERRACE.right, TERRACE.z, TERRACE.back], // 露台甲板
  ]
  const uncovered = subtractRects(FOOTPRINT, covers)
  const area = uncovered.reduce((sum, [a, b, c, d]) => sum + (b - a) * (d - c), 0)
  assert.ok(area < 1e-9, `应无挖掉却未盖住的区域，实际未盖住面积=${area} rects=${JSON.stringify(uncovered)}`)
})

test('clipRect 保留南侧房间外草坪带且不覆盖露台泳池', () => {
  const pieces = clipRect(-20, 30, -20, 30)
  // 原先丢失的南侧条带中心 (5, 10.5) 必须落在某块保留地面矩形内
  const hitsSouthBand = pieces.some(([x0, x1, z0, z1]) => x0 <= 5 && x1 >= 5 && z0 <= 10.5 && z1 >= 10.5)
  assert.equal(hitsSouthBand, true, '房子南侧 (x=5, z=10.5) 应有外景地面覆盖，不再露出空洞')

  // 露台泳池区域 (POOL.x..POOL.right, POOL.z..POOL.back) 不得与任何裁剪后地面重叠
  for (const [x0, x1, z0, z1] of pieces) {
    const ox = Math.min(x1, POOL.right) - Math.max(x0, POOL.x)
    const oz = Math.min(z1, POOL.back) - Math.max(z0, POOL.z)
    assert.ok(ox <= 1e-6 || oz <= 1e-6, `clipRect 矩形 [${x0},${x1},${z0},${z1}] 不应盖住泳池`)
  }
})

// 南门入口净空：大门 x 7.15..8.55、z = 10 向外接到南侧人行道之前的直立障碍带。
const DOOR_CORRIDOR = new THREE.Box3(
  new THREE.Vector3(7.15, 0.15, 10.0),
  new THREE.Vector3(8.55, 2.2, 12.4),
)

function makeExterior() {
  const scene = new THREE.Scene()
  const K = new Kit(scene)
  const ext = buildLoftExterior(K, scene)
  ext.setVisible(true)
  ext.root.updateMatrixWorld(true)
  return ext
}

function materialsOf(o) {
  if (!o.material) return []
  return Array.isArray(o.material) ? o.material : [o.material]
}

function geometryTriangles(geo) {
  if (!geo) return 0
  if (geo.index) return geo.index.count / 3
  const pos = geo.getAttribute('position')
  return pos ? pos.count / 3 : 0
}

function meshTriangles(o) {
  const tris = geometryTriangles(o.geometry)
  return o.isInstancedMesh ? tris * o.count : tris
}

function isHorizonCylinder(o) {
  const geo = o.geometry
  return !!geo && geo.type === 'CylinderGeometry' && (geo.parameters?.radiusTop ?? 0) >= 100
}

function localHeight(o) {
  const geo = o.geometry
  if (!geo) return Infinity
  if (!geo.boundingBox) geo.computeBoundingBox()
  return geo.boundingBox.max.y - geo.boundingBox.min.y
}

// 雨夜拖尾 / 晴夜光晕：加色、不写深度、贴地的薄片。远景圆柱不算。
function isAdditiveGroundDecal(o) {
  if (!o.isMesh || isHorizonCylinder(o)) return false
  if (!materialsOf(o).some((m) => m && m.blending === THREE.AdditiveBlending && m.depthWrite === false)) return false
  return localHeight(o) < 0.35
}

function uniformNumber(uniforms, re) {
  if (!uniforms) return null
  for (const [key, slot] of Object.entries(uniforms)) {
    if (!re.test(key)) continue
    if (typeof slot?.value === 'number') return slot.value
  }
  return null
}

// 贴片是否还在发光：visible / opacity，以及 uWet、night、intensity 一类 uniform。
function decalShown(o) {
  if (!o.visible) return false
  return materialsOf(o).some((m) => {
    if (!m || m.blending !== THREE.AdditiveBlending) return false
    if ((m.opacity ?? 1) <= 0.02) return false
    const wet = uniformNumber(m.uniforms, /^u?wet/i)
    const night = uniformNumber(m.uniforms, /night/i)
    if (wet != null && night != null) return wet * night > 0.02
    if (wet != null) return wet > 0.02
    if (night != null) return night > 0.02
    const gain = uniformNumber(m.uniforms, /intensity|strength|opacity|alpha|gain/i)
    if (gain != null) return gain > 0.02
    return true
  })
}

function needsNoAO(o) {
  if (o.isLineSegments) return true
  if (isHorizonCylinder(o)) return true
  const mats = materialsOf(o)
  if (mats.some((m) => m && m.blending === THREE.AdditiveBlending)) return true
  // 透明且不写深度的贴地贴片（路标线、篦子、积水拖尾）
  if (o.isMesh && mats.some((m) => m && m.transparent && m.depthWrite === false) && localHeight(o) < 0.35) return true
  return false
}

function instanceScales(root) {
  const rows = []
  const matrix = new THREE.Matrix4()
  const pos = new THREE.Vector3()
  const quat = new THREE.Quaternion()
  const scl = new THREE.Vector3()
  root.traverse((o) => {
    if (!o.isInstancedMesh) return
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, matrix)
      matrix.decompose(pos, quat, scl)
      rows.push([o.uuid, i, scl.x, scl.y, scl.z])
    }
  })
  return rows
}

function scaleNearZero(row) {
  return Math.abs(row[2]) < 1e-6 && Math.abs(row[3]) < 1e-6 && Math.abs(row[4]) < 1e-6
}

// 绿篱 / 护柱 / 小屋：盒体或细圆柱的世界包围盒伸进南门走廊，且顶面高于 0.15 m。
// 贴地人行道（max.y <= 0.15）和半径 >= 100 的地平线圆柱不算障碍。
function corridorObstacles(root) {
  root.updateMatrixWorld(true)
  const hits = []
  const matrix = new THREE.Matrix4()
  const box = new THREE.Box3()
  const pos = new THREE.Vector3()
  const quat = new THREE.Quaternion()
  const scl = new THREE.Vector3()
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return
    const geo = o.geometry
    if (geo.type !== 'BoxGeometry' && geo.type !== 'CylinderGeometry' && geo.type !== 'RoundedBoxGeometry') return
    if (isHorizonCylinder(o)) return
    if (!geo.boundingBox) geo.computeBoundingBox()
    const count = o.isInstancedMesh ? o.count : 1
    for (let i = 0; i < count; i++) {
      if (o.isInstancedMesh) {
        o.getMatrixAt(i, matrix)
        matrix.premultiply(o.matrixWorld)
      } else {
        matrix.copy(o.matrixWorld)
      }
      matrix.decompose(pos, quat, scl)
      if (Math.abs(scl.x) < 1e-6 || Math.abs(scl.y) < 1e-6 || Math.abs(scl.z) < 1e-6) continue
      box.copy(geo.boundingBox).applyMatrix4(matrix)
      if (box.max.y <= 0.15) continue
      if (box.min.y >= DOOR_CORRIDOR.max.y) continue
      const spanX = box.max.x - box.min.x
      const spanZ = box.max.z - box.min.z
      if (spanX > 40 && spanZ > 40) continue
      if (!box.intersectsBox(DOOR_CORRIDOR)) continue
      hits.push({
        geometry: geo.type,
        index: o.isInstancedMesh ? i : null,
        min: [box.min.x, box.min.y, box.min.z],
        max: [box.max.x, box.max.y, box.max.z],
      })
    }
  })
  return hits
}

test('外景 draw call 与三角面不超过预算', () => {
  const ext = makeExterior()
  let drawCalls = 0
  let triangles = 0
  let shadowTriangles = 0
  ext.root.traverse((o) => {
    if (!o.isMesh) return
    drawCalls += 1
    const tris = meshTriangles(o)
    triangles += tris
    if (o.castShadow === true) shadowTriangles += tris
  })
  assert.ok(drawCalls <= 44, `网格 draw call ${drawCalls} 超过 44`)
  assert.ok(triangles <= 85000, `三角面 ${triangles} 超过 85000`)
  assert.ok(shadowTriangles <= 40000, `投射阴影的三角面 ${shadowTriangles} 超过 40000`)
})

test('外景网格强制 noNav，透明加色/雨/地平线强制 noAO', () => {
  const ext = makeExterior()
  const missingNav = []
  const missingAO = []
  ext.root.traverse((o) => {
    if (o.isMesh || o.isLine || o.isLineSegments) {
      if (o.userData?.noNav !== true) missingNav.push(o.type + (o.geometry?.type ? ':' + o.geometry.type : ''))
    }
    if (needsNoAO(o) && o.userData?.noAO !== true) {
      missingAO.push(o.type + (o.geometry?.type ? ':' + o.geometry.type : ''))
    }
  })
  assert.deepEqual(missingNav, [], `缺少 userData.noNav: ${missingNav.join(', ')}`)
  assert.deepEqual(missingAO, [], `缺少 userData.noAO: ${missingAO.join(', ')}`)
})

test('150 圆锥地平线已换成圆柱环带，且南门走廊没有直立障碍', () => {
  const ext = makeExterior()
  let coneBatch = 0
  const horizons = []
  ext.root.traverse((o) => {
    if (o.geometry?.type === 'ConeGeometry') {
      const count = o.isInstancedMesh ? o.count : 1
      if (count >= 100) coneBatch += count
    }
    if (isHorizonCylinder(o)) horizons.push(o)
  })
  assert.equal(coneBatch, 0, `仍有 ${coneBatch} 个圆锥挤在 count>=100 的地平线批次里`)
  assert.ok(horizons.length >= 1, '应有 radiusTop >= 100 的 CylinderGeometry 远景环带')
  for (const mesh of horizons) {
    for (const mat of materialsOf(mesh)) {
      assert.equal(mat.fog, false, '远景环带材质 fog 应为 false')
      assert.equal(mat.depthWrite, false, '远景环带材质 depthWrite 应为 false')
      assert.equal(mat.side, THREE.BackSide, '远景环带材质 side 应为 BackSide')
    }
  }

  const blocked = corridorObstacles(ext.root)
  assert.deepEqual(blocked, [], `南门走廊 x[7.15,8.55] z[10,12.4] y[0.15,2.2] 被挡住: ${JSON.stringify(blocked)}`)
})

test('日/昏/夜、阴天与雨晴可往返，雨线和湿反光随天气开关', () => {
  const ext = makeExterior()
  assert.equal(typeof ext.setMode, 'function')
  assert.equal(typeof ext.setOvercast, 'function')

  ext.setMode('day')
  ext.setMode('dusk')
  ext.setMode('night')
  ext.setOvercast(0.8)
  ext.setWeather({ condition: 'rain', intensity: 1 })

  const rain = []
  const decals = []
  ext.root.traverse((o) => {
    if (o.isLineSegments) rain.push(o)
    if (isAdditiveGroundDecal(o)) decals.push(o)
  })
  assert.ok(rain.some((o) => o.visible), '下雨时雨线应可见')
  assert.ok(decals.length >= 1, '应有加色湿反射/地灯拖尾贴片')
  assert.ok(decals.some(decalShown), '夜雨时加色地面贴片应亮着')

  ext.setMode('day')
  ext.setOvercast(0)
  ext.setWeather({ condition: 'clear', intensity: 0 })

  assert.ok(rain.every((o) => o.visible === false), '放晴后雨线应隐藏')
  const stillOn = decals.filter(decalShown)
  assert.deepEqual(stillOn.map((o) => o.uuid), [], '干燥白天加色湿反射贴片应关掉')
})

test('东南侧遮挡隐藏后，镜头回到室内会还原全部实例缩放', () => {
  const ext = makeExterior()
  const before = instanceScales(ext.root)
  assert.ok(before.length > 0, '外景应有 InstancedMesh 实例')

  ext.updateCutaway(new THREE.Vector3(24, 3.5, 22))
  const hidden = instanceScales(ext.root)
  const hiddenZeros = hidden.filter(scaleNearZero).length
  const beforeZeros = before.filter(scaleNearZero).length
  assert.ok(hiddenZeros > beforeZeros, '东南视角应临时藏起挡在阁楼前面的近景实例')

  ext.updateCutaway(new THREE.Vector3(7.8, 2.0, 5.0))
  const restored = instanceScales(ext.root)
  assert.equal(restored.length, before.length)
  for (let i = 0; i < before.length; i++) {
    const a = before[i]
    const b = restored[i]
    assert.equal(b[0], a[0])
    assert.equal(b[1], a[1])
    assert.ok(Math.abs(b[2] - a[2]) < 1e-4 && Math.abs(b[3] - a[3]) < 1e-4 && Math.abs(b[4] - a[4]) < 1e-4,
      `实例 ${a[0]}#${a[1]} 缩放未还原: before=${a.slice(2)} after=${b.slice(2)}`)
    if (!scaleNearZero(a)) assert.ok(!scaleNearZero(b), `实例 ${a[0]}#${a[1]} 被永久缩成 0`)
  }
})
