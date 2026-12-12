// 后端流式错误、安全校验、force-act 守卫与小型修复测试
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  ACTS,
  assetEtag,
  consumeLlmStream,
  describe,
  etagMatches,
  isAllowedHost,
  parseThought,
  resolveR3dPath,
  safeAssetName,
  sanitizeErrorText,
  validateForceAct,
  writeJsonAtomic,
} from '../lib/life.js'

async function* streamOf(chunks) {
  for (const c of chunks) yield c
}

test('consumeLlmStream 正常汇总 text-delta 与 reasoning-delta', async () => {
  const res = await consumeLlmStream(streamOf([
    { type: 'reasoning-delta', text: '思考一下' },
    { type: 'text-delta', text: '{"thought":"窗外风挺轻","mood":"安静","want":"","why":"","tell":""}' },
    { type: 'finish', reason: { kind: 'stop' } },
  ]))
  assert.equal(res.reasoningChars, 4)
  assert.equal(res.finishReason, 'stop')
  const parsed = parseThought(res.text, res)
  assert.equal(parsed.thought, '窗外风挺轻')
})

test('consumeLlmStream 在 finish.error/aborted 与 error chunk 时抛脱敏错误，绝不把残缺 JSON 喂给 grabLoose', async () => {
  await assert.rejects(
    () => consumeLlmStream(streamOf([
      { type: 'text-delta', text: '{"thought":"半截话' },
      {
        type: 'finish',
        reason: {
          kind: 'error',
          failure: {
            code: 'rate_limit',
            status: 429,
            requestId: 'req_123',
            message: 'Bearer sk-secret-token-999999 rate limit hit',
          },
        },
      },
    ])),
    (err) => {
      assert.match(err.message, /error/)
      assert.match(err.message, /rate_limit/)
      assert.match(err.message, /HTTP 429/)
      assert.match(err.message, /req=req_123/)
      assert.doesNotMatch(err.message, /sk-secret-token-999999/)
      assert.match(err.message, /\[redacted\]/)
      return true
    },
  )

  await assert.rejects(
    () => consumeLlmStream(streamOf([
      { type: 'finish', reason: { kind: 'aborted', failure: { code: 'aborted', message: 'client closed' } } },
    ])),
    /aborted/,
  )

  await assert.rejects(
    () => consumeLlmStream(streamOf([
      { type: 'error', error: { code: 'upstream_502', status: 502, message: 'bad gateway' } },
    ])),
    /upstream_502.*HTTP 502/,
  )
})

test('parseThought 在 max-tokens 耗尽于 reasoning 时给出诊断，consumeLlmStream 超时不会挂死', async () => {
  assert.throws(
    () => parseThought('', { finishReason: 'max-tokens', reasoningChars: 512 }),
    /max-tokens.*reasoning=512/,
  )

  const hung = {
    [Symbol.asyncIterator]() {
      return { next: () => new Promise(() => {}) }
    },
  }
  await assert.rejects(() => consumeLlmStream(hung, { timeoutMs: 30 }), /超时/)
  assert.doesNotMatch(sanitizeErrorText('api_key=abc123 Bearer tok_xyz'), /abc123|tok_xyz/)
})

test('isAllowedHost 阻止 DNS 重绑定，仅按 lan 开关放行 IP 字面量', () => {
  assert.equal(isAllowedHost({ remoteAddress: '127.0.0.1', host: '127.0.0.1:8791', lan: false }), true)
  assert.equal(isAllowedHost({ remoteAddress: '::ffff:127.0.0.1', host: 'localhost:8791', lan: false }), true)
  assert.equal(isAllowedHost({ remoteAddress: '127.0.0.1', host: 'evil.example:8791', lan: false }), false)
  assert.equal(isAllowedHost({ remoteAddress: '192.168.1.50', host: 'evil.example:8791', lan: true }), false)
  assert.equal(isAllowedHost({ remoteAddress: '192.168.1.50', host: '192.168.1.10:8791', lan: true }), true)
  assert.equal(isAllowedHost({ remoteAddress: '192.168.1.50', host: '192.168.1.10:8791', lan: false }), false)
})

test('safeAssetName 拒绝路径穿越与畸形 URI', () => {
  assert.deepEqual(safeAssetName('loft-shell.glb'), { ok: true, name: 'loft-shell.glb' })
  assert.equal(safeAssetName('..').ok, false)
  assert.equal(safeAssetName('.').ok, false)
  assert.equal(safeAssetName('../secret.json').ok, false)
  assert.equal(safeAssetName('%E0%A4%A').status, 400)
})

test('validateForceAct 守卫 go、关闭状态、禁养猫、住院与外出', () => {
  const cOn = { on: true, cat: true, feibi: false }
  const t = 1731300000000
  const baseState = { act: { id: 'idle' }, career: { status: 'idle' } }

  assert.equal(validateForceAct('piano', baseState, cOn, t).ok, true)
  assert.equal(validateForceAct('go', baseState, cOn, t).status, 400)
  assert.equal(validateForceAct('feedcat', baseState, { on: true, cat: false }, t).status, 400)
  assert.equal(validateForceAct('piano', baseState, { on: false }, t).status, 409)
  assert.equal(validateForceAct('piano', { act: { id: 'hospital' } }, cOn, t).status, 409)
  assert.equal(validateForceAct('piano', { act: { id: 'outing_stay', leisure: { area: 'cafe' } } }, cOn, t).status, 409)
  assert.equal(validateForceAct('piano', baseState, cOn, t, { gal: true }).status, 409)
})

test('FURN.piano.room 正确映射客厅，且 writeJsonAtomic 失败时清理 .tmp', () => {
  const t = 1731300000000
  const text = describe({
    needs: { satiety: 70, bladder: 80, energy: 75, fun: 60, social: 55, hygiene: 80 },
    act: { id: 'piano', label: ACTS.piano.label, at: 'piano', since: t - 60000, until: t + 60000 },
    thoughts: [],
    log: [],
    day: {},
    cat: null,
  }, t, { bedtime: '01:30', wakeup: '09:30', cat: false, feibi: false })
  assert.match(text, /你在客厅，坐在钢琴凳上弹一小段/)

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'life-atomic-'))
  const targetDir = path.join(dir, 'existing-dir')
  fs.mkdirSync(targetDir)
  assert.throws(() => writeJsonAtomic(targetDir, { ok: 1 }))
  assert.deepEqual(fs.readdirSync(dir), ['existing-dir'])
  fs.rmSync(dir, { recursive: true, force: true })
})

test('assetEtag 与 etagMatches 支持弱校验、多值与变更失效', () => {
  const tag1 = assetEtag({ size: 669356, mtimeMs: 1731300000123.9 })
  const tag2 = assetEtag({ size: 669356, mtimeMs: 1731300001000.1 })
  const tag3 = assetEtag({ size: 669999, mtimeMs: 1731300000123.9 })
  assert.equal(tag1, 'W/"669356-1731300000123"')
  assert.notEqual(tag1, tag2)
  assert.notEqual(tag1, tag3)
  assert.equal(etagMatches(tag1, tag1), true)
  assert.equal(etagMatches('"669356-1731300000123"', tag1), true)
  assert.equal(etagMatches(`"other", ${tag1}`, tag1), true)
  assert.equal(etagMatches('*', tag1), true)
  assert.equal(etagMatches(tag2, tag1), false)
  assert.equal(etagMatches('', tag1), false)
})

test('resolveR3dPath 优先使用用户目录覆盖，缺失时回退到随包 lib/r3d/', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'life-r3d-'))
  const userDir = path.join(dir, 'user-r3d')
  const pkgDir = path.join(dir, 'pkg-r3d')
  fs.mkdirSync(userDir)
  fs.mkdirSync(pkgDir)
  const pkgShell = path.join(pkgDir, 'loft-shell.glb')
  fs.writeFileSync(pkgShell, 'pkg')
  assert.equal(resolveR3dPath('loft-shell.glb', { userR3dDir: userDir, pkgR3dDir: pkgDir }), pkgShell)
  const userShell = path.join(userDir, 'loft-shell.glb')
  fs.writeFileSync(userShell, 'override')
  assert.equal(resolveR3dPath('loft-shell.glb', { userR3dDir: userDir, pkgR3dDir: pkgDir }), userShell)
  assert.equal(resolveR3dPath('missing.glb', { userR3dDir: userDir, pkgR3dDir: pkgDir }), null)
  fs.rmSync(dir, { recursive: true, force: true })
})
