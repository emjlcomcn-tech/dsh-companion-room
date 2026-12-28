const routine = new Set(['idle', 'woken', 'toilet', 'wash', 'keptAwake', 'go', 'roommate_chat'])
const companions = new Set(['company', 'playfeibi', 'feedcat', 'petcat', 'playcat', 'scoop'])
const recovery = new Set(['hospital', 'recover'])
const socialCategories = { 'guest-visit': '来访', 'room-gift': '室友礼物', 'room-agreement': '约定', 'room-object': '屋里的变化',
  'roommate-moment': '室友', 'room-habit': '室友习惯', 'free-afternoon': '自由下午', 'room-notebook': '留言簿' }

function sameDate(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

export function roomToday(state, now, resident = '') {
  const day = new Date(now)
  const events = []
  function add(at, text, category, reason = '') {
    if (!Number.isFinite(at) || at > now || !sameDate(day, new Date(at)) || typeof text !== 'string') return
    const label = text.replace(/\s+/g, ' ').trim().replace(/[。！]+$/, '')
    if (label) events.push({ at, label, category, resident, ...(reason ? { reason } : {}) })
  }

  for (const item of state.log || []) {
    if (routine.has(item.id) || /^(?:work_|job_|outing_)/.test(item.id)) continue
    const category = socialCategories[item.id] || (item.id === 'personal-project' ? '小计划' : item.by === 'self' ? '自己决定' : recovery.has(item.id) ? '休养' : companions.has(item.id) ? '陪伴' : '居家')
    add(item.at, item.label, category, item.by === 'self' ? item.reason : '')
  }
  for (const event of state.career?.history || []) add(event.at, event.text, event.by === 'self' ? '自己决定' : '工作', event.reason)
  for (const event of state.leisure?.history || []) {
    if (event.visited) add(event.at, event.text, '外出')
    else if (/已经(?:回家|回到小屋)/.test(event.text)) add(event.at, '外出后回到了小屋', '外出')
  }
  if (state.roommateChat) add(state.roommateChat.at, '和菲比啾比在小屋里聊了一会儿', '陪伴')

  const lastSeen = new Map()
  return events.sort((a, b) => b.at - a.at).filter(event => {
    const last = lastSeen.get(event.label)
    if (last !== undefined && last - event.at < 45 * 60000) return false
    lastSeen.set(event.label, event.at)
    return true
  }).slice(0, 6)
}
