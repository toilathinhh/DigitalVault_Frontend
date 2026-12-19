import axiosClient from './axiosClient'

export const STEP_UP_UPDATED_EVENT = 'aeterna:step-up-updated'
const STEP_UP_STORAGE_KEY = 'aeterna.beneficiary.stepup'

export const ASSET_CATEGORY_LABELS = Object.freeze({
  BankAccount: 'Tài khoản ngân hàng',
  Cryptocurrency: 'Tài sản tiền mã hóa',
  EmailAccount: 'Tài khoản email',
  SocialMedia: 'Mạng xã hội',
  CloudStorage: 'Lưu trữ đám mây',
  Credential: 'Thông tin đăng nhập',
  Document: 'Giấy tờ & tài liệu',
  Other: 'Tài sản số khác',
})

export function formatCategoryLabel(category) {
  if (!category) return 'Tài sản số'
  return ASSET_CATEGORY_LABELS[category] || category
}

export function emitStepUpUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STEP_UP_UPDATED_EVENT))
  }
}

function readStoredValidUntil() {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null
    const raw = window.sessionStorage.getItem(STEP_UP_STORAGE_KEY)
    if (!raw) return null
    const expiresMs = Date.parse(raw)
    if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
      window.sessionStorage.removeItem(STEP_UP_STORAGE_KEY)
      return null
    }
    return raw
  } catch {
    return null
  }
}

export function saveStepUpValidUntil(validUntil) {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      if (validUntil) window.sessionStorage.setItem(STEP_UP_STORAGE_KEY, validUntil)
      else window.sessionStorage.removeItem(STEP_UP_STORAGE_KEY)
    }
  } catch {
    /* trình duyệt chặn storage */
  }
  emitStepUpUpdated()
}

export function clearStepUpSession() {
  saveStepUpValidUntil(null)
}

export function isStepUpRequiredError(err) {
  return Boolean(err?.code === 'STEP_UP_REQUIRED' || (err?.status === 403 && !err?.code))
}

/** Trạng thái phiên OTP 15 phút lưu trên session trình duyệt (đồng bộ theo `validUntil` BE trả ở /step-up/verify). */
export function getStepUpStatus(channelHint = '') {
  const validUntil = readStoredValidUntil()
  const remainingSeconds = validUntil ? Math.max(0, Math.floor((Date.parse(validUntil) - Date.now()) / 1000)) : 0
  return {
    verified: remainingSeconds > 0,
    validUntil,
    expiresAt: validUntil,
    remainingSeconds,
    channelHint,
  }
}

/** POST /beneficiary/step-up/request → StepUpChallengeDto { challengeId, expiresAt } */
export async function requestStepUpOtp() {
  return (await axiosClient.post('/beneficiary/step-up/request')).data
}

/** POST /beneficiary/step-up/verify → StepUpVerifyResponse { validUntil } */
export async function verifyStepUpOtp({ challengeId, code, channelHint = '' }) {
  const { data } = await axiosClient.post('/beneficiary/step-up/verify', {
    challengeId: Number(challengeId),
    code,
  })
  const validUntil = data?.validUntil || null
  saveStepUpValidUntil(validUntil)
  return getStepUpStatus(channelHint)
}

/** GET /beneficiary/designations → DesignationDto[] */
export async function getBeneficiaryDesignations() {
  const { data } = await axiosClient.get('/beneficiary/designations')
  return Array.isArray(data) ? data : []
}

/** GET /beneficiary/inheritances?Page=&PageSize= → InheritanceSummaryDtoPagedResult (BE yêu cầu phiên step-up hợp lệ). */
export async function getBeneficiaryInheritances({ page = 1, pageSize = 50 } = {}) {
  try {
    const { data } = await axiosClient.get('/beneficiary/inheritances', {
      params: { Page: page, PageSize: pageSize },
    })
    return {
      items: Array.isArray(data?.items) ? data.items : [],
      page: data?.page ?? page,
      pageSize: data?.pageSize ?? pageSize,
      totalCount: data?.totalCount ?? (Array.isArray(data?.items) ? data.items.length : 0),
    }
  } catch (err) {
    if (isStepUpRequiredError(err)) {
      clearStepUpSession()
    }
    throw err
  }
}

/** GET /beneficiary/inheritances/{grantId} → InheritanceDetailDto */
export async function getBeneficiaryInheritanceDetail(grantId) {
  try {
    return (await axiosClient.get(`/beneficiary/inheritances/${encodeURIComponent(grantId)}`)).data
  } catch (err) {
    if (isStepUpRequiredError(err)) {
      clearStepUpSession()
    }
    throw err
  }
}

/** GET /beneficiary/inheritances/{grantId}/documents → DocumentDto[] */
export async function getBeneficiaryInheritanceDocuments(grantId) {
  const { data } = await axiosClient.get(`/beneficiary/inheritances/${encodeURIComponent(grantId)}/documents`)
  return Array.isArray(data) ? data : []
}

/** GET /beneficiary/inheritances/{grantId}/documents/{documentId}/content → binary Blob */
export async function downloadBeneficiaryDocument(grantId, documentId, docMeta = {}) {
  try {
    const res = await axiosClient.get(
      `/beneficiary/inheritances/${encodeURIComponent(grantId)}/documents/${encodeURIComponent(documentId)}/content`,
      { responseType: 'blob' },
    )
    const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: docMeta.contentType || 'application/octet-stream' })
    const contentType = blob.type || docMeta.contentType || 'application/octet-stream'
    let previewText = ''
    if (contentType.toLowerCase().startsWith('text/')) {
      previewText = typeof blob.text === 'function' ? await blob.text() : ''
    }
    const url = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : ''
    return {
      id: documentId,
      fileName: docMeta.fileName || `tai-lieu-${documentId}`,
      contentType,
      sizeBytes: blob.size || docMeta.sizeBytes || 0,
      documentType: docMeta.documentType || 'Tài liệu bàn giao',
      uploadedAt: docMeta.uploadedAt || null,
      previewText,
      url,
    }
  } catch (err) {
    if (isStepUpRequiredError(err)) {
      clearStepUpSession()
    }
    throw err
  }
}

/** POST /beneficiary/inheritances/{grantId}/receipt → BeneficiaryReceiptDto */
export async function confirmBeneficiaryReceipt(grantId, { note = '' } = {}) {
  const cleanNote = note.trim()
  const { data } = await axiosClient.post(`/beneficiary/inheritances/${encodeURIComponent(grantId)}/receipt`, {
    note: cleanNote || null,
  })
  return data
}

// Không có hàm lấy dòng thời gian: BE không cho Người thụ hưởng gọi /handover-cases/{id}/timeline (xem utils/beneficiaryTimeline.js).
