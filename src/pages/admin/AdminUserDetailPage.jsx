import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { KeyRound, Lock, LockOpen, Package, Pencil, Trash2, UserCog } from 'lucide-react'
import * as adminApi from '../../callapi/adminApi'
import EditUserModal from '../../components/admin/EditUserModal'
import ProfileFields from '../../components/admin/ProfileFields'
import Alert from '../../components/common/Alert'
import AvModal from '../../components/common/AvModal'
import ConfirmModal from '../../components/common/ConfirmModal'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import ReasonModal from '../../components/executor/ReasonModal'
import { useAuth } from '../../hooks/useAuth'
import {
  ADMIN_ROLES, EMPTY_PROFILE, LOCK_REASON_MAX, hasProfessionalRole, roleLabel, toProfileInput, userStatusMeta, validateLockReason,
  validateMaxCases,
} from '../../utils/adminUsers'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import '../../styles/executor.css'
import '../../styles/admin.css'

/** Form hồ sơ chuyên môn; cha đổi `key` khi dữ liệu BE đổi để nạp lại. */
function ProfessionalProfileForm({ userId, profile, onSaved }) {
  const [form, setForm] = useState(() => ({ ...EMPTY_PROFILE, ...(profile ?? {}) }))
  const [fieldError, setFieldError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    const message = validateMaxCases(form.maxActiveCases)
    setFieldError(message)
    if (message) return
    setBusy(true)
    setError('')
    try {
      await adminApi.updateProfessionalProfile(userId, toProfileInput(form))
      onSaved()
    } catch (err) {
      setError(translateApiError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate aria-label="Hồ sơ chuyên môn">
      <Alert>{error}</Alert>
      <ProfileFields form={form} onChange={setForm} error={fieldError} />
      <div className="av-actions">
        <button type="submit" className="av-btn is-sm" disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu hồ sơ chuyên môn'}</button>
      </div>
    </form>
  )
}

/** Hộp thoại gán vai trò (PUT /admin/users/{id}/roles). */
function RolesModal({ user, isSelf, onHide, onSaved }) {
  const [roles, setRoles] = useState(user.roles ?? [])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const close = () => {
    if (!busy) onHide()
  }
  const toggle = (role) => setRoles((cur) => (cur.includes(role) ? cur.filter((r) => r !== role) : [...cur, role]))

  const submit = async (e) => {
    e.preventDefault()
    if (roles.length === 0) {
      setError('Chọn ít nhất một vai trò.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await adminApi.updateRoles(user.userId, roles)
      onSaved()
    } catch (err) {
      setError(translateApiError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AvModal show onHide={close} title="Gán vai trò" subtitle={user.email}>
      <form onSubmit={submit} noValidate aria-label="Gán vai trò">
        <Alert>{error}</Alert>
        {ADMIN_ROLES.map((r) => (
          <label key={r} className="ad-check">
            <input type="checkbox" checked={roles.includes(r)} onChange={() => toggle(r)} disabled={isSelf && r === 'Admin'} />
            {roleLabel(r)}
          </label>
        ))}
        {isSelf && <p className="av-muted fs-14">Bạn không thể tự gỡ vai trò quản trị của chính mình.</p>}
        <div className="av-actions">
          <button type="button" className="av-ghost-btn is-sm" onClick={close} disabled={busy}>Hủy</button>
          <button type="submit" className="av-btn is-sm" disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu vai trò'}</button>
        </div>
      </form>
    </AvModal>
  )
}

/** /admin/users/:userId — chi tiết tài khoản và thao tác quản trị. */
export default function AdminUserDetailPage() {
  const { userId } = useParams()
  const { user: me } = useAuth()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const [notice, setNotice] = useState('')
  const [action, setAction] = useState(null) // 'edit' | 'roles' | 'lock' | 'unlock' | 'resend' | 'delete'
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    adminApi.getUser(userId)
      .then((res) => {
        if (cancelled) return
        setData(res)
        setError('')
      })
      .catch((err) => {
        if (!cancelled) setError(translateApiError(err))
      })
    return () => {
      cancelled = true
    }
  }, [userId, reloadTick])

  const reload = () => setReloadTick((t) => t + 1)
  const done = (message) => {
    setAction(null)
    setNotice(message)
    reload()
  }
  const open = (type) => {
    setNotice('')
    setActionError('')
    setAction(type)
  }
  const close = () => {
    if (!busy) setAction(null)
  }
  const run = async (fn, message) => {
    setBusy(true)
    setActionError('')
    try {
      await fn()
      done(message)
    } catch (err) {
      setActionError(translateApiError(err))
    } finally {
      setBusy(false)
    }
  }

  if (!data) {
    return (
      <div className="ex-page">
        <PageHeader title="Tài khoản" backTo="/admin/users" backLabel="Người dùng" />
        <DataTable columns={[]} loading={!error} error={error} onRetry={reload} />
      </div>
    )
  }

  const isSelf = me?.userId === data.userId
  const locked = data.status === 'Locked'
  const active = data.status === 'Active'
  const disabled = data.status === 'Disabled'
  const rows = [
    ['Email', data.email],
    ['Số điện thoại', data.phone || '—'],
    ['Có mật khẩu', data.hasPassword ? 'Có' : 'Chưa đặt'],
    ['Xác thực hai bước', data.twoFactorEnabled ? 'Đã bật' : 'Chưa bật'],
    ['Ngày tạo', formatDateTime(data.createdAt)],
    ['Cập nhật', formatDateTime(data.updatedAt)],
  ]

  return (
    <div className="ex-page">
      <PageHeader
        title={data.fullName}
        subtitle={data.email}
        backTo="/admin/users"
        backLabel="Người dùng"
        badge={<StatusBadge {...userStatusMeta(data.status)} />}
        actions={(
          <div className="ex-action-bar">
            <button type="button" className="av-ghost-btn is-sm" onClick={() => open('edit')}>
              <Pencil size={16} aria-hidden="true" /> Sửa thông tin
            </button>
            {data.roles?.includes('Owner') && (
              <Link className="av-ghost-btn is-sm" to={`/admin/subscriptions/${data.userId}`}>
                <Package size={16} aria-hidden="true" /> Gói dịch vụ
              </Link>
            )}
            <button type="button" className="av-btn is-sm" onClick={() => open('roles')}>
              <UserCog size={16} aria-hidden="true" /> Gán vai trò
            </button>
            {active && (
              <button type="button" className="av-ghost-btn is-sm" onClick={() => open('resend')}>
                <KeyRound size={16} aria-hidden="true" /> Gửi lại mã đặt mật khẩu
              </button>
            )}
            {!disabled && (
              <button type="button" className="av-ghost-btn is-sm" onClick={() => open('delete')} disabled={isSelf} title={isSelf ? 'Không thể tự xóa tài khoản của mình' : undefined}>
                <Trash2 size={16} aria-hidden="true" /> Xóa tài khoản
              </button>
            )}
            {locked ? (
              <button type="button" className="av-ghost-btn is-sm" onClick={() => open('unlock')}>
                <LockOpen size={16} aria-hidden="true" /> Mở khóa
              </button>
            ) : active && (
              <button type="button" className="av-ghost-btn is-sm" onClick={() => open('lock')} disabled={isSelf} title={isSelf ? 'Không thể tự khóa tài khoản của mình' : undefined}>
                <Lock size={16} aria-hidden="true" /> Khóa tài khoản
              </button>
            )}
          </div>
        )}
      />
      <Alert variant="success">{notice}</Alert>
      {error && <Alert>{error}</Alert>}
      {disabled && <Alert variant="mock">Tài khoản đã bị vô hiệu hóa (xóa mềm): không đăng nhập được và không nhận hồ sơ mới.</Alert>}

      <div className="ex-detail-grid">
        <div className="ex-stack">
          <section className="av-panel" aria-labelledby="ad-info-title">
            <h2 id="ad-info-title" className="ex-panel-title">Thông tin tài khoản</h2>
            <dl className="ex-kv">
              {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
            <div className="av-divider" />
            <div className="ad-tags" aria-label="Vai trò hiện tại">
              {data.roles.map((r) => <span key={r} className="ad-tag">{roleLabel(r)}</span>)}
            </div>
          </section>
        </div>
        <div className="ex-stack">
          {hasProfessionalRole(data.roles) && (
            <section className="av-panel" aria-labelledby="ad-prof-title">
              <h2 id="ad-prof-title" className="ex-panel-title">Hồ sơ chuyên môn</h2>
              <ProfessionalProfileForm
                key={JSON.stringify(data.professionalProfile ?? null)}
                userId={data.userId}
                profile={data.professionalProfile}
                onSaved={() => done('Đã lưu hồ sơ chuyên môn.')}
              />
            </section>
          )}
        </div>
      </div>

      {action === 'edit' && (
        <EditUserModal user={data} isSelf={isSelf} onHide={close} onSaved={() => done('Đã lưu thông tin tài khoản.')} />
      )}
      {action === 'roles' && <RolesModal user={data} isSelf={isSelf} onHide={close} onSaved={() => done('Đã cập nhật vai trò.')} />}
      {action === 'lock' && (
        <ReasonModal
          show
          onHide={close}
          onSubmit={(reason) => run(() => adminApi.lockUser(data.userId, reason), 'Đã khóa tài khoản.')}
          title="Khóa tài khoản"
          subtitle={`${data.email} sẽ không đăng nhập được cho tới khi mở khóa.`}
          label="Lý do khóa"
          placeholder="Ví dụ: Phát hiện đăng nhập bất thường."
          confirmLabel="Khóa"
          variant="danger"
          maxLength={LOCK_REASON_MAX}
          validate={validateLockReason}
          error={actionError}
          loading={busy}
        />
      )}
      <ConfirmModal
        show={action === 'resend'}
        onHide={close}
        onConfirm={() => run(() => adminApi.resendPasswordCode(data.userId), `Đã gửi mã đặt mật khẩu tới ${data.email}.`)}
        title="Gửi lại mã đặt mật khẩu"
        message={`Gửi mã mới tới ${data.email}? Mã cũ sẽ không dùng được nữa.`}
        confirmLabel="Gửi mã"
        loading={busy}
        error={actionError}
      />
      <ConfirmModal
        show={action === 'delete'}
        onHide={close}
        onConfirm={() => run(() => adminApi.deleteUser(data.userId), `Đã xóa tài khoản ${data.email}.`)}
        title="Xóa tài khoản"
        message={`Xóa tài khoản ${data.email}? Tài khoản sẽ chuyển sang "Đã vô hiệu hóa", bị đăng xuất khỏi mọi thiết bị và không đăng nhập lại được. Thao tác không khôi phục được, và email này sẽ không dùng để đăng ký tài khoản mới được nữa.`}
        confirmLabel="Xóa tài khoản"
        variant="danger"
        loading={busy}
        error={actionError}
      />
      <ConfirmModal
        show={action === 'unlock'}
        onHide={close}
        onConfirm={() => run(() => adminApi.unlockUser(data.userId), 'Đã mở khóa tài khoản.')}
        title="Mở khóa tài khoản"
        message={`Cho phép ${data.email} đăng nhập trở lại?`}
        confirmLabel="Mở khóa"
        loading={busy}
        error={actionError}
      />
    </div>
  )
}
