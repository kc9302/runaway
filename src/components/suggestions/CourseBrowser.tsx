import { useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpRight, Check, Clock3, MapPin, Route, Scan, Search } from 'lucide-react'
import Dialog from '../Dialog'
import type { GuideCourse, GuideLevel } from '../../data/suggestions'
import './browser.css'
interface Props {
  courses: GuideCourse[]
  initialLevel: GuideLevel
  onClose: () => void
  onPick: (course: GuideCourse) => void
  onShowArea: (courses: GuideCourse[]) => void
}
const levels = [
  { id: 'beginner', label: '초보' },
  { id: 'intermediate', label: '중급' },
  { id: 'advanced', label: '고급' },
] as const
function projectThumbnail(coords: GuideCourse['coords']) {
  if (!coords.length) return []
  const [originLat, originLng] = coords[0]
  const lngScale = Math.cos(originLat * Math.PI / 180)
  const projected = coords.map(([lat, lng]) => [(lng - originLng) * lngScale, originLat - lat] as const)
  let left = 0, right = 0, top = 0, bottom = 0
  for (const [x, y] of projected) {
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  // Keep north up and preserve the route's proportions on the square tile.
  const scale = 36 / (Math.max(right - left, bottom - top) || 1)
  const centerX = (left + right) / 2
  const centerY = (top + bottom) / 2
  return projected.map(([x, y]) => [24 + (x - centerX) * scale, 24 + (y - centerY) * scale] as const)
}
function RouteThumbnail({ coords, level }: Pick<GuideCourse, 'coords' | 'level'>) {
  const points = useMemo(() => projectThumbnail(coords), [coords])
  const first = points[0]
  const last = points[points.length - 1]
  const distinctEnds = first && last && Math.hypot(first[0] - last[0], first[1] - last[1]) > 3
  return <svg className="suggestion-browser-tile" width="48" height="48" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    {points.length > 1 && <polyline points={points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')}
      fill="none" stroke="currentColor" strokeWidth="2.3" strokeDasharray={level === 'advanced' ? '5.5 2.5 1 2.5' : '2.4 3.2'}
      strokeLinecap="round" strokeLinejoin="round"/>}
    {first && <circle cx={first[0]} cy={first[1]} r="2.4" fill="var(--color-surface)" stroke="currentColor" strokeWidth="1.5"/>}
    {distinctEnds && <circle cx={last[0]} cy={last[1]} r="1.8" fill="currentColor"/>}
  </svg>
}
const searchKey = (value: string) => value.normalize('NFC').toLocaleLowerCase('ko-KR').replace(/\s+/g, '')
export default function CourseBrowser({ courses, initialLevel, onClose, onPick, onShowArea }: Props) {
  const [level, setLevel] = useState<GuideLevel>(initialLevel)
  const [district, setDistrict] = useState('')
  const [query, setQuery] = useState('')
  const resultsId = useId()
  const list = useRef<HTMLDivElement>(null)
  const catalogs = useMemo(() => {
    const grouped: Record<GuideLevel, GuideCourse[]> = { beginner: [], intermediate: [], advanced: [] }
    for (const course of courses) grouped[course.level].push(course)
    return grouped
  }, [courses])
  const levelCourses = catalogs[level]
  const districts = useMemo(() => [...new Set(courses.map(course => course.district))]
    .sort((a, b) => a.localeCompare(b, 'ko-KR')), [courses])
  const selectedDistrict = districts.includes(district) ? district : ''
  const needle = searchKey(query)
  const results = useMemo(() => levelCourses.filter(course =>
    (!selectedDistrict || course.district === selectedDistrict) &&
    (!needle || searchKey(course.name).includes(needle) || searchKey(course.district).includes(needle))),
  [levelCourses, selectedDistrict, needle])
  function resetScroll() {
    if (list.current) list.current.scrollTop = 0
  }
  return createPortal(<div className="suggestion-browser-portal" data-level={level}>
    <Dialog title="러닝 코스 둘러보기" eyebrow="서울 러닝 · 예시 코스" onClose={onClose}>
      <div className="suggestion-browser-body">
        <p className="suggestion-browser-intro"><span className="suggestion-browser-dash" aria-hidden="true"/>
          <span>{level === 'advanced' && <strong>고급 코스는 10km 이상이에요. </strong>}
            점선으로 보이는 제안 코스는 내 기록이나 인증 횟수에 포함되지 않아요.</span></p>
        <div className="suggestion-browser-levels" role="group" aria-label="코스 난이도">
          {levels.map(option => <button key={option.id} type="button" className="suggestion-browser-level"
            data-level={option.id} aria-pressed={level === option.id} onClick={() => {
              if (level === option.id) return
              setLevel(option.id)
              resetScroll()
            }}>
            <span className="suggestion-browser-level-label">{option.label} 코스</span>
            <span className="suggestion-browser-count">{catalogs[option.id].length}개</span>
            <Check className="suggestion-browser-level-check" size={16} aria-hidden="true"/>
          </button>)}
        </div>
        <div className="suggestion-browser-filters">
          <label className="suggestion-browser-field"><span>자치구</span>
            <select value={selectedDistrict} onChange={event => { setDistrict(event.target.value); resetScroll() }}>
              <option value="">서울 전체</option>
              {districts.map(name => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label className="suggestion-browser-field"><span>코스 이름·자치구 검색</span>
            <span className="suggestion-browser-search"><Search size={16} aria-hidden="true"/>
              <input type="search" autoComplete="off" value={query} placeholder="예: 공원, 마포구"
                onChange={event => { setQuery(event.target.value); resetScroll() }}/>
            </span>
          </label>
        </div>
        <div className="suggestion-browser-results-bar">
          <h3 id={resultsId} className="suggestion-browser-results-title">
            {selectedDistrict || '서울 전체'}<span className="suggestion-browser-count" role="status">
              <span className="visually-hidden">검색 결과 </span>{results.length}개</span>
          </h3>
          <button type="button" className="suggestion-browser-map press" disabled={!results.length} onClick={() => {
            onShowArea(results)
            onClose()
          }}><Scan size={16} aria-hidden="true"/>{needle ? '검색 결과' : selectedDistrict || '서울 전체'} 지도에서 보기</button>
        </div>
        <div className="suggestion-browser-scroll" ref={list}>
          {results.length ? <ul className="suggestion-browser-list" aria-labelledby={resultsId} role="list">
            {results.map(course => <li key={course.id}>
              <button type="button" className="suggestion-browser-course" onClick={() => { onPick(course); onClose() }}>
                <RouteThumbnail coords={course.coords} level={course.level}/>
                <span className="suggestion-browser-copy">
                  <strong>{course.name}</strong>
                  <span className="suggestion-browser-meta">
                    <span><MapPin size={12} aria-hidden="true"/>{course.district}</span>
                    <span><Route size={12} aria-hidden="true"/>{course.distance_km.toFixed(2)} km</span>
                    <span><Clock3 size={12} aria-hidden="true"/>약 {course.minutes}분</span>
                  </span>
                </span>
                <span className="visually-hidden">지도에서 확대</span>
                <span className="suggestion-browser-arrow" aria-hidden="true"><ArrowUpRight size={16}/></span>
              </button>
            </li>)}
          </ul> : <p className="suggestion-browser-empty">
            <Search size={20} aria-hidden="true"/>
            {levelCourses.length ? '조건에 맞는 코스가 없어요. 자치구나 검색어를 바꿔 보세요.' : '이 난이도에 제안된 코스가 아직 없어요.'}
          </p>}
        </div>
        <p className="suggestion-browser-pace">예상 시간은 1km당 8분을 기준으로 계산했어요.</p>
      </div>
    </Dialog>
  </div>, document.body)
}
