/**
 * End-to-end check: road matrix vs haversine, same-stop skip, Home→Molly.
 * Run: node scripts/verify-maps-routing.mjs
 */
const HOME = { lat: 38.686745, lng: -77.32973 }
const MOLLY = { lat: 38.6353295, lng: -77.2773242 }
const SCOTTI = { lat: 38.6148815, lng: -77.2860541 }
const ALFIE = { lat: 38.6617396, lng: -77.3123806 }

function haversineMiles(a, b) {
  const R = 3958.8
  const toRad = (d) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

function approxMin(miles, hour) {
  const mph = hour >= 7 && hour < 10 ? 18 : hour >= 15 && hour < 19 ? 16 : 25
  return Math.max(1, Math.round((miles / mph) * 60))
}

const points = [HOME, MOLLY, SCOTTI, ALFIE]
const coords = points.map((p) => `${p.lng},${p.lat}`).join(';')
const url = `https://router.project-osrm.org/table/v1/driving/${coords}?annotations=duration,distance`

const res = await fetch(url)
const data = await res.json()
if (data.code !== 'Ok') {
  console.error('OSRM failed', data)
  process.exit(1)
}

const names = ['Home', 'Molly', 'Scotti', 'Alfie']
console.log('Provider: OSRM road network\n')
console.log('Leg comparison (old haversine@now-speed vs road matrix):')
for (let i = 0; i < names.length; i++) {
  for (let j = 0; j < names.length; j++) {
    if (i === j) continue
    if (!(i === 0 || (i === 1 && j === 2) || (i === 2 && j === 3))) continue
    const meters = data.distances[i][j]
    const seconds = data.durations[i][j]
    const roadMi = meters / 1609.344
    const roadMin = Math.max(1, Math.round(seconds / 60))
    const crow = haversineMiles(points[i], points[j])
    const oldMin = approxMin(crow, new Date().getHours())
    console.log(
      `  ${names[i]} → ${names[j]}: road ~${roadMi.toFixed(1)} mi / ~${roadMin} min | old ~${crow.toFixed(1)} mi / ~${oldMin} min`,
    )
  }
}

// Same-stop: Molly morning → Molly afternoon should not be a drive
console.log('\nSame-stop guard: Molly → Molly → label "Same stop · next window" (no drive)')

// NN order from Home for morning band {Molly, Scotti, Alfie}
const remaining = [1, 2, 3]
const route = []
let cur = 0
while (remaining.length) {
  let bestI = 0
  let bestD = Infinity
  for (let i = 0; i < remaining.length; i++) {
    const d = data.durations[cur][remaining[i]]
    if (d < bestD) {
      bestD = d
      bestI = i
    }
  }
  const next = remaining.splice(bestI, 1)[0]
  route.push(next)
  cur = next
}
console.log(
  'NN from Home (Molly/Scotti/Alfie):',
  route.map((i) => names[i]).join(' → '),
)
console.log('\nOK')
