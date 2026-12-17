import { Activity, Check, Crosshair, Fingerprint, Flag, Hand, LocateFixed, MapPin, MousePointer2,
  PencilLine, Play, Radio, Route, Square, Timer, Trash2, Undo2, Volume2, VolumeX, LoaderCircle } from 'lucide-react'
import type { Session } from '../hooks/useRunSession'
import { elapsed, type Mode } from '../types'

const modes: { key: Mode; label: string; Icon: typeof Radio }[] = [
  { key: 'gps', label: 'GPS 기록', Icon: LocateFixed },
  { key: 'estimate', label: '시간 · 거리', Icon: Timer },
  { key: 'manual', label: '직접 선택', Icon: MousePointer2 },
]
export default function RecordPanel({ session: s }: { session: Session }) {
  const { geo, path, mode } = s
  const busy = geo.locating || path.busy || s.saving
  const actionText = busy ? (geo.locating ? '위치 확인 중' : '경로 확인 중') : mode === 'gps'
    ? (geo.tracking ? '기록 종료' : s.gpsEnded ? '경로 확인' : '기록 시작')
    : mode === 'estimate' && !path.route ? '경로 제안' : '경로 인증'
  const help = mode === 'gps' ? (geo.tracking ? '달리는 동안 위치를 기록하고 있어요.' : '현재 위치를 따라 달린 경로를 실시간으로 기록해요.')
    : mode === 'estimate' ? (path.route ? '점선으로 표시된 예상 경로를 확인해 주세요.' : '달린 시간과 거리로 보행 가능한 경로를 제안해요.')
    : '지도에서 길을 누르거나 드래그해 달린 구간을 선택하세요.'
  return <section className="record-panel box" aria-label="러닝 기록 설정">
    <div className="record-heading"><h2><span className="record-mark"><Activity size={19}/></span>러닝 기록</h2>
      <div className="record-status"><span className={geo.tracking ? 'status-dot live' : 'status-dot'}/>
        {geo.tracking ? '기록 중' : '기록 대기'}<i/>
        <button className="bare-icon" aria-label={s.sound ? '인증 효과음 끄기' : '인증 효과음 켜기'}
          title={s.sound ? '인증 효과음 끄기' : '인증 효과음 켜기'} onClick={() => s.setSound(!s.sound)}>
          {s.sound ? <Volume2 size={15}/> : <VolumeX size={15}/>}</button></div>
    </div>
    <div className="record-actions"><div className="mode-group" aria-label="기록 방식">
      {modes.map(({key, label, Icon}) => <button key={key} className={`mode-option ${mode === key ? 'active' : ''}`}
        aria-pressed={mode === key} disabled={geo.tracking || busy} onClick={() => s.changeMode(key)}>
        <Icon size={16}/>{label}</button>)}
    </div><button className="primary-button press record-cta" disabled={busy || s.store.loading}
      onClick={() => void s.primary()}>{busy ? <LoaderCircle size={17} className="spin"/>
        : geo.tracking ? <Square size={15} fill="currentColor"/> : mode === 'gps'
          ? <Play size={15} strokeWidth={2.5} fill="currentColor"/> : <Flag size={16}/>} {actionText}</button></div>
    {mode === 'estimate' && <div className="estimate-fields">
      <label>달린 거리<span className="unit-field"><input type="number" min="0.1" max="42.2" step="0.1"
        value={s.km} onChange={e => s.updateEstimate('km', e.target.value)} aria-describedby={s.issue ? 'record-issue' : undefined}/><b>km</b></span></label>
      <label>달린 시간<span className="unit-field"><input type="number" min="1" max="1440" step="1"
        value={s.minutes} onChange={e => s.updateEstimate('minutes', e.target.value)} aria-describedby={s.issue ? 'record-issue' : undefined}/><b>분</b></span></label>
      <button className={`origin-button ${s.selectOrigin ? 'choosing' : ''}`} onClick={() => s.setSelectOrigin(!s.selectOrigin)}>
        <MapPin size={14}/>{s.selectOrigin ? '지도에서 선택 중' : s.path.origin ? '출발점 변경' : '출발점 선택'}</button>
      <small>{path.origin ? '지도에서 선택한 출발점' : geo.gps ? '현재 위치 기준' : '선택한 코스의 출발점 기준'}</small>
    </div>}
    {mode === 'manual' && <div className="manual-tools"><span><Route size={14}/>
      {path.points.length ? `${path.points.length}개 지점 · ${(path.route?.distance_km || 0).toFixed(2)} km` : '선택한 지점 없음'}</span>
      <button disabled={!path.points.length || busy} onClick={() => void path.undo()}><Undo2 size={13}/>되돌리기</button>
      <button disabled={!path.points.length || busy} onClick={path.clear}><Trash2 size={13}/>초기화</button></div>}
    {geo.tracking && <div className="live-strip"><i/>실시간 기록<strong>{elapsed(geo.seconds)}</strong>
      <span>·</span><strong>{geo.km.toFixed(2)} km</strong></div>}
    {s.issue ? <p className="field-error" id="record-issue" role="alert">{s.issue}</p>
      : <p className="record-help"><span className="help-dot">i</span>{help}</p>}
  </section>
}
