import axiosClient from './axiosClient'

// Trao đổi trong hồ sơ bàn giao — tag HandoverCases (swagger BE /api/v1). Dùng chung cho Executor và Legal.
// Người tham gia: Người thi hành ↔ Người thẩm định. BE trả tin MỚI NHẤT trước.

/** GET /handover-cases/{id}/conversation/messages → ConversationMessageDtoPagedResult */
export async function listMessages(caseId, { page = 1, pageSize = 20 } = {}) {
  const res = await axiosClient.get(`/handover-cases/${caseId}/conversation/messages`, {
    params: { Page: page, PageSize: pageSize },
  })
  return res.data
}

/**
 * POST /handover-cases/{id}/conversation/messages → 201 ConversationMessageDto.
 * Chỉ chữ → JSON { content }; có tệp → multipart (content, file). Lỗi: 409 CONVERSATION_READ_ONLY, 413, 415, 429.
 */
export async function sendMessage(caseId, content, file) {
  let body = { content }
  if (file) {
    body = new FormData()
    if (content) body.append('content', content)
    body.append('file', file)
  }
  const res = await axiosClient.post(`/handover-cases/${caseId}/conversation/messages`, body)
  return res.data
}

/** POST /handover-cases/{id}/conversation/read → MarkConversationReadResultDto { markedCount, readAt } */
export async function markConversationRead(caseId) {
  const res = await axiosClient.post(`/handover-cases/${caseId}/conversation/read`)
  return res.data
}
