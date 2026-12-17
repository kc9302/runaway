import { ArrowUpRight, Clock3, MapPin, Route, X } from 'lucide-react'
import { advancedCourses, beginnerCourses, intermediateCourses, guideCourses, guideStyle, type GuideCourse } from '../../data/suggestions'
import './guide-strip.css'
function PocketMap() {
  return <svg viewBox="0 0 58 42" fill="none" aria-hidden="true" className="pocket-map">
    <path d="m3 9 17-5 17 4 16-5 2 29-17 6-18-4-16 5z" fill="#fffcef" stroke="#172b27" strokeWidth="2"/>
    <path d="m20 5 1 28 16 4-1-28z" fill="#b3dac7"/>
    <path d="m20 4 1 30m16-26 1 30" stroke="#172b27" strokeWidth="1"/>
    <path d="m5 22 14-4 18 7 17-5M13 7l1 28m32-29 1 28" stroke="#7aafa4" strokeWidth="1"/>
    <path d="m10 28 7-9 8 3 6-10 13 1" stroke="#14786c" strokeWidth="2.7" strokeDasharray="3 3" strokeLinecap="round"/>
    <path d="m8 15 7-2 9 11 9 5 13-4" stroke="#7044ad" strokeWidth="2.2" strokeDasharray="5 3" strokeLinecap="round"/>
    <circle cx="10" cy="28" r="2.4" fill="#fff" stroke="#14786c" strokeWidth="2"/>
    <path d="M42 8v11m.5-11 7-1-2 3 2 2-7 1" fill="#ffac51" stroke="#172b27" strokeWidth="1.5" strokeLinejoin="round"/>
  </svg>
}
export function GuideStrip({ onBrowse, disabled }: { onBrowse: () => void; disabled: boolean }) {
  return <div className="guide-strip">
    <PocketMap/>
    <div className="guide-strip-copy">
      <span className="guide-edition">SEOUL COURSE GUIDE</span>
      <div className="guide-strip-title"><h2>서울 러닝 코스</h2><b>{guideCourses.length}</b></div>
    </div>
    <span className="guide-strip-caption">
      <span data-level="beginner">초보 {beginnerCourses.length}</span>
      <span data-level="intermediate">중급 {intermediateCourses.length}</span>
      <span data-level="advanced">고급 {advancedCourses.length} · 10km 이상</span>
    </span>
    <button type="button" className="guide-browse press" disabled={disabled} onClick={onBrowse}
      title={disabled ? '구간 선택이나 기록을 마친 뒤 둘러볼 수 있어요.' : '자치구와 난이도별 코스 둘러보기'}>
      코스 둘러보기 <ArrowUpRight size={15}/>
    </button>
  </div>
}
export function GuideBrief({ course, onClose }: { course: GuideCourse; onClose: () => void }) {
  return <section className="guide-brief" data-level={course.level} aria-label="선택한 제안 코스" aria-live="polite">
    <div className="guide-brief-top"><span>{guideStyle[course.level].name} 코스 제안</span><small>예시 · 미인증</small>
      <button className="bare-icon" aria-label="제안 코스 정보 닫기" onClick={onClose}><X size={15}/></button></div>
    <h3>{course.name}</h3><div className="guide-brief-meta"><span><MapPin size={12}/>{course.district}</span>
      <span><Route size={12}/>{course.distance_km.toFixed(2)} km</span><span><Clock3 size={12}/>약 {course.minutes}분</span></div>
  </section>
}
