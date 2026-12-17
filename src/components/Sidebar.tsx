import { Check, ChevronRight, Flag, Layers2, Palette, Sparkles, ArrowUpRight, MapPin } from 'lucide-react'
import { palette, type Course } from '../types'
export function RouteTile({ course, index = 0 }: { course: Course; index?: number }) {
  const coords = course.coords
  const ys = coords.map(p => -p[0])
  const xs = coords.map(p => p[1] * .793)
  const xMin = Math.min(...xs), yMin = Math.min(...ys)
  const range = Math.max(Math.max(...xs) - xMin, Math.max(...ys) - yMin, .00001)
  const shiftX = (48 - (Math.max(...xs) - xMin) / range * 38) / 2
  const shiftY = (48 - (Math.max(...ys) - yMin) / range * 38) / 2
  const pts = coords.map((_, i) => [(xs[i] - xMin) / range * 38 + shiftX, (ys[i] - yMin) / range * 38 + shiftY])
  return <svg className="route-tile" viewBox="0 0 48 48" style={{ backgroundColor: course.color + '0d' }} aria-hidden="true">
    <defs><pattern id={`grid${index}`} width="8" height="8" patternUnits="userSpaceOnUse">
      <path d="M8 0H0v8" fill="none" stroke={course.color} strokeWidth=".65" opacity=".33"/>
    </pattern></defs><rect width="48" height="48" fill={`url(#grid${index})`}/>
    <polyline points={pts.map(p => p.join(',')).join(' ')} fill="none" stroke={course.color}
      strokeWidth="3.1" strokeLinejoin="round" strokeLinecap="round"/>
    {[pts[0], pts[pts.length - 1]].filter(Boolean).map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="2.2"
      strokeWidth="1.6" stroke={course.color} fill="white"/>)}
  </svg>
}
interface Props {
  courses: Course[]; activeId: string | null; color: string; loading: boolean; sample: boolean; busy: boolean;
  onCourse: (id: string) => void; onHover: (id: string | null) => void; onColor: (color: string) => void;
}
export default function Sidebar(p: Props) {
  return <aside className="sidebar">
    <section className="courses-panel box"><div className="section-heading"><h2><Flag size={20}/>최근 코스</h2>
      <span className="count-pill">{String(p.courses.length).padStart(2,'0')}</span></div>
      <div className="course-list">{p.loading ? <p className="list-hint">코스를 불러오는 중이에요…</p>
        : !p.courses.length ? <p className="list-hint">첫 번째 달리기를 기록해 보세요.</p> : p.courses.map((course, index) =>
        <button key={course.id} className={`course-item ${course.id === p.activeId ? 'selected' : ''}`}
          style={{ '--course-color': course.color } as React.CSSProperties} onClick={() => p.onCourse(course.id)}
          onMouseEnter={() => p.onHover(course.id)} onMouseLeave={() => p.onHover(null)}>
          <RouteTile course={course} index={index}/><span className="course-text"><b>{course.name}</b>
            <span className="course-meta"><span>{course.distance_km.toFixed(2)} km</span><i/>인증 {course.count}회</span>
          </span><ChevronRight size={15} className="course-chevron"/>
        </button>)}
      </div><div className="course-foot"><span className="tiny-dot"/>{p.sample ? '예시 코스 미리보기' : '저장된 코스'}
        <span>COURSE LOG</span></div>
    </section>
    <section className="palette-panel box"><div className="section-heading"><h2><Palette size={20}/>코스 색상</h2>
      <span className="microtype">PALETTE</span></div>
      <div className="swatches">{palette.map(c => <button key={c.hex} title={`${c.name} 색상`} aria-label={`${c.name} 색상`}
        aria-pressed={p.color.toUpperCase() === c.hex.toUpperCase()} disabled={p.busy} onClick={() => p.onColor(c.hex)}
        className="swatch" style={{ backgroundColor: c.hex }}>
        {p.color.toUpperCase() === c.hex.toUpperCase() && <Check size={18} strokeWidth={3}/>}
      </button>)}</div>
      <p>선택한 색으로 코스를 칠해요.</p>
    </section>
    <div className="tip-panel"><span className="tip-symbol"><Sparkles size={19}/></span>
      <div><strong>러닝 TIP</strong><p>같은 길을 달릴수록<br/>코스의 색이 더 진해져요!</p></div>
      <span className="tip-decoration" aria-hidden="true"><Layers2 size={46} strokeWidth={1.5}/></span>
    </div>
  </aside>
}
