/** One seat's link to the server: polls for news, sends orders, and lines entries up in order for the battle to play. */
import { reactive } from 'vue'

const BASE = '/api/saturnine', round = (key, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v)
export async function call(code, seat, path = '', body, query = '') {
  let r; try { r = await fetch(`${BASE}${code ? `/${code}` : ''}${path}${query}`, { method: body === undefined ? 'GET' : 'POST', headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(seat ? { 'X-Game-Seat': seat, 'X-Visible': document.hidden ? '0' : '1' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body, round) }) } catch { throw Object.assign(new Error('No connection. Trying again.'), { status: 0 }) }
  const text = await r.text(); let data = null; try { data = text ? JSON.parse(text) : null } catch { /* a proxy's error page */ }
  if (!r.ok) throw Object.assign(new Error(r.status === 429 ? 'Too many tries. Wait a minute.' : data?.message || `Request failed (${r.status}).`), { status: r.status }); return data
}

export class Wire {
  /** `net` is what the screens show: the table as last heard, and whether we can still hear it. */
  constructor({ code, seat }) { Object.assign(this, { code, seat, inbox: [], got: 0, battle: 0, every: 1500, alive: true, onEntries: null, onNews: null }); this.net = reactive({ view: null, offline: false, lost: false }); this.wake = () => { if (!document.hidden) this.poll() }; addEventListener('online', this.wake); document.addEventListener('visibilitychange', this.wake) }
  close() { this.alive = false; clearTimeout(this.timer); removeEventListener('online', this.wake); document.removeEventListener('visibilitychange', this.wake) }
  /** Take in a view. Parts the server left out because we have them are kept. */
  hear(v) {
    if (!v || !this.alive) return; const old = this.net.view, same = old && old.revision === v.revision
    if (same) for (const k of ['plan', 'forces', 'campaign', 'setup']) v[k] ??= old[k]
    if (v.battle !== this.battle) { this.battle = v.battle; this.got = 0; this.inbox = []; this.onEntries = null } // the screen of the last battle must not play this one's orders
    this.net.view = v; this.net.offline = false; this.take(v.entries); v.entries = null; if (!same) this.onNews?.(v)
  }
  take(entries, battle = this.battle) { let any = false; if (battle === this.battle) for (const e of entries || []) if (e.n === this.got + 1) { this.inbox.push(e); this.got = e.n; any = true } if (any) this.onEntries?.() }
  async poll() {
    if (!this.alive || this.net.lost) return; clearTimeout(this.timer); const turn = (this.turn = (this.turn || 0) + 1), rev = this.net.view?.revision ?? -1
    try { const v = await call(this.code, this.seat, '', undefined, `?rev=${rev}&battle=${this.battle}&since=${this.got}`); if (turn === this.turn && !(this.newest > v.revision)) this.hear(v); this.slow = 0 } catch (e) { if (e.status === 403 || e.status === 404) { this.net.lost = true; return } this.net.offline = true; this.slow = Math.min(12000, (this.slow || 1000) * 1.8) }
    if (this.alive && turn === this.turn) this.timer = setTimeout(() => this.poll(), this.slow || (document.hidden ? 4000 : this.every))
  }
  /** Every order of this battle from the first, to check a device that disagrees with the others. */
  async whole() { return (await call(this.code, this.seat, '', undefined, '?rev=-1&battle=0&since=0')).entries }
  /** Something that answers with the whole table (or nothing). */
  async ask(path, body) { const v = await call(this.code, this.seat, path, body); if (v?.code) { this.newest = v.revision; this.hear(v) } else await this.poll(); return v }
  /** Tell the server who the battle waits for, so it can alert people who asked for that. */
  report(seats) { call(this.code, this.seat, '/waiting', { battle: this.battle, at: this.got, seats }).catch(() => {}) }
  /** Give an order. With `at`, it only counts if nobody else came first. */
  async order(order, at) { const battle = this.battle, r = await call(this.code, this.seat, '/orders', { battle, since: this.got, at, order }); return { ...r, battle } }
}
