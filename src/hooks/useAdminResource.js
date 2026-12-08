import { useCallback, useEffect, useRef, useState } from 'react'
import * as adminApi from '../callapi/adminApi'
import { useAuth } from './useAuth'
import { getSessionRevision } from '../utils/tokenStorage'

// Admin GET lifecycle: discard aborted, old-route and old-session responses.
export function useAdminResource(method, args = []) {
  const { user } = useAuth()
  const argsKey = JSON.stringify(args), session = getSessionRevision()
  const identity = `${user?.userId}:${session}:${method}:${argsKey}`
  const active = useRef({ sequence: 0, controller: null })
  const [state, setState] = useState({ identity: '', data: null, loading: true, error: null })
  const reload = useCallback(async () => {
    active.current.controller?.abort()
    const controller = new AbortController(), sequence = ++active.current.sequence
    active.current.controller = controller
    setState({ identity, data: null, loading: true, error: null })
    const current = () => !controller.signal.aborted && active.current.sequence === sequence && getSessionRevision() === session
    try {
      const data = await adminApi[method](...JSON.parse(argsKey), controller.signal)
      if (!current()) return null
      setState({ identity, data, loading: false, error: null })
      return data
    } catch (error) {
      if (!current()) return null
      setState({ identity, data: null, loading: false, error })
      throw error
    }
  }, [argsKey, identity, method, session])
  useEffect(() => {
    let mounted = true
    const tracker = active.current
    Promise.resolve().then(() => { if (mounted) return reload() }).catch(() => {})
    return () => { mounted = false; tracker.controller?.abort(); tracker.sequence++ }
  }, [reload])
  const replaceData = useCallback(update => setState(previous => previous.identity === identity ? { ...previous, data: update(previous.data) } : previous), [identity])
  return { ...(state.identity === identity ? state : { data: null, loading: true, error: null }), reload, replaceData }
}
