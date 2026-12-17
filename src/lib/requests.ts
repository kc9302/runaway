import { api } from './api'

export async function request<T>(path: string, body?: unknown, method?: string): Promise<T> {
  const response = await api(path, body === undefined ? undefined : {
    method: method ?? 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = typeof data?.detail === 'string' ? data.detail : '입력한 내용을 확인해 주세요.'
    throw new Error(response.status >= 500 ? '잠시 연결이 불안정해요. 다시 시도해 주세요.' : detail)
  }
  if (!data) throw new Error('기록을 읽지 못했어요. 다시 시도해 주세요.')
  return data as T
}

export function errorText(err: unknown) {
  return err instanceof Error && !/fetch|network/i.test(err.message)
    ? err.message : '연결을 확인한 뒤 다시 시도해 주세요.'
}

export function chime() {
  try {
    const ctx = new AudioContext()
    const now = ctx.currentTime
    ;[760, 1030].forEach((f, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'sine'
      o.frequency.value = f
      g.gain.setValueAtTime(0.0001, now + i * 0.09)
      g.gain.exponentialRampToValueAtTime(0.09, now + i * 0.09 + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.2)
      o.connect(g).connect(ctx.destination)
      o.start(now + i * 0.09)
      o.stop(now + i * 0.09 + 0.21)
    })
    window.setTimeout(() => { void ctx.close() }, 500)
  } catch { /* Audio may be disabled by the device. */ }
}
