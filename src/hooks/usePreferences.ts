import { useEffect, useState } from 'react'
import { request } from '../lib/requests'
const defaults = { routes: true, labels: true, sound: true, suggestions: true, intermediate: true, advanced: true }
type Preferences = typeof defaults
export function usePreferences(notify: (text: string) => void) {
  const [values, setValues] = useState(defaults)
  useEffect(() => {
    let alive = true
    void request<Preferences>('preferences').then(p => { if (alive) setValues({ ...defaults, ...p }) }).catch(() => {})
    return () => { alive = false }
  }, [])
  async function change(k: keyof Preferences, value: boolean) {
    const previous = values[k]
    setValues(v => ({ ...v, [k]: value }))
    try { await request('preferences', { [k]: value }, 'PATCH') }
    catch { setValues(v => ({ ...v, [k]: previous })); notify('표시 설정을 저장하지 못했어요. 다시 시도해 주세요.') }
  }
  return { values, change }
}
