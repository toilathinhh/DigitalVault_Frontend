import { useState } from 'react'
import { Radio, Settings2, Check, Clock } from 'lucide-react'
import { ownerApi } from '../../callapi/ownerApi'
import { useOwnerResource } from '../../hooks/owner/useOwnerResource'
import { dateLabel, validateLifeSettings } from '../../utils/owner/rules'
import OwnerAsyncState from '../../components/owner/OwnerAsyncState'
import OwnerDialog from '../../components/owner/OwnerDialog'
import TextField from '../../components/common/TextField'
import CircuitAccent from '../../components/common/CircuitAccent'
import { SignalOrnament } from '../../components/common/RoyalOrnaments'

const STATES = { Paused: ['Tạm dừng theo dõi', 'Bạn có thể gửi xác nhận; hệ thống kiểm tra điều kiện trước khi cập nhật.'], Active: ['Đang theo dõi', 'Kế hoạch vẫn được duy trì.'], Warning: ['Đến hạn phản hồi', 'Cần xác nhận hoạt động của bạn.'], Triggered: ['Đã mở quy trình xem xét', 'Hệ thống đang xử lý theo quy trình.'] }
export default function ProofOfLifePage() {
  const life = useOwnerResource('life'), [modal, setModal] = useState(null), [settings, setSettings] = useState(null), [notice, setNotice] = useState('')
  const info = life.data, state = STATES[info?.status]
  async function confirm() {
    try {
    if (modal === 'settings') {
      const intervalDays = Number(settings.intervalDays), graceDays = Number(settings.graceDays)
      const validation = validateLifeSettings(intervalDays, graceDays)
      if (validation) throw new Error(validation)
      await ownerApi.saveLife({ intervalDays, graceDays }); setNotice('Đã cập nhật cấu hình. Lịch mới được lấy từ hệ thống.')
    } else { await ownerApi.confirmLife(); setNotice('Đã ghi nhận xác nhận hoạt động.') }
    life.reload()
    } catch (err) { if (err.status === 409) life.reload(); throw err }
  }
  return <><header className="own-heading"><div><span className="own-eyebrow">KẾT NỐI HÔM NAY · AN TÂM NGÀY MAI</span><h1>Duy trì kết nối</h1><p>Chủ động xác nhận kết nối và quản lý lịch nhắc của bạn.</p></div><button className="own-btn secondary" disabled={!state} onClick={() => { setSettings({ intervalDays: info.intervalDays, graceDays: info.graceDays }); setModal('settings') }}><Settings2 size={17} />Cấu hình chu kỳ</button></header>{notice && <p className="own-success" role="status">{notice}</p>}<OwnerAsyncState resource={life}><div className="own-columns"><div className="own-stack"><section className="own-life-hero own-connection-hero"><CircuitAccent placement="signal" /><div><h2 className="dv-signal-title">Tín hiệu an toàn</h2><span className="own-life-state">{state?.[0] || 'Trạng thái chưa được xác nhận'}</span><h3>{state?.[1] || 'Hãy tải lại dữ liệu từ hệ thống.'}</h3><p>Quá hạn phản hồi không đồng nghĩa chủ sở hữu đã qua đời. Giao diện không tự mở khóa hoặc bàn giao tài sản.</p><button className="own-btn" disabled={!state} onClick={() => setModal('confirm')}><Radio size={18} />Xác nhận kết nối</button></div><div className="dv-signal-display"><SignalOrnament /><small>Sóng trang trí, không phản ánh tình trạng sức khỏe.</small></div></section><div className="own-dates own-known-dates"><div><span>Xác nhận gần nhất</span><strong>{dateLabel(info?.lastConfirmedAt)}</strong></div><div><span>Lịch xác nhận tiếp theo</span><strong>{dateLabel(info?.nextDueAt)}</strong></div></div><section className="own-panel own-pad"><h2>Sau mỗi lần xác nhận</h2><ol className="own-timeline"><li><Check /><div><strong>Theo dõi thời điểm kiểm tra</strong><p>Lịch và trạng thái do máy chủ cung cấp.</p></div></li><li><Clock /><div><strong>Nhắc nhở và chờ phản hồi</strong><p>Hết ân hạn chỉ bắt đầu quy trình xem xét theo điều kiện hệ thống.</p></div></li><li><Radio /><div><strong>Xem xét theo quy trình</strong><p>Người thi hành và người xác minh pháp lý xử lý theo trách nhiệm được phân công.</p></div></li></ol></section></div><aside className="own-panel own-pad"><h2>Cấu hình nhắc xác nhận</h2><dl className="own-details"><div><dt>Chu kỳ</dt><dd>{(info?.intervalDays ?? 'Chưa có dữ liệu')} ngày</dd></div><div><dt>Thời gian chờ</dt><dd>{(info?.graceDays ?? 'Chưa có dữ liệu')} ngày</dd></div><div><dt>Múi giờ hiển thị</dt><dd>UTC+7</dd></div></dl><div className="own-note">Hệ thống chưa cung cấp thời hạn phản hồi chính thức. Lịch sử các kỳ kiểm tra hiện chưa khả dụng.</div></aside></div></OwnerAsyncState>{modal && <OwnerDialog title={modal === 'settings' ? 'Thay đổi lịch kiểm tra' : 'Xác nhận bạn vẫn đang hoạt động'} confirmLabel={modal === 'settings' ? 'Lưu cấu hình' : 'Gửi xác nhận'} onConfirm={confirm} onClose={() => setModal(null)}>{modal === 'settings' ? <><TextField label="Chu kỳ kiểm tra (ngày)" type="number" value={settings.intervalDays} onChange={e => setSettings({ ...settings, intervalDays: e.target.value })} /><TextField label="Thời gian chờ (ngày)" type="number" value={settings.graceDays} onChange={e => setSettings({ ...settings, graceDays: e.target.value })} /><p className="own-note">Nếu chưa có lần xác nhận nào, lưu cấu hình lần đầu cũng ghi nhận xác nhận hoạt động và bắt đầu lịch theo dõi.</p><p className="own-muted">Hệ thống kiểm tra và tính lại lịch. Chu kỳ 30–365 ngày; thời gian chờ 7–90 ngày. Hệ thống quyết định lịch và trạng thái sau khi nhận yêu cầu.</p></> : <p>Gửi xác nhận cho kỳ kiểm tra hiện tại. Chỉ hiển thị thành công khi hệ thống đã ghi nhận; lịch tiếp theo được tải lại từ hệ thống.</p>}</OwnerDialog>}</>
}
