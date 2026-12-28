import { careerClock } from './career.js'

const dayNumber = (t) => Date.parse(careerClock(t).day + 'T00:00:00Z') / 86_400_000
const schedule = [
  { id: 'idea', day: 0, title: '想烤一炉试试', topic: '想试做的橘皮蛋糕' },
  { id: 'first_batch', day: 2, title: '头一炉烤焦了', topic: '烤焦的第一炉蛋糕' },
  { id: 'tasting', day: 4, title: '试吃盘出炉', topic: '今天的橘皮蛋糕试吃盘' },
  { id: 'regular', day: 7, title: '以后周末也做', topic: '留到周末的橘皮蛋糕' },
]

function storyLines(chapter, story, tasted) {
  switch (chapter.id) {
    case 'idea':
      return { lines: ['阿棠把一小袋糖渍橘皮拿出来给我闻。', '阿棠：「这袋橘皮还剩不少，我想试烤一炉小蛋糕。」'],
        summary: '阿棠想用剩下的糖渍橘皮试烤一炉小蛋糕' }
    case 'first_batch':
      return { lines: ['阿棠：「头一炉掰开倒是软的，边上却烤黑了一圈。」', '阿棠：「我打算把温度调低一点，回来还想再烤。」'],
        summary: '阿棠说头一炉蛋糕的边烤焦了，她打算降一点温再试' }
    case 'tasting':
      return tasted
        ? { lines: ['阿棠：「靠窗那盘刚切开，想尝一小块吗？」', '我尝了一口。蛋糕是软的，就是橘皮切得有点大。'],
          summary: '阿棠端出了试吃盘，我尝了一小块，觉得橘皮可以切细一点' }
        : { lines: ['阿棠：「这回终于没烤糊，试吃盘放在靠窗那头。」', '我还饱着，笑着摆了摆手，下次胃里有空再尝。'],
          summary: '碰上阿棠在分橘皮蛋糕，我还饱着，就把那一块留给了下一位' }
    case 'regular':
      return story?.entries.some(entry => entry.id === 'tasting' && entry.tasted)
        ? { lines: ['阿棠：「你上回说橘皮可以切细点。我后来试了，软蛋糕里那点橘香刚好。」', '阿棠：「这下配方记在本子上了，以后周末有空就烤少少一盘。」'],
          summary: '阿棠把橘皮切得更细，也把试好的配方记了下来，往后周末有空会少烤一盘' }
        : { lines: ['阿棠：「前几天那盘分完得还挺快。这次磨了点橘皮进去，香味柔和些。」', '阿棠：「我把配方夹在本子里了，以后周末有空再烤。」'],
          summary: '这回见到阿棠时，试吃盘已经分完了。她记下了最后的配方，打算以后周末有空再烤' }
  }
}

export function bakeryChapter(s, t) {
  const town = s.neighborhood, story = town?.bakeryStory
  if (!story && (town?.contacts?.bakery?.visits || 0) < 1) return undefined
  const elapsed = story ? dayNumber(t) - story.beganDay : 0
  const chapter = schedule.findLast(item => item.day <= elapsed)
  if (!chapter || (story && chapter.day <= story.lastDay)) return undefined
  const tasted = chapter.id === 'tasting' && (s.needs?.satiety ?? 100) < 78
  const { lines } = storyLines(chapter, story, tasted)
  return { lines, topic: chapter.topic, bakeryChapter: { id: chapter.id, tasted } }
}

export function finishBakeryChapter(town, t, encounter) {
  const chapter = encounter && schedule.find(item => item.id === encounter.id)
  if (!chapter || (chapter.id !== 'idea' && !town.bakeryStory)) return ''
  const story = town.bakeryStory ??= { beganDay: dayNumber(t), lastDay: -1, entries: [] }
  if (chapter.day <= story.lastDay) return ''
  const { summary } = storyLines(chapter, story, encounter.tasted)
  story.entries.push({ id: chapter.id, at: t, title: chapter.title, summary, ...(encounter.tasted ? { tasted: true } : {}) })
  story.lastDay = chapter.day
  return summary
}

export function bakeryStorySnapshot(town) {
  const entries = town?.bakeryStory?.entries
  if (!entries?.length) return null
  return { title: '阿棠的橘皮蛋糕', entries: entries.slice().reverse() }
}
