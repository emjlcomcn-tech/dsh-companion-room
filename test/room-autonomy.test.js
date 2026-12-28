import assert from 'node:assert/strict'
import test from 'node:test'
import { ensureCareer } from '../lib/career.js'
import { step } from '../lib/life.js'
import { autonomousWorkChoices, decideAutonomousWork, restBeforeWork } from '../lib/room-autonomy.js'

const minute = 60000, hour = 60 * minute, day = 24 * hour
const monday = Date.parse('2026-12-28T09:05:00+08:00')
const config = { bedtime: '23:00', wakeup: '07:00', cat: false, healthStory: false }

function makeState(t, patch = {}) {
  return {
    needs: { satiety: 70, bladder: 80, energy: 70, fun: 60, social: 70, hygiene: 80, ...patch },
    act: { id: 'idle', at: 'rug', since: t - 2 * minute, until: t + 25 * minute, by: 'sim' },
    lastTick: t, log: [], thoughts: [],
  }
}

function employed(t, patch = {}) {
  const s = makeState(t, patch)
  Object.assign(ensureCareer(s, t), { status: 'employed', startedAt: t - 12 * day, startAt: t - 7 * day, absences: 0 })
  return s
}

test('a tired character can take a day off through the normal simulation tick', () => {
  const tired = employed(monday, { energy: 19 })
  assert.equal(step(tired, config, monday), 'nap')
  assert.equal(tired.career.absence.kind, 'leave')
  assert.equal(tired.career.status, 'employed')
  assert.equal(tired.career.history.at(-1).by, 'self')
  assert.equal(restBeforeWork(tired, monday + minute), null)
  const rested = employed(monday + 10 * minute)
  assert.equal(step(rested, config, monday + 10 * minute), 'work_commute')
  const offline = employed(monday, { energy: 17 })
  step(offline, config, monday, { offline: true })
  assert.equal(offline.career.absence, undefined)
})

test('long-term changes survive storage and only take effect after reconsideration', () => {
  let s = employed(monday)
  assert.equal(decideAutonomousWork(s, monday, 'work_quit', '想留出时间画画').pending, true)
  s = JSON.parse(JSON.stringify(s))
  assert.equal(decideAutonomousWork(s, monday + hour, 'work_quit', '想留出时间画画').pending, true)
  assert.equal(s.career.status, 'employed')
  assert.equal(decideAutonomousWork(s, monday + 7 * hour, 'work_quit', '考虑过收入剧情，还是想留时间画画').employmentEnded, true)
  assert.equal(s.career.status, 'at_home')
  assert.equal(s.career.history.at(-1).reason, '考虑过收入剧情，还是想留时间画画')
  assert.deepEqual(autonomousWorkChoices(s, monday + 8 * hour), [])
  const fresh = makeState(monday)
  assert.equal(ensureCareer(fresh, monday).status, 'at_home')
  assert.equal(decideAutonomousWork(fresh, monday, 'jobsearch', '想试试做内容编辑').decision, 'jobsearch')
  assert.equal(fresh.career.status, 'searching')
})

test('frequent absences are limited and the third unexcused absence still has consequences', () => {
  const s = employed(monday)
  s.career.absences = 2
  const dismissed = decideAutonomousWork(s, monday, 'work_skip', '今天打算留在小屋作画，知道缺勤的后果')
  assert.equal(dismissed.employmentEnded, true)
  assert.equal(s.career.lastJob.reason, 'dismissed')
  const elsewhere = employed(monday)
  elsewhere.autonomy = { workHistory: [{ at: monday - day, decision: 'work_leave' }, { at: monday - 2 * day, decision: 'work_skip' }] }
  assert.ok(!autonomousWorkChoices(elsewhere, monday).includes('work_leave'))
})

test('a personal choice can replace a calendar slot, visit a place, and return voluntarily', () => {
  const t = monday + 6 * hour, s = makeState(t)
  const env = { agenda: { day: {}, active: { key: 'afternoon', roomAction: 'music', until: t + 45 * minute } } }
  s.whim = { act: 'read', why: '更想把书读完', at: t }
  assert.equal(step(s, config, t, env), 'read')
  assert.equal(s.act.by, 'self')
  assert.deepEqual(s.day.agendaDone, ['afternoon'])
  const owner = makeState(t)
  owner.act.by = 'owner'; owner.whim = { act: 'read', why: '想读书', at: t }
  assert.equal(step(owner, config, t, env), null)
  const walker = makeState(t)
  walker.whim = { act: 'park', why: '想出去透气', at: t }
  assert.equal(step(walker, config, t, env), 'outing_travel')
  assert.equal(walker.leisure.plan.by, 'self')
  walker.whim = { act: 'return_home', why: '现在想回家', at: t + minute }
  assert.equal(step(walker, config, t + minute, env), 'outing_return')
  assert.equal(walker.leisure.plan.selfReturn, true)
})
