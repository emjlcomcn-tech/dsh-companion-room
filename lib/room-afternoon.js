import { recordRoomSocial } from './room-social.js'

const minute = 60_000
const startMinute = 13 * 60
const endMinute = 17 * 60
const when = (time, count) => { const date = new Date(time); date.setHours(0, count, 0, 0); return date.getTime() }
const minuteOf = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5))
const resting = new Set(['idle', 'lounge', 'window', 'nap', 'sleep', 'keptAwake'])

function finish(s, t) {
  const afternoon = s.freeAfternoon
  if (!afternoon || afternoon.finishedAt) return
  afternoon.finishedAt = t
  if (t - afternoon.at < 60 * minute) return
  const { outside = 0, rest = 0, home = 0 } = afternoon.minutes
  afternoon.summary = outside > 15 ? '下午临时起意出了趟门，按自己的步子走了一会儿'
    : rest >= home ? '下午没排什么事，安安静静歇了一会儿' : '下午留给了自己，在屋里慢慢做了点想做的事'
  recordRoomSocial(s, t, 'free-afternoon', afternoon.summary)
}

export function observeFreeAfternoon(s, t, elapsed, offline = false) {
  const afternoon = s.freeAfternoon
  if (!afternoon || afternoon.finishedAt) return
  if (offline) {
    if (t >= afternoon.until) afternoon.finishedAt = t
    return
  }
  const counted = Math.min(elapsed, Math.max(0, (afternoon.until - t) / minute + elapsed))
  const act = s.act
  if (act?.career || ['gal', 'mc', 'hospital', 'recover'].includes(act?.id)) { finish(s, t); return }
  const kind = act?.leisure ? 'outside' : resting.has(act?.id) ? 'rest' : 'home'
  afternoon.minutes[kind] = (afternoon.minutes[kind] || 0) + counted
  if (t >= afternoon.until) finish(s, afternoon.until)
}

export function considerFreeAfternoon(s, t, { blocked, agenda, offline, allowStart = true } = {}) {
  if (offline) return false
  const start = when(t, startMinute), end = when(t, endMinute)
  if (t < start || t >= end) return false
  const earlier = s.freeAfternoon?.at >= start ? s.freeAfternoon : null
  if (blocked) {
    if (earlier && !earlier.finishedAt) finish(s, t)
    return false
  }
  if (earlier?.finishedAt) return false
  if (earlier) return true
  if (!allowStart || s.act?.leisure || s.act?.career) return false
  if (s.freeAfternoon && start - when(s.freeAfternoon.at, startMinute) < 36 * 60 * minute) return false
  const slots = (agenda?.day?.items || []).filter(item => when(t, minuteOf(item.end)) > t)
  const appointments = (s.roomAgreements || []).filter(item => ['confirmed', 'queued'].includes(item.status) && item.at >= t)
  const until = Math.min(end, ...slots.map(item => when(t, minuteOf(item.start))), ...appointments.map(item => item.at))
  if (until - t < 90 * minute) return false
  s.freeAfternoon = { at: t, until, minutes: {} }
  return true
}

export function freeAfternoonView(s, t) {
  const row = s.freeAfternoon
  if (!row || row.at < when(t, startMinute) || row.at > t) return null
  return row.finishedAt ? (row.summary ? { label: row.summary } : null)
    : { label: '这段下午留给自己', until: row.until }
}
