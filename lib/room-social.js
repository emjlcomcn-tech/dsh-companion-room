import { careerClock } from './career.js'

const hour = 3600000, day = 24 * hour
const hobbies = {
  library: '喜欢图书室靠窗的座位', garden: '喜欢在社区花园待一会儿', bakery: '喜欢去面包店看看新出炉的面包',
  park: '喜欢沿公园步道散步', cafe: '喜欢去咖啡馆坐一会儿', cinema: '喜欢去小电影院看电影',
  shopping: '喜欢逛文具店', gym: '喜欢做点轻运动',
}
const social = s => s.roomSocial ??= {}
const busy = new Set(['sleep', 'nap', 'woken', 'toilet', 'wash', 'shower', 'cook', 'eat', 'swim', 'gal', 'mc', 'hospital', 'recover'])

export function recordRoomSocial(s, t, id, label) {
  s.log = [...(s.log || []), { at: t, id, label, by: 'self' }].slice(-120)
}

export function recordRoomOuting(s, kind, t, by) {
  if (kind === 'library') social(s).bookmarkSource = t
  if (!['self', 'sim'].includes(by) || !Object.hasOwn(hobbies, kind)) return
  if (kind === 'shopping') prepareBookmarkReply(s, 'shop', t)
  const visits = social(s).favoriteVisits ??= {}
  const key = careerClock(t).day
  const recent = (visits[kind] || []).filter(at => t - at < 18 * day && careerClock(at).day !== key)
  visits[kind] = [...recent, t].slice(-6)
}

export function favoriteOuting(s, t) {
  const visits = s.roomSocial?.favoriteVisits || {}
  return Object.entries(visits).filter(([kind]) => Object.hasOwn(hobbies, kind)).map(([kind, seen]) => {
    const recent = seen.filter(at => at <= t && t - at < 18 * day)
    return { kind, label: hobbies[kind], visits: recent.length, last: recent.at(-1) || 0 }
  }).filter(item => item.visits >= 2).sort((a, b) => b.visits - a.visits || b.last - a.last)[0]
}

export function homeAndFree(s, t) {
  const a = s.act
  return !a?.leisure && !a?.career && !busy.has(a?.id)
    && !(a?.until > t && ['owner', 'self'].includes(a.by))
    && s.needs.energy >= 35 && s.needs.bladder >= 28 && s.needs.satiety >= 28
}

// A visit belongs to the simulated household. A missed visit leaves a note.
export function advanceHouseVisit(s, t, env = {}) {
  if (env.offline) return false
  let guest = s.roomSocial?.guest
  const now = careerClock(t)
  if (guest?.status === 'hosting' && (t >= guest.until || s.act?.id !== 'guest_visit')) {
    guest.status = 'left'; guest.at = t
    recordRoomSocial(s, t, 'guest-visit', t >= guest.until && s.act?.id === 'guest_visit'
      ? '和阿棠聊完了，送她出了门' : '有事先忙，和阿棠说好下次再聊')
  }
  if (guest?.status === 'knocking' && t >= guest.until) {
    guest.at = t
    if (!env.gal && !env.mc && !env.chatting && homeAndFree(s, t)) {
      guest.status = 'hosting'; guest.until = t + 12 * 60000
      recordRoomSocial(s, t, 'guest-visit', '请阿棠进了客厅，一起尝她带来的橘皮面包')
      return true
    }
    guest.status = 'note'
    social(s).doorNote = { at: t }
    recordRoomSocial(s, t, 'guest-visit', '阿棠来串门，留了张「改天再来」的纸条')
  }
  const known = s.neighborhood?.contacts?.bakery
  const weekend = now.weekday === 0 || now.weekday === 6
  const from = weekend ? 15 * 60 + 30 : 19 * 60
  if ((known?.visits || 0) < 2 || now.minute < from || now.minute >= from + 45
    || (guest && (guest.day === now.day || t - guest.at < 2 * day))) return false
  guest = { name: '阿棠', day: now.day, status: 'knocking', at: t, until: t + 2 * 60000 }
  social(s).guest = guest
  return false
}

export function roomSocialSnapshot(s, t) {
  const { guest, bookmark, lastGift, bookmarkReply, roommateMoment } = s.roomSocial || {}
  const doorNote = unfiledNote(s)
  return { guest: guest?.status === 'note' && !doorNote ? { ...guest, status: 'left' } : guest,
    preference: favoriteOuting(s, t), bookmark, lastGift, bookmarkReply, roommateMoment,
    feibiChat: s.roommateChat && { at: s.roommateChat.at, topic: s.roommateChat.topic } }
}

export function roomSocialReflection(s, t) {
  const { preference, bookmark } = roomSocialSnapshot(s, t)
  return [unfiledNote(s) ? '阿棠来过，门口留了张纸条。她可以自己决定下次要不要去面包店回访。' : '',
    preference ? `她最近的偏好：${preference.label}。` : '', bookmark && !bookmark.usedAt ? `收到过${bookmark.from}送的书签，读书时可以用。` : ''].filter(Boolean).join('\n')
}

function receiveBookmark(s, gift, t) {
  const memory = social(s)
  if (memory.bookmark?.id === gift.id || memory.deliveredGiftIds?.includes(gift.id)) return true
  if (!canReceive(s)) return false
  memory.bookmark = { id: gift.id, from: gift.from, fromId: gift.fromId, at: t, kind: gift.kind, isReturn: !!gift.replyTo }
  memory.deliveredGiftIds = [...(memory.deliveredGiftIds || []), gift.id].slice(-32)
  recordRoomSocial(s, t, 'room-gift', gift.replyTo ? `收到了${gift.from}回送的${bookmarkKind(gift.kind)}` : `收到了${gift.from}带回来的书签`)
  return true
}

const bookmarkKind = kind => kind === 'paper' ? '手裁纸书签' : kind === 'shop' ? '薄书签' : '书签'
const canReceive = state => !state.roomSocial?.bookmark || !!state.roomSocial.bookmark.usedAt

export function prepareBookmarkReply(s, kind, t) {
  const memory = s.roomSocial
  const bookmark = memory?.bookmark
  if (bookmark?.usedAt && !bookmark.isReturn && !memory.bookmarkReply) {
    memory.bookmarkReply = { id: bookmark.id, to: bookmark.from, toId: bookmark.fromId, after: bookmark.usedAt + hour }
  }
  const reply = memory?.bookmarkReply
  if (!reply || reply.kind || t < reply.after) return
  reply.kind = kind
  recordRoomSocial(s, t, 'room-gift', kind === 'paper'
    ? `收拾东西时裁了个薄纸书签，想留给${reply.to}`
    : `在文具店挑了张薄书签，想留给${reply.to}`)
}

// Each participant saves its own workspace. Persist the sender's pending gift
// before delivering it, and use the same id after an interrupted save.
export function exchangeBookmarks(members, t) {
  for (const sender of members) {
    const memory = sender.state.roomSocial
    if (!memory) continue
    let gift = memory.pendingGift
    let recipient = gift && members.find(member => member.id === gift.to)
    if (!gift) {
      if (!homeAndFree(sender.state, t)) continue
      const reply = memory.bookmarkReply
      const earned = memory.bookmarkSource
      if (reply?.kind && !reply.sentAt) {
        recipient = members.find(member => member.id !== sender.id && homeAndFree(member.state, t) && canReceive(member.state)
          && (reply.toId ? member.id === reply.toId : reply.id.startsWith(member.id + ':')))
        if (recipient) gift = { id: `${sender.id}:reply:${reply.id}`, from: sender.name, fromId: sender.id, to: recipient.id, kind: reply.kind, replyTo: reply.id }
      } else if (earned && earned !== memory.giftedSource && t - earned <= 4 * day) {
        recipient = members.find(member => member.id !== sender.id && homeAndFree(member.state, t) && member.state.neighborhood?.book
          && canReceive(member.state) && t - (member.state.roomSocial?.bookmark?.at ?? 0) >= 3 * day)
        if (recipient) gift = { id: `${sender.id}:${earned}`, to: recipient.id, from: sender.name, fromId: sender.id, earned }
      }
      if (!recipient) continue
      memory.pendingGift = gift
    }
    if (!recipient || !sender.persist()) continue
    if (!receiveBookmark(recipient.state, gift, t) || !recipient.persist()) continue
    if (gift.replyTo && memory.bookmarkReply?.id === gift.replyTo) memory.bookmarkReply.sentAt = t
    else if (!gift.replyTo) memory.giftedSource = gift.earned
    memory.lastGift = `${recipient.name}收下了她${gift.replyTo ? '回送的' : '带回来的'}${bookmarkKind(gift.kind)}`
    delete memory.pendingGift
    recordRoomSocial(sender.state, t, 'room-gift', gift.replyTo
      ? `把自己准备的${bookmarkKind(gift.kind)}回送给了${recipient.name}`
      : `把从图书室带回来的书签送给了${recipient.name}`)
    sender.persist()
  }
}

export function shareBookmarksWithFeibi(s, t, feibi) {
  if (!feibi || !homeAndFree(s, t) || ['nap', 'rest', 'eat'].includes(feibi.id)) return
  const memory = s.roomSocial
  const recent = s.roommateChat?.at
  if (!recent || t - recent > 10 * 60000 || recent === memory?.lastFeibiGift) return
  const reply = memory?.bookmarkReply
  if (reply?.to === '菲比啾比' && reply.kind && !reply.sentAt && recent >= reply.after) {
    reply.sentAt = t; memory.lastFeibiGift = recent
    memory.lastGift = `菲比啾比收下了她回送的${bookmarkKind(reply.kind)}`
    recordRoomSocial(s, t, 'room-gift', `把自己准备的${bookmarkKind(reply.kind)}回送给了菲比啾比`)
  } else if (s.neighborhood?.book && !memory?.bookmark) {
    receiveBookmark(s, { id: `feibi:${recent}`, from: '菲比啾比' }, t)
    social(s).lastFeibiGift = recent
  }
}

export function useRoomBookmark(s, title, t) {
  const bookmark = s.roomSocial?.bookmark
  if (!bookmark || bookmark.usedAt) return
  bookmark.usedAt = t; bookmark.title = title
  recordRoomSocial(s, t, 'room-gift', `读${title}时用上了${bookmark.from}送的书签`)
  if (!bookmark.isReturn && (!s.roomSocial.bookmarkReply || s.roomSocial.bookmarkReply.sentAt)) {
    s.roomSocial.bookmarkReply = { id: bookmark.id, to: bookmark.from, toId: bookmark.fromId, after: t + hour }
  }
}

function unfiledNote(s) {
  const note = savedDoorNote(s)
  return note && !note.filedAt ? note : undefined
}

function savedDoorNote(s) {
  const { guest, doorNote } = s.roomSocial || {}
  return doorNote || (guest?.status === 'note' ? { at: guest.at } : undefined)
}

export function finishRoomTidying(s, t) {
  const note = unfiledNote(s)
  if (note && t - (note.takenOutAt ?? note.at) > 12 * hour) {
    social(s).doorNote = { ...note, filedAt: t }
    recordRoomSocial(s, t, 'room-object', '收拾屋子时把阿棠的纸条收进了抽屉')
  }
  prepareBookmarkReply(s, 'paper', t)
}

export function takeOutRoomNote(s, t) {
  const note = savedDoorNote(s)
  if (!note?.filedAt || note.takenOutAt || t - note.filedAt < 2 * day) return
  delete note.filedAt
  note.takenOutAt = t
  recordRoomSocial(s, t, 'room-object', '翻书时想起了阿棠，把抽屉里的纸条重新贴到了门边')
}

export function bringHomeCalendula(s, t) {
  if (s.roomSocial?.calendula) return false
  social(s).calendula = { at: t }
  return true
}

export function placeHomeCalendula(s, t) {
  const flower = s.roomSocial?.calendula
  if (!flower || flower.placedAt || s.act?.leisure || s.act?.career && s.act.career.area !== 'home') return
  flower.placedAt = t
  recordRoomSocial(s, t, 'room-object', '把小满分来的金盏菊摆在了窗边')
}

export function roomObjects(s) {
  const { bookmark, calendula } = s.roomSocial || {}
  const note = savedDoorNote(s)
  const currentBook = s.neighborhood?.book?.title || s.neighborhood?.returnBook?.title
  return [
    note && { id: 'note', name: note.filedAt ? '抽屉里的纸条' : '阿棠的纸条', stored: !!note.filedAt, at: note.at,
      detail: '「刚才来敲门，没碰上你。改天再来呀！——阿棠」' },
    bookmark && { id: 'bookmark', name: bookmarkKind(bookmark.kind), inBook: !!currentBook && currentBook === bookmark.title,
      detail: bookmark.title ? `${bookmark.from}送的，读${bookmark.title}时用过。` : `${bookmark.from}送的，放在茶几上等下次看书。`, at: bookmark.at },
    calendula?.placedAt && { id: 'calendula', name: '窗边的金盏菊', detail: '社区花园的金盏菊开花后，小满分了一盆。她带回来摆在窗边。', at: calendula.placedAt },
  ].filter(Boolean)
}

const quietCompany = new Set(['idle', 'lounge', 'window'])
const homeActivities = new Set(['read', 'music', 'computer', 'nap', 'sleep', 'gal', 'mc', 'eat', 'cook', 'plant'])
const topics = ['客厅窗帘', '茶几上的书', '泡茶的杯子']

export function advanceHousemates(members, t) {
  const sender = members.find(member => member.available() && member.state.needs.social < 69
    && quietCompany.has(member.state.act?.id) && t - (member.state.roomSocial?.roommateMoment?.at ?? 0) >= 6 * hour)
  if (!sender) return
  const available = member => member.available() && quietCompany.has(member.state.act?.id)
  const recipient = members.find(member => member.id !== sender.id && available(member)
    && member.state.needs.social < 83)
  const busyRoommate = members.find(member => member.id !== sender.id && !member.state.act?.leisure && !member.state.act?.career
    && (homeActivities.has(member.state.act?.id) || member.state.needs.social >= 83))
  if (!recipient) {
    if (!busyRoommate) return
    const activity = busyRoommate.state.act
    const label = ['sleep', 'nap'].includes(activity?.id)
      ? `看${busyRoommate.name}在睡，就放轻了动作`
      : `想约${busyRoommate.name}聊会儿，她这会儿想自己待着，改天再约`
    social(sender.state).roommateMoment = { at: t, label }
    recordRoomSocial(sender.state, t, 'roommate-moment', label)
    sender.persist()
    return
  }
  const previous = sender.state.roomSocial?.lastRoommateTalk
  const followup = previous?.with === recipient.id && !previous.followup && t - previous.at >= 6 * hour
  const topic = followup ? previous.topic : topics[Math.floor(t / (6 * hour)) % topics.length]
  for (const [member, other] of [[sender, recipient], [recipient, sender]]) {
    member.chat(t)
    const label = followup ? `和${other.name}接着聊上次说到的${topic}` : `和${other.name}在客厅聊了聊${topic}`
    const memory = social(member.state)
    memory.roommateMoment = { at: t, label }
    memory.lastRoommateTalk = { with: other.id, topic, at: t, followup }
    recordRoomSocial(member.state, t, 'roommate-moment', label)
    member.persist()
  }
}

export function noteSharedBed(members, occupants, t) {
  if (occupants.length !== 2) return
  const [left, right] = occupants.map(id => members.find(member => member.id === id))
  if (!left || !right) return
  const [later, earlier] = left.state.act.since >= right.state.act.since ? [left, right] : [right, left]
  const memory = social(later.state)
  if (memory.lastSharedBed === later.state.act.since) return
  memory.lastSharedBed = later.state.act.since
  recordRoomSocial(later.state, t, 'roommate-moment', `看${earlier.name}已经躺下了，就轻手轻脚躺到床的另一边`)
  later.persist()
}
