// The Home Screen app always starts at "/". This cookie tells it which seat to reopen. iPhones copy
// cookies, but no other storage, from Safari when the app is added. It holds no secret: the seat's
// own HttpOnly cookie is still what proves who you are.
const NAME = 'wg_last'

export function rememberGame(kind, code, seat) {
  document.cookie = `${NAME}=${kind}.${code}.${seat};path=/;max-age=${90 * 86400};samesite=lax${location.protocol === 'https:' ? ';secure' : ''}`
}

function lastGame() {
  const found = document.cookie.match(/(?:^|; )wg_last=(games|thrones|vesper|saturnine)\.([A-Z0-9]{6})\.([a-z]{1,20})(?:;|$)/)
  return found && { kind: found[1], code: found[2], seat: found[3] }
}

export function forgetGame(code, seat) {
  const last = lastGame()
  if (last && last.code === code && (!seat || last.seat === seat)) document.cookie = `${NAME}=;path=/;max-age=0`
}

/** Once per launch, so going back to the start page inside the app still works. */
export function reopenLastGame() {
  const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches
  if (!installed || location.pathname !== '/' || location.search) return
  try {
    if (sessionStorage.getItem('launched')) return
    sessionStorage.setItem('launched', '1')
  } catch { return }
  const last = lastGame()
  if (last) history.replaceState(null, '', `/?${last.kind === 'games' ? 'game' : last.kind}=${last.code}&seat=${last.seat}`)
}
