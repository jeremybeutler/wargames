// Which alert steps fit this phone or browser. Menus differ, and iPhones need the Home Screen first.
export function alertDevice(nav = navigator, win = window) {
  const ua = nav.userAgent
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1)
  const android = /Android/.test(ua)
  const installed = nav.standalone === true || win.matchMedia?.('(display-mode: standalone)').matches === true
  const tablet = ios && !/iPhone|iPod/.test(ua)
  // Links opened inside chat, social and search apps use a cut-down browser that can't show alerts.
  const insideApp = /FBAN|FBAV|Instagram|Line\/|Snapchat|TikTok|; wv\)/.test(ua) || (ios && /GSA\//.test(ua))
  const browser = /SamsungBrowser/.test(ua) ? 'samsung' : /Firefox|FxiOS/.test(ua) ? 'firefox'
    : /EdgiOS|EdgA|Edg\//.test(ua) ? 'edge' : /OPR\/|OPT\/|OPiOS/.test(ua) ? 'opera' : /Ddg\/|DuckDuckGo/.test(ua) ? 'duckduckgo'
    : nav.brave ? 'brave' : /CriOS|Chrome\//.test(ua) ? 'chrome' : 'safari'
  // Safari's own version: since 26 the iOS number in the user agent is frozen at 18.
  const version = Number(/Version\/(\d+)/.exec(ua)?.[1] || 0)
  const capable = 'PushManager' in win && 'Notification' in win && 'serviceWorker' in nav
  // From 17.2, adding a page from Safari copies its cookies, and so the player's seat, into the app.
  const movesSeat = ios && browser === 'safari' && version >= 18
  return { ios, android, tablet, installed, insideApp, browser, version, capable, movesSeat }
}

const NAMES = { samsung: 'Samsung Internet', firefox: 'Firefox', edge: 'Edge', opera: 'Opera', duckduckgo: 'DuckDuckGo', brave: 'Brave', chrome: 'Chrome', safari: 'Safari' }

/**
 * How to reach Share on an iPhone or iPad. {share} and {menu} are drawn as Apple's icons.
 * Toolbars differ by browser, version and the player's own settings.
 */
export function shareStep(device) {
  const { browser, tablet, version } = device
  if (browser === 'safari' && tablet) return 'Tap **Share** {share} at the top right.'
  // Safari 27 put its tabs button where ••• was, and moved Share into the address bar's menu.
  if (browser === 'safari' && version >= 27) return 'Tap the {menu} menu at the left of the web address, then **Share** {share}. If you see Share at the bottom already, tap that.'
  if (browser === 'safari' && version >= 26) return 'Tap **•••** at the bottom right, then **Share** {share}. If you see Share at the bottom already, tap that.'
  if (browser === 'safari') return 'Tap **Share** {share} at the bottom of the screen.'
  if (browser === 'chrome' && tablet) return 'Tap **Share** {share} at the right of the web address.'
  if (browser === 'chrome') return 'Tap **Share** {share} at the left of the web address. The address may be at the top or bottom.'
  if (browser === 'firefox') return 'Tap **Share** {share} in the address bar. If it isn\'t there, open the menu and tap **Share**.'
  return `Open ${NAMES[browser]}'s menu and tap **Share** {share}. If you can't find **Add to Home Screen** next, open this page in Safari.`
}

/**
 * Arrows at the edge of the real screen. A side is only named where it is known; otherwise the
 * arrow points at the right bar and the words do the rest.
 */
export function pointers(device, mode) {
  const { browser, tablet, version, ios, android, installed } = device
  if (mode === 'home') {
    if (browser === 'safari' && tablet) return [{ at: 'top-right', text: 'Share is up here' }]
    if (browser === 'safari' && version >= 27) return [{ at: 'bottom-menu', text: 'Tap this menu' }]
    if (browser === 'safari' && version >= 26) return [{ at: 'bottom', text: 'or Share here' }, { at: 'bottom-right', text: '••• is here' }]
    if (browser === 'safari') return [{ at: 'bottom', text: 'Share is down here' }]
    if (browser === 'chrome') return [{ at: tablet ? 'top-right' : 'top-left', text: 'Share is up here' }]
    if (browser === 'firefox') return [{ at: 'top', text: 'Share is in the address bar' }]
    if (browser === 'edge' && !tablet) return [{ at: 'bottom', text: 'The menu is down here' }]
  }
  if (mode === 'blocked' && android && !ios && !installed) {
    if (browser === 'samsung') return [{ at: 'bottom-right', text: 'The ☰ menu is here' }]
    return [{ at: 'top-left', text: 'Tap the icon beside the address' }]
  }
  return []
}

/** The guide to show: null when alerts can't work here, so nobody is sent on a wild goose chase. */
export function guideMode(device, permission, enabled) {
  if (enabled) return 'done'
  if (device.insideApp) return 'browser'
  if (device.ios && !device.installed) return 'home'
  if (!device.capable) return null
  return permission === 'denied' ? 'blocked' : 'ask'
}

/** Where to undo a block, in the order to tap. */
export function unblockSteps(device) {
  if (device.ios) return ['Open the iPhone or iPad **Settings** app.', 'Tap **Notifications**, then **Wargames**.', 'Turn on **Allow Notifications**, then come back here.']
  if (device.android && device.installed) return ['Press and hold the **Wargames** icon on your Home screen.', 'Tap **App info**, then **Notifications**.', 'Turn notifications on, then come back here.']
  if (device.android && device.browser === 'samsung') return ['Tap the **☰** menu at the bottom right, then **Settings**.', 'Tap **Notifications**. It may be under **Sites and downloads**.', 'Allow this site, then come back here.']
  // The address bar can be moved to the bottom in most Android browsers.
  if (device.android) {
    const icon = 'Tap the **icon to the left of the web address**, at the top or bottom of the screen.'
    if (device.browser === 'firefox') return [icon, 'Tap **Notification** and choose **Allowed**. It may be under **Edit Site Settings**.', 'Come back here.']
    if (['edge','opera'].includes(device.browser)) return [icon, 'Tap **Site settings**, then **Notifications**.', 'Choose **Allow**, then come back here.']
    return [icon, 'Tap **Permissions**, then **Notifications**.', 'Turn on **Allow**, then come back here.']
  }
  if (device.browser === 'safari') return ['In the menu bar, open **Safari**, then **Settings**.', 'Click **Websites**, then **Notifications**.', 'Set this site to **Allow**, then come back here.']
  return ['Click the **icon to the left of the web address**.', 'Set **Notifications** to **Allow**.', 'Come back to this page.']
}

/** When the site is allowed but the phone itself keeps alerts quiet. */
export function quietSteps(device) {
  if (device.ios) return 'Open Settings, Notifications, Wargames. Turn on Allow Notifications, Lock Screen, Banners and Sounds. Check that Focus is off.'
  if (device.android) {
    return `Open your phone's Settings, Apps, ${device.installed ? 'Wargames or ' : ''}${NAMES[device.browser]}, Notifications, and turn them on. Check that Do Not Disturb is off.`
  }
  return "Check that Do Not Disturb is off, and that your computer's notification settings allow this browser."
}
