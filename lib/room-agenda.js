import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const MINUTE = 60000
const indoor = new Set(['wash', 'cook', 'snack', 'shower', 'read', 'computer', 'tidy', 'music', 'window', 'plant',
  'lounge', 'nap', 'petcat', 'feedcat', 'scoop', 'playfeibi', 'swim'])
const aliases = { 睡觉: 'sleep', 洗漱: 'wash', 做饭: 'cook', 吃饭: 'cook', 吃午饭: 'cook', 吃晚饭: 'cook', 看书: 'read',
  听歌: 'music', 洗澡: 'shower', 玩电脑: 'computer', 喂猫: 'feedcat', 铲猫砂: 'scoop', 撸猫: 'petcat',
  逛街: 'shopping', 公园散步: 'park', 健身: 'gym', 看电影: 'cinema', 去咖啡馆: 'cafe', 找工作: 'jobsearch',
  去图书室: 'library', 去面包店: 'bakery', 去社区花园: 'garden' }
const clockMinute = (input) => {
  if (input === '24:00') return 1440
  if (typeof input !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(input)) return null
  return Number(input.slice(0, 2)) * 60 + Number(input.slice(3))
}
const dateKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export function roomPlanOn(c) { return c.on !== false && c.followDailyPlan === true }

export function readRoomAgenda(root, date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  try {
    const value = JSON.parse(readFileSync(join(root, date + '.json'), 'utf8').replace(/^\uFEFF/, ''))
    if (value.date !== date || !Array.isArray(value.items)) return null
    const items = value.items.slice(0, 40).filter((item) => (
      typeof item?.activity === 'string' && clockMinute(item.start) !== null &&
      clockMinute(item.end) !== null && clockMinute(item.start) < clockMinute(item.end)
    )).map(({ start, end, roomAction, activity, location, detail }) => ({
      start, end, roomAction: typeof roomAction === 'string' && roomAction ? roomAction : (Object.hasOwn(aliases, activity) ? aliases[activity] : ''),
      activity: activity.slice(0, 40), location: String(location || '').slice(0, 30), detail: String(detail || '').slice(0, 160),
    }))
    return items.length ? { date, title: String(value.title || '').slice(0, 80), items } : null
  } catch { return null }
}

export function agendaAt(root, c, t) {
  if (!roomPlanOn(c)) return null
  const now = new Date(t)
  const day = readRoomAgenda(root, dateKey(now))
  if (!day) return null
  const minute = now.getHours() * 60 + now.getMinutes()
  const active = day.items.find((item) => clockMinute(item.start) <= minute && minute < clockMinute(item.end))
  const next = day.items.find((item) => clockMinute(item.start) > minute)
  if (!active) return { day, next, active: null }
  const end = new Date(now)
  end.setHours(0, clockMinute(active.end), 0, 0)
  return { day, next, active: { ...active, key: day.date + '/' + active.start + '/' + active.roomAction, until: end.getTime() } }
}

export function agendaOverview(root, c, t) {
  const today = new Date(t)
  const tomorrow = new Date(t)
  tomorrow.setDate(today.getDate() + 1)
  return {
    enabled: roomPlanOn(c),
    today: readRoomAgenda(root, dateKey(today)), tomorrow: readRoomAgenda(root, dateKey(tomorrow)),
    todayDate: dateKey(today), tomorrowDate: dateKey(tomorrow),
  }
}

export function indoorAgendaAction(slot, c, blocked) {
  const id = slot?.roomAction
  if (!indoor.has(id)) return ''
  if (id === 'nap' && blocked) return ''
  if (['petcat', 'feedcat', 'scoop'].includes(id) && c.cat !== true) return ''
  if (id === 'playfeibi' && c.feibi !== true) return ''
  return id
}

export function remainingAgendaMinutes(slot, t) {
  return Math.max(1, (slot.until - t) / MINUTE)
}

export function planTarget(t, bedtime, lead) {
  const now = new Date(t)
  const minutes = clockMinute(bedtime)
  if (minutes === null) return ''
  const bed = new Date(now)
  bed.setHours(0, minutes, 0, 0)
  if (bed.getTime() < t) bed.setDate(bed.getDate() + 1)
  if (bed.getTime() - t > lead * MINUTE) return ''
  if (minutes >= 12 * 60) bed.setDate(bed.getDate() + 1)
  return dateKey(bed)
}

export function normalizePlan(date, value, actions) {
  if (!Array.isArray(value?.items)) throw new Error('计划缺少时间段。')
  const items = value.items.slice(0, 16).map((item) => {
    const { start, end, roomAction } = item || {}
    const a = clockMinute(start), b = clockMinute(end)
    const activity = typeof item?.activity === 'string' ? item.activity.trim().slice(0, 40) : ''
    return a !== null && b !== null && a < b && actions.includes(roomAction) && activity
      ? { start, end, roomAction, activity } : null
  }).filter(Boolean).sort((x, y) => clockMinute(x.start) - clockMinute(y.start))
  const ordered = []
  for (const item of items) {
    if (!ordered.length || clockMinute(ordered.at(-1).end) <= clockMinute(item.start)) ordered.push(item)
  }
  if (!ordered.length) throw new Error('计划没有可执行的时间段。')
  return { date, title: typeof value.title === 'string' ? value.title.trim().slice(0, 60) : '', items: ordered }
}
