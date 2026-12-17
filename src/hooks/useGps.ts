import { useCallback, useEffect, useRef, useState } from 'react'
import { measure, type Point } from '../types'

export function useGps(notify: (text: string) => void) {
  const [gps, setGps] = useState<Point | null>(null)
  const [focus, setFocus] = useState<{ point: Point; key: number } | null>(null)
  const [tracking, setTracking] = useState(false)
  const [locating, setLocating] = useState(false)
  const [trace, setTrace] = useState<Point[]>([])
  const [seconds, setSeconds] = useState(0)
  const watch = useRef<number | null>(null)
  const session = useRef(0)
  const started = useRef(0)
  const weak = useRef(false)
  const opts = { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
  const stop = useCallback(() => {
    session.current += 1
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current)
    watch.current = null
    setTracking(false)
    setLocating(false)
  }, [])
  useEffect(() => {
    let alive = true
    navigator.geolocation?.getCurrentPosition(p => {
      if (!alive) return
      const point: Point = [p.coords.latitude, p.coords.longitude]
      setGps(point)
      if (point[0] > 37.41 && point[0] < 37.7 && point[1] > 126.76 && point[1] < 127.2) {
        setFocus({ point, key: Date.now() })
      }
    }, () => {}, { maximumAge: 45000, timeout: 6500 })
    return () => { alive = false; stop() }
  }, [stop])
  useEffect(() => {
    if (!tracking) return
    const interval = setInterval(() => setSeconds(Math.floor((Date.now() - started.current) / 1000)), 500)
    return () => clearInterval(interval)
  }, [tracking])
  function locate(record = false) {
    if (!navigator.geolocation) { notify('이 기기에서는 위치를 사용할 수 없어요. 직접 선택을 이용해 주세요.'); return }
    if (locating) return
    const token = ++session.current
    setLocating(true)
    navigator.geolocation.getCurrentPosition(p => {
      if (token !== session.current) return
      setLocating(false)
      const first: Point = [p.coords.latitude, p.coords.longitude]
      setGps(first)
      if (first[0] < 37.41 || first[0] > 37.7 || first[1] < 126.76 || first[1] > 127.2) {
        notify('현재 위치가 서울 밖이에요. 지도에서 서울의 코스를 선택해 주세요.'); return
      }
      setFocus({ point: first, key: Date.now() })
      if (!record) { notify('현재 위치로 지도를 이동했어요.'); return }
      started.current = Date.now()
      setSeconds(0)
      setTrace(p.coords.accuracy <= 75 ? [first] : [])
      weak.current = false
      setTracking(true)
      watch.current = navigator.geolocation.watchPosition(pos => {
        if (token !== session.current) return
        if (pos.coords.accuracy > 75) {
          if (!weak.current) notify('위치 신호가 약해요. 정확한 위치가 잡히면 기록을 이어가요.')
          weak.current = true
          return
        }
        weak.current = false
        const point: Point = [pos.coords.latitude, pos.coords.longitude]
        setGps(point)
        setTrace(prev => !prev.length || measure(prev[prev.length - 1], point) > 0.004 ? [...prev, point] : prev)
      }, err => {
        if (err.code === 1) stop()
        notify('위치 신호를 확인해 주세요. 지금까지의 경로는 남아 있어요.')
      }, opts)
    }, err => {
      if (token !== session.current) return
      setLocating(false)
      notify(err.code === 1 ? '위치 권한이 필요해요. 권한을 허용하거나 ‘직접 선택’을 이용해 주세요.'
        : '현재 위치를 찾지 못했어요. 다시 시도하거나 직접 경로를 선택해 주세요.')
    }, opts)
  }
  const km = trace.reduce((v, p, i) => i ? v + measure(trace[i - 1], p) : 0, 0)
  return { gps, focus, setFocus, tracking, locating, trace, seconds, km, locate, stop }
}
