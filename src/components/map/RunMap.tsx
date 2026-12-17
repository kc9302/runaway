import { useCallback, useEffect, useMemo, useState } from 'react'
import { MapContainer, CircleMarker, ScaleControl, AttributionControl, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { CoursePath, DraftPath, RepeatedSections } from './MapPaths'
import { MapCamera, MapTools } from './MapTools'
import MapDraw from './MapDraw'
import type { Course, Point, Mode, Segment } from '../../types'
import './map.css'
import { PaperTileLayer, TILE_URL } from './PaperTiles'
import SuggestionLayer, { GuideCamera, type GuideView } from './SuggestionLayer'
import { GuideStrip, GuideBrief } from './GuideStrip'
import CourseBrowser from '../suggestions/CourseBrowser'
import { guideCourses, type GuideCourse, type GuideLevel } from '../../data/suggestions'
const SOURCE = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'
function RealMapTiles({ onError, onLoading }: { onError: (v: boolean) => void; onLoading: (v: boolean) => void }) {
  const map = useMap()
  useEffect(() => {
    // Jumping across Seoul can expose uncached detail tiles. Keep the real,
    // bundled city overview underneath them while the detailed map arrives.
    const overviewSW = map.unproject([1743 * 256, 795 * 256], 11)
    const overviewNE = map.unproject([1750 * 256, 792 * 256], 11)
    const overview = new PaperTileLayer(TILE_URL, {
      minZoom: 12, maxZoom: 19, maxNativeZoom: 11, keepBuffer: 0, zIndex: 0,
      bounds: [[overviewSW.lat, overviewSW.lng], [overviewNE.lat, overviewNE.lng]],
    }).addTo(map)
    const layer = new PaperTileLayer(TILE_URL, { maxZoom: 19, minZoom: 7, attribution: SOURCE,
      keepBuffer: 2, updateWhenIdle: true, updateWhenZooming: false })
    let failed = false
    layer.on('loading', () => { failed = false; onError(false); onLoading(true) })
    layer.on('tileerror', () => { failed = true })
    layer.on('load', () => { onLoading(false); onError(failed) })
    layer.addTo(map)
    return () => { layer.remove(); overview.remove() }
  }, [map, onError, onLoading])
  return null
}
export interface RunMapProps {
  showRoutes: boolean; showLabels: boolean; onRoutes: () => void; onLabels: () => void;
  showSuggestions: boolean; onSuggestions: () => void; tracking: boolean; detailId: string | null;
  showIntermediate: boolean; onIntermediate: () => void;
  showAdvanced: boolean; onAdvanced: () => void;
  closeDetail: () => void;
  courses: Course[]; segments?: Segment[]; activeId: string | null; hoverId: string | null; mode: Mode;
  picking: boolean; draft: Point[]; gps: Point | null; focus: {point: Point; key: number} | null;
  color: string; onPick: (p: Point) => void; onTrace: (points: Point[]) => void;
  onCourse: (id: string) => void; onLocate: () => void; drawKey: number
}
export default function RunMap(p: RunMapProps) {
  const routes = p.showRoutes
  const labels = p.showLabels
  const [tileError, setTileError] = useState(false)
  const [tilesLoading, setTilesLoading] = useState(false)
  const [pan, setPan] = useState(false)
  const [browsing, setBrowsing] = useState(false)
  const [guide, setGuide] = useState<GuideCourse | null>(null)
  const [browserLevel, setBrowserLevel] = useState<GuideLevel>('advanced')
  const [view, setView] = useState<GuideView | null>(null)
  const guideInteraction = !p.picking && !p.tracking
  const layers = useMemo(() => ({
    beginner: p.showSuggestions,
    intermediate: p.showIntermediate,
    advanced: p.showAdvanced,
  }), [p.showSuggestions, p.showIntermediate, p.showAdvanced])
  const visibleCatalog = useMemo(() => guideCourses.filter(course => layers[course.level]), [layers])
  const guideShown = guide ? layers[guide.level] : false
  useEffect(() => {
    if (!guideInteraction || !guideShown || p.detailId) setGuide(null)
    if (!guideInteraction) setBrowsing(false)
  }, [guideInteraction, guideShown, p.detailId])
  const selectGuide = useCallback((course: GuideCourse) => {
    p.closeDetail()
    setGuide(course)
    setBrowserLevel(course.level)
  }, [p.closeDetail])
  function showOnMap(courses: GuideCourse[]) {
    if (!courses.length) return
    const level = courses[0].level
    if (level === 'beginner' && !p.showSuggestions) p.onSuggestions()
    if (level === 'intermediate' && !p.showIntermediate) p.onIntermediate()
    if (level === 'advanced' && !p.showAdvanced) p.onAdvanced()
    setBrowserLevel(level)
    p.closeDetail()
    setGuide(courses.length === 1 ? courses[0] : null)
    setView({ courses })
    setBrowsing(false)
  }
  useEffect(() => { setPan(false) }, [p.picking, p.mode])
  const selecting = p.picking && !pan
  return <div className="run-map-container with-guide">
    <GuideStrip onBrowse={() => { p.closeDetail(); setBrowsing(true) }} disabled={!guideInteraction}/>
    <div className="map-surface" data-guide-selected={Boolean(guide)}><MapContainer center={[37.524, 126.926]} zoom={15}
    minZoom={8} maxZoom={19} zoomSnap={.25} zoomDelta={1} zoomControl={false} attributionControl={false}
    className="seoul-map" scrollWheelZoom={true} preferCanvas={false}>
    <RealMapTiles onError={setTileError} onLoading={setTilesLoading}/><MapCamera courses={p.courses} focus={p.focus}/>
    <GuideCamera view={view}/>
    <SuggestionLayer courses={visibleCatalog} selected={guide?.id || null}
      interactive={guideInteraction} onPick={selectGuide}/>
    {routes && p.courses.map(c => <CoursePath key={c.id} course={c} active={p.activeId === c.id}
      hovered={p.hoverId === c.id} labels={labels} picking={selecting} onCourse={p.onCourse} drawKey={p.drawKey}/>)}
    {routes && <RepeatedSections segments={p.segments || []}/>}
    <DraftPath coords={p.draft} color={p.color} live={p.mode === 'gps'}/>
    {p.gps && <CircleMarker center={p.gps} radius={7} pathOptions={{ color: '#ffffff', weight:3,
      fillColor:'#2366f2', fillOpacity:1, className:'current-location' }}/>}
    <MapDraw picking={selecting} color={p.color} onPick={p.onPick} onTrace={p.onTrace}/>
    <MapTools courses={p.courses} showRoutes={routes} showLabels={labels} onRoutes={p.onRoutes}
      showSuggestions={p.showSuggestions} onSuggestions={p.onSuggestions}
      showIntermediate={p.showIntermediate} onIntermediate={p.onIntermediate}
      showAdvanced={p.showAdvanced} onAdvanced={p.onAdvanced}
      onReset={() => setGuide(null)} showLegend={!guide} hasDraft={p.draft.length > 1 && p.mode !== 'gps'}
      onLabels={p.onLabels} onLocate={p.onLocate} picking={p.picking}
      panning={pan} onPan={() => setPan(v => !v)}/>
    <ScaleControl position="bottomleft" imperial={false} maxWidth={75}/>
    <AttributionControl position="bottomright" prefix={false}/>
  </MapContainer>
    {guide && guideShown && guideInteraction && !p.detailId && <GuideBrief course={guide} onClose={() => setGuide(null)}/>}
    {tileError && <span className="tile-warning" role="status">일부 지도 타일을 불러오지 못했어요.</span>}
    {tilesLoading && <span className="tile-warning" role="status">지도를 불러오는 중이에요…</span>}
    </div>
    {browsing && <CourseBrowser courses={guideCourses} initialLevel={browserLevel} onClose={() => setBrowsing(false)}
      onPick={course => showOnMap([course])} onShowArea={showOnMap}/>}
  </div>
}
