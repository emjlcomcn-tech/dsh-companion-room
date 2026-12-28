import assert from 'node:assert/strict'
import test from 'node:test'
import { leisureDescription, planLeisure, requestLeisure, requestLeisureReturn } from '../lib/leisure.js'
import { neighborhoodSnapshot } from '../lib/neighborhood.js'
import { roomToday } from '../lib/room-today.js'

const first = Date.parse('2026-12-28T16:30:00+08:00')
const day = 86_400_000
const travels = { automatic: false }
const state = (satiety = 66, visits = 2) => ({
  needs: { energy: 90, satiety, bladder: 90 },
  neighborhood: { contacts: { bakery: { visits } } },
})
const story = s => neighborhoodSnapshot(s, first).bakeryStory

function arriveAtBakery(s, at, options = travels) {
  assert.equal(requestLeisure(s, 'bakery', at, { from: 'home', minutes: 6 }), true)
  const route = planLeisure(s, at, options)
  return planLeisure(s, route.until, options)
}

function finishVisit(s, visit, options = travels) {
  let activity = planLeisure(s, visit.until, options)
  while (activity) activity = planLeisure(s, activity.until, options)
}

test('a familiar bakery visit starts the story, and a new chapter is recorded once after the visit', () => {
  const s = state()
  const visit = arriveAtBakery(s, first)
  assert.equal(visit.bakeryChapter.id, 'idea')
  assert.equal(story(s), null)
  finishVisit(s, visit)
  assert.deepEqual(story(s).entries.map(entry => entry.id), ['idea'])
  assert.match(leisureDescription(s, visit.until), /上次亲自在面包店听到的消息：阿棠想用/)
  assert.ok(roomToday(s, visit.until).some(event => event.label.includes('糖渍橘皮')))
  const sameDay = arriveAtBakery(s, first + day / 6)
  assert.equal(sameDay.bakeryChapter, undefined)
  finishVisit(s, sameDay)
  assert.equal(story(s).entries.length, 1)
  const burnt = arriveAtBakery(s, first + 2 * day)
  assert.match(burnt.lines.join(' '), /烤黑/)
  finishVisit(s, burnt)
  assert.equal(story(s).entries[0].id, 'first_batch')
})

test('a long absence skips old chapters and only links feedback from a tasting she attended', () => {
  for (const [satiety, didTaste] of [[66, true], [92, false]]) {
    let s = state(satiety)
    finishVisit(s, arriveAtBakery(s, first))
    s = JSON.parse(JSON.stringify(s))
    const tasting = arriveAtBakery(s, first + 5 * day)
    assert.equal(tasting.bakeryChapter.id, 'tasting')
    assert.equal(tasting.bakeryChapter.tasted, didTaste)
    finishVisit(s, tasting)
    const finale = arriveAtBakery(s, first + 9 * day)
    assert.equal(finale.bakeryChapter.id, 'regular')
    assert.equal(finale.lines.some(line => /你上回说/.test(line)), didTaste)
    finishVisit(s, finale)
    assert.deepEqual(story(s).entries.map(entry => entry.id), ['regular', 'tasting', 'idea'])
    assert.equal(arriveAtBakery(s, first + 12 * day).bakeryChapter, undefined)
  }
})

test('an interrupted trip and replayed offline outings do not leave an invented conversation', () => {
  const s = state()
  const visit = arriveAtBakery(s, first)
  s.act = { leisure: visit }
  assert.equal(requestLeisureReturn(s, visit.since + 10, { by: 'self' }), true)
  finishVisit(s, visit)
  assert.equal(story(s), null)
  const options = { automatic: false, inspire: false }
  const offline = arriveAtBakery(s, first + day, options)
  assert.equal(offline.bakeryChapter, undefined)
  finishVisit(s, offline, options)
  assert.equal(story(s), null)
  assert.equal(arriveAtBakery(s, first + day * 2).bakeryChapter.id, 'idea')
})
