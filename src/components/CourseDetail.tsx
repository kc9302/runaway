import { ArrowUpRight, Flag, Timer, Route, X, BadgeCheck, Clock3 } from 'lucide-react'
import type { Course, RunRecord } from '../types'
import { duration } from '../types'
import { RouteTile } from './Sidebar'

export default function CourseDetail({ course, records, onClose, onRepeat, busy }: {
  course: Course; records: RunRecord[]; onClose: () => void; onRepeat: () => void; busy: boolean
}) {
  const history = records.filter(r => r.course_id === course.id)
  return <section className="course-detail box" aria-label={`${course.name} 코스 정보`}>
    <div className="detail-kicker"><span className="eyebrow">COURSE DETAILS</span>
      <button className="bare-icon" aria-label="코스 정보 닫기" onClick={onClose}><X size={16}/></button></div>
    <div className="detail-name"><RouteTile course={course} index={88}/><div><span className="detail-label">
      {course.is_sample ? '예시 코스' : '나의 코스'}</span><h3>{course.name}</h3></div></div>
    <dl className="detail-stats"><div><dt><Route size={13}/>코스 거리</dt><dd>{course.distance_km.toFixed(2)} km</dd></div>
      <div><dt><BadgeCheck size={13}/>누적 인증</dt><dd>{course.count}회</dd></div>
      <div><dt><Timer size={13}/>최근 시간</dt><dd>{duration(course.duration_sec)}</dd></div></dl>
    <details className="history"><summary><Clock3 size={13}/> 최근 인증 기록 <span>{history.length}개</span></summary>
      <ul>{history.length ? history.map(r => <li key={r.id}><span>{new Date(r.created_at).toLocaleDateString('ko-KR',
        { month:'short', day:'numeric' })}{r.is_sample ? ' · 예시' : ''}</span><b>{duration(r.duration_sec)}</b></li>)
        : <li>아직 인증 기록이 없어요.</li>}</ul></details>
    <button className="detail-repeat" onClick={onRepeat} disabled={busy}><Flag size={14}/> 이 코스로 기록하기 <ArrowUpRight size={15}/></button>
  </section>
}
