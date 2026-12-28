(() => {
  const list = document.getElementById('connectionDetails')
  const form = document.getElementById('agreementForm')
  const feedback = document.getElementById('agreementFeedback')
  let selected
  let pending = false

  async function change(target, operation, startsAt) {
    if (pending) return
    pending = true
    feedback.textContent = '正在保存……'
    try {
      const response = await fetch('/api/room-agreement', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...target, operation, startsAt }),
      })
      feedback.textContent = (await response.json()).message
      if (response.ok) form.hidden = true
    } catch {
      feedback.textContent = '暂时连不上小屋，请稍后再试。'
    } finally {
      pending = false
    }
  }

  list.addEventListener('click', event => {
    const button = event.target.closest('button[data-agreement]')
    if (!button || pending) return
    const target = { id: button.dataset.id, workspaceId: button.dataset.workspace }
    if (button.dataset.agreement === 'suggest') {
      selected = target
      form.reset()
      form.hidden = false
      form.elements.startsAt.focus()
    } else if (window.confirm('取消这次约定？')) {
      change(target, 'cancel')
    }
  })

  form.addEventListener('submit', event => {
    event.preventDefault()
    const time = new Date(form.elements.startsAt.value)
    if (selected && Number.isFinite(time.valueOf())) change(selected, 'suggest', time.toISOString())
  })
  document.getElementById('closeAgreementForm').addEventListener('click', () => { form.hidden = true })
  document.getElementById('residentSelect')?.addEventListener('change', () => {
    form.hidden = true
    feedback.textContent = ''
  })
})()
