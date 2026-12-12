// 构建产物新鲜度：lib/ 里跟踪的三个生成物必须等于 src/ 的全新构建。
// 合并冲突或手改之后可能提交过期产物，而插件会照着 lib/ 跑——这里把 lib/ 钉死在 src/ 上。
// 全部在内存里生成，绝不写入 lib/。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('../', import.meta.url))
const src = (name) => new URL(`../src/${name}`, import.meta.url)
const lib = (name) => new URL(`../lib/${name}`, import.meta.url)

// 与 scripts/build.mjs 保持一致的锚点与标记
const ANCHOR = '<meta charset="utf-8">'
const BEGIN = '<!--TA-I18N-BEGIN-->'
const END = '<!--TA-I18N-END-->'

// 只出现一次，否则构建脚本会报错（这里同样报错，避免拿错锚点做比较）
function anchorAt(text, label) {
  const at = text.indexOf(ANCHOR)
  if (at < 0 || text.indexOf(ANCHOR, at + 1) > -1) throw new Error(`${label}: expected exactly one ${ANCHOR}`)
  return at
}

// Windows 下 git core.autocrlf=true 会把工作树里的文本产物转成 CRLF，而 esbuild 内存产物是 LF；
// 统一按 LF 归一化后再逐字节比较，避免换行符误报，同时仍精确拦截任何内容漂移。
const normalizeLf = (buf) => Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8')

function assertSameBytes(fresh, committed, label) {
  const a = normalizeLf(fresh)
  const b = normalizeLf(committed)
  if (Buffer.compare(a, b) === 0) return
  const n = Math.min(a.length, b.length)
  let i = 0
  while (i < n && a[i] === b[i]) i++
  const around = (buf) => JSON.stringify(buf.subarray(Math.max(0, i - 60), i + 60).toString('utf8'))
  assert.fail(
    `${label} 与 src/ 的全新构建不一致（按 LF 归一化后逐字节比较）\n` +
    `  全新构建 ${a.length} 字节 / 仓库文件 ${b.length} 字节，首个差异在偏移 ${i}\n` +
    `  全新构建: ${around(a)}\n` +
    `  仓库文件: ${around(b)}\n` +
    `  请重新运行 npm run build 并提交 lib/`,
  )
}

test('lib/ 的三个构建产物等于 src/ 的全新构建（不写入 lib/）', async () => {
  const i18n = await readFile(src('i18n.js'), 'utf8')
  if (i18n.includes('</script')) throw new Error('src/i18n.js must not contain </script')

  // 1) lib/life-room3d.js：esbuild 以 write:false 在内存里打包，参数照 scripts/build.mjs
  const bundled = await build({
    absWorkingDir: root,
    entryPoints: ['src/main.js'],
    bundle: true,
    format: 'esm',
    minify: true,
    legalComments: 'eof',
    outfile: 'lib/life-room3d.js',
    write: false,
  })
  assert.equal(bundled.outputFiles.length, 1)
  assertSameBytes(
    Buffer.from(bundled.outputFiles[0].contents),
    await readFile(lib('life-room3d.js')),
    'lib/life-room3d.js',
  )

  // 2) lib/life-room3d.html：src/i18n.js 内联进 src/page.html 的 <meta charset="utf-8"> 之后
  const page = await readFile(src('page.html'), 'utf8')
  const at = anchorAt(page, 'src/page.html')
  const freshPage = page.slice(0, at + ANCHOR.length) + `<script>\r\n${i18n}</script>` + page.slice(at + ANCHOR.length)
  assertSameBytes(
    Buffer.from(freshPage, 'utf8'),
    await readFile(lib('life-room3d.html')),
    'lib/life-room3d.html',
  )

  // 3) lib/setup.html：手写文件，只把 TA-I18N 标记之间的字典换成最新的 src/i18n.js（重复构建不叠加）
  const committedSetup = await readFile(lib('setup.html'), 'utf8')
  let setup = committedSetup
  let removed = 0
  for (;;) {
    const a = setup.indexOf(BEGIN)
    if (a < 0) break
    const b = setup.indexOf(END, a)
    if (b < 0) throw new Error('lib/setup.html: TA-I18N block not closed')
    setup = setup.slice(0, a) + setup.slice(b + END.length)
    removed++
  }
  if (!removed) throw new Error('lib/setup.html: expected a TA-I18N block')
  const sat = anchorAt(setup, 'lib/setup.html')
  const freshSetup = setup.slice(0, sat + ANCHOR.length) + BEGIN + `<script>\r\n${i18n}</script>` + END + setup.slice(sat + ANCHOR.length)
  assertSameBytes(
    Buffer.from(freshSetup, 'utf8'),
    await readFile(lib('setup.html')),
    'lib/setup.html',
  )
})
