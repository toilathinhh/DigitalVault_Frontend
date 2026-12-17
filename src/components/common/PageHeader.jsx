import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import PageIcon from './PageIcon'

/** Tiêu đề trang chuẩn trong các cổng, hỗ trợ nút quay lại, badge và vùng thao tác bên phải. */
export default function PageHeader({ title, subtitle, backTo, backLabel = 'Quay lại', badge, actions }) {
  return (
    <div className="av-page-head">
      {backTo && (
        <Link to={backTo} className="av-back-link">
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{backLabel}</span>
        </Link>
      )}
      <div className="av-page-head-row">
        <div className="av-page-head-main">
          <div className="av-page-head-title-row">
            <h1 className="av-page-title">{!backTo && <PageIcon />}{title}</h1>
            {badge}
          </div>
          {subtitle && <p className="av-page-sub">{subtitle}</p>}
        </div>
        {actions && <div className="av-page-head-actions">{actions}</div>}
      </div>
    </div>
  )
}
