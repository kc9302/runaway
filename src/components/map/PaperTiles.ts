import L from 'leaflet'
import tileIndex from './tileIndex.json'
export const TILE_URL = 'https://tiles.osm.kr/hot/{z}/{x}/{y}.png'
const cached = new Set(tileIndex)
/** Preserve real map geometry and labels, using a quiet ink-and-paper colorway. */
function tint(data: Uint8ClampedArray) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2]
    const luma = r * .299 + g * .587 + b * .114
    if (b > r + 22 && g > r + 18 && b >= g && b - g < 30 && luma > 135) {
      const level = (luma - 200) * .6
      data[i] = 189 + level; data[i + 1] = 218 + level; data[i + 2] = 235 + level
    } else if (g > r + 8 && g > b + 9 && luma > 115) {
      const level = (luma - 210) * .52
      data[i] = 210 + level; data[i + 1] = 227 + level; data[i + 2] = 207 + level
    } else {
      let gray = 102 + luma * .60
      if (luma > 172 && luma < 239) gray = 193 + (luma - 172) * .78
      if (luma >= 239) gray = 245 + (luma - 239) * .6
      if (r > g + 16 && r > b + 32 && luma > 185) gray = 250
      data[i] = gray; data[i + 1] = gray + .8; data[i + 2] = gray - 1
    }
  }
}
export class PaperTileLayer extends L.TileLayer {
  createTile(coords: L.Coords, done: L.DoneCallback): HTMLElement {
    const tile = document.createElement('canvas')
    tile.width = 256; tile.height = 256
    tile.setAttribute('aria-hidden', 'true')
    const ctx = tile.getContext('2d', {willReadFrequently: true})
    const key = `${coords.z}/${coords.x}/${coords.y}`
    const original = this.getTileUrl(coords)
    const base = import.meta.env.BASE_URL
    const src = cached.has(key) ? `${base}map-tiles/${key}.png` : `${base}api/map-tiles/${key}.png`
    const image = new Image()
    let plain = false
    image.crossOrigin = 'anonymous'
    image.onload = () => {
      if (!ctx) { done(new Error('지도 표시를 지원하지 않는 브라우저예요.'), tile); return }
      ctx.drawImage(image, 0, 0, 256, 256)
      try {
        const pixels = ctx.getImageData(0, 0, 256, 256)
        tint(pixels.data)
        ctx.putImageData(pixels, 0, 0)
      } catch { tile.style.filter = 'saturate(.29) contrast(.76) brightness(1.16)' }
      done(undefined, tile)
    }
    image.onerror = () => {
      if (!plain) {
        plain = true; image.removeAttribute('crossorigin'); image.src = original; return
      }
      done(new Error('지도 타일을 불러오지 못했어요.'), tile)
    }
    image.src = src
    return tile
  }
}
