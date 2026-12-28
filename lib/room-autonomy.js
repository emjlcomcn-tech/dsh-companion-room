import { applyWorkDecision, careerClock, workDecisionChoices, WORK_DECISIONS } from './career.js'

const HOUR = 3600000
const DAY = 24 * HOUR
const ABSENCE_CHOICES = new Set(['work_leave', 'work_skip'])
const LONG_TERM_CHOICES = new Set(['work_quit', 'work_switch', 'work_stay_home'])

const details = (value) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 80) : ''
const autonomy = (s) => s.autonomy ??= {}
const recentChoices = (s, t, duration) => (s.autonomy?.workHistory || []).filter(item => item.at <= t && t - item.at < duration)
const careerKey = (s) => [s.career?.status, s.career?.startedAt, s.career?.startAt, s.career?.absence?.day].join('|')

export function sameCareerReview(s, t, previous, startedAt) {
  return careerKey(s) === previous && careerClock(t).day === careerClock(startedAt).day
}

export { careerKey }

export function canReflectOnWork(s, t, env = {}) {
  const a = s.act
  return !env.offline && !env.gal && !env.mc && !a?.leisure
    && !['sleep', 'nap', 'woken', 'hospital', 'recover', 'gal', 'mc'].includes(a?.id)
    && !(a?.by === 'owner' && t < a.until)
    && (!a?.career || a.career.area === 'home' || (a.id === 'work_commute' && careerClock(t).minute < 570))
}

export function autonomousWorkChoices(s, t, env) {
  if (!canReflectOnWork(s, t, env)) return []
  const recent = recentChoices(s, t, 7 * DAY)
  const recentAbsences = recent.filter(item => ABSENCE_CHOICES.has(item.decision)).length
  const changedDirectionRecently = recent.some(item => LONG_TERM_CHOICES.has(item.decision) && t - item.at < 3 * DAY)
  return workDecisionChoices(s, t).filter(id => {
    if (ABSENCE_CHOICES.has(id)) return recentAbsences < 2 && careerClock(t).minute >= 7 * 60
    return !changedDirectionRecently
  })
}

function pendingWork(s, t) {
  const pending = s.autonomy?.workDraft
  return pending && pending.career === careerKey(s) && t >= pending.at && t - pending.at < 4 * DAY ? pending : null
}

export function workReflection(s, t, choices) {
  if (!choices.length) return 'work 留空。'
  const pending = pendingWork(s, t)
  return 'work：只有认真决定改变安排时才填。可选 ' + choices.map(id => `${id}（${WORK_DECISIONS[id]}）`).join('、')
    + '。继续原来的安排就留空。why 写你自己的具体理由。想取消之前的长期打算可以填 keep。'
    + ' 休息一天可请假。想翘班要有自己的打算，并接受未经请假的缺勤与第三次解聘。辞职、换工作和暂停求职会先记成打算，过一段时间再想清楚才能落实。'
    + (pending ? ` 之前考虑过${WORK_DECISIONS[pending.decision]}，理由是「${pending.reason}」。${t - pending.at >= 6 * HOUR ? '如果现在仍然这么想，可以确认同一个决定。' : '先把今天过完，晚些时候再决定。'}` : '')
}

export function decideAutonomousWork(s, t, decision, reason, env = {}) {
  const why = details(reason)
  if (decision === 'keep' && canReflectOnWork(s, t, env)) {
    if (s.autonomy) delete s.autonomy.workDraft
    return null
  }
  if (!why || !autonomousWorkChoices(s, t, env).includes(decision)) return null
  const state = autonomy(s)
  if (LONG_TERM_CHOICES.has(decision)) {
    const pending = pendingWork(s, t)
    if (pending?.decision !== decision) {
      state.workDraft = { decision, reason: why, at: t, career: careerKey(s) }
      return { pending: true, decision }
    }
    if (t - pending.at < 6 * HOUR) return { pending: true, decision }
  }
  const result = applyWorkDecision(s, t, decision, why)
  if (!result) return null
  const event = s.career.history.at(-1)
  if (event) { event.by = 'self'; event.reason = why }
  state.workHistory = [...recentChoices(s, t, 7 * DAY), { decision, at: t }]
  delete state.workDraft
  return { ...result, decision }
}

export function restBeforeWork(s, t, env) {
  const { minute } = careerClock(t)
  const energy = s.needs?.energy, fun = s.needs?.fun
  if (minute < 8 * 60 + 30 || minute >= 570 || !(energy < 24 || energy < 36 && fun < 28)) return null
  const why = energy < 24 ? '今天太困了，想请一天假把觉补回来。' : '今天醒来还是又累又没精神，想先在家歇一天。'
  return decideAutonomousWork(s, t, 'work_leave', why, env)
}

export function planCanResumeCareer(s, t) {
  return !(s.autonomy?.planCareerAfter > t)
}
