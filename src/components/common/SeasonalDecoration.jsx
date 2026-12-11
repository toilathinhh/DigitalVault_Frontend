import { useContext } from 'react'
import { SeasonalContext } from '../../contexts/seasonalContext'
import ChristmasEffect from './ChristmasEffect'
import SeasonalEffectBoundary from './SeasonalEffectBoundary'

export default function SeasonalDecoration() {
  const { level, reducedMotion } = useContext(SeasonalContext)
  if (level === 'off' || reducedMotion) return null
  return <SeasonalEffectBoundary><ChristmasEffect level={level} /></SeasonalEffectBoundary>
}
