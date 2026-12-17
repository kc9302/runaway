import { useCallback, useEffect, useRef, useState } from 'react'
import { Activity, ArrowUpRight, Check, CircleHelp, Flag, MapPin, RefreshCw, Route, X } from 'lucide-react'
import { Header, Overview } from './components/Header'
import Sidebar from './components/Sidebar'
import RunMap from './components/map/RunMap'
import RecordPanel from './components/RecordPanel'
import CourseDetail from './components/CourseDetail'
import ReviewDialog from './components/ReviewDialog'
import Dialog from './components/Dialog'
import { useRunSession } from './hooks/useRunSession'
import './index.css'
export default function App() {
  const [toast, setToast] = useState('')
  const [help, setHelp] = useState(false)
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null)
  const notify = useCallback((text: string) => {
    setToast(text)
    if (timeout.current) clearTimeout(timeout.current)
    timeout.current = setTimeout(() => setToast(''), 5200)
  }, [])
  useEffect(() => {
    document.title = '서울시 달리기 지도 · SEOUL RUNNING CLUB'
    return () => { if (timeout.current) clearTimeout(timeout.current) }
  }, [])
  const s = useRunSession(notify)
  const { store, geo } = s
  const closeDetail = useCallback(() => s.setDetailId(null), [s.setDetailId])
  return <><Header/><main className="workspace">
    <Overview stats={store.data.stats} sample={store.sample} loading={store.loading}/>
    {store.error && <div className="connection-error" role="alert">{store.error}
      <button onClick={() => void store.refresh()}><RefreshCw size={14}/>다시 불러오기</button></div>}
    <div className="work-grid">
      <Sidebar courses={store.data.courses} activeId={store.activeId} color={store.color} loading={store.loading}
        sample={store.sample} busy={store.colorBusy || s.saving} onCourse={s.showCourse}
        onHover={s.setHoverId} onColor={value => void store.recolor(value)}/>
      <div className="map-column"><section className="map-frame box" aria-label="서울 달리기 지도">
        <RunMap showRoutes={s.preferences.values.routes} showLabels={s.preferences.values.labels}
          showSuggestions={s.preferences.values.suggestions} tracking={geo.tracking || geo.locating}
          showIntermediate={s.preferences.values.intermediate}
          onIntermediate={() => void s.preferences.change('intermediate', !s.preferences.values.intermediate)}
          showAdvanced={s.preferences.values.advanced}
          onAdvanced={() => void s.preferences.change('advanced', !s.preferences.values.advanced)}
          detailId={s.detail?.id || null} closeDetail={closeDetail}
          onSuggestions={() => void s.preferences.change('suggestions', !s.preferences.values.suggestions)}
          onRoutes={() => void s.preferences.change('routes', !s.preferences.values.routes)}
          onLabels={() => void s.preferences.change('labels', !s.preferences.values.labels)} courses={store.data.courses} segments={store.data.segments} activeId={store.activeId} hoverId={s.hoverId} mode={s.mode}
          picking={s.picking} draft={s.draft} gps={geo.gps} focus={geo.focus} color={store.color}
          onPick={s.pick} onTrace={pts => { if (s.mode === 'manual') void s.path.manual(pts) }}
          onCourse={s.showCourse} onLocate={() => { if (!geo.tracking) geo.locate() }} drawKey={s.drawKey}/>
        {s.detail && <CourseDetail course={s.detail} records={store.data.records} busy={s.path.busy || geo.tracking}
          onClose={() => s.setDetailId(null)} onRepeat={() => void s.repeatCourse()}/>}
      </section><RecordPanel session={s}/></div>
    </div>
    <footer className="bottom-bar"><span><span className="footer-mark"/>SEOUL RUNNING CLUB
      <i/> <span className="footer-tag">나만의 발자국, 나만의 지도</span></span>
      <button onClick={() => setHelp(true)}><CircleHelp size={14}/> 이용 가이드 <ArrowUpRight size={13}/></button></footer>
  </main>
    {s.review && <ReviewDialog key={s.review.requestId} review={s.review} color={store.color} saving={s.saving}
      error={s.saveError} onClose={() => s.setReview(null)} onEdit={s.editReview} onSave={s.save}/>}
    {help && <Dialog title="러닝 맵 이용 가이드" eyebrow="RUNNER’S GUIDE" onClose={() => setHelp(false)}>
      <ol className="guide-list"><li><b>기록 방식을 선택하세요.</b><p>GPS로 이동을 기록하거나, 시간·거리로 예상 경로를 제안받거나, 지도에서 길을 직접 선택할 수 있어요.</p></li>
      <li><b>달린 길을 확인하세요.</b><p>직접 선택 모드에서는 길을 누르거나 드래그해요. 되돌리기로 마지막 지점을 취소할 수 있어요.</p></li>
      <li><b>코스에 나만의 색을 더하세요.</b><p>이름과 소요 시간을 확인한 뒤 인증하세요. 다음 달리기에 같은 구간을 인증하면 색이 한 단계 더 짙어져요.</p></li></ol>
      <div className="guide-note"><MapPin size={17}/><p>서울의 실제 보행로를 기준으로 경로를 연결해요. 처음에는 예시 기록을 보여주며, 첫 인증부터 내 기록만 합산해요.</p></div>
      <button className="primary-button press full" onClick={() => setHelp(false)}>알겠어요 <Check size={16}/></button>
    </Dialog>}
    <div className="toast-region" aria-live="polite" aria-atomic="true">{toast && <div className="toast">
      <Activity size={17}/><span>{toast}</span><button className="bare-icon" aria-label="메시지 닫기"
        onClick={() => setToast('')}><X size={15}/></button></div>}</div>
  </>
}
