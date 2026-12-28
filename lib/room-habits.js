import { recordRoomSocial } from './room-social.js'

const minute = 60_000, day = 24 * 60 * minute
const mealActions = new Set(['eat', 'snack'])
const minuteAt = t => { const date = new Date(t); return date.getHours() * 60 + date.getMinutes() }
const late = t => minuteAt(t) >= 21 * 60 || minuteAt(t) < 2 * 60
const evening = t => { const d = new Date(t - 2 * 60 * minute); d.setHours(0, 0, 0, 0); return d.getTime() }
const activeMeal = (member, t) => {
  const act = member.act
  return !act?.leisure && !act?.career && mealActions.has(act?.id) && act.since <= t - 2 * minute && t < act.until
    && late(act.since) && evening(act.since) === evening(t)
}

export const isSupperTime = late

export function feibiMealMember(activity) {
  return activity ? { id: 'feibi', name: activity.name, act: activity } : null
}

export function rememberCookedSupper(s, t) {
  if (s.act?.id !== 'cook' || s.act.until > t || t - s.act.until > 10 * minute || !late(s.act.until)) return
  s.cookedSupperAt = s.act.until
}

export function advanceHouseholdHabit(s, members, t) {
  const saved = s.roomHabits ||= { pairs: [], portions: [] }
  const present = new Map(members.map(member => [member.id, member]))
  saved.pairs = saved.pairs.filter(pair => pair.nights.some(at => t - at < 22 * day))
  saved.portions = saved.portions.filter(portion => t - portion.at < 3 * 60 * minute)

  if (late(t)) {
    const eaters = members.filter(member => activeMeal(member, t))
    for (const [i, first] of eaters.entries()) for (const second of eaters.slice(i + 1)) {
      const people = [first.id, second.id].sort()
      let pair = saved.pairs.find(p => p.people[0] === people[0] && p.people[1] === people[1])
      if (!pair) { pair = { people, nights: [] }; saved.pairs.push(pair) }
      const night = evening(t)
      pair.nights = pair.nights.filter(at => night - at < 21 * day)
      if (pair.nights.includes(night)) continue
      pair.nights.push(night)
      if (pair.nights.length === 3) recordRoomSocial(s, t, 'room-habit', `${first.name}和${second.name}渐渐有了空闲时一起吃宵夜的习惯`)
    }
    for (const cook of members) {
      if (!cook.cookedAt || t - cook.cookedAt > 6 * minute || saved.portions.some(p => p.from === cook.id && p.meal === cook.cookedAt)) continue
      const usual = saved.pairs.find(pair => pair.nights.length >= 3 && pair.people.includes(cook.id)
        && present.has(pair.people.find(id => id !== cook.id)))
      const friend = usual && present.get(usual.people.find(id => id !== cook.id))
      if (!friend || activeMeal(friend, t) || saved.portions.some(p => !p.ateAt && p.to === friend.id)) continue
      saved.portions.push({ from: cook.id, to: friend.id, meal: cook.cookedAt, at: t })
      recordRoomSocial(s, t, 'room-habit', `${cook.name}做夜宵时多留了一份，盖在桌上给${friend.name}`)
    }
  }
  for (const portion of saved.portions) {
    const friend = present.get(portion.to), cook = present.get(portion.from)
    if (portion.ateAt || !cook || !friend || !activeMeal(friend, t) || friend.act.since < portion.at) continue
    portion.ateAt = t
    recordRoomSocial(s, t, 'room-habit', `${friend.name}有空来吃夜宵时，吃到了${cook.name}留的那一份`)
  }
}

export function householdHabitView(s, names, t) {
  const saved = s.roomHabits
  if (!saved) return { habits: [], supper: null }
  const lookup = new Map(names.map(({ id, name }) => [id, name]))
  const habits = saved.pairs.filter(pair => pair.people.every(id => lookup.has(id)) && pair.nights.filter(at => t - at < 21 * day).length >= 3)
    .map(pair => `${pair.people.map(id => lookup.get(id)).join('和')}有空会一起吃宵夜`)
  const portions = saved.portions.filter(p => !p.ateAt && t - p.at < 3 * 60 * minute && lookup.has(p.from) && lookup.has(p.to))
  const labels = portions.map(p => `${lookup.get(p.from)}在桌上给${lookup.get(p.to)}留了一份夜宵`)
  const supper = labels.length ? { id: 'supper', name: '桌上留的夜宵', detail: labels.join('。') + '。', at: portions.at(-1).at } : null
  return { habits: [...habits, ...labels], supper }
}
