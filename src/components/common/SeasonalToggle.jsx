import { useContext } from 'react'
import { Snowflake } from 'lucide-react'
import { SeasonalContext, SEASONAL_LEVELS } from '../../contexts/seasonalContext'

export default function SeasonalToggle() {
  const { level, selectLevel, reducedMotion } = useContext(SeasonalContext)
  const label = reducedMotion ? 'Hiệu ứng Giáng sinh (đang giảm chuyển động)' : 'Hiệu ứng Giáng sinh'
  return <span className="av-seasonal-toggle">
    <Snowflake size={14} aria-hidden="true" />
    <select aria-label={label} title={label} value={level} onChange={event => selectLevel(event.target.value)}>
      {Object.entries(SEASONAL_LEVELS).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
    </select>
  </span>
}
