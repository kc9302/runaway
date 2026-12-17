import { useState } from 'react'
import { useGps } from './useGps'
import { usePreferences } from './usePreferences'
import { useRoute } from './useRoute'
import { useCourses } from './useCourses'
import { chime, errorText, request } from '../lib/requests'
import type { Course, Mode, Point, Review, Route } from '../types'
export function useRunSession(notify: (text: string) => void) {
  const store = useCourses(notify)
  const geo = useGps(notify)
  const path = useRoute(notify)
  const [mode, setMode] = useState<Mode>('gps')
  const [detailId, setDetailId] = useState<string | null>(null)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [review, setReview] = useState<Review | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const preferences = usePreferences(notify)
  const sound = preferences.values.sound
  const setSound = (v: boolean) => { void preferences.change('sound', v) }
  const [drawKey, setDrawKey] = useState(0)
  const [km, setKm] = useState('3')
  const [minutes, setMinutes] = useState('20')
  const [issue, setIssue] = useState('')
  const [selectOrigin, setSelectOrigin] = useState(false)
  const [gpsEnded, setGpsEnded] = useState(false)
  const detail = store.data.courses.find(c => detailId === c.id) || null
  const picking = mode === 'manual' || (mode === 'estimate' && selectOrigin)
  const draft = geo.tracking ? geo.trace : path.route?.coords || (mode === 'estimate' && path.origin ? [path.origin] : [])
  function openReview(route: Route, sec: number, method: Mode, course: Course | null = null) {
    if (route.coords.length < 2 || !route.distance_km) { notify('달린 구간을 먼저 선택해 주세요.'); return }
    setDetailId(null)
    setSaveError('')
    setReview({ route, seconds: sec, mode: method, course, requestId: crypto.randomUUID() })
  }
  function changeMode(next: Mode) {
    if (geo.tracking || geo.locating || path.busy || mode === next) return
    setMode(next)
    setDetailId(null)
    setIssue('')
    path.clear()
    setSelectOrigin(false)
    setGpsEnded(false)
  }
  function showCourse(id: string) {
    const course = store.data.courses.find(c => c.id === id)
    if (!course) return
    store.select(course)
    setDetailId(id)
  }
  async function repeatCourse() {
    if (!detail || geo.tracking || path.busy) return
    const route = { coords: detail.coords, distance_km: store.data.records.find(r => r.course_id === detail.id)?.distance_km || detail.distance_km,
      segment_ids: detail.segment_ids || [] }
    path.setRoute(route)
    const last = store.data.records.find(r => r.course_id === detail.id)
    openReview(route, last?.duration_sec || detail.duration_sec, 'manual', detail)
  }
  function pick(point: Point) {
    setDetailId(null)
    if (mode === 'manual') { void path.manual([point]); return }
    if (mode === 'estimate' && selectOrigin) {
      path.clear(); path.setOrigin(point); setSelectOrigin(false); setIssue('')
      notify('출발점을 선택했어요. 예상 경로를 만들어 보세요.')
    }
  }
  function updateEstimate(field: 'km' | 'minutes', value: string) {
    if (field === 'km') { setKm(value); path.clear() } else setMinutes(value)
    setIssue('')
  }
  async function primary() {
    if (path.busy || saving || geo.locating) return
    setIssue('')
    if (mode === 'gps') {
      if (gpsEnded && path.route) { openReview(path.route, geo.seconds, 'gps'); return }
      if (!geo.tracking && !gpsEnded) { path.clear(); setDetailId(null); geo.locate(true); return }
      geo.stop()
      if (geo.trace.length < 2 || geo.km < .01) {
        setGpsEnded(false); notify('기록을 종료했어요. 10m 이상 이동한 경로부터 인증할 수 있어요.'); return
      }
      setGpsEnded(true)
      const route = await path.calculate(geo.trace, 'gps')
      if (route) openReview(route, geo.seconds, 'gps')
    } else if (mode === 'estimate') {
      if (!km || !Number.isFinite(+km) || +km < .1 || +km > 42.2) {
        setIssue('거리는 0.1~42.2km 사이로 입력해 주세요.'); return
      }
      if (!minutes || !Number.isFinite(+minutes) || +minutes < 1 || +minutes > 1440) {
        setIssue('시간은 1~1,440분 사이로 입력해 주세요.'); return
      }
      if (path.route) { openReview(path.route, +minutes * 60, 'estimate'); return }
      const origin = path.origin || geo.gps || store.active?.coords[0] || store.data.courses[0]?.coords[0]
      if (!origin) { setIssue('지도에서 출발점을 먼저 선택해 주세요.'); setSelectOrigin(true); return }
      const route = await path.calculate([origin], 'estimate', +km)
      if (route) { setSelectOrigin(false); setDetailId(null); notify('점선 경로를 확인한 뒤 인증해 주세요.') }
    } else if (path.route && path.route.coords.length > 1) {
      openReview(path.route, Math.max(60, path.route.distance_km * 360), 'manual')
    } else { setIssue('지도 위의 길에 출발점과 도착점을 선택해 주세요.') }
  }
  function editReview() {
    if (!review) return
    setMode('manual')
    path.adopt(review.route)
    setReview(null)
    setIssue('')
    notify('구간을 추가하거나 마지막 지점을 되돌릴 수 있어요.')
  }
  async function save(name: string, color: string, seconds: number) {
    if (!review || saving) return
    setSaving(true)
    setSaveError('')
    try {
      const saved = await request<{ course_id: string }>('runs', {
        course_id: review.course?.id || null, name, color, coords: review.route.coords,
        segment_ids: review.route.segment_ids, method: review.mode, distance_km: review.route.distance_km,
        duration_sec: Math.max(1, Math.round(seconds)), request_id: review.requestId,
      })
      if (sound) chime()
      const next = await store.refresh()
      const course = next?.courses.find(c => c.id === saved.course_id)
      if (course) store.select(course)
      path.clear()
      setReview(null)
      setMode('gps')
      setGpsEnded(false)
      setDrawKey(k => k + 1)
      notify('인증 완료! 달린 길에 새로운 색을 채웠어요.')
    } catch (err) { setSaveError(errorText(err)) }
    finally { setSaving(false) }
  }
  return { store, geo, path, mode, changeMode, detail, setDetailId, hoverId, setHoverId, review, setReview,
    editReview, preferences, sound, setSound, saving, saveError, save, drawKey, km, minutes, issue, updateEstimate, showCourse, repeatCourse,
    selectOrigin, setSelectOrigin, picking, pick, draft, primary, gpsEnded }
}
export type Session = ReturnType<typeof useRunSession>
