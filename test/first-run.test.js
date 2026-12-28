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
  assert.equal(state.career.status, 'at_home')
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
  await doRoom.execute({ activity: 'jobsearch' }, actor('a-1', first.path))
  assert.equal((await (await get('/api/state')).json()).career.status, 'searching')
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

  const third = { id: 'c', title: '小蓝', path: join(home, 'workspace c'), sessionIds: ['c-1'] }
  await mkdir(third.path)
  workspaces.push(third)
  const thirdState = join(room, 'workspaces', 'workspace-c')
  await mkdir(thirdState, { recursive: true })
  const now = Date.now()
  const localStory = {
    lastTick: now, log: [], thoughts: [],
    act: { id: 'idle', label: '在客厅待着', at: 'rug', since: now, until: now + 60000 },
    needs: { satiety: 70, bladder: 80, energy: 75, fun: 60, social: 55, hygiene: 80 },
    neighborhood: { contacts: { bakery: { visits: 1 } } },
  }
  const { neighborhoodVisit, finishNeighborhoodVisit } = await import('../lib/neighborhood.js')
  const episode = neighborhoodVisit(localStory, 'bakery', now)
  assert.equal(episode.bakeryChapter.id, 'idea')
  assert.doesNotMatch(episode.lines.join(' '), /大肥鱼|本鱼/)
  finishNeighborhoodVisit(localStory, 'bakery', now, episode.topic, episode)
  await writeFile(join(thirdState, 'state.json'), JSON.stringify(localStory))
  const residents = [{ workspaceId: first.id, displayName: '鲸泡' }, { workspaceId: third.id, displayName: '小蓝', bedtime: '22:15', wakeup: '06:15' }]
  assert.equal((await post('/api/setup', { ...settings, workspaceId: second.id, residents: [residents[1], residents[1]] })).status, 400)
  assert.equal((await post('/api/setup', { ...settings, displayName: '阿墨', workspaceId: second.id, residents })).status, 200)
  const readState = async () => (await get('/api/state')).json()
  const beforeCare = await readState()
  assert.deepEqual(beforeCare.residents.map(item => item.displayName), ['鲸泡', '小蓝'])
  assert.equal(beforeCare.residents[0].act.leisure.kind, 'cafe')
  assert.equal(beforeCare.displayName, '阿墨')
  assert.equal(beforeCare.neighborhood.bakeryStory, null)
  assert.equal(beforeCare.residents[0].neighborhood.bakeryStory, null)
  assert.equal(beforeCare.residents[1].neighborhood.bakeryStory.entries[0].id, 'idea')
  assert.equal(look.when(actor('c-1', third.path)), true)
  assert.match((await look.execute({}, actor('c-1', third.path))).text, /阿棠想用剩下的糖渍橘皮/)
  assert.equal(tools.get('room_snapshot').when(actor('c-1', third.path)), false)
  const tool = tools.get('room_agreement')
  const notebook = tools.get('room_notebook')
  const note = { operation: 'write', text: '给小蓝的独立留言', workspaceId: third.id }
  assert.equal((await post('/api/room-notebook', note, 'http://example.test')).status, 403)
  assert.equal((await post('/api/room-notebook', note)).status, 200)
  assert.doesNotMatch(JSON.stringify(await readState()), /给小蓝的独立留言/)
  const guestNotes = await (await post('/api/room-notebook', { operation: 'list', workspaceId: third.id })).json()
  assert.equal(guestNotes.entries[0].text, note.text)
  assert.deepEqual((await (await post('/api/room-notebook', { operation: 'list', workspaceId: second.id })).json()).entries, [])
  const readThroughTool = await notebook.execute({ operation: 'list' }, actor('c-1', third.path))
  const [received] = JSON.parse(readThroughTool.text)
  assert.equal(received.id, guestNotes.entries[0].id)
  assert.equal((await notebook.execute({ operation: 'write', text: '小蓝的回信', replyTo: received.id }, actor('c-1', third.path))).text, '留言已写好。')
  assert.equal((await get('/r3d/room-notebook-controls.js')).status, 200)
  const startsAt = new Date(Date.now() + 60 * 60_000).toISOString()
  await tool.execute({ operation: 'confirm', startsAt, destination: 'park', mutuallyConfirmed: true }, actor('c-1', third.path))
  const withAgreement = await readState()
  assert.deepEqual(withAgreement.roomAgreements, [])
  const [{ id }] = withAgreement.residents[1].roomAgreements
  const change = { id, workspaceId: third.id, operation: 'suggest', startsAt: new Date(Date.now() + 2 * 60 * 60_000).toISOString() }
  assert.equal((await get('/r3d/room-agreement-controls.js')).status, 200)
  assert.equal((await post('/api/room-agreement', change, 'http://example.test')).status, 403)
  assert.equal((await post('/api/room-agreement', { ...change, operation: 'reschedule', mutuallyConfirmed: true })).status, 400)
  assert.equal((await post('/api/room-agreement', change)).status, 200)
  const [proposed] = (await readState()).residents[1].roomAgreements
  assert.equal(proposed.at, Date.parse(startsAt))
  assert.equal(proposed.proposedAt, Date.parse(change.startsAt))
  assert.equal((await post('/api/room-agreement', { ...change, operation: 'cancel' })).status, 200)
  assert.equal((await readState()).residents[1].roomAgreements[0].status, 'cancelled')
  assert.equal((await post('/api/care', { workspaceId: third.id, action: 'company' }, 'http://example.test')).status, 403)
  assert.equal((await post('/api/care', { workspaceId: third.id, action: 'company' })).status, 200)
  const afterCare = await readState()
  assert.equal(afterCare.act.id, beforeCare.act.id)
  assert.equal(afterCare.residents[1].act.id, 'company')
  assert.ok(afterCare.residents[1].recovering.includes('social'))
  assert.equal((await post('/api/care', { workspaceId: first.id, action: 'sleepTogether' })).status, 409)
  assert.equal((await readState()).act.id, beforeCare.act.id)
  assert.equal((await post('/api/care', { workspaceId: third.id, action: 'sleepTogether' })).status, 200)
  const sleeping = await readState()
  assert.equal(sleeping.act.id, 'nap')
  assert.equal(sleeping.residents[1].act.id, 'nap')
  assert.deepEqual(sleeping.bedOccupants, [second.id, third.id])
  assert.ok(sleeping.recovering.includes('social'))
  assert.equal((await post('/api/setup', { ...settings, workspaceId: third.id, residents: [] })).status, 200)
  assert.equal((await readState()).act.id, 'nap')
  assert.deepEqual((await readState()).residents, [])
})

test('a plan starts on time, protects manual activities and handles an after-midnight bedtime', async () => {
  const { planTarget } = await import('../lib/room-agenda.js')
  const { applyNeeds, startAct, step } = await import('../lib/life.js')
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
  const caredFor = make('sim')
  const socialBefore = caredFor.needs.social
  applyNeeds(caredFor, 'company', 15)
  assert.ok(caredFor.needs.social > socialBefore)
  assert.equal(step(s, cfg, noon, env), 'read')
  assert.equal(s.act.by, 'calendar')
  assert.equal(s.act.agendaKey, 'noon-read')
  assert.equal(s.act.until, noon + 15 * 60000)
})

test('daily highlights come from actual events, omit routine repeats and use the current day', async () => {
  const { roomToday } = await import('../lib/room-today.js')
  const now = new Date(2026, 6, 19, 14, 0).getTime(), minute = 60_000
  const state = {
    log: [
      { at: now - 24 * 60 * minute, id: 'eat', label: '昨天吃过午饭' },
      { at: now - 32 * minute, id: 'read', label: '窝在沙发上看书' },
      { at: now - 19 * minute, id: 'read', label: '窝在沙发上看书' },
      { at: now - 8 * minute, id: 'toilet', label: '上厕所' },
      { at: now + minute, id: 'nap', label: '睡午觉' },
    ],
    career: { history: [{ at: now - 25 * minute, text: '收到了面试回复。' }] },
    leisure: { history: [{ at: now - 13 * minute, visited: true, text: '去面包店看望阿棠。' }] },
    roommateChat: { at: now - 2 * minute },
  }
  assert.deepEqual(roomToday(state, now, '鲸泡').map(event => [event.resident, event.category, event.label]), [
    ['鲸泡', '陪伴', '和菲比啾比在小屋里聊了一会儿'],
    ['鲸泡', '外出', '去面包店看望阿棠'],
    ['鲸泡', '居家', '窝在沙发上看书'],
    ['鲸泡', '工作', '收到了面试回复'],
  ])
})
