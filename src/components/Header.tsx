import { BadgeCheck, Timer, Route } from 'lucide-react'
import { Runner, ShoeArt } from './Artwork'
import type { Stats } from '../types'

export function Header() {
  return <header className="hero"><div className="hero-inner">
    <div className="brand">
      <div className="brand-kicker"><i/> SEOUL RUNNING CLUB <span className="mini-checker"/></div>
      <div className="brand-heading"><span className="runner-logo"><Runner size={41}/></span>
        <h1>서울시 달리기 지도</h1></div>
      <p>달린 만큼 색칠하는, 나만의 서울 러닝 맵.</p>
    </div>
    <div className="hero-art" aria-hidden="true"><span className="speed-type">RUN<br/>THE CITY<span>.</span></span>
      <span className="print-dots"/><ShoeArt/><span className="hero-checker"/></div>
  </div></header>
}

export function Overview({ stats, sample, loading }: { stats: Stats; sample: boolean; loading: boolean }) {
  const mins = Math.floor(stats.duration_sec / 60)
  const cards = [
    { label: '누적 달린 거리', en: 'TOTAL DISTANCE', Icon: Route, iconClass: 'orange',
      value: <>{loading ? '—' : stats.distance_km.toFixed(1)}<em>km</em></> },
    { label: '누적 달린 시간', en: 'TOTAL TIME', Icon: Timer, iconClass: 'blue',
      value: <>{loading ? '—' : Math.floor(mins / 60)}<em>시간</em>{loading ? '—' : mins % 60}<em>분</em></> },
    { label: '누적 인증 횟수', en: 'TOTAL RUNS', Icon: BadgeCheck, iconClass: 'green',
      value: <>{loading ? '—' : stats.count}<em>회</em></> },
  ]
  return <section aria-label={sample ? '예시 기록 요약' : '나의 달리기 요약'} className="stats-grid">
    {cards.map(({label, en, Icon, iconClass, value}) => <div key={en} className="stat-card box">
      <span className={`stat-symbol ${iconClass}`}><Icon size={29} strokeWidth={2.1}/></span>
      <div className="stat-copy"><div className="stat-label">{label}{sample && <small className="sample-label">예시</small>}</div><strong className="tabular">{value}</strong></div>
      <span className="stat-code">{en}</span><span className={`stat-stripes ${iconClass}`} aria-hidden="true"/>
    </div>)}
  </section>
}
