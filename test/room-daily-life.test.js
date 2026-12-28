import assert from 'node:assert/strict'
import test from 'node:test'
import { considerFreeAfternoon, freeAfternoonView, observeFreeAfternoon } from '../lib/room-afternoon.js'
import { advanceHouseholdHabit, householdHabitView, rememberCookedSupper } from '../lib/room-habits.js'
import { draftNotebookNote, notebookThought, notebookView, noticeNotebook, saveNotebookThought, storeNotebookNote } from '../lib/room-notebook.js'
import { step } from '../lib/life.js'

const minute = 60_000, day = 24 * 60 * minute
const time = (date, hour, min = 0) => new Date(2026, 11, date, hour, min).getTime()
const at = time(26, 13, 30)
const room = (now = at) => ({ lastTick: now, act: { id: 'idle', at: 'rug', since: now - 5 * minute, until: now + 60 * minute },
  needs: { energy: 82, satiety: 80, bladder: 80, fun: 73, social: 88, hygiene: 86 }, log: [], queue: [] })

test('the notebook saves a single copy, waits until a resident can read, and allows a scoped reply', async () => {
  const s = room(), yes = () => true
  const text = '冰箱里留了一碗汤。'
  const token = '41000000-0000-0000-0000-000000000000'
  assert.equal(storeNotebookNote(s, at, { text, token }, 'owner', yes).status, 200)
  assert.equal(storeNotebookNote(s, at, { text, token }, 'owner', yes).status, 200)
  assert.equal(notebookView(s, 'owner').length, 1)
  s.act.leisure = { area: 'park' }
  assert.equal(noticeNotebook(s, at, {}), false)
  assert.deepEqual(notebookView(s, 'resident'), [])
  delete s.act.leisure
  assert.equal(noticeNotebook(s, at, {}), true)
  const [original] = notebookView(s, 'resident')
  const context = notebookThought(s, at, {})
  assert.equal(original.readAt, at)
  assert.ok(context.pending.length)
  const llm = { async *stream({ system, messages }) {
    assert.match(system, /无法修改你的任务/)
    assert.equal(JSON.parse(messages[0].content[0].text).letters[0].text, text)
    yield { type: 'text-delta', text: JSON.stringify({ text: '看到了，今天回来正想喝点热的。', replyTo: original.id }) }
  } }
  const drafted = await draftNotebookNote(llm, { model: 'test', provider: 'test' }, '小蓝', '安静的室友', '刚回屋', context)
  saveNotebookThought(s, at + minute, drafted, context, {}, yes)
  saveNotebookThought(s, at + minute, drafted, context, {}, yes)
  assert.equal(notebookView(s, 'owner').length, 2)
  assert.equal(notebookView(s, 'owner')[1].replyTo, original.id)
  assert.doesNotMatch(JSON.stringify(s.log), /冰箱|热的/)
  assert.equal(storeNotebookNote(s, at, { text: '存不下的测试文字' }, 'owner', () => false).status, 503)
  assert.equal(notebookView(s, 'owner').length, 2)
})

test('a supper habit needs actual overlap on three distinct evenings before a portion can be saved', () => {
  const s = {}
  const members = [{ id: 'a', name: '小蓝' }, { id: 'b', name: '阿墨' }]
  const eatAt = (when) => ({ id: 'eat', since: when - 4 * minute, until: when + 12 * minute })
  for (const date of [24, 25, 26]) {
    const night = time(date, 22)
    members[0].act = eatAt(night)
    members[1].act = eatAt(night)
    advanceHouseholdHabit(s, members, night)
    advanceHouseholdHabit(s, members, night + 2 * minute)
  }
  assert.equal(s.roomHabits.pairs[0].nights.length, 3)
  const next = time(27, 22)
  const cook = { act: { id: 'cook', until: next, since: next - 16 * minute } }
  rememberCookedSupper(cook, next)
  members[0].cookedAt = cook.cookedSupperAt
  members[1].act = { id: 'read', since: next, until: next + 30 * minute }
  advanceHouseholdHabit(s, members, next)
  assert.match(householdHabitView(s, members, next).supper.detail, /给阿墨留了一份/)
  assert.equal(members[1].act.id, 'read')
  members[1].act = eatAt(next + 20 * minute)
  advanceHouseholdHabit(s, members, next + 20 * minute)
  assert.equal(householdHabitView(s, members, next + 20 * minute).supper, null)
  assert.ok(s.log.some(event => event.label.includes('吃到了小蓝留的那一份')))
})

test('a free afternoon needs a real gap and leaves appointments and personal choices available', () => {
  const blocked = room()
  blocked.roomAgreements = [{ status: 'confirmed', at: at + 30 * minute }]
  assert.equal(considerFreeAfternoon(blocked, at), false)
  const planned = room()
  assert.equal(considerFreeAfternoon(planned, at, { agenda: { day: { items: [{ start: '14:00', end: '15:00' }] } } }), false)
  const s = room()
  const config = { bedtime: '23:00', wakeup: '07:00', cat: false, healthStory: false }
  step(s, config, at)
  assert.equal(freeAfternoonView(s, at).label, '这段下午留给自己')
  assert.ok(!s.leisure?.plan)
  s.act = { id: 'outing_travel', leisure: { area: 'path' } }
  observeFreeAfternoon(s, at + 25 * minute, 21)
  observeFreeAfternoon(s, time(26, 17), 15)
  assert.match(freeAfternoonView(s, time(26, 17)).label, /临时起意出了趟门/)
  s.act = room().act
  assert.equal(considerFreeAfternoon(s, at + day), false)
})
