import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('../', import.meta.url))
await build({ absWorkingDir: root, entryPoints: ['src/main.js'], bundle: true, format: 'esm', minify: true,
  legalComments: 'eof', outfile: 'lib/life-room3d.js' })

// 页面：src/page.html 加上内联的 src/i18n.js（中英界面切换）
const page = await readFile(new URL('../src/page.html', import.meta.url), 'utf8')
const i18n = await readFile(new URL('../src/i18n.js', import.meta.url), 'utf8')
if (i18n.includes('</script')) throw new Error('src/i18n.js must not contain </script')
const anchor = '<meta charset="utf-8">'
const at = page.indexOf(anchor)
if (at < 0 || page.indexOf(anchor, at + 1) > -1) throw new Error(`expected exactly one ${anchor}`)
await writeFile(new URL('../lib/life-room3d.html', import.meta.url),
  page.slice(0, at + anchor.length) + `<script>\r\n${i18n}</script>` + page.slice(at + anchor.length))

// 设置页：lib/setup.html 是手写文件，这里只把它 <head> 里的语言字典换成最新的 src/i18n.js。
// 字典用成对标记包住，重复构建不会叠加；找不到标记就报错，免得设置页的字典悄悄过期。
const BEGIN = '<!--TA-I18N-BEGIN-->', END = '<!--TA-I18N-END-->'
const setupFile = new URL('../lib/setup.html', import.meta.url)
let setup = await readFile(setupFile, 'utf8')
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
const sat = setup.indexOf(anchor)
if (sat < 0 || setup.indexOf(anchor, sat + 1) > -1) throw new Error(`lib/setup.html: expected exactly one ${anchor}`)
await writeFile(setupFile, setup.slice(0, sat + anchor.length) + BEGIN + `<script>\r\n${i18n}</script>` + END + setup.slice(sat + anchor.length))
