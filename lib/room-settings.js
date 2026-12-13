const API = '/api/dsh-companion-room/settings'
const FIELDS = [
  ['小屋与角色', [
    { key: 'on', label: '运行小屋作息', type: 'check' },
    { key: 'lighting', label: '小屋光照', type: 'select', options: [['auto', '跟随时间'], ['day', '白天'], ['night', '赛博夜景']] },
    { key: 'cat', label: '启用小猫', type: 'check' },
    { key: 'catName', label: '小猫名字', type: 'text', max: 20 },
  ]],
  ['作息与日程', [
    { key: 'bedtime', label: '睡觉时间', type: 'time' },
    { key: 'wakeup', label: '起床时间', type: 'time' },
    { key: 'followDailyPlan', label: '睡前拟计划，并按计划活动', type: 'check' },
    { key: 'planLeadMin', label: '提前多久拟计划（分钟）', type: 'number', min: 5, max: 180 },
  ]],
  ['心声与主动消息', [
    { key: 'thinkEveryMin', label: '心声间隔（分钟）', type: 'number', min: 1, max: 1440 },
    { key: 'maxThoughtsPerDay', label: '每天最多写几次心声', type: 'number', min: 0, max: 1440 },
    { key: 'proactivePerDay', label: '每天最多主动找几次', type: 'number', min: 0, max: 200 },
    { key: 'proactiveGapMin', label: '主动消息间隔（分钟）', type: 'number', min: 1, max: 1440 },
    { key: 'quietStart', label: '勿扰开始', type: 'time' },
    { key: 'quietEnd', label: '勿扰结束', type: 'time' },
  ]],
  ['连接', [
    { key: 'port', label: '小屋端口', type: 'number', min: 1, max: 65535 },
  ]],
]
const byKey = new Map(FIELDS.flatMap(([, fields]) => fields.map((field) => [field.key, field])))
const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/

export function validateRoomSettings(input, config) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: '设置格式无效。' }
  const values = {}
  for (const [key, raw] of Object.entries(input)) {
    const field = byKey.get(key)
    if (!field) return { error: '这项设置无法从这里修改。' }
    let valid = false
    let value = raw
    if (field.type === 'check') valid = typeof raw === 'boolean'
    else if (field.type === 'time') valid = typeof raw === 'string' && clock.test(raw)
    else if (field.type === 'select') valid = field.options.some(([option]) => option === raw)
    else if (field.type === 'number') valid = Number.isInteger(raw) && raw >= field.min && raw <= field.max
    else if (field.type === 'text' && typeof raw === 'string') {
      value = raw.trim()
      valid = value.length > 0 && value.length <= field.max && !/[\u0000-\u001f\u007f]/.test(value)
    }
    if (!valid) return { error: field.label + '的值无效。' }
    values[key] = value
  }
  if ((values.bedtime ?? config.bedtime) === (values.wakeup ?? config.wakeup)) return { error: '睡觉和起床时间要分开。' }
  return { values }
}

function sameOrigin(req) {
  if (req.headers['sec-fetch-site'] === 'cross-site') return false
  try {
    const origin = new URL(req.headers.origin)
    return ['http:', 'https:'].includes(origin.protocol) && origin.host === req.headers.host
  } catch { return false }
}

export function mountRoomSettings(ctx, { config, save, status, agenda }) {
  let server
  try { server = ctx.get('webServer') } catch {}
  if (!server || typeof ctx.effect !== 'function') return
  const data = () => {
    const current = config()
    return { fields: FIELDS, config: Object.fromEntries([...byKey.keys()].map((key) => [key, current[key]])),
      status: status(), agenda: agenda() }
  }
  ctx.effect(() => server.register({
    kind: 'prefix', path: API,
    async handler(req, res) {
      const reply = (code, body) => {
        res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        res.end(JSON.stringify(body))
      }
      if ((req.url || '').split('?')[0] !== API) return reply(404, { message: '设置页面不存在。' })
      const address = req.socket?.remoteAddress
      let rejection
      try { rejection = ctx.get('connection')?.requestRejection?.(req) } catch {}
      if (rejection === 401 || rejection === 403 || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address)) {
        return reply(403, { message: '请在运行 DSH 的电脑上打开小屋设置。' })
      }
      if (req.method === 'GET') return reply(200, data())
      if (req.method !== 'POST') return reply(405, { message: '设置请求无效。' })
      if (!sameOrigin(req) || !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
        return reply(403, { message: '请在 DSH 的小屋设置页保存。' })
      }
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 8192) return reply(413, { message: '设置太长。' })
      }
      let input
      try { input = JSON.parse(body) } catch { return reply(400, { message: '设置格式无效。' }) }
      const { values, error } = validateRoomSettings(input, config())
      if (error) return reply(400, { message: error })
      try { save(values) } catch { return reply(500, { message: '小屋设置保存失败，请重试。' }) }
      return reply(200, data())
    },
  }), '小屋设置')
}
