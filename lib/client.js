window.__ModuleLoader__.load({
  id: 'dsh-companion-room',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useState } = React
    const API = '/api/dsh-companion-room/settings'
    const css = `
      .xq-room-settings{display:grid;gap:16px;line-height:1.55}
      .xq-room-settings h2,.xq-room-settings h3,.xq-room-settings p{margin:0}
      .xq-room-settings header,.xq-room-card{display:grid;gap:10px}
      .xq-room-card{padding:16px;border:1px solid color-mix(in srgb,currentColor 22%,transparent);border-radius:12px}
      .xq-room-grid{display:grid;gap:10px 16px;grid-template-columns:repeat(auto-fit,minmax(215px,1fr))}
      .xq-room-field{display:grid;gap:5px}
      .xq-room-check{display:flex;gap:9px;align-items:center;min-height:35px}
      .xq-room-input{width:100%;font:inherit;color:inherit;background:transparent;border:1px solid color-mix(in srgb,currentColor 32%,transparent);border-radius:6px;padding:6px 8px}
      .xq-room-input option{color:CanvasText;background:Canvas}
      .xq-room-actions{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
      .xq-room-actions button,.xq-room-actions a{font:inherit;padding:5px 12px;border-radius:6px;border:1px solid color-mix(in srgb,currentColor 35%,transparent);color:inherit;background:transparent;text-decoration:none;cursor:pointer}
      .xq-room-actions button[type=submit]{color:white;background:#3a69b5;border-color:#3a69b5}
      .xq-room-actions button:disabled{opacity:.55;cursor:default}
      .xq-room-dim{opacity:.78;font-size:.92em}
      .xq-room-agenda{margin:6px 0;padding:0 0 0 1.3em}
      .xq-room-agenda li{margin:5px 0}
    `

    async function api(body) {
      const res = await fetch(API, body === undefined ? { credentials: 'same-origin' } : {
        credentials: 'same-origin', method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) throw new Error(data?.message || '暂时连不上小屋设置。')
      return data
    }

    function Field({ field, value, setValue }) {
      const id = 'xq-room-setting-' + field.key
      if (field.type === 'check') {
        return h('label', { className: 'xq-room-check', htmlFor: id },
          h('input', { id, type: 'checkbox', checked: value === true, onChange: (e) => setValue(e.target.checked) }), field.label)
      }
      const props = { id, className: 'xq-room-input', value: value ?? '', onChange: (e) => setValue(
        field.type === 'number' && e.target.value !== '' ? Number(e.target.value) : e.target.value) }
      const input = field.type === 'select'
        ? h('select', props, field.options.map(([key, label]) => h('option', { key, value: key }, label)))
        : h('input', { ...props, required: true, type: field.type,
          ...(field.type === 'number' ? { min: field.min, max: field.max, step: 1 } : {}),
          ...(field.type === 'text' ? { maxLength: field.max } : {}) })
      return h('label', { className: 'xq-room-field', htmlFor: id }, field.label, input)
    }

    function Day({ plan, label, date, open }) {
      return h('details', { open: open || undefined },
        h('summary', null, label + ' · ' + date + (plan?.title ? ' · ' + plan.title : '')),
        plan?.items?.length
          ? h('ol', { className: 'xq-room-agenda' }, plan.items.map((item) => h('li', { key: item.start + ':' + item.activity },
            h('strong', null, item.start + '–' + item.end + ' ' + item.activity),
            item.location ? ' · ' + item.location : '',
            item.detail ? h('div', { className: 'xq-room-dim' }, item.detail) : null)))
          : h('p', { className: 'xq-room-dim' }, '当天还没有计划。'))
    }

    function Panel() {
      const [view, setView] = useState(null)
      const [form, setForm] = useState({})
      const [message, setMessage] = useState('')
      const [busy, setBusy] = useState(false)
      const show = (data) => { setView(data); setForm(data.config) }
      useEffect(() => {
        let mounted = true
        api().then((data) => { if (mounted) show(data) }).catch((e) => { if (mounted) setMessage(e.message) })
        return () => { mounted = false }
      }, [])
      const reload = async () => {
        try {
          const data = await api()
          if (view) setView({ ...data, config: view.config })
          else show(data)
          setMessage('')
        } catch (e) { setMessage(e.message) }
      }
      if (!view) return h('section', { className: 'xq-room-settings' },
        h('h2', null, '角色小屋'), h('p', { role: 'status' }, message || '正在读取小屋设置…'),
        message ? h('div', { className: 'xq-room-actions' }, h('button', { type: 'button', onClick: reload }, '重试')) : null)
      const changed = Object.fromEntries(Object.entries(form).filter(([key, value]) => value !== view.config[key]))
      const save = async (e) => {
        e.preventDefault()
        setBusy(true)
        try { show(await api(changed)); setMessage('已保存。') }
        catch (err) { setMessage(err.message) }
        finally { setBusy(false) }
      }
      const status = view.status
      return h('section', { className: 'xq-room-settings' },
        h('header', null,
          h('h2', null, status.displayName + '的小屋'),
          status.activity ? h('p', null, '此刻 · ' + status.activity) : null,
          status.career ? h('p', { className: 'xq-room-dim' }, status.career) : null,
          h('div', { className: 'xq-room-actions' },
            status.localUrl ? h('a', { href: status.localUrl, target: '_blank', rel: 'noopener noreferrer' }, '打开小屋') : null,
            h('button', { type: 'button', onClick: reload }, '刷新状态'))),
        h('section', { className: 'xq-room-card' },
          h('h3', null, '每天的行程'),
          h('p', { className: 'xq-room-dim' }, !status.workspaceBound ? '请先打开小屋并绑定 DSH 工作区。' : view.agenda.enabled ? '已开启睡前拟定计划。也可以在绑定会话里让角色用 room_plan 修改安排。' : '开启「睡前拟计划，并按计划活动」后，小屋会按作息拟定行程。'),
          h('p', { className: 'xq-room-dim' }, '凌晨睡觉时，睡前写的是同一天起床后的行程。上班、睡觉和临时指令会先执行。'),
          h(Day, { plan: view.agenda.today, date: view.agenda.todayDate, label: '今天', open: true }),
          h(Day, { plan: view.agenda.tomorrow, date: view.agenda.tomorrowDate, label: '明天' })),
        h('form', { className: 'xq-room-settings', onSubmit: save },
          view.fields.map(([label, fields]) => h('section', { className: 'xq-room-card', key: label },
            h('h3', null, label),
            h('div', { className: 'xq-room-grid' }, fields.map((field) => h(Field, { key: field.key, field, value: form[field.key],
              setValue: (value) => setForm((old) => ({ ...old, [field.key]: value })) }))),
            label === '连接' ? h('p', { className: 'xq-room-dim' }, status.restartRequired ? '连接设置已保存，下次重开 DSH 时生效。' : '修改端口后需重开 DSH。') : null,
            null)),
          h('div', { className: 'xq-room-actions' },
            h('button', { type: 'submit', disabled: busy || !Object.keys(changed).length }, busy ? '保存中…' : '保存设置'),
            h('span', { role: 'status' }, message))))
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.effect(() => {
          const style = document.createElement('style')
          style.textContent = css
          document.head.appendChild(style)
          return () => style.remove()
        }, '大肥鱼的小屋设置样式')
        ctx.slots.inject('settings.section', () => ctx.slots.register(
          { name: 'settings.section', id: 'companion-room', order: 44, label: () => '角色小屋' }, () => h(Panel)))
      },
    }
  },
})
