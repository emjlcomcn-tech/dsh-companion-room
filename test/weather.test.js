// 天气状态（服务端）：形状、到期切换、持久化往返。
// 契约来自 docs/superpowers/plans/2026-12-11-cozy-loft.md 的「天气契约」。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  WEATHER_CONDITIONS,
  advanceWeather,
  applyWeather,
  normalizeWeather,
  readJson,
  writeJsonAtomic,
} from '../lib/life.js'

const T0 = 1731300000000

// 契约里的字段，一个都不能多、一个都不能少
const WEATHER_KEYS = ['condition', 'intensity', 'cloud', 'wind', 'since', 'until']

function assertShape(w, label) {
  assert.ok(w && typeof w === 'object', label + '：应该是对象')
  assert.deepEqual(Object.keys(w).sort(), [...WEATHER_KEYS].sort(), label + '：字段名必须和契约一致')
  assert.ok(WEATHER_CONDITIONS.includes(w.condition), label + '：condition 只能是 ' + WEATHER_CONDITIONS.join('/'))
  assert.equal(typeof w.intensity, 'number', label + '：intensity 要是数字')
  assert.ok(w.intensity >= 0 && w.intensity <= 1, label + '：intensity 要在 0..1')
  assert.equal(typeof w.cloud, 'number', label + '：cloud 要是数字')
  assert.ok(w.cloud >= 0 && w.cloud <= 1, label + '：cloud 要在 0..1')
  assert.deepEqual(Object.keys(w.wind).sort(), ['dir', 'speed'], label + '：wind 只有 dir 和 speed')
  assert.equal(typeof w.wind.dir, 'number', label + '：wind.dir 要是数字')
  assert.ok(w.wind.dir >= 0 && w.wind.dir <= 360, label + '：wind.dir 要在 0..360')
  assert.equal(typeof w.wind.speed, 'number', label + '：wind.speed 要是数字')
  assert.ok(w.wind.speed >= 0, label + '：wind.speed 不能是负数')
  assert.equal(typeof w.since, 'number', label + '：since 要是数字')
  assert.equal(typeof w.until, 'number', label + '：until 要是数字')
  assert.ok(w.until > w.since, label + '：until 要晚于 since')
  return w
}

test('天气形状符合契约', () => {
  const w = assertShape(advanceWeather(null, T0), '第一段')
  assert.equal(w.since, T0, '刚开始的这一段从 now 起算')
  assert.ok(w.until > T0)
})

test('不是下雨时雨量必须是 0', () => {
  let sawRain = false
  let sawOther = false
  for (let i = 0; i < 400; i++) {
    const w = advanceWeather(null, T0 + i * 3600000)
    if (w.condition === 'rain') {
      sawRain = true
      assert.ok(w.intensity > 0 && w.intensity <= 1, '下雨时雨量在 0..1 之间且不为 0')
    } else {
      sawOther = true
      assert.equal(w.intensity, 0, '不是下雨时雨量必须是 0：' + w.condition)
    }
  }
  assert.ok(sawRain && sawOther, '样本里两种情况都要出现')
  // 存盘里旧数据带了脏雨量，也要按条件纠正
  assert.equal(normalizeWeather({ condition: 'clear', intensity: 0.8, cloud: 0.2, wind: { dir: 10, speed: 2 }, since: T0, until: T0 + 1000 }).intensity, 0)
  assert.equal(normalizeWeather({ condition: 'rain', intensity: 0.8, cloud: 0.9, wind: { dir: 10, speed: 2 }, since: T0, until: T0 + 1000 }).intensity, 0.8)
})

test('到 until 就换下一段，since/until 往前走', () => {
  const first = advanceWeather(null, T0)
  // 还没到期：还是这一段
  assert.deepEqual(advanceWeather(first, first.until - 1), first, '没到期不该换')
  // 到期那一刻：换下一段
  const next = assertShape(advanceWeather(first, first.until), '下一段')
  assert.ok(next.since >= first.until, '新的 since 不早于上一段的 until')
  assert.ok(next.until > next.since, '新的 until 晚于新的 since')
  assert.ok(next.since <= first.until, '新的 since 就是上一段的 until')
})

test('换了之后也是合法的天气，纯函数且不改动传进去的对象', () => {
  const first = advanceWeather(null, T0)
  const before = JSON.parse(JSON.stringify(first))
  const a = advanceWeather(first, first.until)
  const b = advanceWeather(first, first.until)
  assert.deepEqual(a, b, '同样的输入要给同样的结果')
  assert.deepEqual(first, before, '不能改掉传进去的对象')
  assertShape(a, '下一段')
})

test('很久没开也能追到当前时刻', () => {
  const first = advanceWeather(null, T0)
  const now = first.until + 100 * 24 * 3600000
  const w = assertShape(advanceWeather(first, now), '很久以后')
  assert.ok(w.since <= now, 'since 不该晚于现在')
  assert.ok(w.until > now, 'until 应该还没到')
})

test('applyWeather 把天气写进状态对象并说明有没有变', () => {
  const s = { needs: {} }
  const first = applyWeather(s, T0)
  assertShape(first.weather, '刚写进去的')
  assert.equal(first.changed, true, '第一次写进去算变了')
  assert.deepEqual(s.weather, first.weather, '天气存在状态对象上')
  const again = applyWeather(s, T0 + 1000)
  assert.equal(again.changed, false, '没到期就不算变')
  const until = s.weather.until
  const later = applyWeather(s, until)
  assert.equal(later.changed, true, '到期后算变了')
  assert.ok(later.weather.since >= until, '新的 since 是上一段的 until')
})

test('坏掉的天气数据会被当成没有，重新排一段', () => {
  assert.equal(normalizeWeather(null), null)
  assert.equal(normalizeWeather({ condition: 'snow', intensity: 0, cloud: 0, wind: { dir: 0, speed: 0 }, since: T0, until: T0 + 1 }), null, '不认识的条件作废')
  assert.equal(normalizeWeather({ condition: 'clear', intensity: 0, cloud: 0, wind: { dir: 0, speed: 0 }, since: T0, until: T0 }), null, 'until 不晚于 since 作废')
  const clamped = normalizeWeather({ condition: 'rain', intensity: 5, cloud: -1, wind: { dir: 900, speed: -3 }, since: T0, until: T0 + 1000 })
  assert.equal(clamped.intensity, 1)
  assert.equal(clamped.cloud, 0)
  assert.equal(clamped.wind.dir, 360)
  assert.equal(clamped.wind.speed, 0)
})

test('天气跟着状态文件一起存下来，重启后还在', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'companion-weather-'))
  const file = path.join(dir, 'workspaces', 'workspace-demo', 'state.json')
  const state = { version: 1, needs: { fun: 60 }, weather: advanceWeather(null, T0) }
  writeJsonAtomic(file, state)
  const loaded = readJson(file, null)
  assert.ok(loaded, '状态文件要能读回来')
  assert.deepEqual(loaded.weather, state.weather, '天气要原样存住')
  assertShape(loaded.weather, '读回来的天气')

  // 重启之后读到的旧状态，到期了要接着往下换，并把新的存回去
  const reloaded = readJson(file, null)
  const after = applyWeather(reloaded, reloaded.weather.until)
  assert.equal(after.changed, true)
  writeJsonAtomic(file, reloaded)
  const again = readJson(file, null)
  assert.deepEqual(again.weather, after.weather, '换过之后要存住')
  assert.ok(again.weather.since >= state.weather.until)

  fs.rmSync(dir, { recursive: true, force: true })
})
