import { onBeforeUnmount, reactive, watch } from 'vue'

/** The campaigns a party can play next. `query` is the address that opens a game of it. */
export const CAMPAIGNS = {
  games: { name: 'War of the Ring', query: 'game', saved: 'wargames-saved-seats', rules: ['Classic', 'Fires of Middle-earth'] },
  thrones: { name: 'The Iron Throne', query: 'thrones', saved: 'thrones-saved-seats', rules: ['Classic', 'Great Council'] },
  vesper: { name: 'The Vesper War', query: 'vesper', saved: 'vesper-saved-seats' },
}
const NAME = 'wargames-party-name'

/** This page was opened by following the party. The address drops the mark, so it matches the ones in alerts. */
export const arrived = (() => {
  const url = new URL(location.href), found = url.searchParams.has('party')
  if (found) { url.searchParams.delete('party'); history.replaceState(history.state, '', `${url.pathname}${url.search}`) }
  return found
})()

/** The party around the game on screen: who is in it, who leads, and where it goes next. */
export const party = reactive({ view: null, kind: '', busy: false, error: '' })
let at = null, timer = 0, turn = 0

async function call(path = '', body) {
  const response = await fetch(`/api/${at.kind}/${at.code}/party${path}`, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json', ...(at.seat ? { 'X-Game-Seat': at.seat } : {}) },
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw Object.assign(Error(data?.message || 'Could not reach the party. Try again.'), { status: response.status })
  return data
}

async function look() {
  const mine = ++turn
  clearTimeout(timer)
  if (!document.hidden) {
    try {
      const view = await call()
      if (mine !== turn) return
      party.view = view
      // A lobby nobody came to together never becomes a party.
      if (view.stage === 'lobby' && !view.members.length) return
    } catch (error) {
      if (mine !== turn || [403, 404].includes(error.status)) return
    }
  }
  timer = setTimeout(look, 3000)
}

/** Watches the party while `where()` gives a finished game or a lobby: { kind, code, seat }, or null to stop. */
export function useParty(where) {
  const stop = () => { turn++; clearTimeout(timer); party.view = null; party.error = '' }
  watch(() => { const next = where(); return next ? `${next.kind}/${next.code}/${next.seat || ''}` : '' }, key => {
    stop()
    at = key ? where() : null
    party.kind = at?.kind || ''
    if (at) look()
  }, { immediate: true })
  const wake = () => { if (at && !document.hidden) look() }
  document.addEventListener('visibilitychange', wake)
  onBeforeUnmount(() => { stop(); at = null; document.removeEventListener('visibilitychange', wake) })
}

async function act(path, body) {
  if (party.busy) return null
  party.busy = true
  party.error = ''
  try {
    const view = await call(path, body)
    turn++
    party.view = view
    look()
    return view
  } catch (error) {
    party.error = error.name === 'TimeoutError' ? 'The server took too long to answer. Try again.' : error.message
    return null
  } finally { party.busy = false }
}

export async function chooseNext(kind, revised, players) {
  if (await act('/next', { kind, revised, players })) follow()
}
export const leaveParty = (back = false) => act('/leave', { back })

/** Opens the party's next game: as its host, in a seat already taken on this device, or to pick one. */
export function follow() {
  const view = party.view, next = view?.next, campaign = CAMPAIGNS[next?.kind]
  if (!campaign) return
  const own = view.members.find(member => member.you) || (view.lead && view.members.find(member => member.host))
  try { if (own) sessionStorage.setItem(NAME, own.name) } catch { /* private mode */ }
  let seat = ''
  try { seat = JSON.parse(localStorage.getItem(campaign.saved) || '[]').findLast(item => item?.code === next.code)?.seatId || '' } catch { /* private mode */ }
  if (!seat && view.lead && next.kind !== 'vesper') seat = 'host'
  turn++
  clearTimeout(timer)
  location.assign(`/?${campaign.query}=${next.code}${seat ? `&seat=${seat}` : '&party=1'}`)
}

/** The name this player used in the party's last game. */
export function partyName() {
  try { return sessionStorage.getItem(NAME) || '' } catch { return '' }
}
