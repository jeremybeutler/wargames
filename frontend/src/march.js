/**
 * How parties march across a map, shared by every campaign: an even pace along the route with a
 * soft start and stop, a walking step, and a mark for each day. Points are map percentages [x, y];
 * `ratio` is the map's height over its width.
 */
const DAY_MILES = 40

/** Draws out a bare start and end into a gently bending track, for open country. */
export function wildTrack(from, to, ratio, bend = 0.06) {
  const [dx, dy] = [to[0] - from[0], (to[1] - from[1]) * ratio]
  const points = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    const away = 4 * t * (1 - t) * bend
    points.push([from[0] + dx * t + dy * away, from[1] + (dy * t - dx * away) / ratio])
  }
  return points
}

/** Distance along the path at each point, in % of map width. */
function ruler(path, ratio) {
  const marks = [0]
  for (let i = 1; i < path.length; i++) {
    marks.push(marks[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], (path[i][1] - path[i - 1][1]) * ratio))
  }
  return marks
}

function spot(path, marks, distance) {
  let low = 0
  let high = marks.length - 1
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (marks[middle] <= distance) low = middle
    else high = middle
  }
  const span = marks[high] - marks[low]
  const share = span > 0 ? Math.min(1, (distance - marks[low]) / span) : 1
  return { index: low, at: [0, 1].map(axis => path[low][axis] + (path[high][axis] - path[low][axis]) * share) }
}

/** Soft start and stop with an even pace between. */
function pace(t) {
  const ramp = 0.12
  const speed = 1 / (1 - ramp)
  if (t < ramp) return speed * t * t / (2 * ramp)
  if (t > 1 - ramp) return 1 - speed * (1 - t) ** 2 / (2 * ramp)
  return speed * (t - ramp / 2)
}

/** A march ready to animate. `at(t)` gives the party's place, its trail and its step for t from 0 to 1. */
export function march(path, { ratio, mapMiles }) {
  const marks = ruler(path, ratio)
  const length = marks[marks.length - 1]
  const miles = length * mapMiles / 100
  return {
    duration: Math.min(4200, 900 + miles * 11),
    at(t) {
      const share = pace(Math.min(1, Math.max(0, t)))
      const { index, at } = spot(path, marks, length * share)
      const days = []
      for (let day = DAY_MILES; day < miles - 1 && day <= miles * share + 0.01; day += DAY_MILES) {
        days.push(spot(path, marks, length * day / miles).at)
      }
      return {
        x: at[0],
        y: at[1],
        trail: [...path.slice(0, index + 1), at],
        days,
        lift: t < 1 ? Math.abs(Math.sin(share * miles / 3.4)) * 4 : 0,
      }
    },
  }
}

/** Points for an SVG polyline. */
export function svgPoints(path) {
  return path.map(point => `${point[0].toFixed(3)},${point[1].toFixed(3)}`).join(' ')
}

/** The rest of a path from the bend nearest `at`: a march resumed after trouble carries on from there. */
export function fromHere(path, at) {
  if (!at || path.length < 2) return path
  let best = 0
  path.forEach((point, index) => {
    if (Math.hypot(point[0] - at.x, point[1] - at.y) < Math.hypot(path[best][0] - at.x, path[best][1] - at.y)) best = index
  })
  return best === 0 ? path : [[at.x, at.y], ...path.slice(best + 1)]
}

/**
 * The route a move starts on: a road or river when one gets there this turn (the quickest), so a
 * march to a place on the road follows it; otherwise whatever can be afforded, the wilds first.
 */
export function pickWay(ways) {
  const fits = way => way.remaining >= -0.0001
  const ways_ = ways || []
  const along = ways_.filter(way => way.way !== 'wilds' && way.complete && fits(way))
    .sort((a, b) => a.movementPoints - b.movementPoints)[0]
  return along || ways_.find(fits) || ways_[0] || null
}
