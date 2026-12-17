import { memo, useEffect, useMemo, useState } from 'react'
import L from 'leaflet'
import { CircleMarker, Pane, Polyline, Tooltip, useMap } from 'react-leaflet'
import { guideStyle, type GuideCourse } from '../../data/suggestions'
export interface GuideView { courses: GuideCourse[] }
export function GuideCamera({ view }: { view: GuideView | null }) {
  const map = useMap()
  useEffect(() => {
    if (!view?.courses.length) return
    const bounds = L.latLngBounds(view.courses.flatMap(c => c.coords))
    if (!bounds.isValid()) return
    const one = view.courses.length === 1
    map.stop().fitBounds(bounds, {
      paddingTopLeft: [26, 58], paddingBottomRight: [46, one ? 102 : 44],
      maxZoom: one ? 16 : 14, animate: false,
    })
  }, [map, view])
  return null
}
interface LineProps {
  course: GuideCourse
  selected: boolean
  interactive: boolean
  onPick: (course: GuideCourse) => void
}
// An out-and-back retraces the same geometry. Stroking both directions fills
// each other's dash gaps. Draw each undirected edge once, but keep the full
// course coordinates for distance, timing and camera bounds.
function displayLines(coords: GuideCourse['coords']) {
  const seen = new Set<string>()
  const lines: GuideCourse['coords'][] = []
  let line: GuideCourse['coords'] | null = null
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1].join(','), b = coords[i].join(',')
    const key = a < b ? `${a}:${b}` : `${b}:${a}`
    if (seen.has(key)) { line = null; continue }
    seen.add(key)
    if (!line) { line = [coords[i - 1]]; lines.push(line) }
    line.push(coords[i])
  }
  return lines
}
const GuideLine = memo(function GuideLine({ course, selected, interactive, onPick }: LineProps) {
  const events = useMemo(() => ({ click: () => onPick(course) }), [course, onPick])
  const positions = useMemo(() => displayLines(course.coords), [course.coords])
  const { ink, name, dash } = guideStyle[course.level]
  return <>
    <Polyline positions={positions} interactive={false} pathOptions={{
      color: '#ffffff', opacity: .93, weight: selected ? 7 : 5, className: 'guide-casing',
    }}/>
    <Polyline positions={positions} interactive={false} pathOptions={{
      color: ink, weight: selected ? 4.5 : 3.3, opacity: 1, dashArray: dash,
      lineCap: 'round', className: selected ? 'guide-path guide-selected' : 'guide-path',
    }}/>
    <CircleMarker center={course.coords[0]} radius={selected ? 4.7 : 2.6} interactive={false}
      pathOptions={{ color: ink, weight: 2, fillColor: '#ffffff', fillOpacity: 1 }}/>
    {interactive && <Polyline positions={positions} bubblingMouseEvents={false} eventHandlers={events}
      pathOptions={{ color: ink, opacity: 0, weight: 17, className: 'guide-hit' }}>
      <Tooltip sticky><span>{name} 제안 · {course.name}</span><br/>{course.distance_km.toFixed(2)} km · 약 {course.minutes}분</Tooltip>
    </Polyline>}
  </>
})
export default function SuggestionLayer({ courses, selected, interactive, onPick }: {
  courses: GuideCourse[]
  selected: string | null
  interactive: boolean
  onPick: (course: GuideCourse) => void
}) {
  const map = useMap()
  const [area, setArea] = useState(() => map.getBounds().pad(.25))
  const indexed = useMemo(() => courses.map(course => ({course, bounds: L.latLngBounds(course.coords)})), [courses])
  useEffect(() => {
    const sync = () => setArea(map.getBounds().pad(.25))
    sync()
    map.on('moveend resize', sync)
    return () => { map.off('moveend resize', sync) }
  }, [map])
  const visible = indexed.filter(entry => area.intersects(entry.bounds))
  const active = visible.find(({ course }) => course.id === selected)?.course
  // Keep the selected long route readable where guides overlap. Both guide panes
  // remain below certified roads, segment fills, GPS and hand-drawn paths (400+).
  return <><Pane name="course-guides" style={{ zIndex: 390 }}>
    {visible.filter(({ course }) => course.id !== selected).map(({course: c}) => <GuideLine key={c.id} course={c} selected={false}
      interactive={interactive} onPick={onPick}/>)}
  </Pane>
    <Pane name="selected-course-guide" style={{ zIndex: 391 }}>
      {active && <GuideLine key={active.id} course={active} selected={true} interactive={interactive} onPick={onPick}/>}
    </Pane>
  </>
}
