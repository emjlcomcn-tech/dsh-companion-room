import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceBorrowedBook, finishNeighborhoodVisit } from '../lib/neighborhood.js'
import { chooseRoomProject, projectSuggestion, roomProjectSnapshot } from '../lib/room-project.js'
import { roomToday } from '../lib/room-today.js'
import { step } from '../lib/life.js'

const hour = 3600000, day = 24 * hour
const start = Date.parse('2026-12-28T14:00:00+08:00')
const healthy = { energy: 82, fun: 80, satiety: 75, bladder: 81, social: 70, hygiene: 90 }
const atHome = { on: true, bedtime: '23:00', wakeup: '07:00' }
const library = (state, t, inspire = false) => finishNeighborhoodVisit(state, 'library', t, '窗边的位置', { inspire })
const garden = (state, t, inspire = false) => finishNeighborhoodVisit(state, 'garden', t, '日照', { inspire })

test('an existing loan can become a plan and is only complete when the actual book is returned', () => {
  let state = { needs: healthy, neighborhood: { contacts: {}, booksRead: 2, flowers: 0, book: { title: '《海边小站》', page: 42, pages: 72 } } }
  assert.equal(chooseRoomProject(state, start, 'book', '想慢慢读'), true)
  advanceBorrowedBook(state, 12, start)
  assert.equal(chooseRoomProject(state, start + hour, 'pause', '想休息一阵'), true)
  state = JSON.parse(JSON.stringify(state))
  assert.equal(roomProjectSnapshot(state, start + day).progress, '《海边小站》 · 54 / 72 页')
  assert.equal(projectSuggestion(state, start + day), null)
  assert.equal(chooseRoomProject(state, start + day, 'resume', '接着读'), true)
  assert.match(advanceBorrowedBook(state, 18, start + day), /读完/)
  assert.equal(roomProjectSnapshot(state, start + day).status, 'active')
  assert.match(roomProjectSnapshot(state, start + day).progress, /已读完/)
  assert.match(library(state, start + 2 * day, true), /还给了若宁/)
  assert.equal(roomProjectSnapshot(state, start + 2 * day).status, 'completed')
  assert.equal(roomToday(state, start + 2 * day)[0].category, '小计划')
})

test('a garden plan follows real growth and does not count extra visits on the same day', () => {
  const state = { needs: healthy }
  garden(state, start, true)
  assert.equal(roomProjectSnapshot(state, start).goal, 'garden')
  assert.equal(roomProjectSnapshot(state, start + hour).activity, undefined)
  garden(state, start + hour, true)
  assert.equal(state.neighborhood.flowers, 0)
  assert.equal(roomProjectSnapshot(state, start + day).activity, 'garden')
  garden(state, start + day)
  garden(state, start + day + hour)
  assert.equal(roomProjectSnapshot(state, start + day + hour).status, 'active')
  assert.match(garden(state, start + 2 * day), /开花/)
  assert.equal(roomProjectSnapshot(state, start + 2 * day).status, 'completed')
})

test('a plan is a suggestion during free time, and she can leave it behind', () => {
  const state = { needs: { ...healthy } }
  library(state, start, true)
  const t = start + day
  state.act = { id: 'idle', at: 'rug', since: t - hour, until: t + hour, by: 'sim' }
  state.lastTick = t
  assert.equal(step(state, atHome, t), 'read')
  assert.equal(state.act.by, 'self')
  assert.equal(state.personalProject.lastSuggestion, t)
  assert.equal(projectSuggestion(state, t + hour), null)
  assert.equal(chooseRoomProject(state, t + hour, 'drop', '这几天想试试别的'), true)
  assert.equal(projectSuggestion(state, t + 2 * day), null)
  library(state, t + hour + 1000, true)
  assert.equal(roomProjectSnapshot(state, t + hour + 1000).status, 'dropped')
})

test('switching plans leaves already completed reading in the actual borrowed book', () => {
  const state = { needs: healthy }
  library(state, start, true)
  advanceBorrowedBook(state, 12, start + hour)
  assert.equal(chooseRoomProject(state, start + day, 'garden', '这几天更想种花'), true)
  assert.equal(roomProjectSnapshot(state, start + day).goal, 'garden')
  assert.equal(chooseRoomProject(state, start + 2 * day, 'book', '又想把那本书读完'), true)
  assert.match(roomProjectSnapshot(state, start + 2 * day).progress, /13 \/ 72 页/)
})
