import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceHousemates, advanceHouseVisit, exchangeBookmarks, favoriteOuting, finishRoomTidying,
  noteSharedBed, placeHomeCalendula, recordRoomOuting, roomObjects, takeOutRoomNote, useRoomBookmark } from '../lib/room-social.js'
import { agreementSnapshot, updateRoomAgreement } from '../lib/room-agreement.js'
import { step } from '../lib/life.js'
import { finishNeighborhoodVisit } from '../lib/neighborhood.js'

const minute = 60_000, day = 24 * 60 * minute
const monday = Date.parse('2026-12-28T19:03:00+08:00')
const config = { bedtime: '23:00', wakeup: '07:00', cat: false, healthStory: false }
const make = t => ({ act: { id: 'idle', at: 'rug', since: t, until: t + 30 * minute, by: 'sim' }, lastTick: t,
  needs: { energy: 80, satiety: 85, bladder: 90, fun: 80, social: 80, hygiene: 80 }, log: [] })

test('A-Tang knocks, can join an available resident, and leaves a note when she misses them', () => {
  const free = make(monday), away = make(monday)
  for (const state of [free, away]) state.neighborhood = { contacts: { bakery: { visits: 2 } } }
  away.act.career = { area: 'office' }
  assert.equal(advanceHouseVisit(free, monday), false)
  assert.equal(advanceHouseVisit(away, monday), false)
  assert.equal(free.roomSocial.guest.status, 'knocking')
  assert.equal(advanceHouseVisit(free, monday + 2 * minute), true)
  assert.equal(free.roomSocial.guest.status, 'hosting')
  assert.equal(advanceHouseVisit(away, monday + 2 * minute), false)
  assert.equal(away.roomSocial.guest.status, 'note')
  assert.match(away.log.at(-1).label, /纸条/)
  advanceHouseVisit(free, monday + 15 * minute)
  assert.equal(free.roomSocial.guest.status, 'left')
})

test('preferences come from voluntary visits on distinct days and can change', () => {
  const s = make(monday)
  recordRoomOuting(s, 'library', monday, 'owner')
  recordRoomOuting(s, 'library', monday + minute, 'self')
  recordRoomOuting(s, 'library', monday + 2 * minute, 'self')
  assert.equal(favoriteOuting(s, monday + day), undefined)
  recordRoomOuting(s, 'library', monday + day, 'sim')
  assert.equal(favoriteOuting(s, monday + day).kind, 'library')
  recordRoomOuting(s, 'garden', monday + 18 * day, 'self')
  recordRoomOuting(s, 'garden', monday + 19 * day, 'self')
  assert.equal(favoriteOuting(s, monday + 19 * day).kind, 'garden')
})

test('a bookmark is delivered once across separate resident saves and used during reading', () => {
  const a = make(monday), b = make(monday)
  const transfers = []
  recordRoomOuting(a, 'library', monday - minute, 'self')
  b.neighborhood = { book: { title: '《海边小站》' } }
  let allowRecipientSave = false
  const members = [{ id: 'a', name: '小蓝', state: a, persist: () => true },
    { id: 'b', name: '小满', state: b, persist: () => { if (allowRecipientSave) transfers.push(b.roomSocial.bookmark.id); return allowRecipientSave } }]
  exchangeBookmarks(members, monday)
  assert.ok(a.roomSocial.pendingGift)
  allowRecipientSave = true
  exchangeBookmarks(members, monday + minute)
  exchangeBookmarks(members, monday + 2 * minute)
  assert.equal(transfers.length, 1)
  assert.equal(b.log.filter(entry => /收到了/.test(entry.label)).length, 1)
  useRoomBookmark(b, '《海边小站》', monday + 3 * minute)
  assert.equal(b.roomSocial.bookmark.title, '《海边小站》')
  assert.match(a.roomSocial.lastGift, /小满/)
})

test('a confirmed agreement can be rescheduled, then records attendance only after the actual visit', () => {
  const s = make(monday)
  const time = new Date(monday + 30 * minute).toISOString()
  assert.equal(updateRoomAgreement(s, monday, { operation: 'confirm', destination: 'park', startsAt: time }).changed, undefined)
  assert.equal(updateRoomAgreement(s, monday, { operation: 'confirm', destination: 'park', startsAt: time, mutuallyConfirmed: true }).changed, true)
  const id = agreementSnapshot(s)[0].id
  const changed = new Date(monday + 45 * minute).toISOString()
  updateRoomAgreement(s, monday, { operation: 'suggest', id, startsAt: changed })
  assert.equal(agreementSnapshot(s)[0].at, Date.parse(time))
  updateRoomAgreement(s, monday, { operation: 'reschedule', id, startsAt: changed, mutuallyConfirmed: true })
  assert.equal(agreementSnapshot(s)[0].at, Date.parse(changed))
  let at = Date.parse(changed)
  assert.equal(step(s, config, at), 'outing_travel')
  assert.equal(agreementSnapshot(s)[0].status, 'queued')
  at = s.leisure.plan.active.until
  step(s, config, at)
  at = s.leisure.plan.active.until
  step(s, config, at)
  step(s, config, at + 1000)
  assert.equal(agreementSnapshot(s)[0].status, 'attended')
})

test('objects follow actual activities and old notes can be filed and taken out', () => {
  const s = make(monday)
  s.roomSocial = { guest: { status: 'note', at: monday } }
  assert.equal(roomObjects(s)[0].stored, false)
  finishRoomTidying(s, monday + day)
  assert.equal(roomObjects(s)[0].stored, true)
  takeOutRoomNote(s, monday + 3 * day)
  assert.equal(roomObjects(s)[0].stored, false)

  s.neighborhood = { contacts: {}, plot: { planted: '2026-12-25', watered: '2026-12-26' } }
  s.act.leisure = {}
  assert.match(finishNeighborhoodVisit(s, 'garden', monday, '金盏菊'), /小满另外分了/)
  placeHomeCalendula(s, monday + minute)
  assert.equal(roomObjects(s).some(item => item.id === 'calendula'), false)
  delete s.act.leisure
  placeHomeCalendula(s, monday + 2 * minute)
  s.act.leisure = {}
  assert.equal(roomObjects(s).some(item => item.id === 'calendula'), true)
})

test('a return bookmark needs actual reading and preparation, and goes to the original donor', () => {
  const original = make(monday), reader = make(monday)
  reader.neighborhood = { book: { title: '《雨天的窗》' } }
  const members = [{ id: 'first', name: '小蓝', state: original, persist: () => true },
    { id: 'reader', name: '小满', state: reader, persist: () => true }]
  recordRoomOuting(original, 'library', monday, 'self')
  exchangeBookmarks(members, monday)
  useRoomBookmark(reader, '《雨天的窗》', monday)
  assert.equal(roomObjects(reader)[0].inBook, true)
  exchangeBookmarks(members, monday + 60 * minute)
  assert.equal(original.roomSocial.bookmark, undefined)
  finishRoomTidying(reader, monday + 60 * minute)
  exchangeBookmarks(members, monday + 61 * minute)
  assert.equal(roomObjects(original)[0].name, '手裁纸书签')
  assert.equal(original.roomSocial.bookmark.from, '小满')
  useRoomBookmark(original, '《海边小站》', monday + 62 * minute)
  assert.equal(original.roomSocial.bookmarkReply, undefined)
})

test('roommates can stay busy, resume a topic and share the bed without waking each other', () => {
  const a = make(monday), b = make(monday)
  a.needs.social = 55
  b.act.id = 'read'
  const members = [[a, '小蓝'], [b, '小满']].map(([state, name]) => ({
    id: name, state, name, available: () => state.act.id !== 'sleep', persist: () => true,
    chat: () => { state.act.id = 'roommate_chat' },
  }))
  advanceHousemates(members, monday)
  assert.equal(b.act.id, 'read')
  assert.match(a.roomSocial.roommateMoment.label, /改天再约/)
  b.act.id = 'idle'
  advanceHousemates(members, monday + 6 * 60 * minute)
  assert.equal(a.act.id, 'roommate_chat')
  a.act.id = b.act.id = 'idle'
  advanceHousemates(members, monday + 12 * 60 * minute)
  assert.match(a.roomSocial.roommateMoment.label, /上次说到/)
  a.act.id = b.act.id = 'sleep'
  b.act.since += minute
  noteSharedBed(members, members.map(member => member.id), monday + 13 * 60 * minute)
  noteSharedBed(members, members.map(member => member.id), monday + 13 * 60 * minute + 1000)
  assert.equal(b.log.filter(entry => /另一边/.test(entry.label)).length, 1)
  assert.equal(a.act.id, 'sleep')
})
