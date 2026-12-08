import { USE_MOCK } from '../utils/env'
import { getAccessToken } from '../utils/tokenStorage'

// Kết nối SignalR cho trao đổi trong hồ sơ. BE phát `MessageReceived` và `MessagesRead`.
// SignalR chỉ THÔNG BÁO; gửi tin / tải lịch sử vẫn dùng REST (conversationApi). Hỏng kết nối → chat tự hỏi lại định kỳ.
const HUB_PATH = '/hubs/handover-conversation'

// Rewrite của Vercel không chuyển tiếp WebSocket → bản production nối thẳng tới BE; dev đi qua Vite proxy.
export const HUB_URL = import.meta.env.VITE_HUB_URL
  || (import.meta.env.PROD ? `https://digitalvault-api-latest-1.onrender.com${HUB_PATH}` : HUB_PATH)

// Swagger không mô tả sự kiện hub → nhận cả dạng (caseId, payload) lẫn một object { caseId, ... }.
function unpack(args) {
  const first = args[0]
  if (typeof first === 'number') return { caseId: first, payload: args[1] }
  return { caseId: first?.caseId, payload: first?.message ?? first }
}

/**
 * Nghe sự kiện của một hồ sơ. Trả về hàm ngắt kết nối. Chế độ mock thì không kết nối.
 * @param {number} caseId
 * @param {{ onMessage: Function, onRead: Function, onStale: Function, onLiveChange: (live: boolean) => void }} handlers
 */
export function subscribeConversation(caseId, { onMessage, onRead, onStale, onLiveChange }) {
  if (USE_MOCK) return () => {}
  let connection = null
  let stopped = false
  const isThisCase = (id) => id == null || Number(id) === Number(caseId)

  const join = async () => {
    await connection.invoke('JoinCase', Number(caseId))
    if (stopped) return
    onLiveChange(true)
    onStale() // bù tin đến trong lúc chưa vào nhóm
  }

  const start = async () => {
    // Tải thư viện khi cần để không phình gói chính.
    const signalR = await import('@microsoft/signalr')
    if (stopped) return
    connection = new signalR.HubConnectionBuilder()
      // Xác thực bằng token, không dùng cookie → không cần CORS credentials.
      .withUrl(HUB_URL, { accessTokenFactory: () => getAccessToken() ?? '', withCredentials: false })
      .withAutomaticReconnect()
      .configureLogging(signalR.LogLevel.Warning)
      .build()

    connection.on('MessageReceived', (...args) => {
      const { caseId: id, payload } = unpack(args)
      if (!isThisCase(id)) return
      if (payload?.messageId != null) onMessage(payload)
      else onStale()
    })
    connection.on('MessagesRead', (...args) => {
      const { caseId: id, payload } = unpack(args)
      if (isThisCase(id) && payload) onRead(payload)
    })
    connection.onreconnecting(() => onLiveChange(false))
    connection.onreconnected(() => { join().catch(() => onLiveChange(false)) })
    connection.onclose(() => onLiveChange(false))

    await connection.start()
    if (stopped) {
      await connection.stop()
      return
    }
    await join()
  }

  start().catch(() => { if (!stopped) onLiveChange(false) })

  return () => {
    stopped = true
    connection?.stop().catch(() => {})
  }
}
