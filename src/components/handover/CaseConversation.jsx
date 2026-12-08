import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Download, MessagesSquare, Paperclip, RotateCcw, Send, X } from 'lucide-react'
import * as conversationApi from '../../callapi/conversationApi'
import { subscribeConversation } from '../../callapi/conversationHub'
import { useAuth } from '../../hooks/useAuth'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime, formatFileSize } from '../../utils/formatters'
import { CONVERSATION_MESSAGE_MAX, actorRoleLabel, canChatOnCase, chatClosedReason } from '../../utils/handoverStatus'
import { saveBlob } from '../../utils/saveBlob'
import Alert from '../common/Alert'
import '../../styles/handover.css'

const PAGE_SIZE = 20
const POLL_MS = 20000 // chưa nối được SignalR
const LIVE_POLL_MS = 60000 // đã nối SignalR → chỉ hỏi lại để dự phòng

/** Gộp tin mới vào danh sách (bỏ trùng theo messageId), sắp cũ → mới để hiển thị như khung chat. */
function mergeMessages(current, incoming) {
  const byId = new Map(current.map((m) => [m.messageId, m]))
  incoming.forEach((m) => byId.set(m.messageId, m))
  return [...byId.values()].sort((a, b) => new Date(a.sentAt) - new Date(b.sentAt) || a.messageId - b.messageId)
}

/**
 * Trao đổi trong hồ sơ bàn giao giữa Người thi hành và Người thẩm định (dùng chung cho cổng Executor / Legal).
 * Gửi được từ khi hồ sơ gửi thẩm định tới trước khi kết thúc (`canChatOnCase`); trạng thái khác chỉ xem lại.
 * Tin mới đến tức thì qua SignalR; vẫn hỏi lại định kỳ khi tab đang mở để dự phòng lúc mất kết nối.
 * `active` = khung đang được xem: chỉ khi đó mới đánh dấu đã đọc, cuộn xuống tin mới và đặt con trỏ vào ô nhập.
 * Khung đóng vẫn tự tải lại để báo số tin chưa đọc qua `onUnreadChange`.
 * @param {{ caseId: number, status: string, downloadAttachment: (documentId: number) => Promise<Blob>,
 *   active?: boolean, onUnreadChange?: (count: number) => void, onClose?: () => void, titleId?: string, title?: string }} props
 */
export default function CaseConversation({ caseId, status, downloadAttachment, active = true, onUnreadChange, onClose, titleId: titleIdProp, title = 'Trao đổi với người thẩm định' }) {
  const { user } = useAuth()
  const autoTitleId = useId()
  const titleId = titleIdProp ?? autoTitleId
  const inputRef = useRef(null)
  const inputId = useId()
  const listRef = useRef(null)
  const stickToBottom = useRef(true)
  const markingRead = useRef(false)

  const [messages, setMessages] = useState([])
  const [pagesLoaded, setPagesLoaded] = useState(0)
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [downloadingId, setDownloadingId] = useState(null)
  const [file, setFile] = useState(null)
  const [live, setLive] = useState(false)
  const fileRef = useRef(null)

  const canSend = canChatOnCase(status)
  const isMine = (m) => isMineStatic(m, user)

  /** Tải trang mới nhất (lần đầu, làm mới, tự cập nhật). */
  const loadLatest = useCallback(async () => {
    try {
      const res = await conversationApi.listMessages(caseId, { page: 1, pageSize: PAGE_SIZE })
      setMessages((cur) => mergeMessages(cur, res?.items ?? []))
      setTotalCount(res?.totalCount ?? 0)
      setPagesLoaded((p) => Math.max(p, 1))
      setError('')
    } catch (err) {
      setError(translateApiError(err))
    } finally {
      setLoading(false)
    }
  }, [caseId])

  useEffect(() => {
    const first = setTimeout(loadLatest, 0)
    return () => clearTimeout(first)
  }, [loadLatest])

  // Hỏi lại định kỳ khi tab đang hiển thị (thưa hơn khi đã có SignalR).
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') loadLatest()
    }, live ? LIVE_POLL_MS : POLL_MS)
    return () => clearInterval(timer)
  }, [loadLatest, live])

  // Nhận tin mới / trạng thái đã đọc tức thì.
  useEffect(() => subscribeConversation(caseId, {
    onMessage: (message) => setMessages((cur) => mergeMessages(cur, [message])),
    onRead: ({ readerId, readAt }) => {
      if (readerId === user?.userId) return
      setMessages((cur) => cur.map((m) => (isMineStatic(m, user) && !m.isRead ? { ...m, isRead: true, readAt } : m)))
    },
    onStale: loadLatest,
    onLiveChange: setLive,
  }), [caseId, user, loadLatest])

  const unreadCount = messages.filter((m) => !isMineStatic(m, user) && !m.isRead).length
  useEffect(() => {
    onUnreadChange?.(unreadCount)
  }, [unreadCount, onUnreadChange])

  // Đang xem khung mà có tin chưa đọc của bên kia → đánh dấu đã đọc (một lần cho mỗi lượt có tin mới).
  useEffect(() => {
    if (!active || unreadCount === 0 || markingRead.current) return
    markingRead.current = true
    conversationApi.markConversationRead(caseId)
      .then((res) => {
        const readAt = res?.readAt ?? new Date().toISOString()
        setMessages((cur) => cur.map((m) => (!isMineStatic(m, user) && !m.isRead ? { ...m, isRead: true, readAt } : m)))
      })
      .catch(() => { /* không chặn việc đọc tin; lần tải sau sẽ thử lại */ })
      .finally(() => { markingRead.current = false })
  }, [active, unreadCount, caseId, user])

  // Cuộn xuống tin mới nhất khi có tin mới (không cuộn khi vừa tải tin cũ hơn).
  const lastId = messages.at(-1)?.messageId
  useLayoutEffect(() => {
    const el = listRef.current
    if (el && active && stickToBottom.current) el.scrollTop = el.scrollHeight
  }, [lastId, active])

  // Vừa mở khung → về tin mới nhất và đặt con trỏ vào ô nhập (nếu được gửi).
  useLayoutEffect(() => {
    if (!active) return
    stickToBottom.current = true
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
    inputRef.current?.focus()
  }, [active])

  const onScroll = () => {
    const el = listRef.current
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
  }

  const hasOlder = pagesLoaded * PAGE_SIZE < totalCount

  const loadOlder = async () => {
    setLoadingOlder(true)
    stickToBottom.current = false
    try {
      const next = pagesLoaded + 1
      const res = await conversationApi.listMessages(caseId, { page: next, pageSize: PAGE_SIZE })
      setMessages((cur) => mergeMessages(cur, res?.items ?? []))
      setTotalCount(res?.totalCount ?? totalCount)
      setPagesLoaded(next)
      setError('')
    } catch (err) {
      setError(translateApiError(err))
    } finally {
      setLoadingOlder(false)
    }
  }

  const tooLong = draft.length > CONVERSATION_MESSAGE_MAX

  const send = async () => {
    const content = draft.trim()
    if ((!content && !file) || tooLong || sending) return
    setSending(true)
    setSendError('')
    try {
      const sent = await conversationApi.sendMessage(caseId, content, file)
      stickToBottom.current = true
      if (sent?.messageId != null) setMessages((cur) => mergeMessages(cur, [sent]))
      setTotalCount((t) => t + 1)
      setDraft('')
      setFile(null)
    } catch (err) {
      setSendError(translateApiError(err)) // giữ nguyên nội dung để gửi lại
    } finally {
      setSending(false)
    }
  }

  const onKeyDown = (e) => {
    // Enter gửi, Shift+Enter xuống dòng; bỏ qua khi đang gõ dấu tiếng Việt (IME đang ghép chữ).
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send()
    }
  }

  const download = async (attachment) => {
    setDownloadingId(attachment.documentId)
    setError('')
    try {
      saveBlob(await downloadAttachment(attachment.documentId), attachment.fileName)
    } catch (err) {
      setError(translateApiError(err))
    } finally {
      setDownloadingId(null)
    }
  }

  return (
    <section className="av-panel hc-chat" aria-labelledby={titleId}>
      <div className="hc-chat-head">
        <h2 id={titleId} className="ex-panel-title mb-0">{title}</h2>
        <div className="hc-chat-tools">
          <button
            type="button"
            className="av-ghost-btn is-sm"
            onClick={() => { stickToBottom.current = true; loadLatest() }}
            disabled={loading}
          >
            <RotateCcw size={14} aria-hidden="true" /> Làm mới
          </button>
          {onClose && (
            <button type="button" className="hc-icon-btn" onClick={onClose} aria-label="Đóng khung trao đổi">
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {error && <Alert>{error}</Alert>}

      <div className="hc-chat-list" ref={listRef} onScroll={onScroll}>
        {hasOlder && (
          <div className="text-center mb-2">
            <button type="button" className="av-ghost-btn is-sm" onClick={loadOlder} disabled={loadingOlder}>
              {loadingOlder ? 'Đang tải...' : 'Xem tin cũ hơn'}
            </button>
          </div>
        )}
        {loading && messages.length === 0 ? (
          <p className="av-muted mb-0" role="status">Đang tải tin nhắn...</p>
        ) : messages.length === 0 ? (
          <div className="hc-chat-empty">
            <MessagesSquare size={28} aria-hidden="true" />
            <p className="mb-0">Chưa có tin nhắn nào.</p>
          </div>
        ) : (
          <ol className="hc-chat-messages" aria-label="Tin nhắn" aria-live="polite">
            {messages.map((m) => {
              const mine = isMine(m)
              if (m.messageType === 'System') {
                return <li key={m.messageId} className="hc-msg-system">{m.content} · {formatDateTime(m.sentAt)}</li>
              }
              return (
                <li key={m.messageId} className={`hc-msg ${mine ? 'is-mine' : ''}`.trim()}>
                  <div className="hc-msg-meta">
                    {mine ? 'Bạn' : m.senderName}
                    {!mine && m.senderRole && <span> · {actorRoleLabel(m.senderRole)}</span>}
                  </div>
                  <div className="hc-bubble">
                    {m.content && <p className="hc-msg-text">{m.content}</p>}
                    {m.attachment && (
                      <button
                        type="button"
                        className="hc-attachment"
                        onClick={() => download(m.attachment)}
                        disabled={downloadingId === m.attachment.documentId}
                        aria-label={`Tải tệp ${m.attachment.fileName}`}
                      >
                        <Paperclip size={14} aria-hidden="true" />
                        <span className="hc-attachment-name">{m.attachment.fileName}</span>
                        {m.attachment.sizeBytes != null && <span className="av-muted">{formatFileSize(m.attachment.sizeBytes)}</span>}
                        <Download size={14} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <div className="hc-msg-time">
                    {formatDateTime(m.sentAt)}
                    {mine && m.isRead && ' · Đã xem'}
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </div>

      {canSend ? (
        <form
          className="hc-composer"
          aria-label="Gửi tin nhắn"
          onSubmit={(e) => { e.preventDefault(); send() }}
        >
          {sendError && <Alert>{sendError}</Alert>}
          <label htmlFor={inputId} className="visually-hidden">Nội dung tin nhắn</label>
          <textarea
            id={inputId}
            ref={inputRef}
            className="av-input hc-composer-input"
            rows={2}
            placeholder="Nhập tin nhắn... (Enter để gửi, Shift+Enter xuống dòng)"
            value={draft}
            onChange={(e) => { setDraft(e.target.value); if (sendError) setSendError('') }}
            onKeyDown={onKeyDown}
            disabled={sending}
            aria-invalid={tooLong || undefined}
          />
          {file && (
            <div className="hc-picked">
              <Paperclip size={14} aria-hidden="true" />
              <span className="hc-attachment-name">{file.name}</span>
              <span className="av-muted">{formatFileSize(file.size)}</span>
              <button type="button" className="hc-icon-btn" onClick={() => setFile(null)} aria-label={`Bỏ tệp ${file.name}`} disabled={sending}>
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          )}
          <input
            ref={fileRef}
            type="file"
            className="visually-hidden"
            aria-label="Chọn tệp đính kèm"
            tabIndex={-1}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null)
              if (sendError) setSendError('')
              e.target.value = '' // chọn lại cùng tệp vẫn nhận
            }}
          />
          <div className="hc-composer-foot">
            <button type="button" className="hc-icon-btn" onClick={() => fileRef.current?.click()} aria-label="Đính kèm tệp" title="Đính kèm tệp" disabled={sending}>
              <Paperclip size={18} aria-hidden="true" />
            </button>
            <span className={`ex-counter m-0 ${tooLong ? 'text-danger' : ''}`.trim()}>
              {draft.length}/{CONVERSATION_MESSAGE_MAX}
            </span>
            <button type="submit" className="av-btn is-sm" disabled={sending || (!draft.trim() && !file) || tooLong}>
              <Send size={14} aria-hidden="true" /> {sending ? 'Đang gửi...' : 'Gửi'}
            </button>
          </div>
        </form>
      ) : (
        <p className="av-muted fs-14 mb-0 hc-readonly">{chatClosedReason(status)}</p>
      )}
    </section>
  )
}

function isMineStatic(m, user) {
  return user?.userId != null && m.senderId === user.userId
}
