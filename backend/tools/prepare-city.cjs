/* Build-time only. Input: the real BBBike Seoul OSM extract, WGS84.
 * npm install --prefix /tmp/runmap-tools osm-pbf-parser
 * NODE_PATH=/tmp/runmap-tools/node_modules node backend/tools/prepare-city.cjs Seoul.osm.pbf
 */
const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const parse = require('osm-pbf-parser')
const nodes = new Map()
const cells = new Map()
const bounds = [37.41, 126.75, 37.715, 127.19]
const kinds = new Set('path footway pedestrian steps track living_street residential service unclassified tertiary secondary primary road cycleway bridleway trunk primary_link secondary_link tertiary_link'.split(' '))
const allowed = new Set(['yes', 'designated', 'permissive', 'official'])
const forbidden = new Set(['no', 'private', 'customers', 'permit', 'destination', 'use_sidepath'])
function walk(t) {
  if (!kinds.has(t.highway) || t.area === 'yes' || t.indoor === 'yes' || t.motorroad === 'yes') return false
  if (t.construction || t.disused === 'yes' || forbidden.has(t.foot)) return false
  if ((forbidden.has(t.access) || t.access === 'military') && !allowed.has(t.foot)) return false
  if (/^(drive-through|emergency_access)$/.test(t.service)) return false
  if (/^(trunk|cycleway|bridleway|primary|secondary|primary_link|secondary_link)$/.test(t.highway)) {
    return allowed.has(t.foot) || ['both', 'yes', 'left', 'right'].includes(t.sidewalk)
  }
  return true
}
const parser = parse()
fs.createReadStream(process.argv[2]).pipe(parser)
parser.on('data', block => {
  for (const n of block) {
    if (n.type === 'node') {
      if (n.lat >= bounds[0] && n.lat <= bounds[2] && n.lon >= bounds[1] && n.lon <= bounds[3]) {
        nodes.set(n.id, [n.id, +n.lat.toFixed(7), +n.lon.toFixed(7)])
      }
    } else if (n.type === 'way' && walk(n.tags)) {
      for (let i = 1; i < n.refs.length; i++) {
        const a = nodes.get(n.refs[i - 1]), b = nodes.get(n.refs[i])
        if (!a || !b || a[0] === b[0]) continue
        const y = Math.floor((a[1] + b[1]) * 25)
        const x = Math.floor((a[2] + b[2]) * 25)
        const key = `${y}_${x}`
        if (!cells.has(key)) cells.set(key, { nodes: new Map(), edges: new Map() })
        const c = cells.get(key)
        c.nodes.set(a[0], a); c.nodes.set(b[0], b)
        const edge = [Math.min(a[0], b[0]), Math.max(a[0], b[0]), n.tags.highway]
        c.edges.set(`${edge[0]}:${edge[1]}`, edge)
      }
    }
  }
})
parser.on('end', () => {
  const dir = path.resolve(__dirname, '../city_network')
  fs.mkdirSync(dir, {recursive: true})
  let count = 0
  for (const [key, c] of cells) {
    const data = { nodes: [...c.nodes.values()], edges: [...c.edges.values()] }
    count += data.edges.length
    fs.writeFileSync(`${dir}/${key}.json.gz`, zlib.gzipSync(JSON.stringify(data), {level: 9}))
  }
  const metadata = { source: 'https://download.bbbike.org/osm/bbbike/Seoul/Seoul.osm.pbf',
    attribution: '© OpenStreetMap contributors, ODbL 1.0; extract: BBBike.org',
    bounds, cell_degrees: .02, edge_count: count, cells: cells.size, prepared: new Date().toISOString() }
  fs.writeFileSync(`${dir}/source.json`, JSON.stringify(metadata, null, 2))
  console.log(metadata)
})
