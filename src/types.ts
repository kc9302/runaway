export type Point = [number, number]
export type Mode = 'gps' | 'estimate' | 'manual'
export interface Course {
  id: string
  name: string
  color: string
  coords: Point[]
  segment_ids?: string[]
  count: number
  distance_km: number
  duration_sec: number
  last_run: string
  is_sample: boolean
}
export interface RunRecord {
  id: string
  course_id: string
  created_at: string
  distance_km: number
  duration_sec: number
  method: Mode
  is_sample: boolean
}
export interface Stats { distance_km: number; duration_sec: number; count: number }
export interface Segment { coords: Point[]; color: string; count: number; course_id: string }
export interface MapState { courses: Course[]; stats: Stats; records: RunRecord[]; segments: Segment[] }
export interface Route { coords: Point[]; distance_km: number; segment_ids: string[] }
export interface Review { route: Route; seconds: number; course: Course | null; mode: Mode; requestId: string }
export const palette = [
  { name: '오렌지', hex: '#FF702D' }, { name: '블루', hex: '#4583F1' },
  { name: '민트', hex: '#22B584' }, { name: '퍼플', hex: '#A37CE9' },
  { name: '핑크', hex: '#EE76A9' }, { name: '옐로', hex: '#F5C444' },
]
export function duration(sec: number) {
  const mins = Math.round(sec / 60)
  return mins >= 60 ? `${Math.floor(mins / 60)}시간 ${mins % 60}분` : `${mins}분`
}
export function elapsed(sec: number) {
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`
}
export function measure(a: Point, b: Point) {
  const rad = Math.PI / 180
  const h = Math.sin((b[0] - a[0]) * rad / 2) ** 2
    + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin((b[1] - a[1]) * rad / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}
