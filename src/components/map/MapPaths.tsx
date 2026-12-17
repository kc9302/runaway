import { useMemo } from 'react'
import L from 'leaflet'
import { CircleMarker, Marker, Polyline, Tooltip } from 'react-leaflet'
import { measure, type Course, type Point, type Segment } from '../../types'

function mid(points: Point[], ratio = .53): Point {
  const lengths = points.map((p, i) => i ? measure(p, points[i - 1]) : 0)
  const total = lengths.reduce((a, b) => a + b, 0)
  let covered = 0
  for (let i = 0; i < lengths.length; i++) {
    covered += lengths[i]
    if (covered >= total * ratio) return points[i]
  }
  return points[0]
}
function shade(color: string, count: number) {
  const intensity = Math.max(.62, 1 - .038 * (count - 1))
  return '#' + [1, 3, 5].map(i => Math.round(parseInt(color.slice(i, i + 2), 16) * intensity)
    .toString(16).padStart(2, '0')).join('')
}
export function CoursePath({ course, active, hovered, labels, picking, onCourse, drawKey }: {
  course: Course; active: boolean; hovered: boolean; labels: boolean; picking: boolean;
  onCourse: (id: string) => void; drawKey: number
}) {
  const { coords, color, name } = course
  const label = useMemo(() => {
    const span = document.createElement('span')
    span.className = 'route-label'
    const dot = document.createElement('i')
    dot.style.background = color
    span.append(dot, document.createTextNode(name))
    return L.divIcon({ className: 'route-label-pin', html: span, iconSize: [0, 0], iconAnchor: [0, 0] })
  }, [name, color])
  if (coords.length < 2) return null
  const ring = hovered ? 8 : active ? 7 : 6
  const width = hovered ? 8 : active ? 6.2 : 5.3
  const endpoints = [coords[0], coords[coords.length - 1]]
  const events = { click: () => { if (!picking) onCourse(course.id) } }
  return <><Polyline positions={coords} interactive={false} pathOptions={{ color: '#ffffff', weight: width + 4, opacity: .96 }}/>
    <Polyline key={`${course.id}-${drawKey}`} positions={coords} eventHandlers={events}
      interactive={!picking} bubblingMouseEvents={false} pathOptions={{ color: shade(color, course.count),
        weight: width, opacity: 1, className: drawKey && active ? 'track-line track-painted' : 'track-line' }}>
      <Tooltip sticky>{name} · {course.distance_km.toFixed(2)} km · 인증 {course.count}회</Tooltip>
    </Polyline>
    {endpoints.map((p, i) => <CircleMarker key={i} center={p} radius={ring} eventHandlers={events}
      interactive={!picking} pathOptions={{ color, weight: 3.5, fillColor: '#ffffff', fillOpacity: 1 }}/>) }
    {labels && <Marker position={mid(coords, course.id === 'yeouido-park' ? .35 : .54)} icon={label}
      title={`${name} 상세 정보`} alt={`${name} 코스`} interactive={!picking} keyboard={!picking}
      eventHandlers={events} zIndexOffset={hovered ? 1000 : active ? 500 : 50}/>}
  </>
}
export function RepeatedSections({ segments }: { segments: Segment[] }) {
  return <>{segments.filter(s => s.count > 1).map((s, i) => <Polyline key={`${s.course_id}-${i}`}
    positions={s.coords} interactive={false} pathOptions={{ color: shade(s.color, s.count), weight: 6.3,
      opacity: 1, lineCap: 'round' }}/>)}</>
}
export function DraftPath({ coords, color, live }: { coords: Point[]; color: string; live: boolean }) {
  if (!coords.length) return null
  return <><Polyline positions={coords} interactive={false} pathOptions={{ color: '#ffffff', weight: 9, opacity: .8 }}/>
    <Polyline positions={coords} interactive={false} pathOptions={{ color, weight: 5.5, opacity: 1,
      dashArray: live ? undefined : '7 9', className: live ? '' : 'draft-path' }}/>
    {[coords[0], ...(coords.length > 1 ? [coords[coords.length - 1]] : [])].map((p, i) =>
      <CircleMarker key={i} center={p} radius={6} pathOptions={{ color: '#161710', weight: 2.5, fillColor: color, fillOpacity: 1 }}>
        <Tooltip>{i ? '도착점' : '출발점'}</Tooltip>
      </CircleMarker>)}
  </>
}
