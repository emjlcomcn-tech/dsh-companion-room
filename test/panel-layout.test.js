// 面板布局契约：600–900px 面板回到文档流推挤舞台，600px 以下用抽屉并在抽屉打开时隐藏舞台浮层。
// 直接读 src/page.html 的 <style>，把规则连同所在的 @media 条件一起断言。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const page = fs.readFileSync(path.join(root, 'src/page.html'), 'utf8')
const main = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8')
const style = page.slice(page.indexOf('<style>') + '<style>'.length, page.indexOf('</style>'))

// 把 <style> 拆成 { media, selector, body }：media 是所在 @media 的条件，没有就是 ''。
function rules(css) {
  const out = []
  const stack = []
  let media = ''
  let buf = ''
  let current = null
  for (const ch of css) {
    if (ch === '{') {
      const head = buf.trim()
      buf = ''
      if (head.startsWith('@media')) { stack.push('media'); media = head.slice(6).trim(); continue }
      current = { media, selector: head, body: '' }
      stack.push('rule')
      continue
    }
    if (ch === '}') {
      const kind = stack.pop()
      if (kind === 'rule') { out.push(current); current = null }
      else media = ''
      buf = ''
      continue
    }
    if (current) current.body += ch
    else buf += ch
  }
  return out
}

const all = rules(style)
const bodyOf = (selector, media) => {
  const hit = all.filter((r) => r.selector === selector && r.media === media)
  assert.ok(hit.length > 0, selector + ' 在 ' + (media || '基础样式') + ' 里至少要有一条')
  return hit.map((r) => r.body).join(';')
}

test('面板宽度走 --panel-w，三段断点各一个值', () => {
  assert.match(bodyOf(':root', ''), /--panel-w:360px/, '基础样式里 --panel-w 是 360px')
  assert.match(bodyOf(':root', '(min-width:600px) and (max-width:900px)'), /--panel-w:min\(360px,50vw\)/)
  assert.match(bodyOf(':root', '(width < 600px)'), /--panel-w:min\(360px,88vw\)/)
})

test('面板和收起状态都用 --panel-w', () => {
  assert.match(bodyOf('#panel', ''), /width:var\(--panel-w\)/)
  assert.match(bodyOf('body.panel-off #panel', ''), /margin-right:calc\(var\(--panel-w\) \* -1\)/)
})

test('旧的 900px 浮层规则已经没有了', () => {
  assert.equal(all.filter((r) => r.media === '(max-width:900px)').length, 0, '不该再有 @media (max-width:900px)')
})

test('600px 以下才是抽屉，抽屉打开时隐藏舞台浮层', () => {
  const drawer = '(width < 600px)'
  assert.match(bodyOf('#panel', drawer), /position:absolute/)
  assert.match(bodyOf('#panel', drawer), /right:0/)
  assert.match(bodyOf('body.panel-off #panel', drawer), /margin-right:0/)
  assert.match(bodyOf('body.panel-off #panel', drawer), /transform:translateX\(100%\)/)
  assert.match(bodyOf('#toggle', drawer), /z-index:6/)
  assert.match(bodyOf('body:not(.panel-off) :is(#hud,#walkControls,#bubble,#feibiBubble)', drawer), /display:none/)
})

// 600–900px 段：面板必须留在正常文档流里推挤舞台，不能被改回浮层/抽屉。
// 该媒体查询里目前没有任何 #panel 规则，所以「没有规则」时这条断言同样要通过。
test('600–900px 面板留在文档流，不设 position/transform', () => {
  const push = '(min-width:600px) and (max-width:900px)'
  const targets = ['#panel', 'body.panel-off #panel']
  const outOfFlow = /(^|;)\s*(position|transform)\s*:/i
  const offenders = []
  for (const r of all) {
    if (r.media.replace(/\s+/g, ' ') !== push) continue
    const hit = r.selector.split(',').map((s) => s.trim()).some((s) => targets.includes(s))
    if (hit && outOfFlow.test(r.body)) offenders.push(r.selector + ' { ' + r.body + ' }')
  }
  assert.deepEqual(offenders, [], '600–900px 段的面板不能被移出文档流（不得设 position/transform）')
})

test('600–900px 面板打开时按钮收紧', () => {
  const body = bodyOf('body:not(.panel-off) #btns button', '(min-width:600px) and (max-width:900px)')
  assert.match(body, /font-size:11px/)
  assert.match(body, /padding:4px 5px/)
  assert.match(bodyOf('body:not(.panel-off) #btns a.btn', '(min-width:600px) and (max-width:900px)'), /font-size:11px/)
})

// 面板打开时 toggle 会随舞台收窄，可能压住 HUD 的时钟；600–900px 段把它固定到视口右上。
test('600–900px 面板打开时 toggle 固定到视口右上角', () => {
  const push = '(min-width:600px) and (max-width:900px)'
  const body = bodyOf('body:not(.panel-off) #toggle', push)
  assert.match(body, /position:fixed/)
  assert.match(body, /right:14px/)
  assert.match(body, /top:14px/)
  assert.match(body, /z-index:6/)
  const elsewhere = all.filter((r) => r.selector === 'body:not(.panel-off) #toggle' && r.media !== push)
  assert.deepEqual(elsewhere.map((r) => r.media), [], 'toggle 的固定定位只允许出现在 600–900px 段')
})

test('Activities 菜单开在 BGM 控件上方，不压住它', () => {
  assert.match(bodyOf('#goMenu', ''), /bottom:calc\(100% \+ 52px\)/)
})

test('BGM 控件挂在 #walkControls 里、排在 #btns 前面，不再固定定位', () => {
  assert.ok(!/wrap\.style\.cssText = '[^']*position:fixed/.test(main), 'BGM 控件不该再用 position:fixed')
  assert.match(main, /getElementById\('walkControls'\)/)
  assert.match(main, /walk\.insertBefore\(wrap,/)
  assert.match(main, /wrap\.style\.cssText = '[^']*pointer-events:auto/)
})