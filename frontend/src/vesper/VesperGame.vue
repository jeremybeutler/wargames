<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import '@fontsource/cinzel/500.css'
import '@fontsource/cinzel/700.css'
import '@fontsource/alegreya-sans/400.css'
import '@fontsource/alegreya-sans/500.css'
import '@fontsource/alegreya-sans/700.css'
import './vesper.css'
import AudioMenu from '../AudioMenu.vue'
import SeatMenu from '../SeatMenu.vue'
import PartyPanel from '../PartyPanel.vue'
import TableTalk from '../TableTalk.vue'
import { party, useParty } from '../party'
import { setMusicScene } from '../music'
import { usePolling } from '../poll'
import { playSound } from '../sounds'
import { ACTS, DEPOTS, DOCTRINES, EVENTS, FLEETS, GATES, LAMPS, LANES, ROUNDS, SIDES, SIDE_COLOR, VEIL_ROUNDS, VESPER, WORLDS, act, fleetId } from './data.js'
import { chance, plural, siegeState, threats } from './advice.js'
import { Stage } from './gfx/stage.js'
import { Mark } from './icons.js'
import VesperBattle from './VesperBattle.vue'
import VesperOrders from './VesperOrders.vue'
import VesperGuide from './VesperGuide.vue'
import VesperSetup from './VesperSetup.vue'

const props = defineProps({ initialCode: { type: String, default: '' } })
const emit = defineEmits(['exit'])
const SAVED = 'vesper-saved-seats'
/** Rounds that bring something new, each explained once when it arrives. */
const NEW_ROUNDS = [2, 3, 4, 5]

const guide = ref('')     // '', 'all' for the whole walkthrough, or 'new' for what this round brings
const view = ref('title'), mode = ref('solo'), pick = ref(4)
const game = shallowRef(null), shown = shallowRef(null)     // the truth, and what the map has caught up to
const code = ref(''), seat = ref(''), busy = ref(false), error = ref(''), loading = ref('')
const picked = ref(-1), aimed = ref(-1), hovered = ref(-1), sheet = ref(false)
const playing = ref(false), battle = ref(null), banner = ref(null), card = ref(null), dialog = ref(''), sure = ref(false), ended = ref(false), later = ref(false)
const wide = ref(innerWidth >= 900), canvas = ref(null), labels = ref(null), panel = ref(null), seatMenu = ref(null)
const scenes = ref(read('vesper-scenes', 'auto')), taught = ref(new Set(JSON.parse(read('vesper-taught', '[]')))), saved = ref(savedSeats())
let stage = null, lastReport = 0, incoming = null, hurry = false, fights = 0, resume = null, bannerTimer = 0

function read(key, fallback) { try { return localStorage.getItem(key) || fallback } catch { return fallback } }
function write(key, value) { try { localStorage.setItem(key, value) } catch { /* not saved */ } }
function savedSeats() {
  try { return JSON.parse(localStorage.getItem(SAVED) || '[]').filter(s => fleetId(s?.seatId) >= 0).slice(-2).reverse().map(s => ({ ...s, name: FLEETS[fleetId(s.seatId)].name })) } catch { return [] }
}

// ------------------------------------------------------------------ the server

async function api(path, data) {
  const response = await fetch(`/api/vesper${path}`, {
    method: data ? 'POST' : 'GET', body: data && JSON.stringify(data), signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json', 'X-Visible': document.hidden ? '0' : '1', ...(seat.value ? { 'X-Game-Seat': seat.value } : {}) },
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw Object.assign(Error(payload?.message || 'The signal was lost. Try again.'), { status: response.status })
  return payload
}
const { rejoin, reconnecting, startPolling, stopPolling } = usePolling(async current => {
  let next
  try { next = await api('/' + code.value) }
  catch (err) {
    if (current() && !seat.value && err.status === 403) { stopPolling(); seatMenu.value?.open(true); return }
    throw err
  }
  if (!current() || busy.value) return
  if (!seat.value && next.status !== 'lobby') { stopPolling(); seatMenu.value?.open(true); return }
  // Another ally can finish a shared battle, or the clock can expire during the film.
  if (battle.value?.step === 'decide' && !next.pending?.mine && !next.clock?.paused) {
    await backToMap(() => {})
    if (!current()) return
  }
  await accept(next)
})
/** The AI waits for a solo player, so only shared wars need watching. */
function watchWar() { if (game.value && !game.value.solo) startPolling(); else stopPolling() }
async function run(task) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try { return await task() } catch (e) { error.value = e.name === 'TimeoutError' ? 'The server took too long to answer. Try again.' : e.message } finally { busy.value = false }
}

function enter(next, own) {
  code.value = next.code
  seat.value = own || next.seat || ''
  const url = new URL(location.href)
  url.searchParams.set('vesper', next.code)
  if (seat.value) {
    url.searchParams.set('seat', seat.value)
    pick.value = fleetId(seat.value)
    try {
      const all = JSON.parse(localStorage.getItem(SAVED) || '[]').filter(s => s.code !== next.code || s.seatId !== seat.value)
      localStorage.setItem(SAVED, JSON.stringify([...all, { code: next.code, seatId: seat.value }].slice(-12)))
    } catch { /* private mode */ }
  }
  history.replaceState(history.state, '', `${url.pathname}${url.search}`)
}
const begin = form => run(async () => { const next = await api('', form); enter(next); await accept(next, true); watchWar() })
const join = form => run(async () => { const next = await api(`/${code.value}/join`, form); enter(next); await accept(next); watchWar() })
const start = () => run(async () => { await accept(await api(`/${code.value}/start`, {}), true); watchWar() })
const find = wanted => run(async () => {
  code.value = wanted.trim().toUpperCase()
  const known = savedSeats().find(s => s.code === code.value)
  if (known) {
    seat.value = known.seatId
    try {
      const next = await api('/' + code.value)
      if (next.seat === seat.value) { enter(next); await accept(next); watchWar(); return }
    } catch (e) { if (e.status !== 403) throw e }
  }
  seat.value = ''
  try {
    await accept(await api('/' + code.value))
    if (view.value === 'lobby') startPolling()
  } catch (e) {
    if (e.status !== 403) throw e
    seatMenu.value?.open(true)
  }
})
const returnTo = item => run(async () => {
  seat.value = item.seatId
  code.value = item.code
  try { const next = await api(`/${item.code}`); enter(next, item.seatId); await accept(next); watchWar() } catch (e) {
    seat.value = ''
    if (e.status === 403) return seatMenu.value?.open()
    throw e
  }
})
function leave() {
  stopPolling()
  emit('exit')
}

// ------------------------------------------------------------------ keeping the map in step

const strip = f => ({ id: f.id, side: f.side, world: f.world, units: f.units, done: f.done, shaken: f.shaken })
const snapshot = g => ({ owner: [...g.owner], lamps: g.lamps, veil: g.round <= VEIL_ROUNDS, round: g.round, fleets: g.fleets.filter(f => f.alive && f.units != null).map(strip) })
function sync(board) {
  shown.value = { ...board, owner: [...board.owner], fleets: board.fleets.map(f => ({ ...f })) }
  stage?.galaxy?.setState(shown.value)
}
const wait = ms => new Promise(done => {
  const end = performance.now() + ms
  const tick = () => hurry || performance.now() >= end ? done() : setTimeout(tick, 40)
  tick()
})

async function accept(next, fresh = false) {
  if (next.status === 'lobby') {
    game.value = next
    view.value = 'lobby'
    const occupied = next.seats.map(s => s.id)
    if (!seat.value && occupied.includes(FLEETS[pick.value].key)) {
      const free = FLEETS.findIndex(f => !occupied.includes(f.key))
      if (free >= 0) choose(free)
    }
    return
  }
  incoming = next
  if (view.value !== 'war') return openWar(fresh)
  if (playing.value || battle.value) return
  await catchUp()
}

async function openWar(fresh) {
  const next = incoming
  incoming = null
  playing.value = true
  loading.value = 'Lighting the lamps'
  const board = fresh && next.solo ? opening(next) : snapshot(next)
  game.value = next
  lastReport = Math.max(0, ...next.reports.map(r => r.id))
  view.value = 'war'
  await nextTick()
  if (stage) await stage.cut('galaxy', async () => { stage.getBattle(); await stage.getGalaxy(); fit(); sync(board); stage.galaxy.overview() }, 0.5)
  else sync(board)
  loading.value = ''
  if (fresh && next.solo) {
    await chapter(ACTS[0])
    if (!taught.value.has('guide')) await openGuide('all')
    const first = next.reports.filter(r => r.fleet >= 0)
    if (first.length) { say(SIDES[0], 'The attackers move first', 1600, 0); await wait(1300) }
    for (const report of first) await tell(report, board, next)
    hurry = false
    sync(snapshot(next))
    if (next.yours) say('Your turn', 'Give each of your fleets one order', 2000)
  }
  playing.value = false
  if (next.status === 'over') ended.value = true
  else if (next.pending?.mine) void fight(next.pending)
  if (incoming) await catchUp()
}

/** The map as the war opens: every fleet at home, before the first report. */
function opening(next) {
  const board = snapshot(next), first = next.reports.filter(r => r.fleet >= 0)
  board.owner = WORLDS.map((_, w) => w === VESPER ? 1 : FLEETS.find(f => f.home === w)?.side ?? -1)
  for (const f of board.fleets) { const own = first.find(r => r.fleet === f.id); f.world = FLEETS[f.id].home; f.done = f.shaken = false; f.units += own?.fight?.attackLoss || 0 }
  return board
}

/** Shows everything that happened since the last look, in order, then settles on the present. */
async function catchUp() {
  let changed = false
  while (incoming) {
    const next = incoming
    incoming = null
    const news = next.reports.filter(r => r.id > lastReport)
    if (!news.length) { game.value = next; if (!playing.value) sync(snapshot(next)); continue }
    changed = true
    playing.value = true
    hurry = false
    const board = snapshotOf(shown.value)
    try { for (const report of news) { lastReport = report.id; await tell(report, board, next) } } catch (e) { console.error(e) }
    game.value = next
    sync(snapshot(next))
    if (next.status === 'over') { await wait(700); ended.value = true; playSound(next.winner === next.side ? 'victory' : 'doom') }
    else if (next.yours) say(`Round ${next.round}`, next.event ? `Your turn. ${EVENTS[next.event].name}` : 'Your turn', 1700)
  }
  playing.value = hurry = false
  if (changed && game.value.yours && !battle.value && !game.value.pending && picked.value < 0) stage?.galaxy?.overview()
  if (game.value.pending?.mine && !battle.value) void fight(game.value.pending)
}
const snapshotOf = b => ({ ...b, owner: [...b.owner], fleets: b.fleets.map(f => ({ ...f })) })

function say(title, text, ms = 1500, side = -1) {
  clearTimeout(bannerTimer)
  banner.value = { title, text, side }
  bannerTimer = setTimeout(() => { banner.value = null }, ms)
}
/** A title card between acts. */
async function chapter(a) {
  playSound('eye')
  card.value = a
  await new Promise(done => { resume = done })
  card.value = null
}

async function tell(report, board, next) {
  const mover = board.fleets.find(f => f.id === report.fleet), galaxy = stage?.galaxy
  if (hurry && report.kind !== 'chapter') return
  if (report.kind === 'chapter') {
    board.veil = false
    sync(board)
    if (next.solo && !hurry) return chapter(act(next.round))
    return
  }
  if (report.kind === 'news') { if (!/^The Hush/.test(report.text)) return; say('The Hush', report.text, 2600, 0); return wait(2200) }
  if (report.kind === 'duel') return watchDuel(next)
  if (report.fleet < 0) return
  const look = FLEETS[report.fleet]
  if (report.kind === 'battle') return witness(report, board, next)
  say(look.name, report.text, 1500, look.side)
  if (galaxy && wide.value === false) galaxy.focus(report.to >= 0 ? report.to : report.from, 1.7)
  if (report.kind === 'move' && mover) { mover.world = report.to; mover.done = true; playSound('jump'); sync(board); return wait(1500) }
  await wait(650)
}

const fullScene = world => scenes.value === 'full' || scenes.value === 'auto' && (world === VESPER || fights < 3)

/** A battle someone else began. Those against this player's own fleets, or over Vesper, are shown up close. */
async function witness(report, board, next) {
  const f = report.fight, attacker = board.fleets.find(x => x.id === report.fleet), guard = board.fleets.find(x => x.id === f.guard)
  const mine = f.guard >= 0 && next.fleets[f.guard].mine, close = scenes.value !== 'map' && stage && (mine || f.vesper || scenes.value === 'full')
  if (close && (next.solo || scenes.value === 'full')) void stage.getBattle().prepare(report.to)
  if (mine || f.vesper) playSound('alarm')
  say(FLEETS[report.fleet].name, `${f.vesper ? 'storm Vesper' : `attack ${WORLDS[report.to].name}`}`, 1700, FLEETS[report.fleet].side)
  if (stage) { stage.galaxy.highlight({ hover: report.to }); if (!wide.value) stage.galaxy.focus(report.to, 1.7) }
  await wait(1100)
  const settle = () => {
    if (attacker) Object.assign(attacker, { units: f.attackLeft, done: true, world: f.captured ? report.to : attacker.world })
    if (guard) Object.assign(guard, strip(next.fleets[f.guard]), { units: f.defenceLeft })
    if (f.captured) board.owner[report.to] = FLEETS[report.fleet].side
    board.lamps = f.lamps
    board.fleets = board.fleets.filter(x => x.units > 0)
  }
  if (!close || hurry || (!next.solo && scenes.value === 'auto')) {
    settle()
    playSound('boom')
    if (stage) stage.galaxy.shake = 1
    sync(board)
    say(f.won ? (f.vesper ? 'A lamp goes out' : 'The defenders break') : f.withdrew ? 'They turn away' : 'Thrown back', report.text, 2100, f.won ? FLEETS[report.fleet].side : 1 - FLEETS[report.fleet].side)
    return wait(1900)
  }
  await stageBattle(report, board)
  settle()
  await backToMap(() => sync(board))
}

/** Plays a finished battle: from the log, or as it is reported. */
async function stageBattle(report, board) {
  const f = report.fight, before = { attack: f.attackLeft + f.attackLoss, defend: f.guard < 0 ? 3 : f.defenceLeft + f.defenceLoss }
  const owner = FLEETS[report.fleet].side === 0 ? 1 : 0
  battle.value = reactive({ fleet: report.fleet, guard: f.guard, world: report.to, owner: f.guard < 0 && !f.vesper ? board.owner[report.to] : owner, mySide: game.value.side,
    attack: f.attack, defence: f.defence, attackParts: f.attackParts, defenceParts: f.defenceParts, dice: [f.attackDie, f.defenceDie], step: 'opening', fight: null, text: report.text, flat: false })
  const scene = await stage.enter({ world: report.to, attack: { fleet: report.fleet, units: Math.max(1, before.attack) }, defend: { fleet: f.guard, units: before.defend, side: battle.value.owner }, lamps: f.lamps + (f.won && f.vesper ? 1 : 0), veil: report.round <= VEIL_ROUNDS }, fit)
  await scene.opening(true)
  await conclude(f, true)
}
async function conclude(f, brief) {
  const b = battle.value, scene = stage?.battle
  b.fight = f
  b.step = 'finish'
  if (!b.flat) await scene.finish({ ...f, lampOut: f.won && f.vesper })
  b.step = 'result'
  playSound(f.withdrew ? 'chime' : (b.mySide === FLEETS[b.fleet].side) === f.won ? 'horn' : 'doom')
  await new Promise(done => { resume = done; if (brief) setTimeout(done, 4200) })
}
async function backToMap(settle) {
  const flat = battle.value?.flat
  if (stage && !flat) await stage.cut('galaxy', () => { settle(); fit() })
  else settle()
  battle.value = null
}

// ------------------------------------------------------------------ the player's orders

const over = computed(() => game.value?.status === 'over')
const canAct = computed(() => Boolean(game.value?.yours && !game.value.pending && !playing.value && !battle.value && !over.value && !reconnecting.value))
const mine = computed(() => (game.value?.fleets || []).filter(f => f.side === game.value.side))
const idle = computed(() => canAct.value ? mine.value.filter(f => f.mine && f.alive && !f.done) : [])
const fleet = computed(() => picked.value >= 0 ? game.value?.fleets[picked.value] : null)
const gates = computed(() => GATES.filter(w => shown.value?.owner[w] === 0).length)
const choosing = computed(() => canAct.value && (game.value.choices?.length ? 'doctrine' : game.value.dilemma ? 'decide' : ''))
watch(choosing, () => { later.value = false })
watch(picked, () => { sure.value = false })
// Choosing a target is the first sign of a battle, so its world is painted while the player weighs the odds.
watch(aimed, w => { if (w >= 0 && stage?.battle && scenes.value !== 'map' && game.value?.fleets && canAct.value && fleet.value?.targets.some(t => t.world === w)) void stage.battle.prepare(w) })
watch(() => game.value?.duel, on => { if (on) void stage?.battle?.prepare(VESPER) })
watch(ended, on => { if (on) { picked.value = aimed.value = -1; sheet.value = false; stage?.galaxy?.overview() } })

async function order(data) {
  await run(async () => {
    const next = await api(`/${code.value}/order`, data)
    watchWar()
    if (next.pending?.mine) { game.value = next; return void fight(next.pending) }
    lastReport = Math.max(lastReport, ...next.reports.map(r => r.id))
    incoming = null
    playSound({ move: 'jump', muster: 'chime', dig: 'hit', doctrine: 'horn', decide: 'horn' }[data.kind] || 'pick')
    game.value = next
    sync(snapshot(next))
    if (['move', 'muster', 'dig'].includes(data.kind)) nextFleet()
  })
}
/** Moves on to the next fleet still waiting for orders. */
function nextFleet() {
  const next = idle.value[0]
  aimed.value = -1
  if (next) selectFleet(next.id)
  else { picked.value = -1; sheet.value = false; stage?.galaxy?.overview() }
}

/** The player's own attack: the first volley, a decision, then the end. */
async function fight(p) {
  const g = game.value, attacker = g.fleets[p.fleet], guard = p.guard >= 0 ? g.fleets[p.guard] : null, flat = scenes.value === 'map' || !stage, full = fullScene(p.world)
  picked.value = aimed.value = -1
  sheet.value = false
  battle.value = reactive({ fleet: p.fleet, guard: p.guard, world: p.world, owner: g.owner[p.world], mySide: g.side, attack: p.attack, defence: p.defence, attackParts: p.attackParts || {}, defenceParts: p.defenceParts || {},
    losses: p.losses, advice: p.advice, dice: [p.attackDie, p.defenceDie], odds: { steady: p.steady, press: p.press, bonus: p.pressBonus, leave: p.canWithdraw }, step: 'opening', fight: null, text: '', flat })
  playSound('drums')
  if (!flat) {
    const scene = await stage.enter({ world: p.world, attack: { fleet: p.fleet, units: attacker.units }, defend: { fleet: p.guard, units: guard?.units || 3, side: g.owner[p.world] }, lamps: g.lamps, veil: g.round <= VEIL_ROUNDS }, fit)
    await scene.opening(!full)
  } else await wait(500)
  playSound('dice')
  if (!battle.value) return
  // With the battle already won there is nothing to decide.
  if (p.steady === 100) {
    battle.value.step = 'sure'
    await wait(1300)
    if (battle.value?.step === 'sure') await decide('steady')
    if (battle.value?.step !== 'sure') return
  }
  battle.value.step = 'decide'
}
async function decide(choice) {
  await run(async () => {
    const next = await api(`/${code.value}/order`, { kind: 'resolve', choice })
    watchWar()
    const report = next.reports.findLast(r => r.kind === 'battle')
    lastReport = Math.max(lastReport, ...next.reports.map(r => r.id))
    battle.value.text = report.text
    fights++
    void conclude(report.fight).then(async () => {
      incoming = incoming && incoming.reports?.at(-1)?.id > lastReport ? incoming : null
      game.value = next
      await backToMap(() => sync(snapshot(next)))
      if (next.status === 'over') { ended.value = true; playSound(next.winner === next.side ? 'victory' : 'doom') } else { nextFleet(); if (incoming) await catchUp() }
    })
  })
}
const duel = () => run(async () => {
  const next = await api(`/${code.value}/order`, { kind: 'duel' })
  lastReport = Math.max(lastReport, ...next.reports.map(r => r.id))
  picked.value = aimed.value = -1
  void watchDuel(next).then(() => { game.value = next; sync(snapshot(next)); ended.value = true; playSound(next.winner === next.side ? 'victory' : 'doom') })
})
async function watchDuel(next) {
  const { lance, flag } = next.duelResult, sum = list => list.reduce((a, b) => a + b, 0), hit = sum(lance) > sum(flag)
  const f = { won: !hit, attackTotal: sum(flag), defenceTotal: sum(lance), attackLoss: 0, defenceLoss: 0, attackBroke: hit, defenceBroke: false, vesper: true }
  battle.value = reactive({ duel: true, fleet: 0, guard: -1, world: VESPER, owner: 1, mySide: next.side, attack: sum(flag) - flag[0], defence: sum(lance) - lance[0], dice: [flag[0], lance[0]], step: 'opening', fight: null, text: next.ending, flat: !stage })
  if (stage) {
    const scene = await stage.enter({ world: VESPER, attack: { fleet: 0, units: Math.max(1, game.value.fleets[0].units || 6) }, defend: { fleet: -1, units: 6, side: 1 }, lamps: LAMPS, veil: false }, fit)
    await scene.opening()
  }
  await conclude(f)
  await backToMap(() => {})
}
async function endPhase() {
  if (idle.value.length && !sure.value) { sure.value = true; return }
  await run(async () => {
    sure.value = false
    if (game.value.round === 1) learned('coach')
    picked.value = aimed.value = -1
    sheet.value = false
    const next = await api(`/${code.value}/end-turn`, {})
    watchWar()
    // The answer already holds the enemy's whole phase. It plays out in the background.
    void accept(next)
  })
}
async function replay(report) {
  dialog.value = ''
  playing.value = true
  await stageBattle(report, shown.value)
  await backToMap(() => {})
  playing.value = false
  if (incoming) await catchUp()
}
function proceed() { const go = resume; resume = null; go?.() }
function rush() { hurry = true; stage?.battle?.skip(); proceed() }

// ------------------------------------------------------------------ choosing on the map

function choose(index) {
  pick.value = index
  playSound('pick')
  if (stage?.mode === 'battle') void stage.cut('battle', () => stage.getBattle().showcase(index), 0.18)
}
function selectFleet(id) {
  const f = game.value.fleets[id]
  picked.value = id
  aimed.value = -1
  sheet.value = true
  playSound('pick')
  nextTick(() => { fit(); if (aimed.value < 0) stage?.galaxy?.frame([f.world, ...f.targets.map(t => t.world)], wide.value ? 1.7 : 2.4) })
}
function showWorld(world) {
  picked.value = -1
  aimed.value = world
  sheet.value = true
  stage?.galaxy?.focus(world, wide.value ? 1.7 : 2)
}
function tapMap(x, y, touch) {
  const hit = stage?.galaxy?.pick(x, y, touch ? 30 : 20)
  if (!hit) { if (picked.value >= 0 || aimed.value >= 0) closePanel(); return }
  if (fleet.value?.targets.some(t => t.world === hit.world)) {
    // A second tap on the same friendly world confirms the jump.
    const t = fleet.value.targets.find(x => x.world === hit.world)
    if (aimed.value === hit.world && !t.attack) return order({ kind: 'move', fleet: fleet.value.key, world: hit.world })
    aimed.value = hit.world
    sheet.value = true
    return playSound('pick')
  }
  const f = hit.fleet != null ? game.value.fleets[hit.fleet] : game.value.fleets.find(x => x.alive && x.world === hit.world && x.mine && !x.done)
  if (f && f.id !== picked.value) return selectFleet(f.id)
  showWorld(hit.world)
}
function closePanel() {
  if (fleet.value && aimed.value >= 0) { aimed.value = -1; return }
  picked.value = aimed.value = -1
  sheet.value = false
  stage?.galaxy?.overview()
}
// A legal jump can pass through one friendly world, or any world during a surge.
function routeFor(f, to) {
  if (!f || to < 0 || !f.targets.some(t => t.world === to)) return []
  const linked = (a, b) => LANES.some(edge => edge.includes(a) && edge.includes(b))
  if (linked(f.world, to)) return [f.world, to]
  const mid = game.value.owner.findIndex((side, i) => (side === f.side || f.key === 'swallowtails' || game.value.event === 1) && linked(f.world, i) && linked(i, to))
  return mid >= 0 ? [f.world, mid, to] : []
}
watch([picked, aimed, hovered, shown, canAct], () => {
  const f = fleet.value, targets = canAct.value && f ? f.targets : []
  stage?.galaxy?.highlight({ from: f ? f.world : aimed.value, targets: targets.map(t => t.world), attacks: targets.filter(t => t.attack).map(t => t.world), hover: hovered.value >= 0 ? hovered.value : aimed.value,
    route: routeFor(f, aimed.value) })
})

/** The enemy's planned attacks, as red arrows. */
watch([game, shown, playing, battle], () => {
  const g = game.value
  stage?.galaxy?.threats(g?.owner && !playing.value && !over.value ? threats(g).map(o => ({ from: g.fleets[o.fleet].world, to: o.world })) : [])
}, { flush: 'post' })

const touches = new Map()
let drag = null
function down(e) {
  if (stage?.mode !== 'galaxy') return
  canvas.value.setPointerCapture(e.pointerId)
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
  drag = { x: e.clientX, y: e.clientY, moved: touches.size > 1 }
}
function move(e) {
  const galaxy = stage?.mode === 'galaxy' && stage.galaxy
  if (!galaxy) return
  const at = touches.get(e.pointerId)
  if (!at) { if (e.pointerType === 'mouse') { const hit = galaxy.pick(e.clientX, e.clientY, 14); hovered.value = hit ? hit.world : -1; canvas.value.style.cursor = hit ? 'pointer' : 'grab' } return }
  if (touches.size === 2) {
    const other = [...touches.entries()].find(([id]) => id !== e.pointerId)[1], was = Math.hypot(at.x - other.x, at.y - other.y), now = Math.hypot(e.clientX - other.x, e.clientY - other.y)
    if (was > 20) galaxy.zoomBy(now / was, (e.clientX + other.x) / 2, (e.clientY + other.y) / 2)
    galaxy.pan((e.clientX - at.x) / 2, (e.clientY - at.y) / 2)
  } else if (drag && (drag.moved || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8)) { drag.moved = true; galaxy.pan(e.clientX - at.x, e.clientY - at.y) }
  at.x = e.clientX; at.y = e.clientY
}
function up(e) {
  const had = touches.delete(e.pointerId)
  if (had && drag && !drag.moved && e.type === 'pointerup' && !playing.value) tapMap(e.clientX, e.clientY, e.pointerType !== 'mouse')
  if (!touches.size) drag = null
}
const wheel = e => { if (stage?.mode === 'galaxy') stage.galaxy.zoomBy(Math.exp(-e.deltaY * 0.0012), e.clientX, e.clientY) }
function key(e) {
  if (guide.value || view.value !== 'war' || e.target.closest?.('input,textarea,select,dialog[open]')) return
  if (e.key === 'Escape') { if (dialog.value) dialog.value = ''; else if (card.value) proceed(); else closePanel() }
  const n = Number(e.key)
  if (n >= 1 && n <= 4 && !battle.value && mine.value[n - 1]?.alive) selectFleet(mine.value[n - 1].id)
}

// ------------------------------------------------------------------ names over the map

const tagged = computed(() => {
  const g = game.value, b = shown.value
  if (!g?.owner || !b) return []
  const targets = canAct.value && fleet.value ? Object.fromEntries(fleet.value.targets.map(t => [t.world, t])) : {}
  return WORLDS.map((w, i) => ({ i, name: w.name, owner: b.owner[i], gate: GATES.includes(i), depot: DEPOTS.includes(i), fort: g.forts?.includes(i), bounty: g.bounty === i, target: targets[i], pct: targets[i]?.attack ? chance(targets[i]) : 0, dim: canAct.value && fleet.value && !targets[i] && fleet.value.world !== i && i !== VESPER,
    threat: !playing.value && (g.plans || []).find(o => o.kind === 'move' && o.world === i && b.owner[i] === g.side),
    rank: (i === aimed.value || i === hovered.value ? 100 : 0) + (targets[i] ? 60 : 0) + (i === VESPER ? 50 : 0) + (GATES.includes(i) ? 30 : 0) + (g.bounty === i ? 20 : 0) + (b.fleets.some(f => f.world === i) ? 10 : 0) }))
    .sort((x, y) => y.rank - x.rank)
})
const spots = []
function placeLabels(mode) {
  const root = labels.value, galaxy = stage?.galaxy
  if (!root || !galaxy) return
  root.style.opacity = mode === 'galaxy' && !card.value ? 1 : 0
  if (mode !== 'galaxy') return
  spots.length = 0
  const free = (x, y, w, h) => {
    const { width, height, pad } = stage.size
    if (x - w / 2 < pad.left + 3 || x + w / 2 > width - pad.right - 3 || y - h / 2 < pad.top || y + h / 2 > height - pad.bottom) return false
    for (const s of spots) if (Math.abs(s.x - x) < (s.w + w) / 2 && Math.abs(s.y - y) < (s.h + h) / 2) return false
    spots.push({ x, y, w, h })
    return true
  }
  for (const el of root.children) {
    const world = el.dataset.world, p = world != null ? galaxy.worldLabel(+world) : galaxy.fleetLabel(+el.dataset.fleet)
    const w = el.w ||= el.offsetWidth || 60, h = el.h ||= el.offsetHeight || 20
    let ok = p?.shown && p.x > -60 && p.x < stage.size.width + 60 && p.y > 62 && p.y < stage.size.height - (wide.value ? -20 : stage.size.pad.bottom - 60) && (!wide.value || p.x - w / 2 > 262 && p.x + w / 2 < stage.size.width - 354)
    let x = p?.x, y = world != null ? p?.y : p?.y - h
    // World names go first and shift a little to fit, or move above the world. A fleet's tag takes the nearest clear place.
    if (ok) {
      const room = (world != null ? [[0, 0], [-16, 0], [16, 0], [-32, 0], [32, 0], [0, -62]] : [[0, 0], [w * 0.8, 0], [-w * 0.8, 0], [0, -h - 3], [w * 0.8, -h - 3], [-w * 0.8, -h - 3], [w * 1.2, h * 0.7], [-w * 1.2, h * 0.7]])
        .find(([dx, dy]) => free(x + dx, y + dy + h / 2, w, h))
      if (room) { x += room[0]; y += room[1] } else ok = false
    }
    if (ok) el.style.transform = `translate(${Math.round(x - w / 2)}px,${Math.round(y)}px)`
    if (el.on !== ok) { el.on = ok; el.style.visibility = ok ? 'visible' : 'hidden' }
  }
}
watch(tagged, () => nextTick(() => { for (const el of labels.value?.children || []) el.w = el.h = 0 }), { flush: 'post' })

/** Tells the scenes which part of the screen the panels leave clear. */
function fit() {
  if (!stage) return
  const width = innerWidth, height = innerHeight
  wide.value = width >= 900
  let pad = { left: 0, right: 0, top: 0, bottom: 0 }, shift = [0, 0]
  if (view.value === 'war') pad = wide.value ? { left: 264, right: 356, top: 72, bottom: 28 } : { left: 0, right: 0, top: 116, bottom: (panel.value?.offsetHeight || 0) + 74 }
  else shift = view.value === 'title' ? [wide.value ? width * 0.2 : 0, wide.value ? 0 : -height * 0.24] : [wide.value ? -width * 0.03 : 0, wide.value ? 0 : -height * 0.27]
  if (battle.value) shift = [0, wide.value ? -20 : -height * 0.06]
  stage.resize(width, height, pad, shift)
}
watch([view, sheet, picked, aimed], () => nextTick(() => {
  fit()
  if (view.value !== 'war' || playing.value || battle.value) return
  if (fleet.value && aimed.value >= 0) stage?.galaxy?.frame([fleet.value.world, aimed.value], wide.value ? 2.1 : 2.6)
  else if (!wide.value && !sheet.value) stage?.galaxy?.overview()
}), { flush: 'post' })

// ------------------------------------------------------------------ learning the game

/** The step-by-step walkthrough. Resolves when it is closed. */
let guideDone = null
const guideRound = ref(0)
function openGuide(kind) {
  guideRound.value = game.value?.round || 0
  guide.value = kind
  return new Promise(done => { guideDone = done })
}
function closeGuide(next = '') {
  if (guide.value === 'new') learned('new-' + guideRound.value)
  else if (view.value === 'war' || next === 'solo') learned('guide')
  guide.value = ''
  guideDone?.()
  guideDone = null
  if (next === 'rules') dialog.value = 'help'
  if (next === 'solo') { mode.value = 'solo'; view.value = 'setup'; choose(4) }
}
/** What this player has not been shown yet, once the map is quiet. */
const lesson = computed(() => {
  if (view.value !== 'war' || !game.value || playing.value || battle.value || card.value || over.value || dialog.value || guide.value) return ''
  if (!taught.value.has('guide')) return 'all'
  return canAct.value && NEW_ROUNDS.includes(game.value.round) && !taught.value.has('new-' + game.value.round) ? 'new' : ''
})
watch(lesson, kind => { if (kind) void openGuide(kind) })

/** The first turn, one step at a time. cue names the part of the screen to light up. */
const coach = computed(() => {
  if (!canAct.value || choosing.value || card.value || guide.value || lesson.value || taught.value.has('coach')) return null
  const given = mine.value.some(f => f.mine && f.done), t = fleet.value?.targets.find(x => x.world === aimed.value)
  if (!idle.value.length) return { step: 4, cue: 'end', title: 'End your turn', text: 'Every fleet has its order. The other side moves next.' }
  if (!fleet.value || fleet.value.done) return { step: 1, cue: 'fleets', title: given ? 'Pick your next fleet' : 'Pick a fleet', text: `Your fleets are ${wide.value ? 'on the left' : 'along the bottom'}. A dot means it still needs an order.` }
  if (!t) return { step: 2, cue: 'orders', title: given ? `Now ${FLEETS[fleet.value.id].name}` : 'Give it an order', text: 'Tap a world on the map, or pick from the list. The outlined choice is a good one.' }
  return { step: 3, cue: 'go', title: t.attack ? 'Check the odds, then attack' : 'Send it there', text: t.attack ? 'Changed your mind? Tap the arrow to go back.' : 'You already hold this world, so there is no battle.' }
})
/** The alerts guide waits for a quiet map: not over the opening scene, a battle, the enemy's moves or the first-turn tips. */
const occupied = computed(() => view.value === 'war' && !!(loading.value || card.value || playing.value || battle.value || banner.value || guide.value || lesson.value || choosing.value || coach.value))
function learned(id) { taught.value = new Set([...taught.value, id]); write('vesper-taught', JSON.stringify([...taught.value])) }
watch(scenes, value => write('vesper-scenes', value))

/** Whose turn it is, and what is wanted: [heading, detail]. */
const prompt = computed(() => {
  const g = game.value, n = idle.value.length
  if (!g) return ['', '']
  if (over.value) return ['The war is over', '']
  if (g.clock?.paused) return ['Paused', 'The host has paused the war']
  if (reconnecting.value) return ['Reconnecting', 'Your orders are safe']
  if (playing.value) return ['Enemy turn', 'Watch what they do']
  if (g.pending) return ['In battle', FLEETS[g.pending.fleet].name]
  if (!g.yours) return g.active === g.side ? ['Your side’s turn', 'Waiting for teammates'] : ['Enemy turn', 'Waiting for their orders']
  return ['Your turn', n ? `${plural(n, 'fleet')} ${n === 1 ? 'needs' : 'need'} an order` : 'All orders given']
})
/** What the top of the screen says about the siege, in step with the map. */
const siege = computed(() => siegeState({ ...game.value, owner: shown.value?.owner || game.value.owner, round: shown.value?.round || game.value.round }))
/** What a fleet did with its order this turn. */
function did(f) {
  const r = game.value.reports.findLast(x => x.fleet === f.id && x.round === game.value.round && x.side === game.value.side), at = r && WORLDS[r.to]?.name
  if (!r) return 'Order given'
  if (r.kind === 'battle') return r.fight.withdrew ? `Withdrew from ${at}` : r.fight.won ? (r.fight.vesper ? 'Put out a lamp' : `Won at ${at}`) : `Beaten back at ${at}`
  return r.kind === 'move' ? `Moved to ${at}` : r.kind === 'muster' ? 'Reinforced' : r.kind === 'dig' ? `Fortified ${at}` : 'Order given'
}
const menaced = f => !playing.value && threats(game.value).some(o => o.world === f.world)
/** The shared Seat menu expects a winner only once there is one. */
const seatGame = computed(() => game.value && { ...game.value, winner: game.value.winner >= 0 ? 'done' : null, activeHouse: game.value.yours ? seat.value : null,
  seats: game.value.seats?.map(s => ({ ...s, name: FLEETS[fleetId(s.id)]?.name || s.id })) })
const ending = computed(() => {
  const g = game.value
  if (!over.value) return null
  const won = g.winner === g.side
  return { won, title: g.winner ? 'The beacon burns on' : 'Vesper is dark', text: g.ending }
})
useParty(() => game.value && !game.value.solo && (over.value || view.value === 'lobby') ? { kind: 'vesper', code: code.value, seat: seat.value } : null)
watch(() => party.view?.next?.code, next => { if (next && over.value && !playing.value) ended.value = true })
const sharedPhase = computed(() => game.value?.seats.filter(s => !s.covered && FLEETS[fleetId(s.id)]?.side === game.value.side).length > 1)
const commander = f => game.value.seats.find(s => s.id === f.key && !s.covered)?.playerName
const recent = computed(() => log.value.filter(r => r.text && r.fleet >= 0).slice(0, 3))
const log = computed(() => [...(game.value?.reports || [])].reverse())

onMounted(async () => {
  document.documentElement.classList.add('vesper-open')
  setMusicScene('vesper')
  try { stage = new Stage(canvas.value, { onFrame: placeLabels, sound: playSound }) } catch (e) { console.warn('No 3D here', e); error.value = 'This device could not start 3D graphics. You can still play from the panels.' }
  if (import.meta.env.DEV) window.__vesper = { get stage() { return stage }, game }
  addEventListener('resize', fit)
  addEventListener('keydown', key)
  fit()
  const params = new URLSearchParams(location.search), known = params.get('vesper') || props.initialCode, own = params.get('seat')
  if (known && own) await returnTo({ code: known, seatId: own })
  else if (known) await find(known)
  if (view.value !== 'war' && stage) await stage.cut('battle', () => { fit(); stage.getBattle().showcase(pick.value, view.value === 'title') }, 0.6)
})
onBeforeUnmount(() => {
  document.documentElement.classList.remove('vesper-open')
  setMusicScene('')
  removeEventListener('resize', fit)
  removeEventListener('keydown', key)
  proceed()
  stage?.dispose()
  stage = null
})
</script>

<template>
  <main class="vesper" :data-hold-alerts="occupied || null" :class="[`view-${view}`, { fighting: battle, carded: card || ended, chatty: seat && game?.chatMode && game.chatMode !== 'off' }, coach && !banner && `cue-${coach.cue}`]" :style="{ '--side': SIDE_COLOR[game?.side >= 0 ? game.side : 1] }">
    <canvas ref="canvas" class="v-canvas" aria-label="Map of the war" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @wheel.prevent="wheel"></canvas>

    <VesperSetup v-if="view !== 'war'" :view="view" :mode="mode" :game="game" :seat="seat" :pick="pick" :saved="saved" :busy="busy" :wide="wide"
      @tutorial="openGuide('all')" @go="to => { if (to === 'title') { view = 'title'; game = null; code = ''; seat = ''; stopPolling(); history.replaceState(history.state, '', location.pathname) } else { mode = to; view = 'setup'; choose(pick) } }" @pick="choose" @begin="begin" @join="join" @find="find" @start="start" @resume="returnTo" @exit="leave" />

    <template v-else-if="game">
      <div ref="labels" class="v-labels" aria-hidden="true">
        <span v-for="w in tagged" :key="w.i" :data-world="w.i" class="v-world" :class="{ major: w.i === VESPER || w.gate, target: w.target, hostile: w.target?.attack, dim: w.dim }" :style="{ '--own': w.owner >= 0 ? SIDE_COLOR[w.owner] : '#aeb6c6' }">
          <Mark v-if="w.gate" name="gate" /><Mark v-if="w.depot" name="depot" /><Mark v-if="w.fort" name="fort" /><Mark v-if="w.bounty" name="bounty" />{{ w.name }}<b v-if="w.pct" class="v-pct" :class="w.pct >= 65 ? 'good' : w.pct >= 40 ? 'even' : 'poor'">{{ w.pct }}%</b><b v-else-if="w.target" class="v-pct"><Mark name="jump" /></b><b v-else-if="w.threat" class="v-raid"><Mark :name="FLEETS[w.threat.fleet].key" /></b>
        </span>
        <span v-for="f in shown?.fleets || []" :key="'f' + f.id" :data-fleet="f.id" class="v-ship" :class="{ on: f.id === picked, spent: f.done, foe: f.side !== game.side }" :style="{ '--fleet': FLEETS[f.id].color }"><Mark :name="FLEETS[f.id].key" />{{ f.units }}</span>
      </div>

      <header class="v-top">
        <button class="v-home" aria-label="Back to start page" title="Back to start page" @click="leave"><Mark name="back" /></button>
        <div class="v-round"><strong>Round {{ shown?.round || game.round }}<small>/{{ ROUNDS }}</small></strong><span>{{ act(shown?.round || game.round).name }}</span></div>
        <div class="v-goal" :class="siege.tone">
          <div class="v-lamps" :aria-label="`${shown?.lamps} of ${LAMPS} lamps burning`" role="img"><i v-for="n in LAMPS" :key="n" :class="{ out: n > (shown?.lamps ?? LAMPS) }"></i></div>
          <div class="v-gates" :aria-label="`The Unlit hold ${gates} of 4 gates`" role="img"><Mark v-for="w in GATES" :key="w" name="gate" :style="{ color: shown?.owner[w] >= 0 ? SIDE_COLOR[shown.owner[w]] : '#5b6178' }" /></div>
          <span><small>Vesper</small>{{ siege.short }}</span>
        </div>
        <div class="v-supply" :title="`${game.supply} supply, ${game.income} more each round`"><Mark name="supply" /><b>{{ game.supply }}</b><small>+{{ game.income }}</small></div>
        <div class="v-tools">
          <button aria-label="War log" @click="dialog = 'log'"><Mark name="book" /><span>War log</span></button>
          <button aria-label="How to play" @click="openGuide('all')"><b>?</b><span>How to play</span></button>
          <AudioMenu />
          <SeatMenu ref="seatMenu" :game="seatGame" :seat="seat" :code="code" kind="vesper" :offline="reconnecting" :lost="rejoin" @exit="leave" />
        </div>
      </header>

      <nav v-show="!battle" class="v-fleets" aria-label="Your fleets">
        <header role="status"><h2>{{ prompt[0] }}</h2><p>{{ prompt[1] }}</p></header>
        <button v-if="over && !ended && !playing" class="v-main" @click="ended = true">What next?</button>
        <button v-for="f in mine" :key="f.id" :class="{ on: f.id === picked, spent: f.done || !f.mine, waiting: canAct && f.mine && f.alive && !f.done, lost: !f.alive }" :style="{ '--fleet': FLEETS[f.id].color }" :disabled="!f.alive" :aria-pressed="f.id === picked" :aria-label="`${FLEETS[f.id].name}, ${f.units} ships. ${!f.alive ? 'Destroyed' : f.done ? did(f) : commander(f) && f.key !== seat ? commander(f) : 'Needs an order'}`" @click="selectFleet(f.id)">
          <Mark :name="f.key" />
          <span><strong>{{ FLEETS[f.id].name }}</strong><small v-if="!f.alive">Destroyed</small><small v-else-if="f.done && !playing" class="v-did">{{ did(f) }}</small><small v-else :class="{ 'v-hot': menaced(f) }">{{ WORLDS[f.world].name }}{{ f.shaken ? ', driven back' : menaced(f) ? ', under threat' : '' }}</small><i class="v-pips"><i v-for="n in f.max" :key="n" :class="{ on: n <= f.units }"></i></i></span>
          <b>{{ f.units }}</b>
          <small v-if="!game.solo && f.alive" class="v-owner">{{ f.key === seat ? 'You' : commander(f) || 'Shared' }}</small>
        </button>
        <div class="v-end">
          <button v-if="playing" @click="rush">Skip ahead</button>
          <button v-else-if="choosing" class="v-main" @click="later = false">Make your decision</button>
          <button v-else class="v-main" :class="{ calm: idle.length && !sure }" :disabled="!canAct || busy" @click="endPhase">{{ sure ? `End with ${idle.length} unused?` : sharedPhase ? 'Mark ready' : 'End turn' }}</button>
        </div>
        <aside v-if="coach && !banner" class="v-tip" role="status"><small>Step {{ coach.step }} of 4</small><strong>{{ coach.title }}</strong><p>{{ coach.text }}</p><button @click="learned('coach')">Hide tips</button></aside>
        <section v-if="wide && !game.solo && recent.length && !playing && !coach" class="v-recent">
          <button @click="dialog = 'log'">Latest orders</button>
          <p v-for="r in recent" :key="r.id">{{ r.text }}</p>
        </section>
      </nav>
      <div v-if="!wide && !battle && !card" class="v-phase" role="status"><b>{{ prompt[0] }}</b>{{ prompt[1] && ` · ${prompt[1]}` }}</div>

      <div v-show="!battle && (wide || sheet)" ref="panel" class="v-side">
        <VesperOrders :game="game" :picked="picked" :aimed="aimed" :can-act="canAct" :playing="playing" :busy="busy" @order="order" @aim="aimed = $event" @pick="selectFleet" @show="showWorld" @hover="hovered = $event" @duel="duel" @close="closePanel" />
      </div>
      <button v-if="!wide && !sheet && !battle && !playing" class="v-peek" @click="sheet = true"><Mark name="eye" />Overview</button>

      <div v-if="banner && !battle && !guide && !(choosing && !later)" class="v-banner" :style="banner.side >= 0 ? { '--side': SIDE_COLOR[banner.side] } : null" role="status"><strong>{{ banner.title }}</strong><span>{{ banner.text }}</span></div>

      <VesperBattle v-if="battle" :battle="battle" :busy="busy" @decide="decide" @next="proceed" @skip="stage => rush()" />

      <div v-if="choosing && !later && !battle && !guide && !lesson" class="v-veil">
        <section class="v-choice" role="dialog" aria-modal="true" aria-labelledby="v-choice">
          <p class="v-over">{{ choosing === 'doctrine' ? 'Doctrine' : 'Command decision' }}</p>
          <h1 id="v-choice">{{ choosing === 'doctrine' ? 'How will your side fight?' : game.dilemma.title }}</h1>
          <p>{{ choosing === 'doctrine' ? 'Choose one. It lasts for the rest of the war.' : game.dilemma.text }}</p>
          <div>
            <template v-if="choosing === 'doctrine'"><button v-for="d in game.choices" :key="d" :disabled="busy" @click="order({ kind: 'doctrine', option: d })"><strong>{{ DOCTRINES[d].name }}</strong><span>{{ DOCTRINES[d].text }}</span></button></template>
            <template v-else><button v-for="(o, i) in game.dilemma.options" :key="i" :disabled="busy || !o.allowed" @click="order({ kind: 'decide', option: i })"><strong>{{ o.title }}</strong><span>{{ o.text }}</span></button></template>
          </div>
          <button class="v-quiet" @click="later = true">Look at the map first</button>
        </section>
      </div>

      <div v-if="ended && ending" class="v-veil v-final" :class="{ dark: !game.winner }">
        <section role="dialog" aria-modal="true" aria-labelledby="v-final">
          <p class="v-over">{{ ending.won ? 'Victory' : 'Defeat' }} · Round {{ game.round }}</p>
          <h1 id="v-final">{{ ending.title }}</h1>
          <p>{{ ending.text }}</p>
          <dl><div><dt>Battles won</dt><dd>{{ game.victories[game.side] }}</dd></div><div><dt>Battles lost</dt><dd>{{ game.victories[1 - game.side] }}</dd></div><div><dt>Lamps burning</dt><dd>{{ game.lamps }}</dd></div></dl>
          <div v-if="recent.length" class="v-postgame"><strong>Last orders</strong><p v-for="r in recent" :key="r.id">{{ r.text }}</p></div>
          <PartyPanel v-if="!game.solo" @exit="leave" />
          <div class="v-row"><button :class="{ 'v-main': game.solo }" @click="leave">Leave the war room</button><button @click="ended = false">View the map</button></div>
        </section>
      </div>
    </template>

    <VesperGuide v-if="guide" :kind="guide" :round="guideRound" :side="view === 'war' ? game.side : -1" :solo="view !== 'war' || game.solo" :shared="view === 'war' && sharedPhase" @close="closeGuide" />
    <div v-if="view !== 'war'" hidden><SeatMenu ref="seatMenu" :game="seatGame" :seat="seat" :code="code" kind="vesper" :offline="false" :lost="false" @exit="leave" /></div>
    <TableTalk v-if="game && seat && game.chatMode && game.chatMode !== 'off' && !battle" :key="`${code}:${seat}`" class="v-talk" :api-base="`/api/vesper/${code}`" :seat="seat" :mode="game.chatMode" :side-color="s => FLEETS[fleetId(s)]?.color || ''" left="276px" />

    <button v-if="card" class="v-act" @click="proceed">
      <span>Act {{ card.numeral }}</span><strong>{{ card.name }}</strong><em>{{ card.text }}</em>
      <em v-if="card.from === 1 && game">You lead {{ FLEETS[pick].name }}. {{ game.side ? 'Keep one lamp burning through round 14.' : 'Take two gates, then put out all six lamps.' }}</em>
      <small>Continue</small>
    </button>
    <div v-if="loading" class="v-loading" role="status"><i v-for="n in 6" :key="n"></i><span>{{ loading }}</span></div>
    <div v-if="error" class="v-error" role="alert">{{ error }}<button aria-label="Dismiss" @click="error = ''"><Mark name="close" /></button></div>

    <div v-if="dialog" class="v-veil" @click.self="dialog = ''">
      <section class="v-book" role="dialog" aria-modal="true" :aria-label="dialog === 'log' ? 'War log' : 'How to play'">
        <button class="v-shut" aria-label="Close" @click="dialog = ''"><Mark name="close" /></button>
        <template v-if="dialog === 'log'">
          <h1>War log</h1>
          <ol><li v-for="r in log" :key="r.id" :style="{ '--side': r.side >= 0 ? SIDE_COLOR[r.side] : '#8b93a6' }"><small>Round {{ r.round }}</small>{{ r.text }}<button v-if="r.fight && !playing && !battle" class="v-link" @click="replay(r)">Watch</button></li></ol>
        </template>
        <template v-else>
          <h1>The full rules</h1>
          <button class="v-main" @click="dialog = ''; openGuide('all')">Show the walkthrough</button>
          <dl>
            <dt>Winning</dt><dd>The Vigil defend. They win if one lamp still burns after round {{ ROUNDS }}, or if House Morrow is destroyed. The Unlit attack. They win by putting out all six lamps, or by destroying every Vigil fleet.</dd>
            <dt>Attacking Vesper</dt><dd>A shield protects Vesper through round {{ VEIL_ROUNDS }}. After that, the Unlit can attack it while they hold two of the four gates. Each win there puts out one lamp.</dd>
            <dt>Your turn</dt><dd>Each fleet gets one order: attack, move, reinforce or fortify. The Unlit go first each round, then the Vigil. A fleet can move one world away, or two if it passes through a world you hold.</dd>
            <dt>Battles</dt><dd>Each side adds its ships and bonuses to two dice, and the defender wins ties. After the first die, the attacker fights on, presses the attack or withdraws. The loser loses a ship. A beaten defender also falls back and cannot attack on its next turn.</dd>
            <dt>Bonuses</dt><dd>Up to two friendly fleets next to the battle add 1 each. A fortified world adds 3. A world with no fleet has a garrison of 2 to 4. Vesper’s walls add 6.</dd>
            <dt>Supply</dt><dd>You earn 1 a round, plus 1 for each supply depot linked to your home worlds. Spend it on reinforcing and on tactics. A fleet cut off from home adds fewer ships and attacks at −2.</dd>
            <dt>What arrives later</dt><dd>Tactics in round 2, doctrines and bounties in round 3, events and command decisions in round 4, and the siege in round 5.</dd>
            <dt>Playing with friends</dt><dd>You lead your own fleet and share any fleet on your side that has no player. Your side’s turn ends when everyone marks ready or the clock runs out.</dd>
            <dt>What you can see</dt><dd>Against the AI you see every fleet and its next orders. Against people you only see fleets near your own, and their plans stay hidden.</dd>
          </dl>
          <fieldset><legend>Battle scenes</legend><label v-for="(text, id) in { auto: 'Shorter once you know them', full: 'Always in full', map: 'Stay on the map' }" :key="id" class="v-seg"><input v-model="scenes" type="radio" name="scenes" :value="id"><span>{{ text }}</span></label></fieldset>
          <button class="v-quiet" @click="taught = new Set(['guide']); write('vesper-taught', '[&quot;guide&quot;]'); dialog = ''">Show the first-turn tips again</button>
        </template>
      </section>
    </div>
  </main>
</template>
