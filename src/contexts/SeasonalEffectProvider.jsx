import { useCallback, useEffect, useMemo, useState } from 'react'
import { SeasonalContext, SEASONAL_LEVELS } from './seasonalContext'
import ChristmasEffect from '../components/common/ChristmasEffect'
import SeasonalEffectBoundary from '../components/common/SeasonalEffectBoundary'
import '../styles/seasonal.css'

const KEY = 'aeterna.christmas.enabled'
function readPreference() {
  try {
    const saved = window.localStorage.getItem(KEY)
    // Interpret the old boolean in place so existing opt-ins begin at Festive.
    if (saved === 'true') return 'festive'
    return Object.hasOwn(SEASONAL_LEVELS, saved) ? saved : 'off'
  } catch { return 'off' }
}
function motionPreference() { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) }

export default function SeasonalEffectProvider({ children }) {
  const [level, setLevel] = useState(readPreference)
  const [reducedMotion, setReducedMotion] = useState(motionPreference)
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const motionChanged = event => setReducedMotion(event.matches)
    const storageChanged = event => { if (event.key === KEY || event.key === null) setLevel(readPreference()) }
    if (media?.addEventListener) media.addEventListener('change', motionChanged)
    else media?.addListener?.(motionChanged)
    window.addEventListener('storage', storageChanged)
    return () => {
      if (media?.removeEventListener) media.removeEventListener('change', motionChanged)
      else media?.removeListener?.(motionChanged)
      window.removeEventListener('storage', storageChanged)
    }
  }, [])
  const selectLevel = useCallback(next => {
    setLevel(next)
    try { window.localStorage.setItem(KEY, next) } catch { /* Keep the preference for this tab. */ }
  }, [])
  const value = useMemo(() => ({ level, reducedMotion, selectLevel }), [level, reducedMotion, selectLevel])
  return <SeasonalContext.Provider value={value}>
    {children}
    {level !== 'off' && !reducedMotion && <SeasonalEffectBoundary><ChristmasEffect level={level} /></SeasonalEffectBoundary>}
  </SeasonalContext.Provider>
}
