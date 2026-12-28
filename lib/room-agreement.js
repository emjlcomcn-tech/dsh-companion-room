import { randomUUID } from 'node:crypto'
import { recordRoomSocial } from './room-social.js'
import { readLocalRoomJson } from './room-http.js'

const minute = 60000
const destinations = { cinema: '一起去看电影', park: '一起去公园散步', cafe: '一起去咖啡馆', library: '一起去图书室', garden: '一起去社区花园', bakery: '一起去面包店', shopping: '一起逛文具店', gym: '一起去健身房' }
const live = new Set(['confirmed', 'queued', 'needs_reschedule'])

export function sharedPrivateAgreementTurn(sessionId) {
  const routing = globalThis[Symbol.for('dsh.qq-bridge.discussion-routing')]
  return routing?.isOwnerPrivateTurn?.(sessionId) === true
}

export const agreementParameters = { type: 'object', required: ['operation'], properties: {
  operation: { type: 'string', enum: ['list', 'confirm', 'suggest', 'reschedule', 'cancel'] },
  destination: { type: 'string', enum: Object.keys(destinations) },
  startsAt: { type: 'string', description: '已说清的时间，ISO 8601 并带时区，例如 2026-12-29T19:30:00+08:00。' },
  id: { type: 'string', description: '通过 list 查到的约定 ID。' },
  mutuallyConfirmed: { type: 'boolean', description: '本次对话里双方明确同意地点和具体时间时才填 true。' },
} }

export function agreementSnapshot(s) {
  return (s.roomAgreements || []).map(entry => ({ ...entry, label: destinations[entry.destination] })).sort((a, b) => a.at - b.at)
}

function parseTime(value) {
  const match = typeof value === 'string' && value.match(/^(\d{4})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/)
  if (!match) return NaN
  const [, year, month, day] = match
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  return date.getUTCDate() === Number(day) && date.getUTCMonth() + 1 === Number(month) ? Date.parse(value) : NaN
}

export function updateRoomAgreement(s, t, input = {}) {
  if (!input || typeof input !== 'object') return { text: '请选择有效的约定操作。' }
  const records = s.roomAgreements || []
  const { operation, id } = input
  if (operation === 'list') return { text: JSON.stringify(agreementSnapshot(s)) }
  const existing = records.find(item => item.id === id && live.has(item.status))
  if (['suggest', 'reschedule', 'cancel'].includes(operation) && !existing) return { text: '这项约定已经结束，或没有找到。' }
  if (operation === 'cancel') {
    existing.status = 'cancelled'
    recordRoomSocial(s, t, 'room-agreement', `取消了原先的约定：${destinations[existing.destination]}`)
    return { changed: true, text: '小屋已记下取消。' }
  }
  if (!['confirm', 'suggest', 'reschedule'].includes(operation)) return { text: '请选择有效的约定操作。' }
  const at = parseTime(input.startsAt)
  if (!Number.isFinite(at) || at <= t) return { text: '请先说清有效的未来时间和时区。' }
  if (operation === 'suggest') {
    existing.proposedAt = at
    return { changed: true, text: '已记下想提议的时间。等双方说定了再确认改期。' }
  }
  if (input.mutuallyConfirmed !== true) return { text: '等双方明确同意时间和地点后再记录。' }
  const destination = existing?.destination ?? input.destination
  if (typeof destination !== 'string' || !Object.hasOwn(destinations, destination)) return { text: '请选择小屋能去的地点。' }
  const concurrent = records.find(item => item.id !== existing?.id && live.has(item.status) && item.at === at)
  if (concurrent) return { text: concurrent.destination === destination ? `这个约定已经记过了（${concurrent.id}）。` : '那个时间已经有另一项约定。' }
  const entry = existing || { id: randomUUID(), destination }
  Object.assign(entry, { at, status: 'confirmed' }); delete entry.outingId; delete entry.proposedAt
  if (!existing) s.roomAgreements = [...records.filter(item => live.has(item.status) || t - item.at < 7 * 24 * 60 * minute), entry]
  recordRoomSocial(s, t, 'room-agreement', `${existing ? '约定改了时间' : '记下了约定'}：${destinations[destination]}`)
  return { changed: true, text: `${existing ? '已确认改期' : '已记下这项约定'}（${entry.id}）。` }
}

export function persistRoomAgreement(s, t, input, save) {
  const before = s.roomAgreements?.map(entry => ({ ...entry }))
  const log = s.log
  const result = updateRoomAgreement(s, t, input)
  if (!result.changed || save()) return result
  if (before) s.roomAgreements = before
  else delete s.roomAgreements
  s.log = log
  return { unavailable: true, text: '暂时存不下来，请稍后再试。' }
}

export async function handleRoomAgreementRequest(req, change) {
  const { input, error } = await readLocalRoomJson(req, {
    denied: '请在运行 DSH 的电脑上打开小屋来修改约定。', tooLong: '约定操作太长。',
    invalid: '约定操作格式有误。', limit: 1024,
  })
  if (error) return error
  if (!['suggest', 'cancel'].includes(input?.operation)) return { status: 400, message: '请先在对话里确认见面或改期。' }
  const result = change(input)
  return { status: result.unavailable ? 503 : result.changed ? 200 : 409, message: result.text }
}

export function advanceRoomAgreements(s, t) {
  const plan = s.leisure?.plan
  for (const entry of s.roomAgreements || []) {
    if (entry.status === 'queued') {
      const visited = s.leisure?.history?.some(event => event.planId === entry.outingId && event.visited)
      if (visited) {
        entry.status = 'attended'
        recordRoomSocial(s, t, 'room-agreement', `赴了约：${destinations[entry.destination]}`)
      } else if (plan?.id !== entry.outingId || plan.done) {
        entry.status = 'needs_reschedule'
        recordRoomSocial(s, t, 'room-agreement', `这次没有赴约，想改个时间：${destinations[entry.destination]}`)
      }
    } else if (entry.status === 'confirmed' && t >= entry.at + 60 * minute) {
      entry.status = 'needs_reschedule'
      recordRoomSocial(s, t, 'room-agreement', `那段时间没能去，想改个时间：${destinations[entry.destination]}`)
    }
  }
}

export function dueRoomAgreement(s, t) {
  return (s.roomAgreements || []).filter(entry => entry.status === 'confirmed' && t >= entry.at && t < entry.at + 60 * minute)
    .sort((a, b) => a.at - b.at)[0]
}

export function agreementTripObsolete(s) {
  const plan = s.leisure?.plan
  if (!plan?.agreementId || plan.done || plan.phase === 3) return false
  return !(s.roomAgreements || []).some(entry => entry.id === plan.agreementId && entry.outingId === plan.id && ['queued', 'attended'].includes(entry.status))
}
