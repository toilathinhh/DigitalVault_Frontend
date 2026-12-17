import { useState } from 'react'
import { ownerApi } from '../../services/owner'
import OwnerDialog from './OwnerDialog'
import TextField from '../common/TextField'

export default function OwnerBeneficiaryInvitationDialog({ vaultId, assets, initial, onClose, onComplete }) {
  const [form, setForm] = useState(initial)
  return <OwnerDialog title="Mời người thụ hưởng" confirmLabel="Gửi lời mời" onClose={onClose} onConfirm={async () => {
    await ownerApi.invite(vaultId, { ...form, kind: 'BENEFICIARY' })
    onComplete('Đã tạo lời mời; chờ người nhận chấp nhận.')
  }}>
    <label className="own-field">Tài sản
      <select value={form.assetId} onChange={event => setForm({ ...form, assetId: event.target.value })}>
        {assets.map(asset => <option key={asset.id} value={asset.id}>{asset.name}</option>)}
      </select>
    </label>
    <TextField label="Email người thụ hưởng" type="email" value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} />
    <div className="own-note">Lời mời một lần, có hạn 7 ngày. Không được tự mời; cần thu hồi người hiện hành trước khi thay thế.</div>
  </OwnerDialog>
}
