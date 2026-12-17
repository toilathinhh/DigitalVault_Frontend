import { useCallback, useEffect, useState } from 'react'
import { ownerApi, subscribeOwner } from '../../services/owner'
import { useAuth } from '../useAuth'
import { getSessionRevision } from '../../utils/tokenStorage'

export function useOwnerResource(method, ...args) {
  const { user } = useAuth()
  const key = JSON.stringify(args), ownerId = user?.userId
  const session = getSessionRevision()
  const identity = `${ownerId}:${session}:${method}:${key}`
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState({ identity: '', loading: true, data: null, error: null })
  const reload = useCallback(() => setRevision(n => n + 1), [])
  useEffect(() => subscribeOwner(reload), [reload])
  useEffect(() => {
    let current = true
    const controller = new AbortController()
    if (!ownerId || JSON.parse(key).some(value => value === null)) return undefined
    let result
    try { result = Promise.resolve(ownerApi[method](...JSON.parse(key), controller.signal)) }
    catch (error) { result = Promise.reject(error) }
    result.then(
      data => { if (current && getSessionRevision() === session) setState({ identity, loading: false, data, error: null }) },
      error => { if (current && getSessionRevision() === session) setState({ identity, loading: false, data: null, error }) },
    )
    return () => { current = false; controller.abort() }
  }, [identity, ownerId, method, key, revision, session])
  return { ...(state.identity === identity ? state : { loading: true, data: null, error: null }), reload }
}
