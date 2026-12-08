import { createContext } from 'react'

export const SEASONAL_LEVELS = { off: 'Tắt', festive: 'Lễ hội', light: 'Tuyết nhẹ', full: 'Rực rỡ' }
export const SeasonalContext = createContext({ level: 'off', reducedMotion: false, selectLevel: () => {} })
