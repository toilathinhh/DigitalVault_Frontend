// Đọc dữ liệu gửi lên trong mock: JSON hoặc multipart. Node (Vitest) không đọc được File của jsdom bằng
// request.formData() → tự tách phần multipart từ text.
export function parseMultipart(text, contentType) {
  const boundary = /boundary=(.+)$/.exec(contentType || '')?.[1]
  const fields = {}
  if (!boundary) return fields
  for (const part of text.split(`--${boundary}`)) {
    const [rawHead, ...rest] = part.split('\r\n\r\n')
    const name = /name="([^"]+)"/.exec(rawHead || '')?.[1]
    if (!name) continue
    const body = rest.join('\r\n\r\n').replace(/\r\n$/, '')
    const filename = /filename="([^"]*)"/.exec(rawHead)?.[1]
    fields[name] = filename === undefined
      ? body
      : { name: filename, type: /Content-Type:\s*(.+)/i.exec(rawHead)?.[1]?.trim() ?? '', size: body.length }
  }
  return fields
}

/** POST …/conversation/messages: JSON { content } hoặc multipart (content, file) như BE. */
export async function readMessageInput(request) {
  if (!(request.headers.get('content-type') || '').includes('multipart')) {
    const body = await request.json().catch(() => ({}))
    return { content: String(body?.content ?? '').trim(), file: null }
  }
  const copy = request.clone()
  try {
    const form = await request.formData()
    return { content: String(form.get('content') ?? '').trim(), file: form.get('file') }
  } catch {
    const fields = parseMultipart(await copy.text(), request.headers.get('content-type'))
    return { content: String(fields.content ?? '').trim(), file: fields.file ?? null }
  }
}

/** ConversationAttachmentDto cho tệp gửi kèm trong mock. */
export const mockAttachment = (documentId, file) => (file
  ? {
    documentId, fileName: file.name || 'tep-dinh-kem', contentType: file.type || 'application/octet-stream',
    sizeBytes: file.size ?? 0, sha256: 'cd'.repeat(32),
  }
  : null)
