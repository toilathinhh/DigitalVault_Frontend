import { useState } from 'react'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import AssetTypeIcon from '../common/AssetTypeIcon'
import { CATEGORY_LABELS } from '../../utils/owner/rules'
const GUIDES = {
  BankAccount: 'Ghi lại thông tin ngân hàng và hướng dẫn để người thân biết cần liên hệ ở đâu.',
  Cryptocurrency: 'Chuẩn bị thông tin mạng lưới, ví và hướng dẫn khôi phục trong phần được mã hóa.',
  EmailAccount: 'Sắp xếp tài khoản email và phương thức khôi phục để kế hoạch không bỏ sót đầu mối quan trọng.',
  SocialMedia: 'Lưu tài khoản, liên kết hồ sơ và mong muốn xử lý dấu ấn số của bạn.',
  CloudStorage: 'Chỉ dẫn đến những thư mục, hình ảnh và dữ liệu quan trọng trên đám mây.',
  Credential: 'Tổ chức thông tin truy cập dịch vụ trong kho mã hóa, tách khỏi mô tả công khai.',
  Document: 'Quản lý hồ sơ số và đính kèm tài liệu trong luồng tài liệu của tài sản.',
  Other: 'Tạo hồ sơ cho tài sản khác, kèm hướng dẫn phù hợp với kế hoạch của bạn.',
}
export default function AssetExplorer() {
  const [category, setCategory] = useState('BankAccount')
  return <section className="av-section av-explore" aria-labelledby="explore-title"><div className="av-container">
    <div className="av-narrow"><p className="av-kicker">MỘT KHO · NHIỀU GIÁ TRỊ</p><h2 id="explore-title" className="av-section-heading">Tài sản nào cần được gìn giữ?</h2><p className="av-section-lead">Khám phá cách chuẩn bị từng loại tài sản cho kế hoạch bàn giao của bạn.</p></div>
    <div className="av-explore-layout"><div className="av-explore-choices" aria-label="Chọn loại tài sản">{Object.entries(CATEGORY_LABELS).map(([key, label]) => <button type="button" key={key} aria-pressed={category === key} onClick={() => setCategory(key)}><AssetTypeIcon category={key} /><span>{label}</span><ArrowRight size={16} aria-hidden="true" /></button>)}</div>
      <div className="av-explore-detail" aria-live="polite"><span className="av-explore-symbol"><AssetTypeIcon category={category} size={42} /></span><h3>{CATEGORY_LABELS[category]}</h3><p>{GUIDES[category]}</p><p className="av-explore-security"><ShieldCheck size={19} aria-hidden="true" />Thông tin nhạy cảm được lưu trong phần mã hóa. Bàn giao tuân theo quy trình xác minh.</p><a className="av-btn" href="#cach-hoat-dong">Xem quy trình bàn giao</a></div>
    </div>
  </div></section>
}
