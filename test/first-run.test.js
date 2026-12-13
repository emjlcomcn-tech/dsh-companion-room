import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises'
import net from 'node:net'
import { Readable } from 'node:stream'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const freePort = async () => {
  const server = net.createServer()
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  await new Promise(resolve => server.close(resolve))
  return port
}

test('fresh install binds an existing workspace and keeps each room state separate', async t => {
  const home = await mkdtemp(join(tmpdir(), 'dsh-companion-test-'))
  const room = join(home, 'companion-room')
  const first = { id: 'a', title: '我的角色', path: join(home, 'workspace a'), sessionIds: ['a-1', 'a-2', 'a-group'] }
  const second = { id: 'b', title: '另一个角色', path: join(home, 'workspace b'), sessionIds: ['b-1'] }
  await Promise.all([mkdir(room), mkdir(first.path), mkdir(second.path)])
  const port = await freePort()
  await writeFile(join(room, 'settings.json'), JSON.stringify({ port }))
  process.env.DSH_HOME = home
  const originalNow = Date.now
  Date.now = () => new Date(2026, 6, 19, 11, 30).getTime()
  t.after(() => { Date.now = originalNow; delete process.env.DSH_HOME })
  const workspaces = [first, second]
  const tools = new Map()
  let settingsRoute
  const { apply } = await import('../lib/index.js')
  apply({ get: key => key === 'workspaceRegistry' ? { list: () => workspaces, get: id => workspaces.find(w => w.id === id) } : key === 'webServer' ? { register: route => { settingsRoute = route; return () => {} } } : undefined,
    tools: { register: (spec, options) => tools.set(spec.name, { ...spec, when: options.when }) }, effect: creator => t.after(creator()) })
  const origin = 'http://127.0.0.1:' + port
  const get = path => fetch(origin + path, { redirect: 'manual' })
  const post = (path, value, requestOrigin = origin) => fetch(origin + path, { method: 'POST',
    headers: { origin: requestOrigin, 'content-type': 'application/json' }, body: JSON.stringify(value) })
  const dshSettings = async (method, data, origin = 'http://localhost:6000') => {
    const req = Readable.from(data ? [JSON.stringify(data)] : []); Object.assign(req, { method, url: '/api/dsh-companion-room/settings',
      headers: { host: 'localhost:6000', origin, 'content-type': 'application/json' }, socket: { remoteAddress: '127.0.0.1' } })
    let code, body
    await settingsRoute.handler(req, { writeHead(status) { code = status }, end(text) { body = JSON.parse(text) } })
    return { code, body }
  }
  const settings = { displayName: '鲸泡', bedtime: '23:00', wakeup: '07:00', theme: 'cyber' }
  const actor = (id, cwd) => ({ agent: { session: { id, header: { cwd } } } })

  const redirected = await get('/')
  assert.equal(redirected.status, 302)
  assert.equal(redirected.headers.get('location'), '/setup')
  assert.equal((await get('/setup')).status, 200)
  assert.equal((await (await get('/api/state')).json()).on, false)
  const setup = await (await get('/api/setup')).json()
  assert.deepEqual(setup.workspaces, workspaces.map(({ id, title }) => ({ id, title })))
  assert.equal(setup.qqEnabled, false)
  assert.equal(setup.thoughts, false)
  assert.equal(setup.cat, false)
  assert.equal(setup.lighting, 'auto')
  assert.equal(setup.catName, '小猫')
  assert.equal(setup.avatar, 'dfy')
  assert.equal((await post('/api/setup', { ...settings, workspaceId: 'unknown' })).status, 400)
  assert.equal((await post('/api/setup', { ...settings, workspaceId: first.id }, 'http://example.test')).status, 403)
  assert.equal((await post('/api/setup', { ...settings, workspaceId: first.id })).status, 200)
  assert.equal((await post('/api/think', {}, 'http://example.test')).status, 403)
  assert.equal((await fetch(origin + '/api/think', { method: 'POST' })).status, 403)
  assert.equal((await post('/api/think', {})).status, 200)
  assert.equal((await get('/')).status, 200)
  assert.equal((await (await get('/api/layout')).json()).avatar, 'dfy')
  for (const filename of ['dfy.glb', 'face_closed.webp', 'face_smile.webp', 'face_talk.webp']) {
    const response = await get('/r3d/' + filename)
    assert.equal(response.status, 200)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), await readFile(new URL('../lib/models/' + filename, import.meta.url)))
  }
  const state = await (await get('/api/state')).json()
  assert.equal(state.displayName, '鲸泡')
  assert.equal(state.on, true)
  assert.equal(state.cat, null)
  assert.equal(state.career.status, 'searching')
  assert.equal(state.lighting, 'auto')
  assert.equal((await dshSettings('GET')).body.config.followDailyPlan, false)
  assert.equal((await dshSettings('POST', { followDailyPlan: true }, 'http://example.test')).code, 403)
  assert.equal((await dshSettings('POST', { followDailyPlan: true })).body.config.followDailyPlan, true)
  assert.equal(state.feibi, null)
  assert.equal((await post('/api/setup', { ...settings, workspaceId: first.id, cat: true, catName: '绒团', lighting: 'night' })).status, 200)
  const customized = await (await get('/api/state')).json()
  assert.equal(customized.cat.name, '绒团')
  assert.equal(customized.lighting, 'night')
  const look = tools.get('room_look')
  assert.equal(look.when(actor('a-2', first.path)), true)
  const plan = tools.get('room_plan'), session = actor('a-2', first.path)
  const date = (await dshSettings('GET')).body.agenda.todayDate
  const items = [{ start: '12:00', end: '12:30', activity: '午后看书', roomAction: 'read' }]
  assert.equal((await plan.execute({ date, items }, session)).text, '计划已保存。')
  assert.equal((await dshSettings('GET')).body.agenda.today.items[0].roomAction, 'read')
  assert.equal((await dshSettings('GET')).body.agenda.enabled, true)
  assert.equal(look.when(actor('new-session', first.path)), true)
  assert.equal(look.when(actor('b-1', second.path)), false)
  assert.match((await look.execute({}, actor('b-1', second.path))).text, /绑定/)

  await writeFile(join(home, 'qq-bridge-config.json'), JSON.stringify({ '私聊QQ': '10001', '私聊会话': 'a-1', '绑定': [
    { '类型': '私聊', '号码': '10001', '会话': 'a-1' },
    { '类型': '群聊', '号码': '10002', '会话': 'a-group' },
  ] }))
  assert.equal(look.when(actor('a-1', first.path)), false)
  assert.equal((await post('/api/setup', { ...settings, workspaceId: first.id, qqEnabled: true })).status, 200)
  assert.equal(look.when(actor('a-1', first.path)), true)
  assert.equal(look.when(actor('a-group', first.path)), false)
  const doRoom = tools.get('room_do')
  assert.match((await doRoom.execute({ activity: 'work_stay_home' }, actor('a-group', first.path))).text, /绑定/)
  assert.match((await doRoom.execute({ activity: 'work_stay_home' }, actor('a-1', first.path))).text, /先不找工作/)
  assert.equal((await (await get('/api/state')).json()).career.status, 'at_home')
  assert.equal((await post('/api/city-dispatch', { destination: 'cafe' })).status, 200)
  assert.equal((await (await get('/api/state')).json()).act.leisure.kind, 'cafe')
  assert.equal((await post('/api/setup', { ...settings, workspaceId: second.id })).status, 200)
  assert.equal((await (await get('/api/state')).json()).act.leisure, undefined)
  assert.equal(look.when(actor('a-2', first.path)), false)
  assert.equal((await dshSettings('GET')).body.agenda.today, null)
  assert.equal(look.when(actor('b-1', second.path)), true)
  assert.equal((await post('/api/setup', { ...settings, workspaceId: first.id })).status, 200)
  const restored = await (await get('/api/state')).json()
  assert.equal(restored.act.leisure.kind, 'cafe')
  assert.equal(restored.career.status, 'at_home')
  assert.equal((await dshSettings('GET')).body.agenda.today.items[0].activity, '午后看书')
  const saved = JSON.parse(await readFile(join(room, 'settings.json'), 'utf8'))
  assert.equal(saved.workspaceId, first.id)
})

test('a plan starts on time, protects manual activities and handles an after-midnight bedtime', async () => {
  const { planTarget } = await import('../lib/room-agenda.js')
  const { startAct, step } = await import('../lib/life.js')
  const noon = new Date(2026, 6, 19, 12, 0).getTime()
  assert.equal(planTarget(new Date(2026, 6, 19, 22, 45).getTime(), '23:00', 30), '2026-07-20')
  assert.equal(planTarget(new Date(2026, 6, 19, 23, 55).getTime(), '00:15', 30), '2026-07-20')
  assert.equal(planTarget(noon, '23:00', 30), '')
  const cfg = { bedtime: '23:00', wakeup: '07:00', cat: false, followDailyPlan: true }
  const make = (by) => {
    const s = { lastTick: noon, needs: { satiety: 95, energy: 95, bladder: 95, hygiene: 95, fun: 95, social: 95 },
      career: { status: 'at_home', history: [] }, queue: [], log: [] }
    startAct(s, 'lounge', noon, { c: cfg, by, minutes: 30 })
    return s
  }
  const env = { agenda: { day: {}, active: { roomAction: 'read', key: 'noon-read', until: noon + 15 * 60000 } } }
  assert.equal(step(make('owner'), cfg, noon, env), null)
  const s = make('sim')
  assert.equal(step(s, cfg, noon, env), 'read')
  assert.equal(s.act.by, 'calendar')
  assert.equal(s.act.agendaKey, 'noon-read')
  assert.equal(s.act.until, noon + 15 * 60000)
})
