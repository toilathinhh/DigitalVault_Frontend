import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { completeCase, hasActiveAssignment } from '../../callapi/executorApi'
import { translateApiError } from '../../utils/apiErrors'
import { getSessionRevision } from '../../utils/tokenStorage'
import ConfirmModal from '../common/ConfirmModal'

export default function ExecutorCompleteAction({ caseId, vaultId, executorId, caseCheck, onCompleted, onRefresh }) {
  const [access, setAccess] = useState('checking')
  const [retry, setRetry] = useState(0)
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const pending = useRef(false)
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const revision = getSessionRevision()
    const current = () => !controller.signal.aborted && revision === getSessionRevision()

    hasActiveAssignment(vaultId, executorId, controller.signal)
      .then(allowed => { if (current()) setAccess(allowed ? 'allowed' : 'denied') })
      .catch(() => { if (current()) setAccess('error') })
    return () => controller.abort()
  }, [vaultId, executorId, retry])

  function refreshAccess() {
    setAccess('checking')
    setRetry(value => value + 1)
  }

  async function confirm() {
    if (pending.current || confirmed || access !== 'allowed' || caseCheck !== 'ready') return
    pending.current = true
    setBusy(true)
    setError('')
    const revision = getSessionRevision()
    const current = () => mounted.current && revision === getSessionRevision()

    try {
      const result = await completeCase(caseId)
      if (!current()) return
      if (result?.caseId !== caseId || result.status !== 'Completed') {
        setError('Máy chủ chưa xác nhận hoàn tất hồ sơ. Vui lòng kiểm tra lại trạng thái.')
        onRefresh()
        refreshAccess()
        return
      }
      setConfirmed(true)
      setShow(false)
      onCompleted()
    } catch (err) {
      if (!current()) return
      setError(translateApiError(err))
      // A lost response can follow a committed completion; re-read before allowing another POST.
      if (err.status === 0 || err.status >= 500 || [403, 404, 409].includes(err.status) || err.code === 'HANDOVER_INVALID_STATE') {
        onRefresh()
        refreshAccess()
      }
    } finally {
      pending.current = false
      if (current()) setBusy(false)
    }
  }

  if (confirmed) return null
  const canSubmit = access === 'allowed' && caseCheck === 'ready'
  const caseFeedback = <>
    {caseCheck === 'checking' && <span className="av-muted fs-13" role="status">Đang kiểm tra lại hồ sơ…</span>}
    {caseCheck === 'error' && <button type="button" className="av-ghost-btn is-sm" onClick={onRefresh}>Thử kiểm tra lại hồ sơ</button>}
  </>
  return <>
    {access === 'checking' && !show && <span className="av-muted fs-13" role="status">Đang kiểm tra phân công…</span>}
    {access === 'denied' && !show && <span className="av-muted fs-13">Bạn chưa có phân công đang hiệu lực cho kho này.</span>}
    {access === 'error' && !show && <button type="button" className="av-ghost-btn is-sm" onClick={refreshAccess}>Thử kiểm tra lại phân công</button>}
    {!show && caseFeedback}
    {canSubmit && <button type="button" className="av-btn is-sm" onClick={() => { setError(''); setShow(true) }}>
      <Check size={16} aria-hidden="true" /> Hoàn tất bàn giao
    </button>}
    <ConfirmModal
      show={show}
      onHide={() => setShow(false)}
      onConfirm={confirm}
      title="Hoàn tất bàn giao"
      message="Hồ sơ sẽ chuyển sang hoàn tất và kho sẽ đóng. Người thụ hưởng vẫn giữ quyền đã được cấp."
      confirmLabel="Hoàn tất bàn giao"
      loading={busy}
      confirmDisabled={!canSubmit}
      error={error}
    >{show && caseFeedback}</ConfirmModal>
  </>
}
