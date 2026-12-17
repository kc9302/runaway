import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { useMap } from 'react-leaflet'
import { Layers, Check, Crosshair, Minus, Plus, Map, MapPin, Scan, Hand, MousePointer2 } from 'lucide-react'
import type { Course, Point } from '../../types'
export function MapCamera({ courses, focus }: { courses: Course[]; focus: {point: Point; key: number} | null }) {
  const map = useMap()
  const framed = useRef(false)
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }))
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])
  useEffect(() => {
    if (framed.current || focus) return
    const pts = courses.flatMap(c => c.coords)
    if (!pts.length) return
    framed.current = true
    fitCourses(map, courses, false)
  }, [map, courses, focus])
  useEffect(() => {
    if (focus) map.flyTo(focus.point, Math.max(15, map.getZoom()), { duration: .55 })
  }, [focus, map])
  return null
}
function fitCourses(map: L.Map, courses: Course[], animated = true) {
  const pts = courses.flatMap(c => c.coords)
  if (!pts.length) return
  const isNarrow = map.getSize().x < 550
  map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [isNarrow ? 36 : 50, 53],
    paddingBottomRight: [isNarrow ? 34 : 50, 46], maxZoom: 16, animate: animated, duration: .45 })
}
export function MapTools({ courses, showRoutes, showLabels, onRoutes, onLabels, onLocate, picking, panning, onPan,
  showSuggestions, onSuggestions, showIntermediate, onIntermediate, showAdvanced, onAdvanced, onReset, showLegend, hasDraft }: {
  courses: Course[]; showRoutes: boolean; showLabels: boolean; onRoutes: () => void; onLabels: () => void;
  onLocate: () => void; picking: boolean; panning: boolean; onPan: () => void
  showSuggestions: boolean; onSuggestions: () => void; onReset: () => void; showLegend: boolean; hasDraft: boolean
  showIntermediate: boolean; onIntermediate: () => void
  showAdvanced: boolean; onAdvanced: () => void
}) {
  const map = useMap()
  const [layers, setLayers] = useState(false)
  useEffect(() => {
    map.getContainer().querySelectorAll<HTMLElement>('.map-widget').forEach(node => {
      L.DomEvent.disableClickPropagation(node)
      L.DomEvent.disableScrollPropagation(node)
    })
  }, [map])
  const [district, setDistrict] = useState('여의도')
  const layerBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const closeLayers = () => setLayers(false)
    const updateDistrict = () => {
      const { lat, lng } = map.getCenter()
      setDistrict(lat >= 37.511 && lat <= 37.547 && lng >= 126.897 && lng <= 126.957 ? '여의도' : '서울')
    }
    updateDistrict()
    map.on('click', closeLayers).on('moveend', updateDistrict)
    return () => { map.off('click', closeLayers).off('moveend', updateDistrict) }
  }, [map])
  useEffect(() => {
    if (!layers) return
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setLayers(false) }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [layers])
  return <><div className="map-tools-top map-widget"><span className="map-title-chip"><Map size={15}/>러닝 맵</span>
    <span className="district-chip"><MapPin size={12}/>{district === '여의도' ? '서울 · 여의도' : '서울특별시'}</span></div>
    <div className="layer-tools map-widget" ref={layerBox}>
      <button className="map-button layers-button" aria-expanded={layers} onClick={() => setLayers(v => !v)}>
        <Layers size={15}/>레이어</button>
      {layers && <div className="layer-menu"><strong>지도 레이어</strong>
        <button onClick={onRoutes} role="checkbox" aria-checked={showRoutes}><span>{showRoutes && <Check size={12}/>}</span>인증 경로</button>
        <button onClick={onLabels} role="checkbox" aria-checked={showLabels}><span>{showLabels && <Check size={12}/>}</span>코스 이름</button>
        <button onClick={onSuggestions} role="checkbox" aria-checked={showSuggestions}>
          <span>{showSuggestions && <Check size={12}/>}</span>초보 제안 코스</button>
        <button onClick={onIntermediate} role="checkbox" aria-checked={showIntermediate}>
          <span>{showIntermediate && <Check size={12}/>}</span>중급 제안 코스</button>
        <button onClick={onAdvanced} role="checkbox" aria-checked={showAdvanced}>
          <span>{showAdvanced && <Check size={12}/>}</span>고급 제안 코스 (10km 이상)</button>
      </div>}
    </div>
    <div className="navigation-tools map-widget">
      {picking && <button className={`map-button ${panning ? 'nav-active' : ''}`}
        aria-label={panning ? '구간 선택으로 전환' : '지도 이동으로 전환'} title={panning ? '구간 선택' : '지도 이동'} onClick={onPan}>
        {panning ? <MousePointer2 size={17}/> : <Hand size={17}/>}</button>}
      <button className="map-button" aria-label="전체 코스 보기" title="인증 코스 모아 보기"
        onClick={() => { onReset(); fitCourses(map, courses) }}>
        <Scan size={17}/></button>
      <button className="map-button" aria-label="현재 위치로 이동" title="현재 위치로 이동"
        onClick={() => { onReset(); onLocate() }}><Crosshair size={17}/></button>
      <div className="zoom-buttons"><button aria-label="지도 확대" title="지도 확대" onClick={() => map.zoomIn()}><Plus size={19}/></button>
        <button aria-label="지도 축소" title="지도 축소" onClick={() => map.zoomOut()}><Minus size={19}/></button></div>
    </div>
    {showLegend && (showRoutes || showSuggestions || showIntermediate || showAdvanced || hasDraft) && <div className="map-legend map-widget">
      {showRoutes && <span><i/>인증 경로</span>}
      {hasDraft && <span className="legend-draft"><i/>예상 경로</span>}
      {showSuggestions && <span className="legend-guides"><i/>초보 제안</span>}
      {showIntermediate && <span className="legend-intermediate"><i/>중급 제안</span>}
      {showAdvanced && <span className="legend-advanced"><i aria-hidden="true"/>고급 제안 · 10km 이상</span>}
    </div>}
  </>
}
