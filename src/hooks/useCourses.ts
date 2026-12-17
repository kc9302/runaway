import { useCallback, useEffect, useRef, useState } from 'react'
import { errorText, request } from '../lib/requests'
import type { MapState, Course } from '../types'

const empty: MapState = { courses: [], stats: { distance_km: 0, duration_sec: 0, count: 0 }, records: [], segments: [] }
export function useCourses(notify: (text: string) => void) {
  const [data, setData] = useState<MapState>(empty)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeId, setActiveId] = useState<string | null>(null)
  const [color, setColor] = useState('#FF702D')
  const [colorBusy, setColorBusy] = useState(false)
  const first = useRef(true)
  const refresh = useCallback(async () => {
    try {
      const state = await request<MapState>('state')
      setData(state)
      if (first.current && state.courses.length) {
        setActiveId(state.courses[0].id)
        setColor(state.courses[0].color)
        first.current = false
      }
      setError('')
      return state
    } catch (err) { setError(errorText(err)); return null }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void refresh() }, [refresh])
  const active = data.courses.find(c => c.id === activeId) || null
  const sample = !!data.courses.length && !data.records.some(r => !r.is_sample)
  function select(course: Course) { setActiveId(course.id); setColor(course.color) }
  async function recolor(value: string) {
    if (colorBusy) return
    if (!active) { setColor(value); return }
    const before = color
    setColor(value)
    setColorBusy(true)
    try {
      await request(`courses/${encodeURIComponent(active.id)}/color`, { color: value }, 'PATCH')
      setData(prev => ({ ...prev,
        courses: prev.courses.map(c => c.id === active.id ? { ...c, color: value } : c),
        segments: prev.segments.map(s => s.course_id === active.id ? { ...s, color: value } : s),
      }))
      notify('코스 색상을 저장했어요.')
    } catch (err) { setColor(before); notify(errorText(err)) }
    finally { setColorBusy(false) }
  }
  return { data, loading, error, refresh, active, activeId, setActiveId, color, setColor,
    colorBusy, select, recolor, sample }
}
