import { useEffect, useRef } from 'react'
import { useMap } from 'react-leaflet'
import L from 'leaflet'
import type { Point } from '../../types'

export default function MapDraw({ picking, color, onPick, onTrace }: {
  picking: boolean; color: string; onPick: (p: Point) => void; onTrace: (pts: Point[]) => void
}) {
  const map = useMap()
  const handlers = useRef({ onPick, onTrace, color })
  handlers.current = { onPick, onTrace, color }
  useEffect(() => {
    if (!picking) return
    const el = map.getContainer()
    map.dragging.disable()
    map.doubleClickZoom.disable()
    el.classList.add('draw-active')
    let pointer: number | null = null
    let last: L.Point | null = null
    let path: Point[] = []
    let line: L.Polyline | null = null
    const point = (e: PointerEvent): Point => {
      const latlng = map.mouseEventToLatLng(e)
      return [latlng.lat, latlng.lng]
    }
    const reset = () => { pointer = null; last = null; path = []; line?.remove(); line = null }
    const start = (e: PointerEvent) => {
      const target = e.target as Element
      if (target.closest('.map-widget, .leaflet-control, button, a') || e.button !== 0) return
      pointer = e.pointerId
      el.setPointerCapture(e.pointerId)
      e.preventDefault()
      path = [point(e)]
      last = map.mouseEventToContainerPoint(e)
      line = L.polyline(path, { color: handlers.current.color, weight: 5, opacity: .85,
        dashArray: '6 7', interactive: false }).addTo(map)
    }
    const move = (e: PointerEvent) => {
      if (pointer !== e.pointerId || !last) return
      const current = map.mouseEventToContainerPoint(e)
      if (last.distanceTo(current) < 11 || path.length >= 150) return
      path.push(point(e)); last = current; line?.setLatLngs(path)
    }
    const end = (e: PointerEvent) => {
      if (pointer !== e.pointerId) return
      if (path.length > 1) handlers.current.onTrace([...path, point(e)])
      else handlers.current.onPick(point(e))
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
      reset()
    }
    const keyboard = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.target !== el) return
      e.preventDefault()
      const { lat, lng } = map.getCenter()
      handlers.current.onPick([lat, lng])
    }
    el.addEventListener('pointerdown', start)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', end)
    el.addEventListener('pointercancel', reset)
    el.addEventListener('keydown', keyboard)
    return () => {
      reset()
      el.removeEventListener('pointerdown', start); el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', reset)
      el.removeEventListener('keydown', keyboard)
      el.classList.remove('draw-active'); map.dragging.enable(); map.doubleClickZoom.enable()
    }
  }, [map, picking])
  return null
}
