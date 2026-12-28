import { careerClock } from './career.js'

const hour = 60 * 60 * 1000
const goals = { book: '读完一本借来的书，再去还给若宁', garden: '等自己种的金盏菊开花' }
const terminal = new Set(['completed', 'dropped'])

export function bookLoan(town) {
  const book = town?.book
  return book ? book.loan || `${town.booksRead || 0}:${book.title}` : ''
}

function record(s, t, label, reason = '') {
  s.log = [...(s.log || []), { at: t, id: 'personal-project', label, reason, by: 'self' }].slice(-120)
}

export function chooseRoomProject(s, t, decision, why = '') {
  if (typeof decision !== 'string') return false
  const existing = s.personalProject
  if (['pause', 'resume', 'drop'].includes(decision)) {
    if (!existing || terminal.has(existing.status)) return false
    const next = decision === 'pause' ? 'paused' : decision === 'resume' ? 'active' : 'dropped'
    if (existing.status === next) return false
    existing.status = next
    existing.changedAt = t
    const verb = decision === 'pause' ? '先搁一下' : decision === 'resume' ? '想接着做' : '决定放下'
    record(s, t, `${verb}自己的小计划「${goals[existing.goal]}」`, why)
    return true
  }
  if (!Object.hasOwn(goals, decision) || (existing?.goal === decision && !terminal.has(existing.status))) return false
  if (existing && !terminal.has(existing.status) && t - existing.changedAt < 6 * hour) return false
  s.personalProject = { goal: decision, status: 'active', startedAt: t, changedAt: t, reason: why }
  if (decision === 'garden') s.personalProject.flowers = s.neighborhood?.flowers || 0
  record(s, t, `给自己定了一个小计划：${goals[decision]}`, why)
  syncRoomProject(s, t)
  return true
}

export function inspireRoomProject(s, kind, t) {
  const project = s.personalProject
  if (project && (!terminal.has(project.status) || t - project.changedAt < 24 * hour)) return
  const town = s.neighborhood
  if (kind === 'library' && town?.book) chooseRoomProject(s, t, 'book', `这本${town.book.title}想留着慢慢读。`)
  if (kind === 'garden' && town?.plot) chooseRoomProject(s, t, 'garden', '想看看自己种的这盆花什么时候开。')
}

export function syncRoomProject(s, t) {
  const p = s.personalProject, town = s.neighborhood
  if (!p || terminal.has(p.status) || !town) return
  if (p.goal === 'book') {
    p.loan ??= town.returnBook?.loan || bookLoan(town) || undefined
    if (!p.loan || town.lastBookReturn?.loan !== p.loan) return
  } else if ((town.flowers || 0) <= p.flowers) return
  p.status = 'completed'; p.changedAt = t
  record(s, t, p.goal === 'book' ? `读完并还了${town.lastBookReturn.title}，自己的读书计划完成了` : '亲手种的金盏菊开了花，小计划完成了')
}

export function roomProjectSnapshot(s, t) {
  const p = s.personalProject, town = s.neighborhood
  if (!p || !Object.hasOwn(goals, p.goal)) return null
  const base = { goal: p.goal, label: goals[p.goal], status: p.status, reason: p.reason }
  if (terminal.has(p.status)) return base
  if (p.goal === 'book') {
    const book = town?.book, returnedNext = town?.returnBook
    if (returnedNext && p.loan === returnedNext.loan) {
      return { ...base, progress: `已读完${returnedNext.title}`, next: '找个方便的时候去图书室还书', activity: 'library' }
    }
    if (book && p.loan === bookLoan(town)) {
      return { ...base, progress: `${book.title} · ${book.page} / ${book.pages} 页`, next: '想读的时候再接着读', activity: 'read' }
    }
    return { ...base, progress: '还在等遇到一本喜欢的书', next: '有空去图书室看看', activity: 'library' }
  }
  const plot = town?.plot, day = careerClock(t).day
  if (!plot) return { ...base, progress: '还没播种', next: '去社区花园种一盆金盏菊', activity: 'garden' }
  if (day <= plot.planted) return { ...base, progress: '种子已经埋进土里', next: '等发芽再浇水' }
  if (!plot.watered) return { ...base, progress: '长出小叶子了', next: '有空去给小苗浇水', activity: 'garden' }
  if (day <= plot.watered) return { ...base, progress: '浇过水，正在长花苞', next: '让花慢慢开' }
  return { ...base, progress: '金盏菊开花了', next: '想去花园看看，给它插一张名牌', activity: 'garden' }
}

export function projectReflection(s, t) {
  const view = roomProjectSnapshot(s, t)
  const current = view ? `现在的小计划是「${view.label}」(${view.status})，${view.progress || '这段计划已告一段落'}。` : '现在没有正在做的小计划。'
  return `${current} project：只有自己真想开始、暂停、继续或放下一件跨天的小事才填写。想读书并还书用 book，想种花用 garden，暂缓用 pause，继续用 resume，决定放下用 drop。其余时候留空。why 写自己的理由，照常过日子也很好。`
}

export function projectSuggestion(s, t) {
  const p = s.personalProject
  if (p?.status !== 'active' || t - Math.max(p.changedAt, p.lastSuggestion || 0) < 8 * hour) return null
  const { satiety, bladder, energy } = s.needs
  const view = roomProjectSnapshot(s, t)
  if (!view?.activity || energy < 42 || satiety < 50 || bladder < 45) return null
  return { act: view.activity, why: view.next, at: t }
}
