import { translateApiError } from '../../utils/apiErrors'
import { useRef, useState } from 'react'
import AvModal from '../common/AvModal'
import Alert from '../common/Alert'

export default function OwnerDialog({ title, children, confirmLabel = 'Xác nhận', onConfirm, onClose, onCancelPending }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const pending = useRef(false)
  function trapTab(event) {
    if (event.key !== 'Tab') return
    const items = [...event.currentTarget.querySelectorAll('button,input,select,textarea,a[href],[tabindex]')].filter(el => {
      const style = window.getComputedStyle(el)
      return el.tabIndex >= 0 && !el.disabled && !el.closest('[hidden],[inert]') && style.display !== 'none' && style.visibility !== 'hidden'
    })
    const first = items[0], last = items.at(-1)
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
  }
  async function submit() {
    if (pending.current) return
    pending.current = true; setBusy(true); setError('')
    try { const result = await onConfirm(); if (result !== false) onClose() } catch (err) { setError(err instanceof Error && !err.status && !err.response ? err.message : translateApiError(err)) }
    finally { pending.current = false; setBusy(false) }
  }
  return <AvModal show onKeyDown={trapTab} closeDisabled={busy} onHide={busy ? undefined : onClose} title={title} className="own-modal" footer={<><button className="own-btn secondary" onClick={busy ? onCancelPending : onClose} disabled={busy && !onCancelPending}>{busy && onCancelPending ? 'Dừng gửi' : 'Hủy'}</button><button className="own-btn" onClick={submit} disabled={busy}>{busy ? 'Đang xử lý…' : confirmLabel}</button></>}><Alert>{error}</Alert><fieldset disabled={busy} className="border-0 p-0 m-0">{children}</fieldset></AvModal>
}
