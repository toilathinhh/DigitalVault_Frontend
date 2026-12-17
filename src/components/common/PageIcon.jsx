import { useInRouterContext, useLocation } from 'react-router-dom'
import { PORTALS } from '../../config/portals'
import { ROLE_INFO } from '../../utils/roleRoutes'
import '../../styles/enhance.css'

/** Icon trước tiêu đề trang, lấy đúng icon của mục menu đang mở. Trang không thuộc menu thì không hiện gì. */
export default function PageIcon() {
  // Một số test dựng trang không có router → không hiện icon.
  return useInRouterContext() ? <RoutedIcon /> : null
}

function RoutedIcon() {
  const { pathname } = useLocation()
  for (const [role, portal] of Object.entries(PORTALS)) {
    const prefix = ROLE_INFO[role]?.prefix
    if (!prefix || !pathname.startsWith(`${prefix}/`)) continue
    for (const section of portal.sections) {
      for (const { path, icon: Icon } of section.items) {
        const full = `${prefix}/${path}`
        if (Icon && (pathname === full || pathname.startsWith(`${full}/`))) {
          return <span className="en-page-icon" aria-hidden="true"><Icon size={22} /></span>
        }
      }
    }
  }
  return null
}
