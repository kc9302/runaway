import { useState } from 'react'
import { BadgeCheck, Check, Route, Timer, ArrowRight, LoaderCircle, MapPin } from 'lucide-react'
import Dialog from './Dialog'
import { palette, type Review } from '../types'

export default function ReviewDialog({ review, color, saving, error, onClose, onEdit, onSave }: {
  review: Review; color: string; saving: boolean; error: string; onClose: () => void; onEdit: () => void;
  onSave: (name: string, color: string, seconds: number) => Promise<void>
}) {
  const [name, setName] = useState(review.course?.name || '나의 러닝 코스')
  const [selected, setSelected] = useState(review.course?.color || color)
  const [minutes, setMinutes] = useState(String(Math.max(1, Math.round(review.seconds / 60))))
  const [fieldError, setFieldError] = useState('')
  return <Dialog title="달린 코스 인증" eyebrow="FINISH YOUR RUN" onClose={onClose} busy={saving}>
    <p className="dialog-intro">경로와 기록을 확인하고, 나만의 색으로 칠해요.</p>
    <div className="review-summary"><span className="review-pin" style={{ backgroundColor: selected }}><MapPin size={23}/></span>
      <div><small>선택한 경로</small><strong>{review.route.distance_km.toFixed(2)} <i>km</i></strong></div>
      <Route size={30} className="review-summary-end"/></div>
    {review.mode === 'estimate' && <p className="inline-notice">입력한 거리로 제안한 예상 경로예요. 실제 달린 길과 맞는지 확인해 주세요.</p>}
    <form onSubmit={e => {
      e.preventDefault()
      if (!name.trim()) { setFieldError('코스 이름을 입력해 주세요.'); return }
      if (!Number.isFinite(+minutes) || +minutes <= 0 || +minutes > 1440) {
        setFieldError('달린 시간은 1분에서 1,440분 사이로 입력해 주세요.'); return
      }
      setFieldError('')
      void onSave(name.trim(), selected, review.mode === 'gps' && !review.course ? review.seconds : Math.round(+minutes * 60))
    }} noValidate>
      <label className="field-label">코스 이름<input maxLength={28} value={name} readOnly={!!review.course}
        onChange={e => setName(e.target.value)} placeholder="코스 이름을 입력하세요" required autoComplete="off"/></label>
      <label className="field-label">달린 시간<span className="unit-field"><input type="number" value={minutes} min="1" max="1440"
        readOnly={review.mode === 'gps' && !review.course} onChange={e => setMinutes(e.target.value)} required/><span>분</span></span></label>
      <fieldset className="color-field"><legend>코스 색상</legend><div className="swatches">{palette.map(c =>
        <button type="button" key={c.hex} className="swatch" aria-label={`${c.name} 선택`} aria-pressed={selected === c.hex}
          style={{ background: c.hex }} onClick={() => setSelected(c.hex)}>
          {selected.toUpperCase() === c.hex && <Check size={17} strokeWidth={3}/>}</button>)}</div></fieldset>
      {(fieldError || error) && <p className="field-error" role="alert">{fieldError || error}</p>}
      <button type="submit" className="primary-button press full" disabled={saving}>
        {saving ? <LoaderCircle className="spin" size={18}/> : <BadgeCheck size={19}/>}{saving ? '인증을 저장하는 중' : '코스 인증하기'}
        <ArrowRight size={17}/></button>
      <button className="review-edit" type="button" disabled={saving} onClick={onEdit}><Route size={13}/>지도에서 경로 수정</button>
    </form>
  </Dialog>
}
