import beginner from './beginnerCourses.json'
import intermediate from './intermediateCourses.json'
import advanced from './advancedCourses.json'
import type { Point } from '../types'
export type GuideLevel = 'beginner' | 'intermediate' | 'advanced'
/** Read-only suggestions never enter the user's courses or certification history. */
export interface GuideCourse {
  id: string
  district: string
  name: string
  distance_km: number
  minutes: number
  coords: Point[]
  level: GuideLevel
}
type CatalogRow = Omit<GuideCourse, 'level' | 'coords'> & { coords: number[][] }
function catalog(rows: CatalogRow[], level: GuideLevel): GuideCourse[] {
  return rows.map(row => ({ ...row, coords: row.coords as Point[], level }))
}
export const beginnerCourses = catalog(beginner, 'beginner')
export const intermediateCourses = catalog(intermediate, 'intermediate')
export const advancedCourses = catalog(advanced, 'advanced')
export const guideCourses = [...beginnerCourses, ...intermediateCourses, ...advancedCourses]
export const districtCount = new Set(guideCourses.map(course => course.district)).size
export const guideStyle = {
  beginner: { name: '초보', ink: '#14786c', dash: '4 6' },
  intermediate: { name: '중급', ink: '#7044ad', dash: '8 9' },
  advanced: { name: '고급', ink: '#ae3846', dash: '11 5 2 5' },
} as const
