export async function readLocalRoomJson(req, { denied, tooLong, invalid, limit = 4096 }) {
  const host = req.headers.host || ''
  const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
    && /^(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(host)
  if (!local || req.headers.origin !== `http://${host}` || !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
    return { error: { status: 403, message: denied } }
  }
  let body = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    body += chunk
    if (body.length > limit) return { error: { status: 413, message: tooLong } }
  }
  try { return { input: JSON.parse(body) } }
  catch { return { error: { status: 400, message: invalid } } }
}
