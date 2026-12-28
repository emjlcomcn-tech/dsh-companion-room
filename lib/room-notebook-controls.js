(() => {
  const panel = document.getElementById('roomNotebook')
  if (!panel || !['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)) return
  const list = document.getElementById('notebookEntries')
  const form = document.getElementById('notebookForm')
  const field = document.getElementById('notebookText')
  const feedback = document.getElementById('notebookFeedback')
  const reply = document.getElementById('notebookReply')
  const heading = panel.querySelector('summary')
  const cancel = document.getElementById('notebookCancelReply')
  const send = form.querySelector('button[type="submit"]')
  let cache = '', generation = 0, replyTo = '', token = '', busy = false

  async function request(data) {
    const response = await fetch('/api/room-notebook', { method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ workspaceId: panel.dataset.workspaceId, ...data }),
    })
    const body = await response.json()
    if (!response.ok) throw Error(body.message)
    return body
  }

  function clearReply() {
    replyTo = ''
    reply.textContent = ''
    cancel.hidden = true
  }

  function render(entries) {
    const key = JSON.stringify(entries)
    if (key === cache) return
    cache = key
    const author = panel.dataset.residentName || '住户'
    const nodes = entries.map(entry => {
      const item = document.createElement('li')
      const meta = document.createElement('small')
      const time = new Date(entry.at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
      const to = entries.find(note => note.id === entry.replyTo)
      const status = entry.by === 'owner' ? ` · ${entry.readAt ? '已读' : '未读'}` : ''
      meta.textContent = `${entry.by === 'owner' ? '你' : author} · ${time}${status}`
      const body = document.createElement('p')
      body.textContent = entry.text
      item.append(meta)
      if (to) {
        const quote = document.createElement('blockquote')
        quote.textContent = to.text
        item.append(quote)
      }
      item.append(body)
      if (entry.by === 'resident') {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = '回这条'
        button.addEventListener('click', () => {
          replyTo = entry.id
          reply.textContent = '回复 ' + author
          cancel.hidden = false
          token = ''
          field.focus()
        })
        item.append(button)
      }
      return item
    })
    list.replaceChildren(...nodes)
    document.getElementById('notebookEmpty').hidden = !!nodes.length
  }

  async function refresh() {
    if (panel.hidden || !panel.open || document.hidden || busy) return
    const version = generation
    try {
      const result = await request({ operation: 'list' })
      if (version === generation) render(result.entries)
    } catch (error) {
      if (version === generation) feedback.textContent = error.message || '暂时打不开留言簿。'
    }
  }

  function selectResidence() {
    generation++
    cache = ''
    token = ''
    field.value = ''
    clearReply()
    list.replaceChildren()
    feedback.textContent = ''
    heading.textContent = panel.dataset.residentName ? `和${panel.dataset.residentName}的留言簿` : '小屋留言簿'
    void refresh()
  }
  new MutationObserver(selectResidence).observe(panel, { attributes: true, attributeFilter: ['data-workspace-id', 'data-resident-name'] })
  panel.hidden = false
  panel.addEventListener('toggle', refresh)
  cancel.addEventListener('click', () => { clearReply(); token = '' })
  field.addEventListener('input', () => { token = '' })
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (busy) return
    const text = field.value.trim(), version = generation
    if (!text) return
    busy = true
    send.disabled = true
    field.disabled = true
    token ||= crypto.randomUUID()
    try {
      const result = await request({ operation: 'write', text, replyTo, token })
      if (version !== generation) return
      field.value = ''
      token = ''
      clearReply()
      feedback.textContent = result.message
    } catch (error) {
      if (version === generation) feedback.textContent = error.message || '留言暂时送不出去。'
    } finally {
      busy = false
      send.disabled = false
      field.disabled = false
      void refresh()
    }
  })
  setInterval(refresh, 6000)
})()
