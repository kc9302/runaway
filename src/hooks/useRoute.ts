import { useRef, useState } from 'react'
import { errorText, request } from '../lib/requests'
import type { Mode, Point, Route } from '../types'

export function useRoute(notify: (text: string) => void) {
  const [route, setRoute] = useState<Route | null>(null)
  const [points, setPoints] = useState<Point[]>([])
  const [busy, setBusy] = useState(false)
  const ref = useRef<Point[]>([])
  const sequence = useRef(0)
  const [origin, setOrigin] = useState<Point | null>(null)
  function clear() {
    ++sequence.current
    ref.current = []
    setPoints([])
    setRoute(null)
    setBusy(false)
  }
  async function calculate(pts: Point[], mode: Mode, distance?: number) {
    const key = ++sequence.current
    setBusy(true)
    try {
      const next = await request<Route>('route', { points: pts, mode, distance_km: distance })
      if (key !== sequence.current) return null
      setRoute(next)
      return next
    } catch (err) {
      if (key === sequence.current) notify(errorText(err))
      return null
    } finally { if (key === sequence.current) setBusy(false) }
  }
  async function manual(newPoints: Point[]) {
    const prev = ref.current
    const combined = [...prev, ...newPoints]
    ref.current = combined
    setPoints(combined)
    const next = await calculate(combined, 'manual')
    if (!next && ref.current === combined) { ref.current = prev; setPoints(prev) }
  }
  function adopt(existing: Route) {
    ++sequence.current
    // Preserve geometry until the runner makes a change; bound editable anchors.
    const step = Math.max(1, Math.ceil(existing.coords.length / 90))
    const anchors = existing.coords.filter((_, i) => i % step === 0 || i === existing.coords.length - 1)
    ref.current = anchors
    setPoints(anchors)
    setRoute(existing)
    setBusy(false)
  }
  async function undo() {
    if (ref.current.length <= 1) { clear(); return }
    const prev = ref.current
    const rest = ref.current.slice(0, -1)
    ref.current = rest
    setPoints(rest)
    const next = await calculate(rest, 'manual')
    if (!next && ref.current === rest) { ref.current = prev; setPoints(prev) }
  }
  return { route, points, busy, origin, setOrigin, setRoute, clear, adopt, calculate, manual, undo }
}
