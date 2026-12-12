// 黄昏时段门控（仅 Cozy Loft 启用 17:00–18:59 与 ?tod=dusk，cyber 严格保持昼夜两档）与 Kit 黄昏回退测试
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { modeFor, windSlant, overcastFor, overcastGrade } from '../src/tod.js'
import { Kit } from '../src/kit.js'

const atHour = (h, min = 0) => new Date(2026, 11, 11, h, min, 0, 0).getTime()

test('cyber (!isLoft) 全天 24 小时与 ?tod=dusk 永不进入 dusk', () => {
  for (let h = 0; h < 24; h++) {
    const m = modeFor(atHour(h, 30), { isLoft: false })
    assert.equal(m, h >= 7 && h < 18 ? 'day' : 'night', `cyber ${h}:30`)
    assert.notEqual(m, 'dusk')
  }
  assert.equal(modeFor(atHour(12), { isLoft: false, todQuery: 'dusk' }), 'night')
  assert.equal(modeFor(atHour(22), { isLoft: false, todQuery: 'day' }), 'day')
  assert.equal(modeFor(atHour(12), { isLoft: false, todQuery: 'night' }), 'night')
})

test('Cozy Loft (isLoft) 在 17:00–18:59 与 ?tod=dusk 进入 dusk', () => {
  for (let h = 0; h < 24; h++) {
    const m = modeFor(atHour(h, 30), { isLoft: true })
    const expected = h >= 7 && h < 17 ? 'day' : h < 19 ? 'dusk' : 'night'
    assert.equal(m, expected, `loft ${h}:30`)
  }
  assert.equal(modeFor(atHour(16, 59), { isLoft: true }), 'day')
  assert.equal(modeFor(atHour(17, 0), { isLoft: true }), 'dusk')
  assert.equal(modeFor(atHour(18, 59), { isLoft: true }), 'dusk')
  assert.equal(modeFor(atHour(19, 0), { isLoft: true }), 'night')
  assert.equal(modeFor(atHour(12), { isLoft: true, todQuery: 'dusk' }), 'dusk')
  assert.equal(modeFor(atHour(17), { isLoft: true, todQuery: 'day' }), 'day')
  assert.equal(modeFor(atHour(17), { isLoft: true, todQuery: 'night' }), 'night')
})

test('Kit.setMode("dusk") 插值回退不产生 undefined 或 NaN，且保留显式 dusk 值', () => {
  const K = new Kit(new THREE.Scene())
  const g1 = K.glow(0xffd09d, 2.0, 0.2)
  const g2 = K.glow(0xffd09d, 2.0, 0.2)
  g2.userData.I.dusk = 1.11
  const l1 = K.point(0xffb070, 4.0, 5, [1, 2, 3], { day: 0.4 })
  K.setMode('dusk')
  assert.ok(Number.isFinite(g1.emissiveIntensity))
  assert.ok(Math.abs(g1.emissiveIntensity - (0.2 + (2.0 - 0.2) * 0.7)) < 1e-6)
  assert.equal(g2.emissiveIntensity, 1.11)
  assert.ok(Number.isFinite(l1.intensity))
  assert.ok(Math.abs(l1.intensity - (0.4 + (4.0 - 0.4) * 0.7)) < 1e-6)
})

test('windSlant 计算有界且按风向/风速倾斜', () => {
  assert.deepEqual({ sx: windSlant(null).sx, sz: windSlant(null).sz }, { sx: 0, sz: 0 })
  const w = windSlant({ dir: 90, speed: 10 })
  assert.ok(w.sx > 0.3 && Math.abs(w.sz) < 1e-6)
  const capped = windSlant({ dir: 0, speed: 100 })
  assert.ok(capped.sz <= 0.45 + 1e-9)
})

test('overcastFor 仅 Cozy Loft 雨天非零，cyber 与晴/多云恒为 0', () => {
  for (const w of [null, { condition: 'clear', cloud: 0.2 }, { condition: 'cloudy', cloud: 0.8 }, { condition: 'rain', intensity: 1, cloud: 1 }]) {
    assert.equal(overcastFor(w, { isLoft: false }), 0)
  }
  assert.equal(overcastFor(null, { isLoft: true }), 0)
  assert.equal(overcastFor({ condition: 'clear', cloud: 0.2 }, { isLoft: true }), 0)
  assert.equal(overcastFor({ condition: 'cloudy', cloud: 0.85 }, { isLoft: true }), 0)

  const light = overcastFor({ condition: 'rain', intensity: 0.2, cloud: 0.7 }, { isLoft: true })
  const mid = overcastFor({ condition: 'rain', intensity: 0.5, cloud: 0.7 }, { isLoft: true })
  const heavy = overcastFor({ condition: 'rain', intensity: 1, cloud: 0.9 }, { isLoft: true })
  assert.ok(Math.abs(light - 0.76) < 1e-6 && light >= 0.7)
  assert.ok(mid >= light && heavy >= mid)
  assert.equal(heavy, 1)
})

test('overcastGrade(0, mode) 全时段严格恒等，overcastGrade(1, day) 压暗并点亮室内灯', () => {
  const expectedBeam = { day: 0.8, dusk: 7.5, night: 9 }
  for (const m of ['day', 'dusk', 'night']) {
    const g = overcastGrade(0, m)
    assert.equal(g.sun, 1)
    assert.equal(g.env, 1)
    assert.equal(g.hemi, 1)
    assert.equal(g.bounce, 1)
    assert.equal(g.shafts, true)
    assert.equal(g.exposure, 0)
    assert.equal(g.sat, 1)
    assert.equal(g.fogNear, 1)
    assert.equal(g.fogFar, 1)
    assert.equal(g.fogColor, null)
    assert.equal(g.hemiColor, null)
    assert.equal(g.bgIntensity, 1)
    assert.equal(g.beam, expectedBeam[m])
    assert.equal(g.kitFill, 0)
  }
  const day = overcastGrade(1, 'day')
  assert.ok(day.sun <= 0.35 && day.shafts === false && day.exposure < 0 && day.beam >= 3 && day.kitFill > 0.4)
  const night = overcastGrade(1, 'night')
  assert.ok(night.bgIntensity < 1 && night.kitFill === 0)
})

test('Kit.setOvercast 在 day 模式下向 night 插值且可复原，不干扰 dusk/night', () => {
  const K = new Kit(new THREE.Scene())
  const g1 = K.glow(0xffd09d, 2.0, 0.2)
  const l1 = K.point(0xffb070, 4.0, 5, [1, 2, 3], { day: 0.4 })
  K.setMode('day')
  assert.equal(g1.emissiveIntensity, 0.2)
  assert.equal(l1.intensity, 0.4)
  K.setOvercast(0.55)
  assert.ok(Math.abs(g1.emissiveIntensity - (0.2 + (2.0 - 0.2) * 0.55)) < 1e-6)
  assert.ok(Math.abs(l1.intensity - (0.4 + (4.0 - 0.4) * 0.55)) < 1e-6)
  K.setMode('dusk')
  assert.ok(Math.abs(g1.emissiveIntensity - (0.2 + (2.0 - 0.2) * 0.7)) < 1e-6)
  K.setMode('day')
  K.setOvercast(0)
  assert.equal(g1.emissiveIntensity, 0.2)
  assert.equal(l1.intensity, 0.4)
})
