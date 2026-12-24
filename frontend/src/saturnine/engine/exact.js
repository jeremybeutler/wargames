/**
 * Maths that gives the same bits in every browser. The language leaves sin, cos, atan2 and hypot to each engine,
 * and one different last digit could put two players' tables out of step. These use only + - * / and sqrt, which
 * are exact everywhere. The polynomials are the classic fdlibm ones.
 */
export const hypot = (x, y) => Math.sqrt(x * x + y * y)
/** The rounded-square version of hypot: the fifth root of x^5 + y^5, for x and y of 0 or more. */
export function norm5(x, y) { let r = Math.max(x, y); if (!r) return 0; const s = x * x * x * x * x + y * y * y * y * y; for (let i = 0; i < 6; i += 1) r = (4 * r + s / (r * r * r * r)) / 5; return r }

const S = [-1.66666666666666324348e-1, 8.33333333332248946124e-3, -1.98412698298579493134e-4, 2.75573137070700676789e-6, -2.50507602534068634195e-8, 1.58969099521155010221e-10]
const C = [4.16666666666666019037e-2, -1.38888888888741095749e-3, 2.48015872894767294178e-5, -2.75573143513906633035e-7, 2.08757232129817482790e-9, -1.13596475577881948265e-11]
const poly = (k, z) => { let v = 0; for (let i = k.length - 1; i >= 0; i -= 1) v = v * z + k[i]; return v }
const sine = y => { const z = y * y; return y + y * z * poly(S, z) }, cosine = y => { const z = y * y; return 1 - (z / 2 - z * z * poly(C, z)) }
/** x as a quarter turn count and what is left over, at most an eighth of a turn either way. */
const quarter = x => { const n = Math.round(x * 0.6366197723675814); return [((n % 4) + 4) % 4, x - n * 1.57079632673412561417 - n * 6.07710050650619224932e-11] }
export function sin(x) { const [q, y] = quarter(x), v = q % 2 ? cosine(y) : sine(y); return q > 1 ? -v : v }
export function cos(x) { const [q, y] = quarter(x), v = q % 2 ? sine(y) : cosine(y); return q === 1 || q === 2 ? -v : v }

const T = [3.33333333333329318027e-1, -1.99999999998764832476e-1, 1.42857142725034663711e-1, -1.11111104054623557880e-1, 9.09088713343650656196e-2, -7.69187620504482999495e-2, 6.66107313738753120669e-2, -5.83357013379057348645e-2, 4.97687799461593236017e-2, -3.65315727442169155270e-2, 1.62858201153657823623e-2]
const arc = x => { const z = x * x; return x - x * z * poly(T, z) }
/** atan for x of 0 or more. */
function atan(x) {
  if (x < 0.4375) return arc(x)
  if (x < 0.6875) return 4.63647609000806093515e-1 + arc((2 * x - 1) / (2 + x))
  if (x < 1.1875) return 7.85398163397448278999e-1 + arc((x - 1) / (x + 1))
  if (x < 2.4375) return 9.82793723247329054082e-1 + arc((x - 1.5) / (1 + 1.5 * x))
  return 1.57079632679489655800 + arc(-1 / x)
}
export function atan2(y, x) {
  if (!x && !y) return 0
  const ay = Math.abs(y), ax = Math.abs(x), a = ax ? atan(ay / ax) : Math.PI / 2, v = x < 0 ? Math.PI - a : a
  return y < 0 ? -v : v
}
