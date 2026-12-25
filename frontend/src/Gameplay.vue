<script setup>
import CampaignChoice from './CampaignChoice.vue'
import BeaconOrders from './BeaconOrders.vue'
import SeatMenu from './SeatMenu.vue'
import { usePolling, shortfall } from './poll'
const seatMenu = ref(null)
const { rejoin, reconnecting, startPolling, stopPolling } = usePolling(refresh)
function continueMarch(point) {
  startMove(); destination.value = point; updateMovementPreview(point)
}
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AudioMenu from './AudioMenu.vue'
import { playSound } from './sounds.js'
import { setMusicScene } from './music.js'
import TacticPicker from './TacticPicker.vue'
import WotrTutorial from './WotrTutorial.vue'
import { forgetGame } from './lastGame'
import ClashScene from './ClashScene.vue'
import PressCard from './PressCard.vue'
import HoldCard from './HoldCard.vue'
import { FLANK_REACH, TACTICS, chanceLine, clashTracker, diceLine, usableTactic } from './tactics.js'
import QRCode from 'qrcode'
import TableTalk from './TableTalk.vue'
import { fromHere, march, pickWay, svgPoints, wildTrack } from './march.js'
import { useRouteDrag } from './routeDrag.js'
import TroubleCard from './TroubleCard.vue'
import PartyPanel from './PartyPanel.vue'
import { arrived, party, partyName, useParty } from './party'

import { loadSeats as saturnineSeats, waiting as saturnineWaiting } from './saturnine/store.js'
const emit = defineEmits(['open-map-editor', 'open-thrones', 'open-vesper', 'open-saturnine'])
const roster = [
  { id: 'frodo', name: 'Frodo', team: 'Free Peoples', army: 'Hobbits', units: 2, start: 'Hobbiton', initial: 'F' },
  { id: 'theoden', name: 'Théoden', team: 'Free Peoples', army: 'Riders of Rohan', units: 3, start: 'Edoras', initial: 'T' },
  { id: 'aragorn', name: 'Aragorn', team: 'Free Peoples', army: 'Fellowship', units: 4, start: 'Rivendell', initial: 'A' },
  { id: 'khamul', name: 'Khamûl', team: "Sauron's Forces", army: 'Easterlings', units: 2, start: 'Rhûn', initial: 'K' },
  { id: 'saruman', name: 'Saruman', team: "Sauron's Forces", army: 'Uruk-hai', units: 3, start: 'Isengard', initial: 'Sm' },
  { id: 'sauron', name: 'Sauron', team: "Sauron's Forces", army: 'Orcs', units: 4, start: 'Barad-dûr', initial: 'S' },
  // The 8-player expansion
  { id: 'elves', name: 'Galadriel', team: 'Free Peoples', army: 'Elves', units: 3, start: 'Lothlórien', initial: 'G', expansion: true },
  { id: 'witchking', name: 'Witch-king', team: "Sauron's Forces", army: 'Ringwraiths', units: 3, start: 'Minas Morgul', initial: 'W', expansion: true },
]
// Leaders a party may be represented by (first is the default), and their map initials.
const representatives = {
  frodo: ['Frodo', 'Sam', 'Merry', 'Pippin'],
  theoden: ['Théoden', 'Éowyn', 'Éomer'],
  aragorn: ['Aragorn', 'Gandalf', 'Gimli'],
  elves: ['Galadriel', 'Legolas', 'Arwen'],
}
const leaderInitials = {
  Frodo: 'F', Sam: 'Sa', Merry: 'M', Pippin: 'P', 'Théoden': 'T', 'Éowyn': 'Éw', 'Éomer': 'Ém',
  Aragorn: 'A', Gandalf: 'Gd', Gimli: 'Gi', Galadriel: 'G', Legolas: 'L', Arwen: 'Ar', 'Khamûl': 'K', Saruman: 'Sm',
  Sauron: 'S', 'Witch-king': 'W',
}
// Optional character portraits: frontend/public/portraits/<name>.webp (e.g. witch-king.webp,
// made by scripts/make_portraits.py). A missing file falls back to the initials, and isn't
// requested again.
const missingPortraits = ref(new Set())
function portraitSlug(name) {
  return (name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}
function portraitUrl(name) {
  return `/portraits/${portraitSlug(name)}.webp`
}
function hasPortrait(name) {
  return Boolean(name) && !missingPortraits.value.has(portraitSlug(name))
}
function markPortraitMissing(name) {
  missingPortraits.value = new Set([...missingPortraits.value, portraitSlug(name)])
}
function partyInitial(party) {
  return leaderInitials[party?.name] || roster.find(item => item.id === party?.id)?.initial || party?.name?.[0] || '?'
}
const scaleRatio = 887 / 1774
const currentView = ref('home')
// Playable campaigns shown on the home screen. War of the Ring lives in this component;
// The Iron Throne is its own app view.
const CAMPAIGN_CHOICES = [
  { id: 'wotr', name: 'War of the Ring', setting: 'Middle-earth', players: '6–8 players · teams',
    blurb: 'Free Peoples against the Shadow. Move fellowships, raise armies and race the Ring to Mount Doom.' },
  { id: 'thrones', name: 'The Iron Throne', setting: 'Westeros & Essos', players: '2–7 houses · coalitions',
    blurb: 'Great houses join forces to hold the whole realm, and must survive the Long Night when the Dead march south.' },
  { id: 'vesper', name: 'The Vesper War', setting: 'Deep space · 3D', players: '1–8 fleets · solo or teams',
    blurb: 'Six lamps light every road between the stars. Four fleets have sworn to put them out, and four to keep them burning.' },
  { id: 'saturnine', name: 'The Horus Heresy: Saturnine', setting: 'Isstvan V', players: '1–6 players · online or one screen',
    blurb: 'Command painted miniatures on a living 3D tabletop. Seven battles, from the drop to the last ship out.' },
]
function chooseCampaign(id) {
  error.value = ''
  notice.value = ''
  if (id === 'thrones') emit('open-thrones', '')
  else if (id === 'vesper') emit('open-vesper', '')
  else if (id === 'saturnine') emit('open-saturnine')
  else currentView.value = 'wotr-home'
}
const joinCode = ref('')
const code = ref('')
const playerName = ref(partyName())
const hostName = ref('')
const mapWidthMiles = ref(1200)
const revised = ref(false)
function aimBeacon(site) {
  if (!canMove.value || ownTrouble.value || isSubmitting.value || site.owner) return
  startMove()
  destination.value = {x:site.x,y:site.y}
  updateMovementPreview(destination.value)
}
function issueOrder(path,data) {
  submitAction(path,{characterId:ownParty.value.id,...data})
}
const playerCount = ref(6)
// Table talk for the game, chosen by the host: off, text, voice or both.
const chatMode = ref('text')
const CHAT_MODES = [
  { id: 'off', label: 'Off', hint: 'No table talk' },
  { id: 'text', label: 'Text', hint: 'Live messages' },
  { id: 'voice', label: 'Voice', hint: 'Talk out loud' },
  { id: 'both', label: 'Text + voice', hint: 'Both' },
]
function teamColor(side) {
  return side === 'Free Peoples' ? '#8fd0bd' : side ? '#ee9a78' : ''
}
const hostRoster = computed(() => roster
  .filter(party => !party.expansion || playerCount.value === 8)
  .map(party => ({ ...party, units: party.id === 'frodo' && !revised.value ? 3 : party.units * 2 })))

function armySummary(parties) {
  const total = team => parties.filter(p => p.team === team).reduce((sum, p) => sum + (p.initialUnits ?? p.units), 0)
  return `Free Peoples ${total('Free Peoples')} · Sauron's Forces ${total("Sauron's Forces")} units`
}
const rulesOpen = ref(false)
// The illustrated walkthrough: shown once to each player when their campaign starts.
const tutorialKey = () => game.value?.rulesVersion >= 2 ? 'wotr-fires-seen' : 'wotr-tutorial-seen'
const tutorialOpen = ref(false)
function closeTutorial() {
  tutorialOpen.value = false
  try { localStorage.setItem(tutorialKey(), '1') } catch { /* private mode */ }
}
function closeRulesOnEscape(event) {
  if (event.key === 'Escape') rulesOpen.value = false
}
watch(rulesOpen, open => {
  if (open) window.addEventListener('keydown', closeRulesOnEscape)
  else window.removeEventListener('keydown', closeRulesOnEscape)
})
const selectedRepresentative = ref('')
const game = ref(null)
const mapPlaces = ref([])
const savedSessions = ref([])
// The seat this tab acts as ("host" or a character id). The secret that proves it lives in
// an HttpOnly cookie the browser sends automatically; scripts here never see it.
const currentSeat = ref('')
const error = ref('')
const notice = ref('')
const selectedSeat = ref('')
const isSubmitting = ref(false)
const movementMode = ref(false)
const destination = ref(null)
const movementPreview = ref(null)
const movementPreviewLoading = ref(false)
// The ways to make the move being planned: the wilds, and a road or river where one is quicker.
const moveWays = ref([])
// Roads and rivers drawn on the map.
const mapWays = ref([])
const mapStage = ref(null)
const mapWorld = ref(null)
const MIN_MAP_ZOOM = 1
const MAX_MAP_ZOOM = 4
const mapZoom = ref(1)
const mapPan = ref({ x: 0, y: 0 })
// True only while a drag, pinch or wheel zoom is in progress. The map is promoted to its own
// GPU layer just for that (smooth motion), then dropped so the browser redraws it sharply at
// the new zoom instead of stretching the bitmap it painted at 100%.
const mapGesturing = ref(false)
let mapGestureTimer = 0
function holdMapGesture(ms = 180) {
  mapGesturing.value = true
  window.clearTimeout(mapGestureTimer)
  mapGestureTimer = window.setTimeout(() => {
    if (!mapPointers.size) mapGesturing.value = false
  }, ms)
}
const selectedMarkerId = ref('')
// Phone-sized screens get a single map-first layout with an action dock.
const compactQuery = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(max-width: 760px)') : null
const isCompact = ref(Boolean(compactQuery?.matches))
const mobileDetailsOpen = ref(false)
function onCompactChange(event) {
  isCompact.value = event.matches
  if (!event.matches) mobileDetailsOpen.value = false
}
let previewRequestId = 0
let mapPointer = null
let mapPinch = null
const mapPointers = new Map()
let suppressMapClick = false
let suppressMapClickTimer = null
const joinLink = computed(() =>
  `${window.location.host}/?game=${game.value?.code || ''}`)
const hostObjectivePlaces = computed(() =>
  [
    { name: 'The Shire', place: 'Hobbiton', owner: 'Free Peoples' },
    { name: 'Rohan', place: 'Edoras', owner: 'Free Peoples' },
    { name: 'Gondor', place: 'Minas Tirith', owner: 'Free Peoples' },
    { name: 'Rhûn', place: 'Rhûn', owner: "Sauron's Forces" },
    { name: 'Mordor', place: 'Barad-dûr', owner: "Sauron's Forces" },
    { name: 'Isengard', place: 'Isengard', owner: "Sauron's Forces" },
    ...(playerCount.value === 8 ? [
      { name: 'Lothlórien', place: 'Lothlórien', owner: 'Free Peoples' },
      { name: 'Minas Morgul', place: 'Minas Morgul', owner: "Sauron's Forces" },
    ] : []),
  ].map(objective => {
    const place = mappedPlace(objective.place)
    return place ? { ...place, objectiveName: objective.name } : null
  }).filter(Boolean))
const hostMapMarkers = computed(() => tileMapMarkers([
  ...hostRoster.value.map(party => {
    const place = hostPartyPlace(party)
    return place ? {
      id: party.id,
      key: `party:${party.id}`,
      kind: 'party',
      party,
      x: place.x,
      y: place.y,
    } : null
  }).filter(Boolean),
  ...hostObjectivePlaces.value.map(city => ({
    id: city.objectiveName,
    key: `city:${city.objectiveName}`,
    kind: 'city',
    city,
    x: city.x,
    y: city.y,
  })),
]))

function defaultCampaignView(gameView) {
  return gameView.ownCharacterId ? 'character' : 'campaign'
}

const isHost = computed(() => Boolean(game.value?.host))
const ownParty = computed(() =>
  game.value?.parties.find(party => party.id === game.value.ownCharacterId) || null)
const activeParty = computed(() =>
  game.value?.parties.find(party => party.id === game.value.activeCharacter) || null)
const isMyTurn = computed(() => !game.value?.clock?.paused && !game.value?.clock?.covered && !game.value?.clock?.finishing &&
  Boolean(ownParty.value && activeParty.value?.id === ownParty.value.id && ownParty.value.alive
    && !game.value.winner))
const freeSeats = computed(() =>
  (game.value?.seats || []).filter(seat => seat.team === 'Free Peoples'))
const sauronSeats = computed(() =>
  (game.value?.seats || []).filter(seat => seat.team === "Sauron's Forces"))
const allSeatsTaken = computed(() =>
  Boolean(game.value?.seats.length && game.value.seats.every(seat => seat.connected)))
const visibleParties = computed(() =>
  (game.value?.parties || []).filter(party => party.x !== null && party.alive))
const campaignMapMarkers = computed(() => tileMapMarkers([
  ...(game.value?.objectives || []).map(city => ({
    id: city.id,
    key: `city:${city.id}`,
    kind: 'city',
    city,
    x: city.x,
    y: city.y,
  })),
  ...(game.value ? [{
    id: 'mount-doom',
    key: 'site:mount-doom',
    kind: 'ring-site',
    site: { name: 'Mount Doom' },
    x: game.value.mountDoomX,
    y: game.value.mountDoomY,
  }] : []),
  ...visibleParties.value.filter(party => !travelPositions.value[party.id]).map(party => ({
    id: party.id,
    key: `party:${party.id}`,
    kind: 'party',
    party,
    x: party.x,
    y: party.y,
  })),
]).concat(
  // Parties on the march are drawn where the animation has them, outside the clustering.
  visibleParties.value.filter(party => travelPositions.value[party.id]).map(party => {
    const at = travelPositions.value[party.id]
    return { id: party.id, key: `party:${party.id}`, kind: 'party', party, x: at.x, y: at.y,
      style: { left: `${at.x}%`, top: `${at.y}%`, marginTop: `${-at.lift}px` }, travelling: true }
  }),
))

// ---------- Movement animation: parties glide along their route, tracing a line ----------
// A road or river march comes with its path from the server; a move through the wilds is drawn
// from where the party stood to where it ends up. Trails fade a few seconds after arrival.
const travelPositions = ref({})
const travelTrails = ref([])
let lastPartyPositions = null
let travelFrame = 0
const TRAIL_FADE_MS = 3200
const prefersReducedMotion = typeof window !== 'undefined'
  && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
function stepTravel(now) {
  const positions = {}
  const trails = []
  for (const trail of travelTrails.value) {
    const elapsed = now - trail.start
    const t = Math.min(1, Math.max(0, elapsed / trail.duration))
    const head = trail.march.at(t)
    if (t < 1) positions[trail.id] = head
    const fade = t < 1 ? 1 : Math.max(0, 1 - (elapsed - trail.duration) / TRAIL_FADE_MS)
    if (fade > 0) trails.push({ ...trail, head, opacity: fade })
  }
  travelPositions.value = positions
  travelTrails.value = trails
  travelFrame = trails.length ? window.requestAnimationFrame(stepTravel) : 0
}
watch(() => game.value?.parties, parties => {
  const next = {}
  for (const party of parties || []) {
    if (party.x !== null && party.alive) next[party.id] = { x: party.x, y: party.y, team: party.team, march: party.march }
  }
  const previous = lastPartyPositions
  lastPartyPositions = next
  // Only animate changes seen while watching the same game, not the first load.
  if (!previous || prefersReducedMotion) return
  const now = performance.now()
  const started = []
  for (const [id, to] of Object.entries(next)) {
    // Nothing new since the last refresh, so a march already under way carries on.
    if (previous[id] && Math.hypot(to.x - previous[id].x, to.y - previous[id].y) < 0.05) continue
    const before = travelPositions.value[id] || previous[id]
    // A party nobody could see steps into view where it joined the road.
    const along = to.march?.round === game.value.round ? to.march.path : null
    if (!before && !along) continue
    const path = along?.length > 1 ? fromHere(along, before) : before && wildTrack([before.x, before.y], [to.x, to.y], scaleRatio)
    if (!path) continue
    const route = march(path, { ratio: scaleRatio, mapMiles: game.value.mapWidthMiles })
    started.push({ id, from: { x: path[0][0], y: path[0][1] }, path, march: route, start: now, duration: route.duration,
      team: to.team === 'Free Peoples' ? 'free' : 'dark', head: route.at(0), opacity: 1 })
  }
  if (!started.length) return
  const startedIds = new Set(started.map(trail => trail.id))
  travelTrails.value = [...travelTrails.value.filter(trail => !startedIds.has(trail.id)), ...started]
  // Hold them at the start until the first frame, so nobody flashes up at the destination.
  travelPositions.value = { ...travelPositions.value, ...Object.fromEntries(started.map(trail => [trail.id, trail.head])) }
  if (!travelFrame) travelFrame = window.requestAnimationFrame(stepTravel)
})
function wayTrack(way) {
  return way.way === 'wilds' ? wildTrack(way.path[0], way.path[way.path.length - 1], scaleRatio) : way.path
}
watch(() => game.value?.code, () => {
  lastPartyPositions = null
  travelTrails.value = []
  travelPositions.value = {}
})
const visibleDetailPlaces = computed(() =>
  mapPlaces.value.filter(place =>
    (place.tier === 1 && mapZoom.value >= 1.5)
      || (place.tier >= 2 && mapZoom.value >= 2.25)))
const currentPosition = computed(() =>
  ownParty.value && mapPlaces.value.find(place => place.name === closestPlace(ownParty.value.x, ownParty.value.y)))
// "Near X" unless the party is actually at the place, so the nearest name doesn't read as arrival.
const positionLabel = computed(() => {
  const party = ownParty.value
  if (!party || party.x === null) return ''
  if (game.value && atMountDoom.value) return 'Mount Doom'
  const place = currentPosition.value
  if (!place) return `${party.x.toFixed(1)}, ${party.y.toFixed(1)}`
  return sameMapPoint(party.x, party.y, place.x, place.y) ? place.name : `Near ${place.name}`
})
// How the next attack is fought (see tactics.js); a flank needs a teammate's party within reach.
const tactic = ref('assault')
const tactics = Object.fromEntries(TACTICS.map(item => [item.key, item.label]))
const allyNear = computed(() => Boolean(ownParty.value && ownParty.value.x !== null && (game.value?.parties || []).some(other =>
  other.alive && other.id !== ownParty.value.id && other.team === ownParty.value.team && other.x !== null
  && Math.hypot(other.x - ownParty.value.x, (other.y - ownParty.value.y) * scaleRatio) <= FLANK_REACH)))
function targetTactic(target) {
  return usableTactic(tactic.value, { againstWalls: target?.kind === 'city', allyNear: allyNear.value })
}
// Risk-style battles: the server says what each target takes and how likely it is.
const risk = computed(() => Boolean(game.value?.riskBattles))
const attackOption = target => (game.value?.attackOptions || []).find(option => option.targetId === target?.id)
function attackChance(target) {
  const option = attackOption(target)
  const used = targetTactic(target)
  return option?.tactics[used] ? chanceLine(option.goal, option.tactics[used], used) : ''
}
function attackDetail(target) {
  const odds = attackOption(target)?.tactics[targetTactic(target)]
  if (odds) return `Your ${diceLine(odds.attackDice)} against ${diceLine(odds.defenseDice)} · ${attackChance(target)}`
  return `${target.label} · your ${attackDice(ownParty.value)} vs ${target.defenseDice ?? '?'} ${target.defenseDice === 1 ? 'die' : 'dice'}`
}
/** The attack this player may press right now, once its last clash has played. */
const pressing = computed(() => (isMyTurn.value && !game.value?.winner && !clash.value && game.value?.press) || null)
/** A stronghold this player has just captured and may leave units in, once the battle has played. */
const holding = computed(() => (isMyTurn.value && !game.value?.winner && !clash.value && game.value?.hold) || null)
// Bigger armies that win units back (newer games); the server says how many the active player would.
const replenish = computed(() => Boolean(game.value?.replenish))
const reinforcing = ref(false)
watch(() => [game.value?.code, game.value?.round, game.value?.reinforce?.castleId].join('/'), () => { reinforcing.value = false })
const canReinforce = computed(() => isMyTurn.value && !movementMode.value && !clash.value && game.value?.reinforce)
const endTurnLabel = computed(() => (game.value?.regroup ? `End turn · gain ${game.value.regroup}` : 'End turn'))
const contactTargets = computed(() => {
  if (!ownParty.value || !isMyTurn.value) return []
  const defenders = visibleParties.value.filter(party =>
    party.team !== ownParty.value.team && sameMapPoint(ownParty.value.x, ownParty.value.y, party.x, party.y))
  if (defenders.length) {
    return defenders.map(party => ({
      id: party.id,
      label: `${party.name} · ${party.army}`,
      name: party.name,
      defenseDice: defenseDice(party),
      kind: 'party',
    }))
  }
  return (game.value?.objectives || [])
    .filter(city => city.owner !== ownParty.value.team
      && sameMapPoint(ownParty.value.x, ownParty.value.y, city.x, city.y))
    .map(city => ({
      id: city.id,
      label: `${city.name} · garrison ${garrison(city)}`,
      name: city.name,
      defenseDice: defenseDice({ units: city.units ?? 0 }),
      kind: 'city',
    }))
})
const canMove = computed(() =>
  isMyTurn.value && !ownParty.value.moved && !ownParty.value.attacked)
// Trouble on a road or river holds the turn until the player answers it.
const ownTrouble = computed(() => (isMyTurn.value && ownParty.value.trouble) || null)
async function answerTrouble(pressOn) {
  if (!ownTrouble.value) return
  await submitAction('trouble', { characterId: ownParty.value.id, pressOn })
}

/** A stronghold's garrison, e.g. "4 / 6"; older saved games have none. */
function garrison(city) {
  // Units left behind can take a garrison past its starting size.
  if (city.units > city.initialUnits) return String(city.units)
  return `${city.units ?? 0} / ${city.initialUnits ?? 0}`
}

// Mount Doom is a small area (the server sends its radius), not a single point.
const mountDoomReach = computed(() => game.value?.mountDoomReach ?? 2.5)
const atMountDoom = computed(() =>
  Boolean(ownParty.value && game.value && ownParty.value.x !== null
    && Math.hypot(ownParty.value.x - game.value.mountDoomX,
      (ownParty.value.y - game.value.mountDoomY) * scaleRatio) <= mountDoomReach.value))
const milesFromMountDoom = computed(() => {
  if (!ownParty.value || !game.value || ownParty.value.x === null) return null
  const miles = game.value.mapWidthMiles / 100
  return Math.hypot((ownParty.value.x - game.value.mountDoomX) * miles,
    (ownParty.value.y - game.value.mountDoomY) * miles * scaleRatio)
})
const canDestroyRing = computed(() =>
  Boolean(ownParty.value?.id === 'frodo' && game.value?.ringHolder === 'frodo'
    && atMountDoom.value && isMyTurn.value && !ownParty.value.trouble && !game.value.winner))

// ---------- The Ring's burden and heroes' abilities ----------
const EYE_LABELS = ['The Eye sleeps', 'The Eye glances', 'The Eye stirs', 'The Eye has found him']
const burden = computed(() => {
  const current = game.value
  if (!current || current.status !== 'campaign' || current.ringHolder !== 'frodo') return null
  const value = current.corruption ?? 0
  const max = current.burdenMax ?? 12
  const level = value >= max ? 3 : value >= 9 ? 2 : value >= 6 ? 1 : 0
  return { value, max, level, label: EYE_LABELS[level] }
})
function burdenPipClass(n) {
  return { lit: n <= (burden.value?.value ?? 0), warn: n >= 6 && n < 9, danger: n >= 9, mark: [6, 9, 12].includes(n) }
}
const isRingBearer = computed(() =>
  Boolean(ownParty.value?.id === 'frodo' && ownParty.value.alive && game.value?.ringHolder === 'frodo'))
const canWearRing = computed(() => !game.value?.forced &&
  isRingBearer.value && isMyTurn.value && !ownParty.value.trouble && !ownParty.value.ringWorn && !ownParty.value.attacked
    && (game.value.corruption ?? 0) < (game.value.burdenMax ?? 12))
const onFriendlyStronghold = computed(() => {
  const party = ownParty.value
  if (!party || party.x === null || party.x === undefined) return false
  return game.value.objectives.some(city => city.owner === party.team && Math.hypot(city.x - party.x, city.y - party.y) < 0.5)
})
const canRest = computed(() =>
  isRingBearer.value && isMyTurn.value && !ownParty.value.trouble && !ownParty.value.moved && !ownParty.value.attacked
    && onFriendlyStronghold.value && (game.value.corruption ?? 0) > 0)
const ringCost = computed(() => (ownParty.value?.ability?.key === 'faithful' ? 1 : 2))
const ownAbility = computed(() => ownParty.value?.ability || null)
const canUseAbility = computed(() => {
  const ability = ownAbility.value
  if (!ability?.active || ability.used || !isMyTurn.value || ownParty.value.trouble || game.value.winner) return false
  if (['charge', 'dead', 'voice'].includes(ability.key) && ownParty.value.attacked) return false
  if (ability.key === 'rally' && ownParty.value.units >= ownParty.value.initialUnits) return false
  if (ability.key === 'eye' && game.value.ringHolder !== 'frodo') return false
  return true
})
function abilityStatus(ability) {
  if (!ability) return ''
  if (ability.readied) return 'Readied for your attack'
  if (!ability.active) return ability.used ? 'Spent' : 'Always on'
  return ability.used ? 'Used' : 'Once per game'
}
async function useAbility() {
  if (!ownParty.value) return
  await submitAction('ability', { characterId: ownParty.value.id })
}
async function wearRing() {
  if (!ownParty.value) return
  await submitAction('ring/wear', { characterId: ownParty.value.id })
}
async function restRing() {
  if (!ownParty.value) return
  await submitAction('ring/rest', { characterId: ownParty.value.id })
}

// The Eye waking shows once on every screen (not on loading a game where it already woke).
const eyeOverlay = ref(null)
let seenEyeAlert = null
let eyeTimer = 0
watch(() => [game.value?.code, game.value?.eyeAlert?.id ?? 0], ([gameCode, id]) => {
  if (!gameCode) return
  if (!seenEyeAlert || seenEyeAlert.code !== gameCode) {
    seenEyeAlert = { code: gameCode, id }
    return
  }
  if (id <= seenEyeAlert.id) return
  seenEyeAlert.id = id
  eyeOverlay.value = { ...game.value.eyeAlert }
  playSound('eye')
  if (isCompact.value) navigator.vibrate?.([60, 80, 160])
  window.clearTimeout(eyeTimer)
  eyeTimer = window.setTimeout(() => { eyeOverlay.value = null }, 4600)
})

// ---------- The chronicle ----------
const chronicleOpen = ref(false)
const chronicleEntries = computed(() => game.value?.chronicle || [])
async function copyChronicle() {
  const text = chronicleEntries.value
    .map(entry => `${entry.last ? 'The end of the war' : `Round ${entry.round}`}\n${entry.text}`).join('\n\n')
  try {
    await navigator.clipboard.writeText(`The War of the Ring · game ${game.value.code}\n\n${text}`)
    notice.value = 'The chronicle is copied. Paste it anywhere to share it.'
  } catch {
    error.value = "Couldn't copy the chronicle here."
  }
}
const selectedLeaderAbility = computed(() => {
  const seat = selectedSeatData.value
  if (!seat) return null
  const leader = selectedRepresentative.value || seat.name
  const index = (seat.representatives || []).indexOf(leader)
  return (index >= 0 ? seat.abilities?.[index] : null)
    || (game.value?.heroes || []).find(hero => hero.leader === leader) || null
})

const playMapWorldStyle = computed(() => ({
  transform: `translate(${mapPan.value.x}px, ${mapPan.value.y}px) scale(${mapZoom.value})`,
  '--marker-scale': 1 / mapZoom.value,
}))
const selectedSeatData = computed(() =>
  (game.value?.seats || []).find(seat => seat.id === selectedSeat.value) || null)
watch(selectedSeat, id => {
  const seat = (game.value?.seats || []).find(item => item.id === id)
  selectedRepresentative.value = seat?.representatives?.[0] || seat?.name || ''
})
// Whoever carries the Ring for the Hobbits (Frodo, or the player's chosen hobbit).
const ringBearerName = computed(() =>
  game.value?.parties.find(party => party.id === 'frodo')?.name || 'Frodo')
/** The leader shown for a seat: the one being picked on this device, else the seat's own. */
function seatLeader(seat) {
  return seat.id === selectedSeat.value && !seat.connected && selectedRepresentative.value
    ? selectedRepresentative.value : seat.name
}
const seatCount = computed(() => game.value?.seats?.length || 6)

// One die per army unit; a leader standing alone still rolls one. Risk-style battles stop at three
// dice attacking and two defending.
function partyDice(party, most) {
  if (party?.units === null || party?.units === undefined) return null
  return Math.max(1, risk.value ? Math.min(most, party.units) : party.units)
}

function attackDice(party) {
  return partyDice(party, 3)
}

function defenseDice(party) {
  return partyDice(party, 2)
}

function sameMapPoint(x1, y1, x2, y2) {
  return x1 !== null && y1 !== null && x2 !== null && y2 !== null
    && Math.hypot(x1 - x2, y1 - y2) < 0.5
}

function closestPlace(x, y) {
  if (x === null || y === null) return ''
  return mapPlaces.value
    .filter(place => place.tier > 0)
    .sort((left, right) =>
      Math.hypot(left.x - x, left.y - y) - Math.hypot(right.x - x, right.y - y))[0]?.name || ''
}

function tileMapMarkers(markers) {
  // Icons keep the same on-screen size at every zoom, so their spacing shrinks in map units.
  const spacing = (isCompact.value ? 24 : 36) / mapZoom.value
  // Only icons that would overlap on screen are grouped: a party that merely stands near a city
  // (say, stopped partway down a road) stays where it is, rather than being pulled into the city.
  const worldWidth = mapWorld.value?.offsetWidth || 1200
  const clusterRadius = (isCompact.value ? 22 : 30) / (worldWidth * mapZoom.value) * 100
  const clusters = []
  for (const marker of markers) {
    const cluster = clusters.find(items => items.some(item =>
      Math.hypot(marker.x - item.x, (marker.y - item.y) * scaleRatio) < clusterRadius))
    if (cluster) cluster.push(marker)
    else clusters.push([marker])
  }

  return clusters.flatMap(cluster => {
    if (cluster.length === 1) return [{ ...cluster[0], style: { left: `${cluster[0].x}%`, top: `${cluster[0].y}%` } }]
    // A city (or Mount Doom) stays where it is painted, and the parties there fan out around it.
    const anchor = cluster.find(marker => marker.kind !== 'party')
    if (anchor) {
      const parties = cluster.filter(marker => marker !== anchor)
      return [{ ...anchor, style: { left: `${anchor.x}%`, top: `${anchor.y}%` } }, ...parties.map((marker, index) => {
        const angle = -Math.PI / 2 + 0.6 + index * (Math.PI * 2 / Math.max(parties.length, 3))
        return { ...marker, style: {
          left: `calc(${anchor.x}% + ${Math.cos(angle) * spacing}px)`,
          top: `calc(${anchor.y}% + ${Math.sin(angle) * spacing}px)`,
        } }
      })]
    }
    const centerX = cluster.reduce((sum, marker) => sum + marker.x, 0) / cluster.length
    const centerY = cluster.reduce((sum, marker) => sum + marker.y, 0) / cluster.length
    const columns = Math.ceil(Math.sqrt(cluster.length))
    const rows = Math.ceil(cluster.length / columns)
    return cluster.map((marker, index) => {
      const row = Math.floor(index / columns)
      const rowLength = Math.min(columns, cluster.length - row * columns)
      const column = index % columns
      const offsetX = (column - (rowLength - 1) / 2) * spacing
      const offsetY = (row - (rows - 1) / 2) * spacing
      return {
        ...marker,
        style: {
          left: `calc(${centerX}% + ${offsetX}px)`,
          top: `calc(${centerY}% + ${offsetY}px)`,
        },
      }
    })
  })
}

async function apiRequest(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', 'X-Visible': document.hidden ? '0' : '1', ...(options.headers || {}) }
  const response = await fetch(url, { signal:AbortSignal.timeout(15000), ...options, headers })
  const contentType = response.headers.get('content-type') || ''
  const payload = contentType.includes('json') ? await response.json() : await response.text()
  if (!response.ok) {
    const message = payload && typeof payload === 'object'
      ? payload.message || payload.error || payload.detail
      : payload
    throw Object.assign(new Error(message || `Request failed (${response.status})`), {status:response.status})
  }
  return payload
}

const SAVED_SEATS_KEY = 'wargames-saved-seats'
const LEGACY_TOKEN_KEY = /^wargames-token-([A-Z0-9]{6})(?:-([a-z]+))?$/

function tabSeatKey(gameCode) {
  return `wargames-tab-seat-${gameCode}`
}

function readSavedSeats() {
  try {
    const seats = JSON.parse(localStorage.getItem(SAVED_SEATS_KEY) || '[]')
    return Array.isArray(seats) ? seats.filter(seat => seat?.code && seat?.seatId) : []
  } catch {
    return []
  }
}

function writeSavedSeats(seats) {
  try {
    localStorage.setItem(SAVED_SEATS_KEY, JSON.stringify(seats))
  } catch {
    // Storage can be unavailable (private mode); the seat cookie still works this session.
  }
  refreshSavedSessions()
}

function refreshSavedSessions() {
  savedSessions.value = readSavedSeats().map(seat => ({
    ...seat,
    name: seat.seatId === 'host' ? 'Host' : roster.find(item => item.id === seat.seatId)?.name || seat.seatId,
  })).sort((left, right) => left.code.localeCompare(right.code) || left.name.localeCompare(right.name))
}

/** The latest seats on this device in every campaign, newest first, for the start page. */
const recentGames = computed(() => {
  if (currentView.value !== 'home') return []
  const saved = (key, campaign, query) => {
    let seats = []
    try { seats = JSON.parse(localStorage.getItem(key) || '[]') } catch { /* private mode */ }
    return (Array.isArray(seats) ? seats : []).filter(seat => seat?.code && seat?.seatId).slice(-3).reverse().map(seat => ({ ...seat, campaign, query }))
  }
  const ring = savedSessions.value.length ? readSavedSeats() : [], saturnine = saturnineWaiting()
  return [...ring.slice(-3).reverse().map(seat => ({ ...seat, campaign: 'War of the Ring', query: 'game' })),
    ...saved('thrones-saved-seats', 'The Iron Throne', 'thrones'), ...saved('vesper-saved-seats', 'The Vesper War', 'vesper')]
    .map(seat => ({ ...seat, name: seat.seatId.charAt(0).toUpperCase() + seat.seatId.slice(1),
      href: `/?${seat.query}=${encodeURIComponent(seat.code)}&seat=${encodeURIComponent(seat.seatId)}` }))
    .concat(saturnineSeats().slice(-3).reverse().map(seat => ({ name: seat.kind === 'campaign' ? 'Campaign' : 'Battle', campaign: 'Saturnine', code: seat.code, href: `/?saturnine=${seat.code}&seat=${seat.seat}` })))
    .concat(saturnine ? [{ name: saturnine.title, campaign: 'Saturnine', code: saturnine.text, href: '/?saturnine=1' }] : [])
})

function setGameAddress(gameCode, seatId) {
  const url = new URL(window.location.href)
  // Quick test parameters are used once; a reload just reopens the seat.
  for (const key of ['view', 'quicktest', 'group', 'players', 'start', 'leader']) url.searchParams.delete(key)
  url.searchParams.set('game', gameCode)
  url.searchParams.set('seat', seatId)
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}

// Quick test games (scripts/test-game.ps1) never appear in the home screen's saved games.
const QUICK_TEST_GAMES_KEY = 'wargames:quicktest-games'
function isQuickTestGame(gameCode) {
  try {
    return JSON.parse(window.localStorage.getItem(QUICK_TEST_GAMES_KEY) || '[]').includes(gameCode)
  } catch {
    return false
  }
}

function seatOf(gameView) {
  return gameView.host ? 'host' : gameView.ownCharacterId || ''
}

// Adds the seat to this device's saved list. With activate, this tab also switches to it.
function rememberGameSession(gameView, { activate = true } = {}) {
  const seatId = seatOf(gameView)
  if (!seatId) return
  if (!isQuickTestGame(gameView.code)) {
    const seats = readSavedSeats().filter(seat => !(seat.code === gameView.code && seat.seatId === seatId))
    writeSavedSeats([...seats, { code: gameView.code, seatId }])
  }
  if (!activate) return
  currentSeat.value = seatId
  try {
    sessionStorage.setItem(tabSeatKey(gameView.code), seatId)
  } catch {
    // Not fatal: the seat is also in the address bar.
  }
  setGameAddress(gameView.code, seatId)
}

function forgetSavedSeat(gameCode, seatId) {
  writeSavedSeats(readSavedSeats().filter(seat => !(seat.code === gameCode && seat.seatId === seatId)))
}

async function forgetSeatOnDevice(session) {
  try {
    await apiRequest(`/api/games/${encodeURIComponent(session.code)}/session`, {
      method: 'DELETE',
      headers: { 'X-Game-Seat': session.seatId },
    })
  } catch {
    // The cookie expires on its own; dropping it from the list is what the player asked for.
  }
  forgetSavedSeat(session.code, session.seatId)
}

function gameHeaders(seatId = currentSeat.value) {
  return seatId ? { 'X-Game-Seat': seatId } : {}
}

// Earlier versions kept each seat's secret in localStorage. Hand each one to the server
// once, which turns it into this device's HttpOnly cookie, then delete the stored copy.
async function migrateLegacySeatTokens() {
  const found = new Map()
  for (const storage of [localStorage, sessionStorage]) {
    try {
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index)
        const match = key?.match(LEGACY_TOKEN_KEY)
        const token = match && storage.getItem(key)
        if (token) found.set(token, { code: match[1], keys: [...(found.get(token)?.keys || []), [storage, key]] })
      }
    } catch {
      return
    }
  }
  for (const [token, { code: gameCode, keys }] of found) {
    try {
      const response = await fetch(`/api/games/${encodeURIComponent(gameCode)}/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Game-Token': token },
      })
      if (response.ok) rememberGameSession(await response.json(), { activate: false })
      else if (response.status !== 403 && response.status !== 404) continue
    } catch {
      continue // Offline: keep the saved copy and try again next time.
    }
    for (const [storage, key] of keys) storage.removeItem(key)
  }
  refreshSavedSessions()
}

function saveGame(gameView) {
  game.value = gameView
  code.value = gameView.code
  rememberGameSession(gameView)
  error.value = ''
  notice.value = ''
  if (gameView.status === 'campaign') currentView.value = defaultCampaignView(gameView)
  else currentView.value = 'lobby'
  beginPolling()
}

async function loadMapPlaces() {
  const campaigns = await apiRequest('/api/campaigns')
  const campaign = campaigns.find(item => item.slug === 'middle-earth')
  if (!campaign) throw new Error('The Middle-earth map is unavailable.')
  mapPlaces.value = await apiRequest(`/api/places?campaignId=${campaign.id}`)
  apiRequest('/api/ways/middle-earth').then(ways => { mapWays.value = ways }).catch(() => {})
}

async function hostGame() {
  error.value = ''
  isSubmitting.value = true
  try {
    const response = await apiRequest('/api/games', {
      method: 'POST',
      body: JSON.stringify({ playerName: hostName.value, signals: revised.value, mapWidthMiles: mapWidthMiles.value, players: playerCount.value, chatMode: chatMode.value }),
    })
    saveGame(response)
  } catch (requestError) {
    error.value = requestError.message
  } finally {
    isSubmitting.value = false
  }
}

async function findGame() {
  error.value = ''
  notice.value = ''
  isSubmitting.value = true
  try {
    const wanted = joinCode.value.trim().toUpperCase()
    // One Join box serves every campaign: Iron Throne codes open that game instead.
    const lookup = await apiRequest(`/api/game-codes/${encodeURIComponent(wanted)}`)
    if (lookup.type === 'saturnine') {
      emit('open-saturnine', wanted)
      return
    }
    if (lookup.type === 'iron-throne') {
      emit('open-thrones', wanted)
      return
    }
    if (lookup.type === 'vesper-war') {
      emit('open-vesper', wanted)
      return
    }
    const room = await apiRequest(`/api/games/${encodeURIComponent(wanted)}`).catch(e => { if(e.status!==403) throw e; return {} })
    if (room.status !== "lobby") return seatMenu.value.open(true)
    game.value = room
    code.value = room.code
    currentView.value = 'seat'
  } catch (requestError) {
    error.value = requestError.message
  } finally {
    isSubmitting.value = false
  }
}

async function joinSeat() {
  if (!selectedSeat.value) {
    error.value = 'Choose an open character seat.'
    return
  }
  error.value = ''
  isSubmitting.value = true
  try {
    const response = await apiRequest(`/api/games/${encodeURIComponent(code.value)}/join`, {
      method: 'POST',
      body: JSON.stringify({
        playerName: playerName.value,
        characterId: selectedSeat.value,
        representative: selectedRepresentative.value || null,
      }),
    })
    saveGame(response)
  } catch (requestError) {
    error.value = requestError.message
  } finally {
    isSubmitting.value = false
  }
}

async function refresh(valid) {
  if (!code.value || !currentSeat.value || isSubmitting.value) return
  const response = await apiRequest('/api/games/'+encodeURIComponent(code.value), { headers:gameHeaders() })
  if (!valid() || isSubmitting.value) return
  if (!game.value) rememberGameSession(response)
  game.value = response
  if (response.status === 'campaign' && !['campaign','character'].includes(currentView.value)) {
    currentView.value = defaultCampaignView(response)
  }
  if (response.status === 'lobby') currentView.value = 'lobby'
}
const beginPolling = startPolling

// The host can seat bots in the lobby: one seat at a time, or every open seat at once.
// AI bots are offered only when the server has an API key for them.
const aiBots = ref(false)
async function checkAiBots() {
  try {
    aiBots.value = (await apiRequest('/api/bots/ai')).available === true
  } catch {
    aiBots.value = false
  }
}
watch(() => isHost.value && game.value?.status === 'lobby', inLobby => { if (inLobby) checkAiBots() }, { immediate: true })
const openSeatCount = computed(() => (game.value?.seats || []).filter(seat => !seat.connected).length)
async function addBot(characterId, difficulty) {
  error.value = ''
  isSubmitting.value = true
  try {
    game.value = await apiRequest(`/api/games/${encodeURIComponent(code.value)}/bots`, {
      method: 'POST',
      headers: gameHeaders(),
      body: JSON.stringify({ characterId, difficulty }),
    })
  } catch (requestError) {
    error.value = requestError.message
  } finally {
    isSubmitting.value = false
  }
}
async function removeBot(characterId) {
  error.value = ''
  isSubmitting.value = true
  try {
    game.value = await apiRequest(`/api/games/${encodeURIComponent(code.value)}/bots/${encodeURIComponent(characterId)}`, {
      method: 'DELETE',
      headers: gameHeaders(),
    })
  } catch (requestError) {
    error.value = requestError.message
  } finally {
    isSubmitting.value = false
  }
}

async function startCampaign() {
  error.value = ''
  isSubmitting.value = true
  try {
    const response = await apiRequest(`/api/games/${encodeURIComponent(code.value)}/start`, {
      method: 'POST',
      headers: gameHeaders(),
    })
    game.value = response
    currentView.value = defaultCampaignView(response)
  } catch (requestError) {
    error.value = requestError.message
  } finally {
    isSubmitting.value = false
  }
}

async function submitAction(action, body) {
  error.value = ''
  isSubmitting.value = true
  previewRequestId += 1
  try {
    const response = await apiRequest(`/api/games/${encodeURIComponent(code.value)}/${action}`, {
      method: 'POST',
      headers: gameHeaders(),
      body: JSON.stringify(body),
    })
    game.value = response
    notice.value = ''
    movementMode.value = false
    destination.value = null
    movementPreview.value = null
    movementPreviewLoading.value = false
  } catch (requestError) {
    error.value = requestError.message
  } finally {
    isSubmitting.value = false
  }
}

async function updateMovementPreview(point) {
  const requestId = ++previewRequestId
  movementPreview.value = null
  if (!ownParty.value || !isMyTurn.value) return
  movementPreviewLoading.value = true
  try {
    const preview = await apiRequest(
      `/api/games/${encodeURIComponent(code.value)}/movement-preview`,
      {
        method: 'POST',
        headers: gameHeaders(),
        body: JSON.stringify({ characterId: ownParty.value.id, x: point.x, y: point.y }),
      },
    )
    if (requestId === previewRequestId) {
      moveWays.value = preview.ways
      // Start on a road or river that gets there this turn, so the party follows it; else the wilds.
      movementPreview.value = pickWay(preview.ways)
      // The server may move the destination (e.g. onto Mount Doom's summit); show where it lands.
      if (typeof preview.x === 'number') destination.value = { x: preview.x, y: preview.y }
    }
  } catch (requestError) {
    if (requestId === previewRequestId) error.value = requestError.message
  } finally {
    if (requestId === previewRequestId) movementPreviewLoading.value = false
  }
}

watch(movementPreview, preview => { if (!preview) moveWays.value = [] })

/** What a way costs and gives away, for its button. */
function wayNote(way) {
  if (way.remaining < -0.0001) return 'Too far this turn'
  const points = `${way.movementPoints.toFixed(1)} pts`
  if (way.way === 'wilds') return points + (way.complete ? '' : shortfall(game.value,way))
  return `${points}${way.complete ? '' : shortfall(game.value,way)} · seen by all · 1 in 6 risk`
}

function startMove() {
  if (!canMove.value) return
  movementMode.value = true
  destination.value = null
  movementPreview.value = null
  // On phones the action dock says this; a banner would only cover the map.
  if (!isCompact.value) notice.value = 'Drag your icon to a destination, or tap one on the map, then confirm the move.'
}

function cancelMove() {
  movementMode.value = false
  destination.value = null
  movementPreview.value = null
  notice.value = ''
}

async function confirmMove() {
  if (!ownParty.value || !destination.value) return
  await submitAction('move', { characterId: ownParty.value.id, x: destination.value.x, y: destination.value.y,
    way: movementPreview.value?.way || 'wilds' })
}

/** Pans so this device's party sits in the middle of the map stage. */
function centerOnOwnParty() {
  const party = ownParty.value
  const world = mapWorld.value
  if (!party || party.x === null || !world) return
  mapPan.value = clampMapPan({
    x: (0.5 - party.x / 100) * world.offsetWidth * mapZoom.value,
    y: (0.5 - party.y / 100) * world.offsetHeight * mapZoom.value,
  })
}

function selectDestination(event) {
  if (suppressMapClick) {
    suppressMapClick = false
    return
  }
  if (!movementMode.value || !mapWorld.value) return
  const bounds = mapWorld.value.getBoundingClientRect()
  const x = Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100))
  const y = Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100))
  destination.value = { x, y }
  selectedMarkerId.value = ''
  void updateMovementPreview(destination.value)
}

function clampMapZoom(zoom) {
  return Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, Number(zoom.toFixed(2))))
}

// The world is centered in the stage and scaled about its own center, so a pan of
// (limit) moves the scaled map's edge exactly to the stage edge.
function clampMapPan(pan, zoom = mapZoom.value) {
  const stage = mapStage.value
  const world = mapWorld.value
  if (!stage || !world) return pan
  const limitX = Math.max(0, (world.offsetWidth * zoom - stage.clientWidth) / 2)
  const limitY = Math.max(0, (world.offsetHeight * zoom - stage.clientHeight) / 2)
  return {
    x: Math.max(-limitX, Math.min(limitX, pan.x)),
    y: Math.max(-limitY, Math.min(limitY, pan.y)),
  }
}

// Offset of a viewport point from the stage center, the origin the pan is measured from.
function stageOffset(clientX, clientY) {
  const bounds = mapStage.value.getBoundingClientRect()
  return { x: clientX - (bounds.left + bounds.width / 2), y: clientY - (bounds.top + bounds.height / 2) }
}

// Zoom so the map point under `anchor` (a stage-center offset) stays under it.
function zoomMapAround(nextZoom, anchor, fromZoom = mapZoom.value, fromPan = mapPan.value, toAnchor = anchor) {
  const zoom = clampMapZoom(nextZoom)
  const ratio = zoom / fromZoom
  mapPan.value = clampMapPan({
    x: toAnchor.x - ratio * (anchor.x - fromPan.x),
    y: toAnchor.y - ratio * (anchor.y - fromPan.y),
  }, zoom)
  mapZoom.value = zoom
}

function changeMapZoom(delta) {
  if (!mapStage.value) {
    mapZoom.value = clampMapZoom(mapZoom.value + delta)
    return
  }
  zoomMapAround(mapZoom.value + delta, { x: 0, y: 0 })
}

function resetMapView() {
  mapZoom.value = 1
  mapPan.value = { x: 0, y: 0 }
}

function suppressNextMapClick() {
  suppressMapClick = true
  window.clearTimeout(suppressMapClickTimer)
  suppressMapClickTimer = window.setTimeout(() => { suppressMapClick = false }, 0)
}

function pinchGeometry() {
  const [first, second] = [...mapPointers.values()]
  return {
    distance: Math.hypot(first.x - second.x, first.y - second.y),
    center: stageOffset((first.x + second.x) / 2, (first.y + second.y) / 2),
  }
}

function startPointerPan(pointerId, point, moved = false) {
  mapPointer = {
    pointerId,
    startX: point.x,
    startY: point.y,
    panX: mapPan.value.x,
    panY: mapPan.value.y,
    moved,
  }
}

// Dragging your own icon plans a march without pressing Move first.
const { line: routeLine, pressIcon } = useRouteDrag({
  world: mapWorld,
  canMove,
  // A beacon is a place to march to as well.
  markers: computed(() => [...campaignMapMarkers.value,
    ...(game.value?.beacons || []).map(site => ({ key: `beacon:${site.name}`, x: site.x, y: site.y }))]),
  origin: () => (ownParty.value && ownParty.value.x !== null ? { x: ownParty.value.x, y: ownParty.value.y } : null),
  ownIcon: '.map-icon-marker.own .campaign-party-icon',
  controls: '.map-zoom-controls, .away-recap, .map-marker-info',
  onStart() {
    clearMovePlan()
    movementMode.value = true
    selectedMarkerId.value = ''
    cameraMoving.value = false
  },
  onDrop(target) {
    movementMode.value = true
    destination.value = { x: target.x, y: target.y }
    void updateMovementPreview(destination.value)
  },
  onCancel: cancelMove,
})
/** Drops the plan so far, and any preview still on its way. */
function clearMovePlan() {
  previewRequestId += 1
  movementPreviewLoading.value = false
  destination.value = null
  movementPreview.value = null
}

function onMapPointerDown(event) {
  const onOwnIcon = !mapPointers.size && pressIcon(event)
  if ((event.pointerType === 'mouse' && event.button !== 0)
      || event.target.closest?.('.map-zoom-controls, .map-icon-marker')) return
  mapPointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  mapGesturing.value = true
  try {
    event.currentTarget.setPointerCapture(event.pointerId)
  } catch {
    // The pointer may already be gone; panning still works without capture.
  }
  if (mapPointers.size === 1) {
    // A finger just beside your icon drags the icon, not the map; a second finger can still pinch.
    if (!onOwnIcon) startPointerPan(event.pointerId, { x: event.clientX, y: event.clientY })
  } else if (mapPointers.size === 2) {
    const { distance, center } = pinchGeometry()
    mapPinch = { distance, center, zoom: mapZoom.value, pan: { ...mapPan.value } }
    mapPointer = null
  }
}

function onMapPointerMove(event) {
  if (!mapPointers.has(event.pointerId)) return
  mapPointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  if (mapPinch && mapPointers.size >= 2) {
    const { distance, center } = pinchGeometry()
    if (mapPinch.distance > 0) {
      zoomMapAround(mapPinch.zoom * (distance / mapPinch.distance), mapPinch.center,
        mapPinch.zoom, mapPinch.pan, center)
    }
    return
  }
  if (!mapPointer || mapPointer.pointerId !== event.pointerId) return
  const deltaX = event.clientX - mapPointer.startX
  const deltaY = event.clientY - mapPointer.startY
  if (!mapPointer.moved && Math.hypot(deltaX, deltaY) > 6) mapPointer.moved = true
  if (mapPointer.moved) {
    mapPan.value = clampMapPan({ x: mapPointer.panX + deltaX, y: mapPointer.panY + deltaY })
  }
}

function onMapPointerUp(event) {
  if (!mapPointers.has(event.pointerId)) return
  mapPointers.delete(event.pointerId)
  if (!mapPointers.size) holdMapGesture(120)
  if (mapPinch) {
    // A pinch never selects a destination, including when one finger stays down.
    suppressNextMapClick()
    if (mapPointers.size < 2) mapPinch = null
    if (mapPointers.size === 1) {
      const [[pointerId, point]] = [...mapPointers.entries()]
      startPointerPan(pointerId, point, true)
    } else {
      mapPointer = null
    }
    return
  }
  if (!mapPointer || mapPointer.pointerId !== event.pointerId) return
  if (mapPointer.moved) suppressNextMapClick()
  mapPointer = null
}

function onMapWheel(event) {
  if (!mapStage.value) return
  holdMapGesture()
  zoomMapAround(mapZoom.value + (event.deltaY < 0 ? 0.25 : -0.25),
    stageOffset(event.clientX, event.clientY))
}

// Panning is done only with the transform. An overflow-hidden stage can still be scrolled
// (drag selection, focusing an off-screen marker), which would shift the map past the
// clamped edges and offset it from the pan, so the stage's own scroll is pinned at 0.
function resetMapStageScroll(event) {
  event.currentTarget.scrollLeft = 0
  event.currentTarget.scrollTop = 0
}

function onWindowResize() {
  mapPan.value = clampMapPan(mapPan.value)
  mapViewportTick.value += 1
}

// Zoomed-in detail: an AI-upscaled 8192 x 4096 copy of the map, cut into 8 x 4 tiles
// (scripts/make_map_tiles.py). Only the tiles in view are loaded, and only once the
// 4096-px base map would be stretched on this screen.
const MAP_BASE_WIDTH = 4096
const HD_WIDTH = 8192
const HD_HEIGHT = 4096
const HD_COLS = 8
const HD_ROWS = 4
const HD_BLEED = 2
const mapViewportTick = ref(0)
const hdTiles = computed(() => {
  void mapViewportTick.value
  const stage = mapStage.value
  const world = mapWorld.value
  if (!stage || !world || !world.offsetWidth) return []
  const zoom = mapZoom.value
  const width = world.offsetWidth
  const height = world.offsetHeight
  if (width * zoom * (window.devicePixelRatio || 1) <= MAP_BASE_WIDTH * 1.1) return []
  // The world is centered in the stage and scaled about its center, so a stage-center
  // offset o shows world point size/2 + (o - pan) / zoom.
  const pan = mapPan.value
  const view = {
    left: (width / 2 + (-stage.clientWidth / 2 - pan.x) / zoom) / width,
    right: (width / 2 + (stage.clientWidth / 2 - pan.x) / zoom) / width,
    top: (height / 2 + (-stage.clientHeight / 2 - pan.y) / zoom) / height,
    bottom: (height / 2 + (stage.clientHeight / 2 - pan.y) / zoom) / height,
  }
  const tileWidth = HD_WIDTH / HD_COLS
  const tileHeight = HD_HEIGHT / HD_ROWS
  const tiles = []
  for (let row = 0; row < HD_ROWS; row += 1) {
    for (let col = 0; col < HD_COLS; col += 1) {
      // Load a quarter tile ahead so a short pan doesn't reveal the soft base map.
      if ((col + 1.25) / HD_COLS < view.left || (col - 0.25) / HD_COLS > view.right
        || (row + 1.25) / HD_ROWS < view.top || (row - 0.25) / HD_ROWS > view.bottom) continue
      const x0 = Math.max(0, col * tileWidth - HD_BLEED)
      const y0 = Math.max(0, row * tileHeight - HD_BLEED)
      const x1 = Math.min(HD_WIDTH, (col + 1) * tileWidth + HD_BLEED)
      const y1 = Math.min(HD_HEIGHT, (row + 1) * tileHeight + HD_BLEED)
      tiles.push({
        key: `${row}-${col}`,
        src: `/map-assets/middle-earth/hd/${row}-${col}.webp`,
        style: {
          left: `${x0 / HD_WIDTH * 100}%`,
          top: `${y0 / HD_HEIGHT * 100}%`,
          width: `${(x1 - x0) / HD_WIDTH * 100}%`,
          height: `${(y1 - y0) / HD_HEIGHT * 100}%`,
        },
      })
    }
  }
  return tiles
})

function toggleMapMarker(marker) {
  if (movementMode.value) {
    destination.value = { x: marker.x, y: marker.y }
    void updateMovementPreview(destination.value)
  }
  selectedMarkerId.value = selectedMarkerId.value === marker.key ? '' : marker.key
}

function canAttackMarker(marker) {
  return isMyTurn.value && !ownParty.value?.attacked && !game.value.forced
    && contactTargets.value.some(target => target.id === marker.id)
}

async function attack(targetId) {
  if (!ownParty.value) return
  const target = contactTargets.value.find(item => item.id === targetId)
  await submitAction('attack', { characterId: ownParty.value.id, targetId, tactic: targetTactic(target) })
}

async function pressAttack() {
  if (ownParty.value) await submitAction('press', { characterId: ownParty.value.id })
}

async function stopAttack() {
  if (!ownParty.value) return
  await submitAction('stop', { characterId: ownParty.value.id })
  if (!error.value) closeClash()
}

async function leaveGarrison(units) {
  if (ownParty.value) await submitAction('hold', { characterId: ownParty.value.id, units })
}

async function endTurn() {
  if (!ownParty.value) return
  await submitAction('end-turn', { characterId: ownParty.value.id })
}

async function destroyRing() {
  if (!ownParty.value) return
  await submitAction('destroy-ring', { characterId: ownParty.value.id })
}

async function copyJoinLink() {
  try {
    await navigator.clipboard.writeText(`${window.location.origin}/?game=${game.value.code}`)
    notice.value = 'Join link copied.'
  } catch {
    error.value = "Couldn't copy the link here. Share the game code or the QR code instead."
  }
}

async function openSeat(gameCode, seatId) {
  code.value = gameCode
  currentSeat.value = seatId
  return startPolling(true)
}

async function resumeSavedSession(session) {
  joinCode.value = session.code
  error.value = ''
  isSubmitting.value = true
  try {
    await openSeat(session.code, session.seatId)
  } catch (loadError) {
    error.value = loadError.message
  } finally {
    isSubmitting.value = false
  }
}

function backHome() {
  stopPolling()
  forgetGame(code.value)
  game.value = null
  code.value = ''
  currentSeat.value = ''
  currentView.value = 'home'
  error.value = ''
  notice.value = ''
  const url = new URL(window.location.href)
  url.searchParams.delete('game')
  url.searchParams.delete('seat')
  url.searchParams.delete('view')
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}

function partyClass(party) {
  return party.team === 'Free Peoples' ? 'free' : 'dark'
}

function ownerClass(team) {
  return team === 'Free Peoples' ? 'free' : 'dark'
}

function mappedPlace(name) {
  return mapPlaces.value.find(place => place.name === name)
}

async function showGameFromUrl() {
  const params = new URLSearchParams(window.location.search)
  const queryCode = params.get('game')
  if (!queryCode) return
  const normalizedCode = queryCode.toUpperCase()
  joinCode.value = normalizedCode
  currentView.value = 'home'
  let seatId = params.get('seat') || ''
  try {
    seatId ||= sessionStorage.getItem(tabSeatKey(normalizedCode)) || ''
  } catch {
    // No session storage; fall back to the address bar only.
  }
  if (!seatId) return arrived ? findGame() : undefined
  try {
    await openSeat(normalizedCode, seatId)
  } catch (loadError) {
    error.value = loadError.message
  }
}

function hostPartyPlace(party) {
  return mappedPlace(party.start)
}

// Cinematic battle: every new battle (yours or anyone's, picked up by polling) plays as a short
// scene. The camera dives to the battlefield, the two sides face off, the dice clash, losses
// fall and a title card names the outcome. Click to skip to the verdict.
const battleOverlay = ref(null)
const cameraMoving = ref(false)
let seenBattleGame = ''
let seenBattleId = null
let battleTimers = []
let battleCloseTimer = 0
let savedCamera = null
/** Counts scenes, so a timer from an earlier (skipped or replaced) scene never acts on a newer one. */
let battleSceneCount = 0
/** When each beat starts, in ms from the start of the scene. */
const BATTLE_BEATS = { faceoff: 1000, rolling: 2300, clash: 3500, fall: 4400, verdict: 5600 }
/** How long other players' screens keep the verdict up before closing on their own. */
const VERDICT_HOLD = 3800

function clearBattleTimers() {
  battleTimers.forEach(timer => { window.clearTimeout(timer); window.clearInterval(timer) })
  battleTimers = []
  window.clearTimeout(battleCloseTimer)
}

function randomFace() {
  return 1 + Math.floor(Math.random() * 6)
}

/** Who fought whom, where, and which side (if any) this screen is on. */
function battleScene(log) {
  const parties = game.value?.parties || []
  const attackerParty = parties.find(party => party.id === log.attackerId)
  const defenderParty = parties.find(party => party.id === log.defenderId)
  const stronghold = log.captured !== null && log.captured !== undefined
  const city = stronghold ? (game.value?.objectives || []).find(item => item.id === log.defenderId) : null
  const attackerTeam = attackerParty?.team || ''
  const defenderTeam = defenderParty?.team || (attackerTeam === 'Free Peoples' ? "Sauron's Forces" : 'Free Peoples')
  const x = attackerParty?.x ?? defenderParty?.x ?? city?.x ?? null
  const y = attackerParty?.y ?? defenderParty?.y ?? city?.y ?? null
  const place = city ? city.name : x !== null ? closestPlace(x, y) : ''
  const ownTeam = ownParty.value?.team
  return {
    x, y, stronghold, place, attackerTeam, defenderTeam,
    viewer: !ownTeam ? null : ownTeam === attackerTeam ? 'attacker' : ownTeam === defenderTeam ? 'defender' : null,
  }
}

/** The camera dives to the battlefield (TV mode already follows the action itself). */
function diveTo(scene) {
  if (!following.value || !mapWorld.value || scene.x === null || tvMode.value) return
  savedCamera = savedCamera || { zoom: mapZoom.value, pan: { ...mapPan.value } }
  cameraMoving.value = true
  focusMapOn(scene.x, scene.y, isCompact.value ? 2.6 : 2.2)
}

function returnCamera() {
  if (savedCamera && mapWorld.value) {
    mapZoom.value = savedCamera.zoom
    mapPan.value = clampMapPan(savedCamera.pan, savedCamera.zoom)
  }
  savedCamera = null
  window.setTimeout(() => { cameraMoving.value = false }, 900)
}

// ---------- Risk-style battles: one scene for the whole attack, a clash at a time ----------
const clash = ref(null)
const clashes = clashTracker()

function playClashes(log, from) {
  if (clash.value?.log.id === log.id) {
    clash.value = { ...clash.value, log }
    return
  }
  const scene = battleScene(log)
  const party = id => (game.value?.parties || []).find(item => item.id === id)
  const color = team => (team === 'Free Peoples' ? '#6fb3a2' : '#d8643f')
  const image = name => (hasPortrait(name) ? portraitUrl(name) : '')
  const carries = id => id === 'frodo' && game.value?.ringHolder === 'frodo'
  clash.value = {
    log, from,
    title: `${scene.stronghold ? 'The siege of' : 'Battle near'} ${scene.place || 'the wilds'}`,
    attacker: { name: log.attacker, role: `${party(log.attackerId)?.army || ''} · attacking`, image: image(log.attacker), color: color(scene.attackerTeam) },
    defender: { name: log.defender, role: scene.stronghold ? 'Garrison · defending' : `${party(log.defenderId)?.army || ''} · defending`,
      image: scene.stronghold ? '' : image(log.defender), color: color(scene.defenderTeam), castle: scene.stronghold },
    mine: scene.viewer || '',
    bearer: carries(log.attackerId) ? 'attacker' : carries(log.defenderId) ? 'defender' : '',
    commands: log.attackerId === ownParty.value?.id,
  }
  diveTo(scene)
}

function closeClash() {
  if (!clash.value) return
  clash.value = null
  returnCamera()
}

function playBattle(log) {
  clearBattleTimers()
  const sceneId = ++battleSceneCount
  const scene = battleScene(log)
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  battleOverlay.value = {
    log,
    scene,
    phase: 'dive',
    attackerFaces: log.attackerDice.map(randomFace),
    defenderFaces: log.defenderDice.map(randomFace),
    attackerCount: 0,
    defenderCount: 0,
  }
  if (reduceMotion) {
    finishBattleScene()
    return
  }
  diveTo(scene)
  playSound('drums')
  const at = (ms, step) => battleTimers.push(window.setTimeout(() => { if (battleOverlay.value && battleSceneCount === sceneId) step() }, ms))
  at(BATTLE_BEATS.faceoff, () => { battleOverlay.value.phase = 'faceoff' })
  at(BATTLE_BEATS.rolling, () => {
    battleOverlay.value.phase = 'rolling'
    playSound('dice')
    battleTimers.push(window.setInterval(() => {
      const overlay = battleOverlay.value
      if (!overlay || overlay.phase !== 'rolling') return
      overlay.attackerFaces = log.attackerDice.map(randomFace)
      overlay.defenderFaces = log.defenderDice.map(randomFace)
    }, 80))
  })
  at(BATTLE_BEATS.clash, () => {
    const overlay = battleOverlay.value
    overlay.attackerFaces = [...log.attackerDice]
    overlay.defenderFaces = [...log.defenderDice]
    overlay.phase = 'clash'
    playSound(log.captured === true ? 'horn' : 'clash')
    countUpTotals(log, sceneId)
  })
  at(BATTLE_BEATS.fall, () => {
    battleOverlay.value.phase = 'fall'
    buzzIfHit(log, scene)
  })
  at(BATTLE_BEATS.verdict, () => {
    if (log.attackerFell || log.defenderFell) playSound('doom')
    finishBattleScene()
  })
}

/** Totals tick up from zero as the dice land. */
function countUpTotals(log, sceneId) {
  const started = performance.now()
  const attackerTotal = sideTotal(log, 'attacker')
  const defenderTotal = sideTotal(log, 'defender')
  const tick = window.setInterval(() => {
    const overlay = battleOverlay.value
    if (!overlay || battleSceneCount !== sceneId) return
    const t = Math.min(1, (performance.now() - started) / 650)
    overlay.attackerCount = Math.round(attackerTotal * t)
    overlay.defenderCount = Math.round(defenderTotal * t)
    if (t === 1) window.clearInterval(tick)
  }, 30)
  battleTimers.push(tick)
}

/** On phones, a short buzz when your side takes a loss and a long one when your leader falls. */
function buzzIfHit(log, scene) {
  if (!scene.viewer || !navigator.vibrate) return
  const lost = scene.viewer === 'attacker' ? log.attackerLosses > 0 || log.attackerFell : log.defenderLosses > 0 || log.defenderFell
  if (!lost) return
  const fell = scene.viewer === 'attacker' ? log.attackerFell : log.defenderFell
  try { navigator.vibrate(fell ? [220, 90, 320] : [70, 40, 110]) } catch { /* not allowed */ }
}

function finishBattleScene() {
  clearBattleTimers()
  const overlay = battleOverlay.value
  if (!overlay) return
  overlay.attackerFaces = [...overlay.log.attackerDice]
  overlay.defenderFaces = [...overlay.log.defenderDice]
  overlay.attackerCount = sideTotal(overlay.log, 'attacker')
  overlay.defenderCount = sideTotal(overlay.log, 'defender')
  overlay.phase = 'verdict'
  // Other players' screens close on their own; the attacker closes it to carry on.
  if (overlay.log.attackerId !== ownParty.value?.id) battleCloseTimer = window.setTimeout(closeBattle, VERDICT_HOLD)
}

// Development only (never in a build): replay a battle scene from the console, e.g.
// __playBattle({ ...game.lastBattle }), to tune the cinematic without waiting for a fight.
if (import.meta.env.DEV) window.__playBattle = log => playBattle(log)
// Development only: the live game state and polling switch, to preview end screens.
if (import.meta.env.DEV) Object.assign(window, { __game: game, __stopPolling: () => stopPolling() })

function skipBattle() {
  if (battleOverlay.value && battleOverlay.value.phase !== 'verdict') finishBattleScene()
}

function closeBattle() {
  clearBattleTimers()
  battleOverlay.value = null
  returnCamera()
}

/** Unit pips for one side: filled before the battle, with the one lost this battle marked. */
function battlePips(overlay, side) {
  const log = overlay.log
  const after = (side === 'attacker' ? log.attackerUnits : log.defenderUnits) ?? 0
  const losses = side === 'attacker' ? log.attackerLosses : log.defenderLosses
  const fell = side === 'attacker' ? log.attackerFell : log.defenderFell
  const captured = side === 'defender' && log.captured === true
  const before = fell || captured ? after : after + losses
  const slots = Math.max(before, (side === 'attacker' ? log.attackerInitialUnits : log.defenderInitialUnits) ?? 0, 1)
  return Array.from({ length: slots }, (_, index) => ({
    filled: index < before,
    lost: !fell && !captured && losses > 0 && index === before - 1,
  }))
}

function battleSideFell(log, side) {
  return side === 'attacker' ? log.attackerFell : log.defenderFell || log.captured === true
}

function battleDieClass(overlay, side) {
  const classes = [side === 'attacker' ? 'battle-die-attacker' : 'battle-die-defender']
  if (overlay.phase === 'rolling') classes.push('rolling')
  if (['fall', 'verdict'].includes(overlay.phase)) classes.push(battleWinner(overlay.log) === side ? 'won' : 'lost')
  return classes
}

/** The title card: Victory or Defeat for the sides at the table, a neutral headline for the host. */
function battleVerdict(overlay) {
  const { log, scene } = overlay
  const winner = battleWinner(log)
  const winnerName = winner === 'attacker' ? log.attacker : log.defender
  const fallen = log.attackerFell ? log.attacker : log.defenderFell ? log.defender : null
  let headline
  if (scene.viewer) {
    headline = scene.viewer === winner ? 'Victory' : 'Defeat'
    if (log.captured === true) headline = scene.viewer === 'attacker' ? 'Stronghold taken' : 'Stronghold lost'
  } else {
    headline = log.captured === true ? `${log.attacker} takes ${log.defender}` : `${winnerName} prevails`
  }
  const where = scene.stronghold ? `The siege of ${scene.place}` : scene.place ? `The battle near ${scene.place}` : 'The battle'
  return {
    headline,
    tone: scene.viewer ? (scene.viewer === winner ? 'won' : 'lost') : 'neutral',
    subtitle: `${where} · Round ${log.round}`,
    fallen: fallen ? `${fallen} has fallen.` : '',
  }
}

function battleTotal(dice) {
  return dice.reduce((sum, face) => sum + face, 0)
}

/** Totals from the server; older logs only have dice. */
function sideTotal(log, side) {
  const total = side === 'attacker' ? log.attackerTotal : log.defenderTotal
  return total ?? battleTotal(side === 'attacker' ? log.attackerDice : log.defenderDice)
}

function battleWinner(log) {
  return sideTotal(log, 'attacker') > sideTotal(log, 'defender') ? 'attacker' : 'defender'
}

function battleOutcome(log) {
  const winner = battleWinner(log) === 'attacker' ? log.attacker : log.defender
  const loser = battleWinner(log) === 'attacker' ? log.defender : log.attacker
  const score = `${sideTotal(log, 'attacker')} vs. ${sideTotal(log, 'defender')}`
  if (log.captured === true) return `${score}: ${log.attacker} captured ${log.defender}.`
  if (log.attackerFell) return `${score}: ${log.attacker} has fallen.`
  if (log.defenderFell) return `${score}: ${log.defender} has fallen.`
  const unitName = log.captured === false && loser === log.defender ? 'garrison unit' : 'unit'
  return `${score}: ${winner} wins · ${loser} lost 1 ${unitName}.`
}

let centeredGame = ''
watch(() => [game.value?.code, game.value?.status, isCompact.value, mapWorld.value], ([gameCode, status, compact, world]) => {
  if (!gameCode || status !== 'campaign' || !compact || !world || centeredGame === gameCode) return
  centeredGame = gameCode
  requestAnimationFrame(centerOnOwnParty)
})

/** A party that marched into the fight arrives on the map before the dice roll. */
function afterMarch(show) {
  const now = performance.now()
  const marching = travelTrails.value.reduce((wait, trail) => Math.max(wait, trail.start + trail.duration - now), 0)
  window.clearTimeout(battleAfterMarchTimer)
  if (marching > 0) battleAfterMarchTimer = window.setTimeout(show, marching + 350)
  else show()
}

watch(() => [game.value?.code, game.value?.lastBattle?.id, game.value?.lastBattle?.clashes?.length, game.value?.lastBattle?.open], ([gameCode, battleId]) => {
  if (!gameCode) return
  if (gameCode !== seenBattleGame) {
    // Don't replay a battle that happened before this screen opened.
    seenBattleGame = gameCode
    seenBattleId = battleId ?? null
    clashes.seen(game.value.lastBattle)
    return
  }
  const battle = game.value.lastBattle
  if (battle?.clashes?.length) {
    const from = clashes.fresh(battle)
    if (from >= 0) afterMarch(() => playClashes(game.value?.lastBattle?.id === battle.id ? game.value.lastBattle : battle, from))
    else if (clash.value?.log.id === battle.id) clash.value = { ...clash.value, log: battle }
    return
  }
  if (battleId && battleId !== seenBattleId) {
    seenBattleId = battleId
    afterMarch(() => playBattle(battle))
  }
})
let battleAfterMarchTimer = 0

watch(currentView, view => setMusicScene(['campaign', 'character'].includes(view) ? 'campaign' : 'lobby'), { immediate: true })

// ---------- Quick test games (local development only) ----------
// scripts/test-game.ps1 opens one tab per seat, all sharing a random group id:
//   /?quicktest=host&group=G&players=6[&start=1]   creates the game as host
//   /?quicktest=join&group=G&seat=frodo[&leader=Sam] joins that seat once the host has a code
// The tabs share this browser's storage, so the host hands the game code to the others there.
// Every seat has its own cookie, so one browser can hold them all.
function isLocalDevHost() {
  const host = window.location.hostname
  return ['localhost', '127.0.0.1', '[::1]'].includes(host) || host.endsWith('.localhost')
}
function waitFor(check, timeoutMs, intervalMs = 300) {
  return new Promise((resolve, reject) => {
    const started = Date.now()
    const tick = async () => {
      let value = null
      try { value = await check() } catch { value = null }
      if (value) return resolve(value)
      if (Date.now() - started > timeoutMs) return reject(new Error('The quick test game timed out.'))
      window.setTimeout(tick, intervalMs)
    }
    void tick()
  })
}
function keepQuickTestOffHomeScreen(gameCode, seatId) {
  try {
    const codes = new Set(JSON.parse(window.localStorage.getItem(QUICK_TEST_GAMES_KEY) || '[]'))
    codes.add(gameCode)
    window.localStorage.setItem(QUICK_TEST_GAMES_KEY, JSON.stringify([...codes].slice(-50)))
  } catch { /* the seat just stays in the saved list */ }
  forgetSavedSeat(gameCode, seatId)
  refreshSavedSessions()
}
async function quickTestFromUrl() {
  const params = new URLSearchParams(window.location.search)
  const role = params.get('quicktest')
  const group = params.get('group')
  if (!role || !group || !isLocalDevHost()) return false
  const codeKey = `wargames:quicktest:${group}`
  try {
    if (role === 'host') {
      const players = Number(params.get('players')) === 8 ? 8 : 6
      const view = await apiRequest('/api/games', {
        method: 'POST',
        body: JSON.stringify({ playerName: 'Host', mapWidthMiles: 1200, players }),
      })
      window.localStorage.setItem(codeKey, view.code)
      saveGame(view)
      keepQuickTestOffHomeScreen(view.code, 'host')
      if (params.get('start') === '1') {
        await waitFor(async () => {
          const room = await apiRequest(`/api/games/${view.code}`, { headers: gameHeaders('host') })
          return room.seats.every(seat => seat.connected)
        }, 60000, 700)
        await startCampaign()
      }
    } else if (role === 'join') {
      const seat = params.get('seat')
      const gameCode = await waitFor(() => window.localStorage.getItem(codeKey), 60000)
      const view = await apiRequest(`/api/games/${encodeURIComponent(gameCode)}/join`, {
        method: 'POST',
        body: JSON.stringify({ playerName: `Test ${seat}`, characterId: seat, representative: params.get('leader') || null }),
      })
      saveGame(view)
      keepQuickTestOffHomeScreen(view.code, seat)
    }
  } catch (quickTestError) {
    error.value = `Quick test: ${quickTestError.message}`
  }
  return true
}

// ---------- Lobby QR code: scan to open the join link ----------
const joinQr = ref('')
watch(() => game.value?.code, async gameCode => {
  if (!gameCode) { joinQr.value = ''; return }
  try {
    joinQr.value = await QRCode.toString(`${window.location.origin}/?game=${gameCode}`, {
      type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#101b20', light: '#f4ecd6' },
    })
  } catch {
    joinQr.value = ''
  }
}, { immediate: true })

// ---------- Toasts: notices fade on their own, errors linger a little longer ----------
let noticeTimer = 0
let errorTimer = 0
watch(notice, text => {
  window.clearTimeout(noticeTimer)
  if (text) noticeTimer = window.setTimeout(() => { notice.value = '' }, 4500)
})
watch(error, text => {
  window.clearTimeout(errorTimer)
  if (text) errorTimer = window.setTimeout(() => { error.value = '' }, 8000)
})

// ---------- The party: who is staying for another game, and which one ----------
useParty(() => !game.value ? null : game.value.winner || ['seat', 'lobby'].includes(currentView.value)
  ? { kind: 'games', code: game.value.code, seat: currentSeat.value } : null)
watch(() => party.view?.next?.code, next => { if (next) victoryDismissed.value = '' })
// Friends pick characters at the same moment, so keep the open seats fresh while this player chooses.
watch(() => JSON.stringify(party.view?.members), async () => {
  if (currentView.value !== 'seat' || !game.value) return
  const wanted = game.value.code, room = await apiRequest(`/api/games/${encodeURIComponent(wanted)}`).catch(() => null)
  if (room?.status === 'lobby' && currentView.value === 'seat' && game.value?.code === wanted) game.value = room
})

// ---------- Victory screen: the end of the war, shown once a game is won ----------
const victoryDismissed = ref('')
const victoryScreen = computed(() => {
  const current = game.value
  if (!current?.winner || battleOverlay.value || clash.value || victoryDismissed.value === current.code) return null
  if (!['campaign', 'character'].includes(currentView.value)) return null
  const winner = current.winner
  const ownTeam = ownParty.value?.team
  const freeWon = winner === 'Free Peoples'
  const how = current.ringHolder === 'destroyed'
    ? 'The Ring is unmade in the fires of Mount Doom.'
    : current.ringHolder === 'sauron'
      ? 'The Ring-bearer has fallen and the Ring is seized. Darkness covers Middle-earth.'
      : 'Every stronghold of the Free Peoples has fallen to the Shadow.'
  return {
    headline: ownTeam ? (ownTeam === winner ? 'Victory' : 'Defeat') : freeWon ? 'The Free Peoples triumph' : 'Sauron’s Forces triumph',
    tone: (ownTeam ? ownTeam === winner : freeWon) ? 'won' : 'lost',
    how,
    heroes: current.parties.filter(party => party.team === winner),
    rounds: current.round,
    battles: current.lastBattle?.id ?? 0,
    held: current.objectives.filter(city => city.owner === winner).length,
    total: current.objectives.length,
  }
})
watch(() => victoryScreen.value?.tone, tone => {
  if (tone) playSound(tone === 'won' ? 'victory' : 'doom')
})

/** Drifting embers for the battle and victory scenes: spread evenly, each on its own rhythm. */
function emberStyle(n) {
  return {
    '--x': `${(n * 37) % 100}%`,
    '--s': `${2 + (n % 3)}px`,
    '--d': `${5 + (n % 5) * 1.1}s`,
    '--delay': `${-((n * 0.73) % 6).toFixed(2)}s`,
    '--drift': `${((n * 29) % 60) - 30}px`,
  }
}

// ---------- "While you were away": events since this seat's last turn ended ----------
const awayRecap = ref(null)
function recapStorageKey() {
  return `wargames:recap:${game.value?.code}:${game.value?.ownCharacterId}`
}
function readRecapMark() {
  try { return Number(window.localStorage.getItem(recapStorageKey())) } catch { return NaN }
}
function writeRecapMark(count) {
  try { window.localStorage.setItem(recapStorageKey(), String(count)) } catch { /* not saved */ }
}
// Turns raw event lines into short, scannable entries grouped by round.
const RECAP_LIMIT = 14
function recapEntry(text) {
  let match = text.match(/^(.+?) moved ([\d.]+) map miles, spending ([\d.]+) movement points(?: including (\d+) river crossings?)?\.$/)
  if (match) {
    const rivers = match[4] ? ` · ${match[4]} river${match[4] === '1' ? '' : 's'}` : ''
    return { kind: 'move', icon: '➜', who: match[1], what: 'moved', detail: `${Math.round(Number(match[2]))} mi${rivers}` }
  }
  match = text.match(/^(.+?) (attacked|pressed the attack on) (.+?): (.+?) vs\. (.+?)\. (.+)$/)
  if (match) {
    const fell = /was defeated\.$/.test(match[6])
    return { kind: fell ? 'fall' : 'battle', icon: '⚔', who: match[1], what: `${match[2]} ${match[3]}`,
      detail: `${match[6].replace(/\.$/, '')} · rolled ${match[4]} vs ${match[5]}` }
  }
  match = text.match(/^(.+?) has fallen\.$/)
  if (match) return { kind: 'fall', icon: '☠', who: match[1], what: 'has fallen', detail: '' }
  match = text.match(/^(.+?) and (.+?) made contact\.$/)
  if (match) return { kind: 'contact', icon: '◉', who: match[1], what: `ran into ${match[2]}`, detail: '' }
  if (/Ring/.test(text)) return { kind: 'ring', icon: '⌁', who: '', what: text, detail: '' }
  return { kind: 'other', icon: '•', who: '', what: text, detail: '' }
}
function buildAwayRecap(events) {
  const groups = []
  let group = { round: null, entries: [] }
  const counts = { move: 0, battle: 0, fall: 0 }
  for (const text of events) {
    const round = text.match(/^Round (\d+) begins/)
    if (round) {
      if (group.entries.length) groups.push(group)
      group = { round: Number(round[1]), entries: [] }
      continue
    }
    const entry = recapEntry(text)
    if (entry.kind === 'fall') counts.fall += 1
    if (entry.kind === 'battle' || (entry.kind === 'fall' && entry.icon === '⚔')) counts.battle += 1
    if (entry.kind === 'move') counts.move += 1
    group.entries.push(entry)
  }
  if (group.entries.length) groups.push(group)
  // Keep the most recent entries, dropping whole older lines first.
  let hidden = 0
  let total = groups.reduce((sum, item) => sum + item.entries.length, 0)
  while (total > RECAP_LIMIT && groups.length) {
    const first = groups[0]
    first.entries.shift()
    hidden += 1
    total -= 1
    if (!first.entries.length) groups.shift()
  }
  const summary = [
    counts.move && `${counts.move} move${counts.move === 1 ? '' : 's'}`,
    counts.battle && `${counts.battle} battle${counts.battle === 1 ? '' : 's'}`,
    counts.fall && `${counts.fall} fallen`,
  ].filter(Boolean).join(' · ')
  return { groups, hidden, summary }
}
watch(isMyTurn, (mine, wasMine) => {
  const current = game.value
  if (!current?.ownCharacterId) return
  if (mine && !wasMine) {
    const seen = readRecapMark()
    const events = current.events.slice(Number.isFinite(seen) && seen > 0 ? seen : current.events.length)
    awayRecap.value = events.length ? buildAwayRecap(events) : null
    if (awayRecap.value) {
      playSound('chime')
      if (isCompact.value) {
        try { navigator.vibrate?.(60) } catch { /* not allowed */ }
      }
    }
  } else if (!mine && wasMine) {
    writeRecapMark(current.events.length)
    awayRecap.value = null
  }
})

// ---------- Sound effects (synthesized, no audio files) ----------
watch(() => [game.value?.code, game.value?.ringHolder], ([gameCode, holder], previous) => {
  if (!previous || previous[0] !== gameCode || previous[1] !== 'frodo') return
  if (holder === 'destroyed') playSound('victory')
  else if (holder === 'sauron') playSound('doom')
})

// ---------- TV mode: the host's screen follows the action ----------
const tvMode = ref(false)
function toggleTvMode() {
  tvMode.value = !tvMode.value
  try {
    if (tvMode.value && !document.fullscreenElement) void document.documentElement.requestFullscreen?.()
    if (!tvMode.value && document.fullscreenElement) void document.exitFullscreen?.()
  } catch { /* fullscreen is optional */ }
  if (tvMode.value) window.setTimeout(followActiveParty, 50)
  else resetMapView()
}
function focusMapOn(x, y, zoom) {
  const world = mapWorld.value
  if (!world) return
  mapZoom.value = clampMapZoom(zoom)
  mapPan.value = clampMapPan({
    x: (0.5 - x / 100) * world.offsetWidth * mapZoom.value,
    y: (0.5 - y / 100) * world.offsetHeight * mapZoom.value,
  })
}
function followActiveParty() {
  if (!tvMode.value) return
  const party = activeParty.value
  // A hidden party has no position on the host's screen: show the whole map instead.
  if (!party || party.x === null || party.x === undefined) resetMapView()
  else focusMapOn(party.x, party.y, 2)
}
// With Follow turns on, the camera glides to whichever party is taking its turn and follows it
// as it moves. It stays put while you pick a destination, drag the map, or watch a battle.
// Each screen keeps its own choice; it starts off.
const FOLLOW_KEY = 'wotr-follow-turns'
const following = ref(readFollowChoice())
function readFollowChoice() {
  try { return localStorage.getItem(FOLLOW_KEY) === 'on' } catch { return false }
}
function toggleFollow() {
  following.value = !following.value
  try { localStorage.setItem(FOLLOW_KEY, following.value ? 'on' : 'off') } catch { /* private mode */ }
  const party = activeParty.value
  if (following.value && party && party.x !== null && party.x !== undefined) glideCamera(party.x, party.y)
}
let glideTimer = 0
// A player's first campaign opens on the tutorial.
watch(() => game.value?.status === 'campaign' && !game.value.winner && Boolean(game.value.ownCharacterId), playing => {
  if (!playing || tutorialOpen.value) return
  let seen = true
  try { seen = Boolean(localStorage.getItem(tutorialKey())) } catch { /* private mode */ }
  if (!seen) tutorialOpen.value = true
}, { immediate: true })
function glideCamera(x, y) {
  cameraMoving.value = true
  focusMapOn(x, y, Math.max(mapZoom.value, 1.3))
  window.clearTimeout(glideTimer)
  glideTimer = window.setTimeout(() => { if (!battleOverlay.value && !clash.value) cameraMoving.value = false }, 950)
}
watch(() => [activeParty.value?.id, activeParty.value?.x, activeParty.value?.y], () => {
  if (routeLine.value) return
  if (tvMode.value) {
    followActiveParty()
    return
  }
  if (!following.value || battleOverlay.value || clash.value || movementMode.value || mapPointers.size) return
  if (!['campaign', 'character'].includes(currentView.value)) return
  const party = activeParty.value
  if (!party || party.x === null || party.x === undefined) return
  requestAnimationFrame(() => glideCamera(party.x, party.y))
})

onMounted(async () => {
  refreshSavedSessions()
  window.addEventListener('storage', refreshSavedSessions)
  window.addEventListener('resize', onWindowResize)
  void migrateLegacySeatTokens().then(async () => {
    if (!(await quickTestFromUrl())) await showGameFromUrl()
  })
  compactQuery?.addEventListener?.('change', onCompactChange)
  try {
    await loadMapPlaces()
  } catch (loadError) {
    error.value = loadError.message
  }
})

onBeforeUnmount(() => {
  stopPolling()
  if (travelFrame) window.cancelAnimationFrame(travelFrame)
  window.clearTimeout(battleAfterMarchTimer)
  window.clearTimeout(suppressMapClickTimer)
  window.removeEventListener('storage', refreshSavedSessions)
  window.removeEventListener('resize', onWindowResize)
  setMusicScene('')
  clearBattleTimers()
  compactQuery?.removeEventListener?.('change', onCompactChange)
})
</script>

<template>
  <main class="game-app" :class="{ 'tv-mode': tvMode, 'camera-move': cameraMoving }">
    <TableTalk v-if="game && currentSeat && game.chatMode && game.chatMode !== 'off'
        && ['lobby', 'campaign', 'character'].includes(currentView)"
      :key="`${game.code}:${currentSeat}`" :api-base="`/api/games/${game.code}`" :seat="currentSeat"
      :mode="game.chatMode" :side-color="teamColor"
      :left="currentView === 'campaign' && !isCompact ? (tvMode ? '344px' : '264px') : '14px'" />
    <header class="game-topbar">
      <a class="game-brand" href="#" :aria-label="game ? 'Back to start page' : 'War Games home'" :title="game ? 'Back to start page' : null" @click.prevent="backHome">
        <span class="game-brand-mark"><svg v-if="game" viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M15.5 3 6.500 12l9 9 2.200-2.200L10.900 12l6.800-6.800z" /></svg><template v-else>W</template></span>
        <span><strong>WARGAMES</strong><small>FIELD CAMPAIGN</small></span>
      </a>
      <div class="game-topbar-title">
        {{ currentView === 'host' ? 'HOST SETUP' : currentView === 'seat' ? 'JOIN CAMPAIGN' : currentView === 'lobby' ? 'GAME LOBBY' : currentView === 'character' ? `${ownParty?.name || 'CHARACTER'} · ${isMyTurn ? 'YOUR TURN' : 'WAITING'}` : currentView === 'campaign' ? 'CAMPAIGN' : currentView === 'home' ? 'CHOOSE CAMPAIGN' : 'JOIN GAME' }}
      </div>
      <div class="game-topbar-actions">
        <SeatMenu ref="seatMenu" :game="game" :seat="currentSeat" :code="code || joinCode" kind="games"
          :offline="reconnecting" :lost="rejoin" :player="ownParty" :can-move="canMove" @continue="continueMarch" @exit="backHome" />
        <span v-if="game" class="game-status"><i></i>{{ game.status === 'lobby' ? 'WAITING' : `ROUND ${game.round}` }}</span>
        <nav v-if="game?.status === 'campaign' && !isHost" class="game-view-switcher" aria-label="Campaign views">
          <button type="button" :class="{ selected: currentView === 'character' }" @click="currentView = 'character'">My character</button>
          <button type="button" :class="{ selected: currentView === 'campaign' }" @click="currentView = 'campaign'">Shared map</button>
        </nav>
        <button v-if="isHost && game?.status === 'campaign'" class="rules-toggle tv-toggle" type="button"
          :aria-pressed="tvMode" @click="toggleTvMode">{{ tvMode ? 'Exit TV' : 'TV mode' }}</button>
        <AudioMenu />
        <button v-if="game?.status === 'campaign'" class="rules-toggle" type="button" :aria-expanded="chronicleOpen"
          aria-label="Chronicle" title="The chronicle of this war" @click="chronicleOpen = !chronicleOpen"><span class="chronicle-icon" aria-hidden="true">📜</span><span class="chronicle-label">Chronicle</span></button>
        <button v-if="game" class="rules-toggle tutorial-toggle" type="button" aria-label="How to play" title="How to play"
          @click="tutorialOpen = true"><span class="tutorial-icon" aria-hidden="true">?</span><span class="tutorial-label">How to play</span></button>
        <button v-if="game" class="rules-toggle" type="button" :aria-expanded="rulesOpen"
          @click="rulesOpen = !rulesOpen">Rules</button>
        <button class="map-editor-link" type="button" @click="emit('open-map-editor')">Map editor</button>
      </div>
    </header>

    <WotrTutorial v-if="tutorialOpen" :team="ownParty?.team || ''" :fires="game?.rulesVersion >= 2" :risk="risk" :replenish="replenish" :growth="game?.armyGrowth" @close="closeTutorial"
      @rules="closeTutorial(); rulesOpen = true" />
    <div v-if="rulesOpen" class="rules-backdrop" @click.self="rulesOpen = false">
      <section class="rules-sheet" role="dialog" aria-modal="true" aria-labelledby="rules-title">
        <header>
          <h2 id="rules-title">How to play</h2>
          <button type="button" aria-label="Close rules" @click="rulesOpen = false">×</button>
        </header>
        <h3>Winning</h3>
        <ul>
          <li><b>Free Peoples</b> win when the Ring-bearer (the Hobbits' leader) destroys the Ring at Mount Doom.</li>
          <li><b>Sauron's Forces</b> win if the Ring-bearer falls in battle, or if they hold every stronghold.</li>
        </ul>
        <h3>Your turn</h3>
        <ul>
          <li>Turn order is shuffled once at the start and repeats every round.</li>
          <li>On your turn you may move once and attack once, in that order. You can't move after attacking. Then end your turn.</li>
        </ul>
        <template v-if="game?.rulesVersion >= 2">
          <h3>Fires of Middle-earth</h3>
          <p>The first party to light each beacon reveals its position and ends its turn. Rally up to two units, or change the burden by three. The Free Peoples relieve it. Sauron increases it and can wake the Eye.</p>
          <p>Aim beyond your range to march partway, then continue next turn. Before moving, a forced march gives five extra movement points at the cost of three next turn. You remain visible for the round, and cannot attack or wear the Ring this turn.</p>
        </template>
        <h3>Movement</h3>
        <ul>
          <li>Movement points reset each round. The Ring-bearer gets {{ game?.parties?.find(p => p.id === 'frodo')?.movementMax ?? (revised || playerCount === 8 ? 13 : 11) }} points. Other leaders start at 12 before abilities.</li>
          <li>Miles per point: plains 15, forest 10, mountains 7.5, volcanic ground 6, along a river 10. Each river crossing costs 1 extra point.</li>
          <li>Ending a move in mountains or on volcanic ground hides your party from the other team and the host's map. Forest hides you half the time. Meeting an enemy reveals both parties.</li>
        </ul>
        <h3>Roads and rivers</h3>
        <ul>
          <li>When you pick a destination, a road or river is offered if it covers at least half the trip and gets you there sooner than the wilds. On one you go 20 miles a point; crossing a river by bridge is free.</li>
          <li>Roads are for marching in the open: everyone can see you until your next turn (unless the Ring hides the Ring-bearer). If your points run out, you stop partway.</li>
          <li><b>Trouble on the road:</b> each road or river march has a 1 in 6 chance of trouble partway, different for every leader. Press on and pay its price (3 fewer points next turn, {{ risk ? '−1 on your highest die' : '1 fewer die' }} in your next battle, 1 unit but never your last, or +1 Ring's burden), or stop where you are at no cost.</li>
          <li>Mount Doom is only reached through the wilds.</li>
        </ul>
        <h3>Battle</h3>
        <ul v-if="risk">
          <li>Move onto an enemy party or stronghold, then attack. A party standing on a stronghold must be beaten first.</li>
          <li>The attacker rolls one die per unit, up to three. The defender rolls up to two. With no units left you still roll one.</li>
          <li>Highest die meets highest, then second meets second. Each lower die loses a unit, and ties go to the defender.</li>
          <li><b>Press the attack:</b> after each clash, press on or stop. The attack ends when you lose more than they do. You get one attack a turn, with one tactic.</li>
          <li>A leader falls, or a stronghold is captured, when it loses with no units left. If both sides would fall, only the attacker does.</li>
          <li><b>The Ring-bearer</b> can lose an army to an attack but not their life as well. Once the last unit is gone the attack ends, and only a fresh attack can kill them.</li>
          <li><b>Bonuses</b> add to your highest die only, up to 2 either way. Extra dice are rolled too, and you keep your best.</li>
          <li><b>Tactics:</b> <b>Assault</b>: no change. <b>Charge</b>: +1, but a clash that goes against you costs 1 more unit (never your last); parties only. <b>Flank</b>: with a teammate's party close by, roll 1 extra die. <b>Probe</b>: one clash with one die, and no loss if it fails.</li>
          <li>Defending on volcanic ground or Mount Doom is −1.<template v-if="!replenish"> Garrisons never regrow.</template></li>
        </ul>
        <ul v-else>
          <li><b>Tactics:</b> before you attack, pick how. <b>Assault</b>: no change. <b>Charge</b>: +1 on every die, but a failed charge costs 1 more unit (never your last); parties only, as walls break charges. <b>Flank</b>: with a teammate's party close by, the defender rolls 1 die fewer. <b>Probe</b>: −1 on every die, but a failed probe costs nothing.</li>
          <li>Move onto an enemy party or stronghold, then attack. A party standing on a stronghold must be beaten first.</li>
          <li>Each side rolls one die per army unit. A leader with no units left, or a stronghold with no garrison, rolls one die.</li>
          <li>The higher total wins and ties go to the defender. The loser loses one unit. With none left, a leader falls or a stronghold is captured.</li>
          <li>Defending on volcanic ground or Mount Doom costs 1 from each die. Garrisons never regrow.</li>
        </ul>
        <template v-if="replenish">
          <h3>Winning units back</h3>
          <ul>
            <li><b>Regroup:</b> end your turn on a stronghold your side holds, without attacking and with no enemy in sight there. Gain up to 2 units, up to your army's limit.</li>
            <li v-if="game?.armyGrowth">Your limit rises by 1 in rounds 3, 5, 7 and 9. Frodo’s company stays at its original limit.</li>
            <li v-if="game?.armyGrowth"><b>Reinforce</b> instead of regrouping to leave troops at a friendly stronghold. This reveals your army and ends your turn. Troops left behind cannot be withdrawn.</li>
            <li><b>Garrisons</b> win back 1 unit every second round, up to their starting size.</li>
            <li><b>Hold what you take:</b> when you capture a stronghold, choose how many of your units stay to defend it.</li>
          </ul>
        </template>
        <h3>The Ring</h3>
        <ul>
          <li>A move that ends within about {{ Math.round((game?.mapWidthMiles || 1200) * 0.025) }} miles of Mount Doom lands on the summit.</li>
          <li>On the Ring-bearer's turn there, choose <b>Destroy the Ring</b>. Each enemy party on Mount Doom fights the Ring-bearer {{ risk ? 'one clash' : 'once' }} first. If the Ring-bearer survives, the Ring is destroyed.</li>
        </ul>
        <h3>The Ring's burden</h3>
        <ul>
          <li>The burden runs from 0 to 12 and every player can see it. It grows by 1 each round the Ring is carried.</li>
          <li><b>Put on the Ring</b> (+2, before attacking): the Ring-bearer is hidden until the round ends, even in the open.</li>
          <li><b>Rest</b> (−2): spend the whole turn on a stronghold the Free Peoples hold.</li>
          <li>At <b>6</b> the Eye glances: the Ring-bearer is revealed. At <b>9</b> it stirs: mountains and forest no longer hide him. At <b>12</b> it finds him: he can't hide or wear the Ring, and fights at −1 on {{ risk ? 'the highest' : 'every' }} die until he rests.</li>
        </ul>
        <h3>Hero abilities</h3>
        <ul class="rules-heroes">
          <li v-for="hero in game?.heroes || []" :key="hero.leader"><b>{{ hero.leader }} · {{ hero.title }}.</b> {{ hero.text }}</li>
        </ul>
      </section>
    </div>

    <div v-if="chronicleOpen" class="rules-backdrop" @click.self="chronicleOpen = false">
      <section class="rules-sheet chronicle-sheet" role="dialog" aria-modal="true" aria-labelledby="chronicle-title">
        <header>
          <h2 id="chronicle-title">The Chronicle</h2>
          <button type="button" aria-label="Close the chronicle" @click="chronicleOpen = false">×</button>
        </header>
        <p class="chronicle-intro">The war retold, one entry as each round ends.</p>
        <p v-if="!chronicleEntries.length" class="chronicle-empty">No round has ended yet. The first entry is written when round 1 closes.</p>
        <article v-for="entry in chronicleEntries" :key="entry.round" class="chronicle-entry" :class="{ last: entry.last }">
          <h3>{{ entry.last ? 'The end of the war' : `Round ${entry.round}` }}</h3>
          <p>{{ entry.text }}</p>
        </article>
        <footer v-if="chronicleEntries.length" class="chronicle-footer">
          <small v-if="chronicleEntries.some(entry => entry.ai)">✦ Some entries were retold by AI.</small>
          <button class="action-button" type="button" @click="copyChronicle">Copy the tale</button>
        </footer>
      </section>
    </div>

    <div v-if="eyeOverlay" class="eye-alert" :class="`eye-level-${eyeOverlay.level}`" role="alert" @click="eyeOverlay = null">
      <div class="eye-shape" aria-hidden="true"><i></i></div>
      <h2>{{ eyeOverlay.title }}</h2>
      <p>{{ eyeOverlay.text }}</p>
    </div>

    <ClashScene v-if="clash" :key="clash.log.id" v-bind="clash" :press="isMyTurn ? game?.press : null" :busy="isSubmitting"
      @press="pressAttack" @stop="stopAttack" @close="closeClash" @portrait-missing="side => { markPortraitMissing(clash[side].name); clash[side].image = '' }" />

    <div v-if="battleOverlay" class="cine-battle" :class="[`phase-${battleOverlay.phase}`, { siege: battleOverlay.scene.stronghold }]"
      role="dialog" aria-modal="false" aria-label="Battle" @click="skipBattle">
      <div class="cine-bar cine-bar-top" aria-hidden="true"></div>
      <div class="cine-bar cine-bar-bottom" aria-hidden="true"></div>
      <div class="cine-embers" aria-hidden="true"><i v-for="n in 18" :key="n" :style="emberStyle(n)"></i></div>
      <i class="cine-flash" aria-hidden="true"></i>
      <p class="cine-title">
        {{ battleOverlay.scene.stronghold ? 'The siege of' : 'Battle near' }} {{ battleOverlay.scene.place || 'the wilds' }}
        <small>Round {{ battleOverlay.log.round }}</small>
      </p>
      <div class="cine-stage">
        <section v-for="side in ['attacker', 'defender']" :key="side" class="cine-side" :class="[side,
          ownerClass(side === 'attacker' ? battleOverlay.scene.attackerTeam : battleOverlay.scene.defenderTeam),
          { fallen: ['fall', 'verdict'].includes(battleOverlay.phase) && battleSideFell(battleOverlay.log, side),
            winner: ['fall', 'verdict'].includes(battleOverlay.phase) && battleWinner(battleOverlay.log) === side }]">
          <div class="cine-portrait">
            <svg v-if="side === 'defender' && battleOverlay.scene.stronghold" viewBox="0 0 20 20" aria-hidden="true">
              <path class="keep" d="M2 19V8h3V5h2.5v3h2V3h1v5h2V5H15v3h3v11h-6v-4a2 2 0 0 0-4 0v4z" />
            </svg>
            <img v-else-if="hasPortrait(side === 'attacker' ? battleOverlay.log.attacker : battleOverlay.log.defender)" class="portrait"
              :src="portraitUrl(side === 'attacker' ? battleOverlay.log.attacker : battleOverlay.log.defender)" alt=""
              @error="markPortraitMissing(side === 'attacker' ? battleOverlay.log.attacker : battleOverlay.log.defender)" />
            <span v-else>{{ (side === 'attacker' ? battleOverlay.log.attacker : battleOverlay.log.defender)[0] }}</span>
          </div>
          <strong class="cine-name">{{ side === 'attacker' ? battleOverlay.log.attacker : battleOverlay.log.defender }}</strong>
          <small class="cine-role">{{ side === 'attacker' ? 'Attacking' : battleOverlay.scene.stronghold ? 'Garrison' : 'Defending' }}</small>
          <div class="cine-pips" aria-hidden="true">
            <i v-for="(pip, index) in battlePips(battleOverlay, side)" :key="index" :class="{ filled: pip.filled, lost: pip.lost }">
              <b v-if="pip.lost">−1</b>
            </i>
          </div>
          <div class="cine-dice">
            <i v-for="(face, index) in (side === 'attacker' ? battleOverlay.attackerFaces : battleOverlay.defenderFaces)" :key="index"
              class="battle-die" :class="battleDieClass(battleOverlay, side)" :style="{ '--i': index }">{{ face }}</i>
          </div>
          <span class="cine-total">{{ side === 'attacker' ? battleOverlay.attackerCount : battleOverlay.defenderCount }}</span>
        </section>
        <div class="cine-vs" aria-hidden="true"><span>VS</span><i class="cine-burst"></i><i class="cine-wave"></i><i class="cine-slash"></i></div>
      </div>
      <div v-if="battleOverlay.phase === 'verdict'" class="cine-verdict" :class="battleVerdict(battleOverlay).tone" @click.stop>
        <h2>{{ battleVerdict(battleOverlay).headline }}</h2>
        <p class="cine-verdict-sub">{{ battleVerdict(battleOverlay).subtitle }}</p>
        <p v-if="battleVerdict(battleOverlay).fallen" class="cine-verdict-fallen">{{ battleVerdict(battleOverlay).fallen }}</p>
        <p class="cine-verdict-score" aria-live="polite">{{ battleOutcome(battleOverlay.log) }}</p>
        <p v-if="battleOverlay.log.notes?.length" class="cine-verdict-notes">
          <span v-for="note in battleOverlay.log.notes" :key="note">✦ {{ note }}</span>
        </p>
        <button class="action-button" type="button" @click="closeBattle">Close</button>
      </div>
      <p v-else class="cine-skip">Click to skip</p>
    </div>

    <div class="toasts">
      <div v-if="error" class="toast toast-error" role="alert">
        <span>{{ error }}</span>
        <button type="button" aria-label="Dismiss error" @click="error = ''">×</button>
      </div>
      <div v-if="notice" class="toast" role="status">
        <span>{{ notice }}</span>
        <button type="button" aria-label="Dismiss message" @click="notice = ''">×</button>
      </div>
    </div>

    <div v-if="victoryScreen" class="cine-victory" :class="victoryScreen.tone" role="dialog" aria-label="The war is over">
      <div class="cine-bar cine-bar-top" aria-hidden="true"></div>
      <div class="cine-bar cine-bar-bottom" aria-hidden="true"></div>
      <div class="cine-embers" aria-hidden="true"><i v-for="n in 26" :key="n" :style="emberStyle(n)"></i></div>
      <div class="cine-victory-card">
        <p class="cine-victory-eyebrow">The war is over · Round {{ victoryScreen.rounds }}</p>
        <h2>{{ victoryScreen.headline }}</h2>
        <p class="cine-victory-how">{{ victoryScreen.how }}</p>
        <div class="cine-victory-heroes">
          <figure v-for="hero in victoryScreen.heroes" :key="hero.id" :class="{ fallen: !hero.alive }">
            <span class="cine-victory-portrait" :class="ownerClass(hero.team)">
              <img v-if="hasPortrait(hero.name)" class="portrait" :src="portraitUrl(hero.name)" alt="" @error="markPortraitMissing(hero.name)" />
              <template v-else>{{ hero.name[0] }}</template>
            </span>
            <figcaption>{{ hero.name }}<small>{{ hero.alive ? hero.army : 'Fallen' }}</small></figcaption>
          </figure>
        </div>
        <dl class="cine-victory-stats">
          <div><dt>Rounds</dt><dd>{{ victoryScreen.rounds }}</dd></div>
          <div><dt>Battles</dt><dd>{{ victoryScreen.battles }}</dd></div>
          <div><dt>Strongholds held</dt><dd>{{ victoryScreen.held }} / {{ victoryScreen.total }}</dd></div>
        </dl>
        <PartyPanel @exit="backHome" />
        <div class="cine-victory-actions">
          <button class="gold-button" type="button" @click="victoryDismissed = game.code">View the map</button>
          <button v-if="chronicleEntries.length" class="action-button" type="button" @click="chronicleOpen = true">Read the chronicle</button>
          <button class="action-button" type="button" @click="backHome">Back to home</button>
        </div>
      </div>
    </div>

    <button v-if="game?.winner && victoryDismissed === game.code" class="war-over" type="button" @click="victoryDismissed = ''">The war is over · What next?</button>

    <section v-if="currentView === 'home'" class="welcome-screen">
      <div class="welcome-card chooser-card">
        <p class="eyebrow">WAR GAMES</p>
        <h1>Choose your campaign</h1>
        <p class="welcome-subtitle">Pick a war to host, or join one with a code.</p>
        <nav v-if="recentGames.length" class="saved-sessions recent-games" aria-label="Continue a game">
          <p class="eyebrow">CONTINUE A GAME</p>
          <a v-for="item in recentGames" :key="item.href" class="saved-session-button" :href="item.href">
            <strong>{{ item.name }}</strong><small>{{ item.campaign }} · {{ item.code }}</small>
          </a>
        </nav>
        <div class="campaign-list" role="list">
          <button v-for="item in CAMPAIGN_CHOICES" :key="item.id" type="button" role="listitem"
            class="campaign-choice" :class="`campaign-choice-${item.id}`" @click="chooseCampaign(item.id)">
            <span class="campaign-choice-art" aria-hidden="true"></span>
            <span class="campaign-choice-copy">
              <small>{{ item.setting }}</small>
              <strong>{{ item.name }}</strong>
              <span>{{ item.blurb }}</span>
              <em>{{ item.players }}</em>
            </span>
            <span class="campaign-choice-go" aria-hidden="true">→</span>
          </button>
        </div>
        <a class="siege-preview" href="/siege/index.html">⚔ Siegeworks · Try a stronghold battle</a>
        <div class="welcome-divider"><span>or join a game in progress</span></div>
        <form class="join-form" @submit.prevent="findGame">
          <label for="game-code">GAME CODE</label>
          <input id="game-code" v-model="joinCode" maxlength="6" autocomplete="one-time-code" placeholder="Enter code" />
          <button class="gold-button" type="submit" :disabled="isSubmitting || !joinCode.trim()">Join game</button>
        </form>
        <p class="welcome-footnote">Codes work for every campaign. Saved seats are listed under each campaign.</p>
      </div>
    </section>

    <section v-else-if="currentView === 'wotr-home'" class="welcome-screen">
      <div class="welcome-card">
        <div class="ring-emblem"><span></span></div>
        <p class="eyebrow">MIDDLE-EARTH STRATEGY</p>
        <h1>War of the Ring</h1>
        <p class="welcome-subtitle">Join your campaign</p>
        <form class="join-form" @submit.prevent="findGame">
          <label for="wotr-game-code">GAME CODE</label>
          <input id="wotr-game-code" v-model="joinCode" maxlength="6" autocomplete="one-time-code" placeholder="Enter code" />
          <button class="gold-button" type="submit" :disabled="isSubmitting || !joinCode.trim()">Join game</button>
        </form>
        <section v-if="savedSessions.length" class="saved-sessions">
          <p class="eyebrow">RESUME SAVED GAME</p>
          <div v-for="session in savedSessions" :key="`${session.code}-${session.seatId}`" class="saved-session-row">
            <button class="saved-session-button" type="button" :disabled="isSubmitting" @click="resumeSavedSession(session)">
              <strong>{{ session.name }}</strong><small>Campaign {{ session.code }}</small>
            </button>
            <button class="saved-session-forget" type="button" :disabled="isSubmitting"
              :aria-label="`Forget ${session.name} in campaign ${session.code} on this device`"
              @click="forgetSeatOnDevice(session)">Forget</button>
          </div>
        </section>
        <div class="welcome-divider"><span>or</span></div>
        <button class="text-button" type="button" @click="currentView = 'host'">Host a game</button>
        <p class="welcome-footnote">Enter the code shared by your host. Saved seats stay available on this device.</p>
        <button class="all-campaigns-link" type="button" @click="currentView = 'home'">← All campaigns</button>
      </div>
    </section>

    <section v-else-if="currentView === 'host'" class="host-layout">
      <aside class="host-sidebar">
        <p class="eyebrow">CAMPAIGN SETUP</p>
        <h1>War of the Ring</h1>
        <p class="muted-copy">Map, roster, and starting positions</p>
        <label class="setup-label" for="host-name">HOST NAME</label>
        <input id="host-name" v-model="hostName" maxlength="30" placeholder="Your name" />
        <CampaignChoice v-model="revised" title="Fires of Middle-earth" detail="Race to light three beacons. Break cover for a forced march or stay hidden." />
        <label class="setup-label" for="map-scale">MAP SCALE</label>
        <div class="scale-input">
          <input id="map-scale" v-model.number="mapWidthMiles" type="number" min="300" max="3000" step="50" />
          <span>miles across</span>
        </div>
        <p class="scale-help">Distance is scaled from the map's 1,774 × 887 coordinate space. This width converts map travel to miles and movement points.</p>
        <span class="setup-label">PLAYERS</span>
        <div class="player-count" role="radiogroup" aria-label="Number of players">
          <button v-for="count in [6, 8]" :key="count" type="button" role="radio" :aria-checked="playerCount === count"
            :class="{ selected: playerCount === count }" @click="playerCount = count">
            {{ count }} players<small>{{ count === 8 ? 'Elves & Ringwraiths expansion' : 'Classic' }}</small>
          </button>
        </div>
        <span class="setup-label">TABLE TALK</span>
        <div class="chat-mode" role="radiogroup" aria-label="Table talk">
          <button v-for="option in CHAT_MODES" :key="option.id" type="button" role="radio" :aria-checked="chatMode === option.id"
            :class="{ selected: chatMode === option.id }" @click="chatMode = option.id">
            {{ option.label }}<small>{{ option.hint }}</small>
          </button>
        </div>
        <div class="roster-group free-group">
          <h2>FREE PEOPLES</h2>
          <div v-for="party in hostRoster.filter(item => item.team === 'Free Peoples')" :key="party.id" class="roster-row">
            <strong>{{ party.name }}<small v-if="representatives[party.id]"> or {{ representatives[party.id].slice(1).join(', ') }}</small></strong><span>{{ party.army }} · {{ party.units }}/{{ party.units }} · {{ party.start }}</span>
          </div>
        </div>
        <div class="roster-group dark-group">
          <h2>SAURON'S FORCES</h2>
          <div v-for="party in hostRoster.filter(item => item.team !== 'Free Peoples')" :key="party.id" class="roster-row">
            <strong>{{ party.name }}</strong><span>{{ party.army }} · {{ party.units }}/{{ party.units }} · {{ party.start }}</span>
          </div>
        </div>
        <p class="host-summary">{{ playerCount }} parties · {{ playerCount }} strongholds · {{ armySummary(hostRoster) }}</p>
        <button class="gold-button create-game-button" type="button" :disabled="isSubmitting || !hostName.trim() || !mapPlaces.length" @click="hostGame">
          {{ isSubmitting ? 'Creating lobby…' : 'Create lobby' }}
        </button>
      </aside>
      <section class="setup-map map-stage">
        <div class="game-map-world">
          <img src="/map-assets/middle-earth/map.webp" alt="Map of Middle-earth" />
          <span v-for="place in mapPlaces.filter(item => item.tier === 0)" :key="`region-${place.id}`"
            class="region-label" :style="{ left: `${place.x}%`, top: `${place.y}%` }">{{ place.name }}</span>
          <span v-for="marker in hostMapMarkers" :key="marker.key" class="map-icon-marker"
            :class="[`map-icon-${marker.kind}`, { selected: selectedMarkerId === marker.key }]" :style="marker.style">
            <button v-if="marker.kind === 'party'" type="button" class="host-party-pin"
              :class="ownerClass(marker.party.team)" :aria-expanded="selectedMarkerId === marker.key"
              :aria-label="`Show ${marker.party.name} information`" @click.stop="toggleMapMarker(marker)">
              <img v-if="hasPortrait(marker.party.name)" class="portrait" :src="portraitUrl(marker.party.name)" alt="" @error="markPortraitMissing(marker.party.name)" /><template v-else>{{ marker.party.initial }}</template>
            </button>
            <button v-else type="button" class="objective-pin stronghold-icon" :class="ownerClass(marker.city.owner)"
              :aria-expanded="selectedMarkerId === marker.key"
              :aria-label="`Show ${marker.city.objectiveName} information`" @click.stop="toggleMapMarker(marker)">
              <svg viewBox="0 0 20 20" aria-hidden="true"><path class="keep" d="M2 19V8h3V5h2.5v3h2V3h1v5h2V5H15v3h3v11h-6v-4a2 2 0 0 0-4 0v4z" /></svg>
              <span class="sr-only">{{ marker.city.objectiveName }}</span>
            </button>
            <div v-if="selectedMarkerId === marker.key" class="map-marker-info">
              <template v-if="marker.kind === 'party'">
                <strong>{{ marker.party.name }}</strong>
                <span>{{ marker.party.army }} · {{ marker.party.units }}/{{ marker.party.units }} units</span>
              </template>
              <template v-else>
                <strong>{{ marker.city.objectiveName }}</strong>
                <span>Controlled by {{ marker.city.owner }}</span>
                <span v-if="marker.city.units !== undefined">Garrison {{ garrison(marker.city) }}</span>
              </template>
            </div>
          </span>
        </div>
      </section>
    </section>

    <section v-else-if="currentView === 'seat'" class="seat-screen">
      <div class="seat-card">
        <p class="eyebrow">GAME {{ code }}</p>
        <h1>Choose your character</h1>
        <p class="muted-copy">Team and army are fixed to the campaign roster. Your character's location is hidden until the game begins.</p>
        <PartyPanel @exit="backHome" />
        <label class="setup-label" for="player-name">YOUR NAME</label>
        <input id="player-name" v-model="playerName" maxlength="30" placeholder="Player name" />
        <div class="seat-columns">
          <section class="seat-list free-group">
            <h2>FREE PEOPLES</h2>
            <button v-for="seat in freeSeats" :key="seat.id" type="button" class="seat-option"
              :class="{ chosen: selectedSeat === seat.id, unavailable: seat.connected }"
              :disabled="seat.connected" @click="selectedSeat = seat.id">
              <span class="seat-avatar"><img v-if="hasPortrait(seatLeader(seat))" class="portrait" :src="portraitUrl(seatLeader(seat))" alt="" @error="markPortraitMissing(seatLeader(seat))" /><template v-else>{{ seatLeader(seat)[0] }}</template></span><span class="seat-details"><strong>{{ seat.connected || seat.representatives?.length <= 1 ? seat.name : seat.representatives.join(' / ') }}</strong><small>{{ seat.army }} · {{ seat.initialUnits }} units</small></span>
              <span class="seat-status">{{ seat.connected ? seat.playerName || 'Taken' : 'Open seat' }}</span>
            </button>
          </section>
          <section class="seat-list dark-group">
            <h2>SAURON'S FORCES</h2>
            <button v-for="seat in sauronSeats" :key="seat.id" type="button" class="seat-option"
              :class="{ chosen: selectedSeat === seat.id, unavailable: seat.connected }"
              :disabled="seat.connected" @click="selectedSeat = seat.id">
              <span class="seat-avatar"><img v-if="hasPortrait(seatLeader(seat))" class="portrait" :src="portraitUrl(seatLeader(seat))" alt="" @error="markPortraitMissing(seatLeader(seat))" /><template v-else>{{ seatLeader(seat)[0] }}</template></span><span class="seat-details"><strong>{{ seat.connected || seat.representatives?.length <= 1 ? seat.name : seat.representatives.join(' / ') }}</strong><small>{{ seat.army }} · {{ seat.initialUnits }} units</small></span>
              <span class="seat-status">{{ seat.connected ? seat.playerName || 'Taken' : 'Open seat' }}</span>
            </button>
          </section>
        </div>
        <div v-if="selectedSeatData?.representatives?.length > 1" class="representative-picker">
          <span class="setup-label">REPRESENT THE {{ selectedSeatData.army.toUpperCase() }} AS</span>
          <div role="radiogroup" :aria-label="`Leader of the ${selectedSeatData.army}`">
            <button v-for="leader in selectedSeatData.representatives" :key="leader" type="button" role="radio"
              :aria-checked="selectedRepresentative === leader" :class="{ selected: selectedRepresentative === leader }"
              @click="selectedRepresentative = leader">{{ leader }}</button>
          </div>
        </div>
        <p v-if="selectedLeaderAbility" class="leader-ability">
          <span>✦ {{ selectedLeaderAbility.title }}</span>{{ selectedLeaderAbility.text }}
        </p>
        <button class="gold-button" type="button" :disabled="isSubmitting || !playerName.trim() || !selectedSeatData" @click="joinSeat">Join as {{ selectedRepresentative || selectedSeatData?.name || 'a character' }}</button>
      </div>
    </section>

    <section v-else-if="currentView === 'lobby' && game" class="lobby-screen">
      <h1>Join the campaign</h1>
      <PartyPanel @exit="backHome" />
      <div class="invite-panel">
        <div><label>JOIN LINK</label><strong>{{ joinLink }}</strong><button type="button" @click="copyJoinLink">Copy</button></div>
        <div><label>GAME CODE</label><strong class="invite-code">{{ game.code }}</strong><small>Join on your phone</small></div>
        <div v-if="joinQr" class="invite-qr">
          <span role="img" aria-label="QR code that opens the join link" v-html="joinQr"></span>
          <small>Scan to join</small>
        </div>
      </div>
      <div class="lobby-teams">
        <section class="lobby-team free-group">
          <h2>FREE PEOPLES</h2>
          <article v-for="seat in freeSeats" :key="seat.id" class="lobby-seat">
            <span class="seat-avatar"><img v-if="hasPortrait(seat.name)" class="portrait" :src="portraitUrl(seat.name)" alt="" @error="markPortraitMissing(seat.name)" /><template v-else>{{ seat.name[0] }}</template></span>
            <span class="seat-details"><strong>{{ seat.name }}</strong><small>{{ seat.army }} · {{ seat.initialUnits }} units</small></span>
            <span class="seat-status"><i :class="{ connected: seat.connected }"></i>{{ seat.connected ? seat.playerName : 'Open seat' }}</span>
            <span v-if="isHost && !seat.connected" class="bot-actions">
              <button type="button" :disabled="isSubmitting" @click="addBot(seat.id, 'easy')">{{ aiBots ? '+ Easy' : '+ Easy bot' }}</button>
              <button type="button" :disabled="isSubmitting" @click="addBot(seat.id, 'hard')">{{ aiBots ? '+ Hard' : '+ Hard bot' }}</button>
              <button v-if="aiBots" type="button" :disabled="isSubmitting" @click="addBot(seat.id, 'ai')">+ AI</button>
            </span>
            <button v-else-if="isHost && seat.bot" class="bot-remove" type="button" :disabled="isSubmitting"
              :aria-label="`Remove the bot from ${seat.name}`" title="Remove bot" @click="removeBot(seat.id)">×</button>
          </article>
        </section>
        <section class="lobby-team dark-group">
          <h2>SAURON'S FORCES</h2>
          <article v-for="seat in sauronSeats" :key="seat.id" class="lobby-seat">
            <span class="seat-avatar"><img v-if="hasPortrait(seat.name)" class="portrait" :src="portraitUrl(seat.name)" alt="" @error="markPortraitMissing(seat.name)" /><template v-else>{{ seat.name[0] }}</template></span>
            <span class="seat-details"><strong>{{ seat.name }}</strong><small>{{ seat.army }} · {{ seat.initialUnits }} units</small></span>
            <span class="seat-status"><i :class="{ connected: seat.connected }"></i>{{ seat.connected ? seat.playerName : 'Open seat' }}</span>
            <span v-if="isHost && !seat.connected" class="bot-actions">
              <button type="button" :disabled="isSubmitting" @click="addBot(seat.id, 'easy')">{{ aiBots ? '+ Easy' : '+ Easy bot' }}</button>
              <button type="button" :disabled="isSubmitting" @click="addBot(seat.id, 'hard')">{{ aiBots ? '+ Hard' : '+ Hard bot' }}</button>
              <button v-if="aiBots" type="button" :disabled="isSubmitting" @click="addBot(seat.id, 'ai')">+ AI</button>
            </span>
            <button v-else-if="isHost && seat.bot" class="bot-remove" type="button" :disabled="isSubmitting"
              :aria-label="`Remove the bot from ${seat.name}`" title="Remove bot" @click="removeBot(seat.id)">×</button>
          </article>
        </section>
      </div>
      <div v-if="isHost && openSeatCount" class="bot-fill">
        <span>Fill {{ openSeatCount === 1 ? 'the open seat' : `the ${openSeatCount} open seats` }} with bots:</span>
        <button type="button" :disabled="isSubmitting" @click="addBot(null, 'easy')">Easy</button>
        <button type="button" :disabled="isSubmitting" @click="addBot(null, 'hard')">Hard</button>
        <button v-if="aiBots" type="button" :disabled="isSubmitting" @click="addBot(null, 'ai')">AI</button>
      </div>
      <p class="lobby-footnote">{{ seatCount }} parties · {{ armySummary(game.seats) }} {{ game.rulesVersion >= 2 ? '· Fires of Middle-earth' : '' }}</p>
      <button v-if="isHost" class="gold-button start-campaign-button" type="button" :disabled="isSubmitting || !allSeatsTaken" @click="startCampaign">
        {{ isSubmitting ? 'Starting…' : '⚔　Start campaign' }}
      </button>
      <p v-if="isHost && !allSeatsTaken" class="lobby-hint">Waiting for all {{ seatCount }} players to take a seat.</p>
      <p v-else-if="!isHost" class="lobby-hint">Waiting for the host to start the campaign.</p>
    </section>

    <template v-else-if="game && ['campaign', 'character'].includes(currentView)">
      <section class="campaign-layout" :class="{ 'character-layout': currentView === 'character' }">
        <aside v-if="currentView === 'campaign'" class="campaign-sidebar">
          <p class="eyebrow">ROUND {{ game.round }}</p>
          <h1>{{ game.activeTeam || 'Campaign' }}</h1>
          <p class="active-party-label">{{ activeParty?.name || 'Turn complete' }} · {{ isMyTurn ? 'Your turn' : activeParty?.bot ? 'Bot is playing…' : 'Active party' }}</p>
          <section class="sidebar-card">
            <h2>FREE PEOPLES</h2>
            <div v-for="party in game.parties.filter(item => item.team === 'Free Peoples')" :key="party.id" class="party-list-row" :class="{ active: party.id === game.activeCharacter }">
              <span>{{ party.name }}<em v-if="party.bot" class="bot-tag">bot</em></span><small>{{ party.units === null ? 'Hidden' : `${party.units}/${party.capacity ?? party.initialUnits}` }}</small>
            </div>
          </section>
          <section class="sidebar-card dark-card">
            <h2>SAURON'S FORCES</h2>
            <div v-for="party in game.parties.filter(item => item.team !== 'Free Peoples')" :key="party.id" class="party-list-row" :class="{ active: party.id === game.activeCharacter }">
              <span>{{ party.name }}<em v-if="party.bot" class="bot-tag">bot</em></span><small>{{ party.units === null ? 'Hidden' : `${party.units}/${party.capacity ?? party.initialUnits}` }}</small>
            </div>
          </section>
          <section v-if="burden" class="sidebar-card burden-card" :class="`eye-${burden.level}`">
            <h2>THE RING'S BURDEN <span>{{ burden.value }} / {{ burden.max }}</span></h2>
            <div class="burden-track" aria-hidden="true"><i v-for="n in burden.max" :key="n" :class="burdenPipClass(n)"></i></div>
            <small>{{ burden.label }}</small>
          </section>
          <section class="sidebar-card objective-list">
            <h2>STRONGHOLD CONTROL</h2>
            <div v-for="city in game.objectives" :key="city.id" class="party-list-row">
              <span>{{ city.name }} · {{ garrison(city) }}</span><small :class="ownerClass(city.owner)">{{ city.owner }}</small>
            </div>
          </section>
          <div class="recent-events">
            <p class="eyebrow">RECENT EVENT</p>
            <p v-for="(event, index) in game.events.slice(-3).reverse()" :key="`${index}-${event}`">{{ event }}</p>
          </div>
        </aside>
        <section class="game-map-panel">
          <div class="campaign-mobile-heading">
            <strong>ROUND {{ game.round }}</strong>
            <span>{{ activeParty?.name || game.activeTeam }} · {{ game.activeTeam }}</span>
          </div>
          <div ref="mapStage" class="map-stage play-map-stage" :class="{ 'move-mode': movementMode }"
            @pointerdown="onMapPointerDown" @pointermove="onMapPointerMove"
            @pointerup="onMapPointerUp" @pointercancel="onMapPointerUp"
            @wheel.prevent="onMapWheel" @scroll="resetMapStageScroll" @click="selectDestination">
            <div ref="mapWorld" class="game-map-world play-map-world" :class="{ gesturing: mapGesturing }" :style="playMapWorldStyle">
              <img src="/map-assets/middle-earth/map.webp" alt="Campaign map of Middle-earth" draggable="false" />
              <img v-for="tile in hdTiles" :key="tile.key" class="map-hd-tile" :src="tile.src" :style="tile.style"
                alt="" draggable="false" decoding="async" />
              <span v-for="place in mapPlaces.filter(item => item.tier === 0)" :key="place.id" class="region-label"
                :style="{ left: `${place.x}%`, top: `${place.y}%` }">{{ place.name }}</span>
              <span v-for="place in visibleDetailPlaces" :key="`detail:${place.id}`" class="detail-place-label"
                :class="{ landmark: place.tier >= 2 }"
                :style="{ left: `${place.x}%`, top: `${place.y}%` }">{{ place.name }}</span>
              <button v-for="site in game.beacons" :key="site.name" class="pyre" type="button" :data-marker="`beacon:${site.name}`"
                :style="{left:site.x+'%',top:site.y+'%'}" :class="{lit:site.owner,dark:site.owner && site.owner!=='Free Peoples'}"
                :title="site.name+' · '+(site.owner || 'Unlit beacon')" :aria-label="site.name+' · '+(site.owner || 'Unlit beacon')"
                :disabled="!!site.owner || !canMove" @click.stop="aimBeacon(site)">
                <svg viewBox="0 0 24 32" aria-hidden="true">
                  <path d="M8 19h8l3 11H5zM3 16h18l-5 5H8z"/>
                  <path class="fire" d="M12 16C2 15 8 7 8 7l2 4Q14 7 12 1Q22 11 16 15Z"/>
                </svg>
              </button>
              <svg v-if="mapWays.length" class="map-ways" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <g v-for="way in mapWays" :key="way.name" :class="`way-${way.kind}`">
                  <polyline class="way-edge" :points="svgPoints(way.points)" />
                  <polyline class="way-line" :points="svgPoints(way.points)" />
                </g>
              </svg>
              <svg v-if="movementMode && moveWays.length" class="move-ways" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <g v-for="way in [...moveWays].sort((a, b) => (a.way === movementPreview?.way) - (b.way === movementPreview?.way))" :key="way.way"
                  :class="[`way-${way.way}`, { chosen: way.way === movementPreview?.way }]">
                  <template v-if="!way.complete && way.wholePath && way.way === movementPreview?.way">
                    <polyline class="way-rest-edge" :points="svgPoints(way.wholePath)" />
                    <polyline class="way-rest" :points="svgPoints(way.wholePath)" />
                  </template>
                  <polyline class="way-edge" :points="svgPoints(wayTrack(way))" />
                  <polyline class="way-line" :points="svgPoints(wayTrack(way))" />
                </g>
              </svg>
              <span v-if="movementMode && movementPreview && movementPreview.complete === false" class="way-stop"
                :style="{ left: `${movementPreview.x}%`, top: `${movementPreview.y}%` }"></span>
              <svg v-if="routeLine" class="route-drag" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <line class="route-drag-edge" v-bind="routeLine" />
                <line class="route-drag-line" v-bind="routeLine" />
              </svg>
              <svg v-if="game.stop || movementPreview?.complete === false" class="travel-trails" viewBox="0 0 100 100" preserveAspectRatio="none" style="pointer-events:none">
                <template v-if="movementPreview?.complete === false">
                  <circle :cx="movementPreview.x" :cy="movementPreview.y" r=".7" fill="#fc4"/>
                  <circle :cx="movementPreview.wholePath.at(-1)[0]" :cy="movementPreview.wholePath.at(-1)[1]" r=".8" stroke="white" stroke-width=".2" fill="none"/>
                </template>
                <circle v-else :cx="game.stop.x" :cy="game.stop.y" r=".8" stroke="white" stroke-width=".2" fill="none"/>
              </svg>
              <svg v-if="travelTrails.length" class="travel-trails" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <g v-for="trail in travelTrails" :key="`trail:${trail.id}:${trail.start}`" :class="`trail-${trail.team}`" :opacity="trail.opacity">
                  <polyline class="trail-ghost" :points="svgPoints(trail.path)" />
                  <polyline class="trail-path" :points="svgPoints(trail.head.trail)" />
                </g>
              </svg>
              <template v-for="trail in travelTrails" :key="`trail-days:${trail.id}:${trail.start}`">
                <span v-for="(day, index) in trail.head.days" :key="index" class="trail-day" :class="`trail-${trail.team}`"
                  :style="{ left: `${day[0]}%`, top: `${day[1]}%`, opacity: trail.opacity }"></span>
              </template>
              <span v-for="trail in travelTrails" :key="`trail-start:${trail.id}:${trail.start}`" class="trail-origin"
                :class="`trail-${trail.team}`" :style="{ left: `${trail.from.x}%`, top: `${trail.from.y}%`, opacity: trail.opacity }"></span>
              <span v-for="marker in campaignMapMarkers" :key="marker.key" class="map-icon-marker"
                :class="[`map-icon-${marker.kind}`, { travelling: marker.travelling, selected: selectedMarkerId === marker.key, active: marker.kind === 'party' && marker.party.id === game.activeCharacter, own: marker.kind === 'party' && marker.party.id === game.ownCharacterId }]"
                :style="marker.style">
                <button v-if="marker.kind === 'party'" type="button" class="campaign-party-icon" :data-marker="marker.key"
                  :class="[partyClass(marker.party), { 'multi-initial': partyInitial(marker.party).length > 1 }]"
                  :aria-expanded="selectedMarkerId === marker.key"
                  :aria-label="`Show ${marker.party.name} information`" @click.stop="toggleMapMarker(marker)">
                  <img v-if="hasPortrait(marker.party.name)" class="portrait" :src="portraitUrl(marker.party.name)" alt="" @error="markPortraitMissing(marker.party.name)" /><template v-else>{{ partyInitial(marker.party) }}</template>
                </button>
                <button v-else-if="marker.kind === 'ring-site'" type="button" class="ring-site-icon" :data-marker="marker.key"
                  :aria-expanded="selectedMarkerId === marker.key"
                  aria-label="Show Mount Doom information" @click.stop="toggleMapMarker(marker)">
                  <span aria-hidden="true">⌁</span>
                </button>
                <button v-else type="button" class="stronghold-icon" :class="ownerClass(marker.city.owner)" :data-marker="marker.key"
                  :aria-expanded="selectedMarkerId === marker.key"
                  :aria-label="`Show ${marker.city.name} information, garrison ${garrison(marker.city).replace(' / ', ' of ')}`"
                  @click.stop="toggleMapMarker(marker)">
                  <svg viewBox="0 0 20 20" aria-hidden="true"><path class="keep" d="M2 19V8h3V5h2.5v3h2V3h1v5h2V5H15v3h3v11h-6v-4a2 2 0 0 0-4 0v4z" /></svg>
                  <span v-if="marker.city.initialUnits" class="garrison-pips" aria-hidden="true">
                    <i v-for="pip in Math.min(8, Math.max(marker.city.initialUnits, marker.city.units ?? 0))" :key="pip" :class="{ lost: pip > (marker.city.units ?? 0) }"></i>
                  </span>
                </button>
                <div v-if="selectedMarkerId === marker.key" class="map-marker-info">
                  <template v-if="marker.kind === 'party'">
                    <strong>{{ marker.party.name }}</strong>
                    <span>{{ marker.party.army }} · {{ marker.party.units === null ? 'Hidden' : `${marker.party.units}/${marker.party.capacity ?? marker.party.initialUnits}` }} units</span>
                    <button v-if="canAttackMarker(marker)" type="button" class="marker-battle-button" @click.stop="attack(marker.party.id)">
                      {{ risk ? `Attack · ${attackChance({ id: marker.party.id, kind: 'party' })}` : 'Resolve battle' }}
                    </button>
                  </template>
                  <template v-else-if="marker.kind === 'ring-site'">
                    <strong>Mount Doom</strong>
                    <span>The Ring can be destroyed here.</span>
                  </template>
                  <template v-else>
                    <strong>{{ marker.city.name }}</strong>
                    <span>Controlled by {{ marker.city.owner }}</span>
                    <span>Garrison {{ garrison(marker.city) }}</span>
                    <button v-if="canAttackMarker(marker)" type="button" class="marker-battle-button" @click.stop="attack(marker.city.id)">
                      {{ risk ? `Attack · ${attackChance({ id: marker.city.id, kind: 'city' })}` : 'Attack stronghold' }}
                    </button>
                  </template>
                </div>
              </span>
              <span v-if="destination" class="destination-marker" :style="{ left: `${destination.x}%`, top: `${destination.y}%` }"></span>
            </div>
            <div class="map-zoom-controls" role="group" aria-label="Map zoom controls" @click.stop>
              <button type="button" aria-label="Zoom in" :disabled="mapZoom >= 4" @click="changeMapZoom(0.25)">+</button>
              <span>{{ Math.round(mapZoom * 100) }}%</span>
              <button type="button" aria-label="Zoom out" :disabled="mapZoom <= 1" @click="changeMapZoom(-0.25)">−</button>
              <button type="button" aria-label="Reset map view" @click="resetMapView">Reset</button>
              <button v-if="ownParty?.x !== null && ownParty?.x !== undefined" type="button" class="map-locate"
                aria-label="Center on my party" title="Center on my party" @click="centerOnOwnParty">◎</button>
              <button v-if="!tvMode" type="button" class="map-follow" :aria-pressed="following"
                :title="following ? 'Following each turn: tap to stop' : 'Follow each turn'" @click="toggleFollow">{{ following ? 'Following' : 'Follow' }}</button>
            </div>
            <div v-if="movementMode" class="map-instruction">Drag your icon or tap the map</div>
            <span class="map-scale-chip">Map scale · {{ game.mapWidthMiles.toLocaleString() }} mi</span>
            <section v-if="awayRecap && currentView !== 'host'" class="away-recap" aria-label="While you were away" @click.stop @pointerdown.stop @wheel.stop>
              <header><strong>While you were away</strong><button type="button" aria-label="Dismiss" @click="awayRecap = null">×</button></header>
              <p v-if="awayRecap.summary" class="away-summary">{{ awayRecap.summary }}</p>
              <p v-if="awayRecap.hidden" class="away-more">{{ awayRecap.hidden }} earlier {{ awayRecap.hidden === 1 ? 'event' : 'events' }} in the log</p>
              <div v-for="(group, groupIndex) in awayRecap.groups" :key="groupIndex" class="away-group">
                <h3 v-if="group.round">Round {{ group.round }}</h3>
                <ul>
                  <li v-for="(entry, index) in group.entries" :key="index" :class="`away-${entry.kind}`">
                    <span class="away-icon" aria-hidden="true">{{ entry.icon }}</span>
                    <span class="away-text">
                      <b v-if="entry.who">{{ entry.who }}</b> {{ entry.what }}
                      <small v-if="entry.detail">{{ entry.detail }}</small>
                    </span>
                  </li>
                </ul>
              </div>
              <button class="gold-button" type="button" @click="awayRecap = null">Your turn</button>
            </section>
          </div>
          <div class="mobile-dock" aria-label="Your turn">
            <div class="dock-status">
              <template v-if="ownParty">
                <strong>{{ ownParty.name }}</strong>
                <span>{{ ownParty.units }}/{{ ownParty.capacity ?? ownParty.initialUnits }} units · {{ ownParty.movementRemaining.toFixed(1) }} mv</span>
              </template>
              <strong v-else>Round {{ game.round }}</strong>
              <span class="dock-turn" :class="{ mine: isMyTurn }">
                {{ game.winner ? `${game.winner} win` : isMyTurn ? 'Your turn' : ownParty && !ownParty.alive ? 'Defeated' : `${activeParty?.name || 'Next'}'s turn` }}
              </span>
              <button type="button" class="dock-details" :aria-expanded="mobileDetailsOpen"
                @click="mobileDetailsOpen = !mobileDetailsOpen">{{ mobileDetailsOpen ? 'Close' : 'Details' }}</button>
            </div>
            <div v-if="burden" class="dock-burden" :class="`eye-${burden.level}`">
              <span>Ring's burden {{ burden.value }}/{{ burden.max }}</span>
              <div class="burden-track" aria-hidden="true"><i v-for="n in burden.max" :key="n" :class="burdenPipClass(n)"></i></div>
            </div>
            <p v-if="ownParty?.id === 'frodo' && game.ringHolder === 'frodo' && !atMountDoom && milesFromMountDoom !== null" class="dock-hint">
              Mount Doom · about {{ Math.round(milesFromMountDoom) }} miles away
            </p>
            <div v-if="isMyTurn && !game.winner && movementMode && moveWays.length > 1" class="way-picker" role="group" aria-label="How to travel">
              <button v-for="way in moveWays" :key="way.way" type="button" :class="`way-${way.way}`"
                :aria-pressed="way.way === movementPreview?.way" @click="movementPreview = way">
                <b>{{ way.name }}</b><span>{{ wayNote(way) }}</span>
              </button>
            </div>
            <BeaconOrders v-if="game.beacons?.length && isMyTurn && !ownTrouble && !ownParty.attacked && !movementMode"
              :game="game" :party="ownParty" :can-move="canMove" :busy="isSubmitting" @order="issueOrder" @target="aimBeacon" />
            <PressCard v-if="pressing" :press="pressing" :busy="isSubmitting" standalone @press="pressAttack" @stop="stopAttack" />
            <template v-if="canReinforce">
              <button type="button" class="gold-button" :disabled="isSubmitting" @click="reinforcing = !reinforcing">
                {{ reinforcing ? 'Cancel reinforcement' : 'Reinforce ' + game.reinforce.castle }}
              </button>
              <HoldCard v-if="reinforcing" reinforce :hold="game.reinforce" :busy="isSubmitting"
                @leave="units => submitAction('reinforce', { characterId: ownParty.id, units })" />
            </template>
            <HoldCard v-if="holding" :hold="holding" :busy="isSubmitting" @leave="leaveGarrison" />
            <TroubleCard v-if="ownTrouble" :trouble="ownTrouble" :busy="isSubmitting" @answer="answerTrouble" />
            <div v-else-if="isMyTurn && !game.winner" class="dock-actions">
              <template v-if="movementMode">
                <button class="gold-button" type="button"
                  :disabled="!movementPreview || movementPreview.remaining < -0.0001 || isSubmitting" @click="confirmMove">{{ movementPreview?.complete === false ? 'March partway' : movementPreview
                    ? `Confirm · ${movementPreview.miles.toFixed(0)} mi · ${movementPreview.movementPoints.toFixed(1)} pts`
                    : movementPreviewLoading ? 'Calculating…' : 'Drag or tap where to go' }}
                </button>
                <button class="action-button" type="button" @click="cancelMove">Cancel</button>
              </template>
              <template v-else>
                <button v-if="canMove" class="gold-button" type="button" :disabled="isSubmitting" @click="startMove">➜ Move</button>
                <template v-if="!ownParty.attacked && !game.forced">
                  <button v-for="target in contactTargets" :key="target.id" class="action-button dock-attack" type="button"
                    :disabled="isSubmitting" @click="attack(target.id)">⚔ {{ target.name }}<small v-if="risk"> · {{ attackChance(target) }}</small></button>
                </template>
                <button v-if="canDestroyRing" class="action-button danger-button" type="button"
                  :disabled="isSubmitting" @click="destroyRing">Destroy the Ring</button>
                <button v-if="canUseAbility && !ownAbility.readied" class="action-button hero-button" type="button"
                  :disabled="isSubmitting" @click="useAbility">✦ {{ ownAbility.title }}</button>
                <button v-if="canWearRing" class="action-button ring-button" type="button"
                  :disabled="isSubmitting" @click="wearRing">💍 Ring +{{ ringCost }}</button>
                <button v-if="canRest" class="action-button" type="button"
                  :disabled="isSubmitting" @click="restRing">Rest −2</button>
                <button class="action-button" type="button" :disabled="isSubmitting" @click="endTurn">{{ endTurnLabel }}</button>
              </template>
            </div>
          </div>
        </section>
        <aside v-if="mobileDetailsOpen" class="mobile-sheet" aria-label="Campaign details">
          <template v-if="ownParty">
            <p class="eyebrow">{{ ownParty.team }} · {{ ownParty.army }}</p>
            <dl class="character-stats">
              <div><dt>POSITION</dt><dd>{{ positionLabel }}</dd></div>
              <div><dt>MOVEMENT</dt><dd>{{ ownParty.movementRemaining.toFixed(1) }} / {{ ownParty.movementMax }}</dd></div>
              <div><dt>ATTACK</dt><dd>{{ attackDice(ownParty) }} {{ attackDice(ownParty) === 1 ? 'die' : 'dice' }}</dd></div>
              <div><dt>DEFENSE</dt><dd>{{ defenseDice(ownParty) }} {{ defenseDice(ownParty) === 1 ? 'die' : 'dice' }}</dd></div>
              <div v-if="['frodo', 'sauron'].includes(ownParty.id)"><dt>RING</dt><dd>{{ game.ringHolder === 'frodo' ? `With ${ringBearerName}` : game.ringHolder === 'destroyed' ? 'Destroyed' : 'Captured by Sauron' }}</dd></div>
            </dl>
            <div v-if="ownAbility" class="sheet-section">
              <p class="eyebrow">HERO ABILITY · {{ abilityStatus(ownAbility).toUpperCase() }}</p>
              <p class="sheet-ability"><b>{{ ownAbility.title }}.</b> {{ ownAbility.text }}</p>
            </div>
            <div v-if="movementPreview" class="sheet-section">
              <p class="eyebrow">MOVE COST</p>
              <p v-for="segment in movementPreview.segments" :key="`${segment.terrain}-${segment.miles}`">
                {{ segment.terrain }} · {{ segment.miles.toFixed(1) }} mi · {{ segment.movementPoints.toFixed(1) }} pts
              </p>
              <p v-if="movementPreview.riverCrossings">{{ movementPreview.riverCrossings }} river crossing{{ movementPreview.riverCrossings === 1 ? '' : 's' }} (+1 pt each)</p>
            </div>
          </template>
          <div class="sheet-section">
            <p class="eyebrow">STRONGHOLDS</p>
            <p v-for="city in game.objectives" :key="city.id"><span>{{ city.name }} · {{ garrison(city) }}</span><small :class="ownerClass(city.owner)">{{ city.owner }}</small></p>
          </div>
          <div class="sheet-section">
            <p class="eyebrow">PARTIES</p>
            <p v-for="party in game.parties" :key="party.id" :class="{ active: party.id === game.activeCharacter }">
              <span>{{ party.name }}</span><small>{{ party.units === null ? 'Hidden' : party.alive ? `${party.units}/${party.capacity ?? party.initialUnits}` : 'Fallen' }}</small>
            </p>
          </div>
          <div class="sheet-section">
            <p class="eyebrow">RECENT EVENTS</p>
            <p v-for="(event, index) in game.events.slice(-5).reverse()" :key="`${index}-${event}`" class="sheet-event">{{ event }}</p>
          </div>
        </aside>
        <aside v-if="currentView === 'character'" class="character-sidebar">
          <button class="back-link" type="button" @click="currentView = 'campaign'">← Shared campaign</button>
          <template v-if="ownParty">
            <img v-if="hasPortrait(ownParty.name)" class="character-portrait" :src="portraitUrl(ownParty.name)"
              :alt="ownParty.name" @error="markPortraitMissing(ownParty.name)" />
            <p class="eyebrow">{{ ownParty.team }}</p>
            <h1>{{ ownParty.name }}</h1>
            <p class="active-party-label">{{ ownParty.army }} · {{ ownParty.units }}/{{ ownParty.capacity ?? ownParty.initialUnits }} units</p>
            <BeaconOrders v-if="game.beacons?.length && isMyTurn && !ownTrouble && !ownParty.attacked && !movementMode"
              :game="game" :party="ownParty" :can-move="canMove" :busy="isSubmitting" @order="issueOrder" @target="aimBeacon" />
            <dl class="character-stats">
              <div><dt>POSITION</dt><dd>{{ positionLabel }}</dd></div>
              <div><dt>MOVEMENT</dt><dd>{{ ownParty.movementRemaining.toFixed(1) }} / {{ ownParty.movementMax }} points</dd></div>
              <div><dt>ATTACK</dt><dd>{{ attackDice(ownParty) }} {{ attackDice(ownParty) === 1 ? 'die' : 'dice' }}{{ ownParty.attackBoost ? ` (+${ownParty.attackBoost} ${risk ? 'on the highest' : 'each'})` : '' }}</dd></div>
              <div><dt>DEFENSE</dt><dd>{{ defenseDice(ownParty) }} {{ defenseDice(ownParty) === 1 ? 'die' : 'dice' }}</dd></div>
              <div v-if="['frodo', 'sauron'].includes(ownParty.id)"><dt>RING</dt><dd>{{ game.ringHolder === 'frodo' ? `With ${ringBearerName}` : game.ringHolder === 'destroyed' ? 'Destroyed' : 'Captured by Sauron' }}</dd></div>
            </dl>
            <section v-if="ownAbility" class="hero-panel" :class="{ readied: ownAbility.readied, spent: ownAbility.used && !ownAbility.readied }" aria-label="Hero ability">
              <p class="attack-title">HERO ABILITY <span>{{ abilityStatus(ownAbility) }}</span></p>
              <strong>✦ {{ ownAbility.title }}</strong>
              <p>{{ ownAbility.text }}</p>
              <button v-if="ownAbility.active && !ownAbility.used" class="action-button hero-button" type="button"
                :disabled="isSubmitting || !canUseAbility" @click="useAbility">Use {{ ownAbility.title }}</button>
            </section>
            <section v-if="ownParty.id === 'frodo' && game.ringHolder === 'frodo'" class="ring-panel" :class="burden && `eye-${burden.level}`" aria-label="The Ring">
              <p class="attack-title">THE RING <span v-if="burden">Burden {{ burden.value }} / {{ burden.max }}</span></p>
              <template v-if="burden">
                <div class="burden-track" aria-hidden="true"><i v-for="n in burden.max" :key="n" :class="burdenPipClass(n)"></i></div>
                <p class="burden-label">{{ burden.label }}{{ ownParty.ringWorn ? ' · You wear the Ring: hidden until the round ends' : '' }}</p>
              </template>
              <div class="ring-buttons">
                <button class="action-button ring-button" type="button" :disabled="isSubmitting || !canWearRing"
                  title="Hidden from the enemy until the round ends" @click="wearRing">💍 Put on the Ring · +{{ ringCost }}</button>
                <button class="action-button" type="button" :disabled="isSubmitting || !canRest"
                  title="Spend the whole turn on a Free Peoples stronghold" @click="restRing">Rest · −2</button>
              </div>
              <p class="ring-panel-hint">
                <template v-if="atMountDoom">
                  {{ isMyTurn
                    ? `${ownParty.name} can destroy the Ring now. Each opponent on Mount Doom first fights ${ownParty.name} ${risk ? 'one clash' : 'once'}.`
                    : `The Ring action is available on ${ownParty.name}’s turn.` }}
                </template>
                <template v-else>
                  Move {{ ownParty.name }} onto Mount Doom (the ⌁ marker) to unlock the Ring action<template
                    v-if="milesFromMountDoom !== null"> · about {{ Math.round(milesFromMountDoom) }} miles away</template>.
                </template>
              </p>
              <button class="action-button danger-button" type="button"
                :disabled="isSubmitting || !canDestroyRing" @click="destroyRing">🔥　Destroy the Ring</button>
            </section>
            <PressCard v-if="pressing" :press="pressing" :busy="isSubmitting" standalone @press="pressAttack" @stop="stopAttack" />
            <template v-if="canReinforce">
              <button type="button" class="gold-button" :disabled="isSubmitting" @click="reinforcing = !reinforcing">
                {{ reinforcing ? 'Cancel reinforcement' : 'Reinforce ' + game.reinforce.castle }}
              </button>
              <HoldCard v-if="reinforcing" reinforce :hold="game.reinforce" :busy="isSubmitting"
                @leave="units => submitAction('reinforce', { characterId: ownParty.id, units })" />
            </template>
            <HoldCard v-if="holding" :hold="holding" :busy="isSubmitting" @leave="leaveGarrison" />
            <TroubleCard v-if="ownTrouble" :trouble="ownTrouble" :busy="isSubmitting" @answer="answerTrouble" />
            <div v-else-if="isMyTurn" class="character-actions">
              <div v-if="movementMode && moveWays.length > 1" class="way-picker" role="group" aria-label="How to travel">
                <button v-for="way in moveWays" :key="way.way" type="button" :class="`way-${way.way}`"
                  :aria-pressed="way.way === movementPreview?.way" @click="movementPreview = way">
                  <b>{{ way.name }}</b><span>{{ wayNote(way) }}</span>
                </button>
              </div>
              <button v-if="!movementMode" class="gold-button" type="button" :disabled="!canMove || isSubmitting" @click="startMove">➜　Move</button>
              <template v-else>
                <button class="gold-button" type="button"
                  :disabled="!movementPreview || movementPreview.remaining < -0.0001 || isSubmitting" @click="confirmMove">{{ movementPreview?.complete === false ? 'March partway' : movementPreview ? `✓　Confirm move · ${movementPreview.movementPoints.toFixed(1)} pts`
                    : movementPreviewLoading ? 'Calculating…' : 'Drag your icon or click the map' }}
                </button>
                <button class="action-button" type="button" @click="cancelMove">Cancel move</button>
              </template>
              <div v-if="movementPreview" class="move-preview">
                <strong>{{ movementPreview.miles.toFixed(1) }} map miles</strong>
                <span>Cost {{ movementPreview.movementPoints.toFixed(1) }} points · {{ movementPreview.remaining.toFixed(1) }} left</span>
                <span v-for="segment in movementPreview.segments" :key="`${segment.terrain}-${segment.miles}`">
                  {{ segment.terrain }} · {{ segment.miles.toFixed(1) }} mi · {{ segment.movementPoints.toFixed(1) }} pts
                </span>
                <span v-if="movementPreview.riverCrossings">
                  {{ movementPreview.riverCrossings }} river crossing{{ movementPreview.riverCrossings === 1 ? '' : 's' }} ·
                  {{ movementPreview.riverCrossings }} extra point{{ movementPreview.riverCrossings === 1 ? '' : 's' }}
                </span>
                <span v-if="movementPreview.remaining < -0.0001" class="move-preview-over">Too far: pick a closer destination.</span>
              </div>
              <p v-else-if="movementPreviewLoading" class="move-preview-loading">Calculating terrain costs…</p>
              <section v-if="contactTargets.length" class="battle-panel" aria-label="Battle actions">
                <p class="attack-title">BATTLE · DIRECT CONTACT</p>
                <p v-if="risk" class="battle-explainer">
                  You roll up to three dice, one per unit, and they roll up to two. Highest meets highest: each lower die loses a unit,
                  and ties go to the defender. Press on until a clash goes against you. One attack per turn.
                </p>
                <p v-else class="battle-explainer">
                  Each side rolls one die per unit; a leader alone, or a stronghold with no garrison, rolls one.
                  The higher total wins and ties go to the defender. The loser loses one unit; with none left, the leader falls
                  or the stronghold is captured. One attack per turn. Pick a tactic first.
                </p>
                <TacticPicker v-if="!pressing" v-model="tactic" :risk="risk" :against-walls="contactTargets.every(target => target.kind === 'city')" :ally-near="allyNear" />
                <button v-for="target in contactTargets" :key="target.id" class="battle-button" type="button"
                  :disabled="ownParty.attacked || game.forced || isSubmitting" @click="attack(target.id)">
                  <strong>⚔ {{ targetTactic(target) !== 'assault' ? `${tactics[targetTactic(target)]}: ` : '' }}{{ risk ? `Attack ${target.name}` : target.kind === 'city' ? 'Attack stronghold' : 'Resolve battle' }}</strong>
                  <span>{{ attackDetail(target) }}</span>
                </button>
              </section>
              <p v-else-if="!holding" class="battle-hint">To battle, move onto an enemy party or stronghold. Then resolve the attack here.</p>
              <p v-if="game.regroup" class="battle-hint">Your army can regroup: end your turn here without attacking.</p>
              <button class="action-button" type="button" :disabled="isSubmitting" @click="endTurn">Ⅱ　{{ endTurnLabel }}</button>
            </div>
            <p v-else class="turn-notice">{{ ownParty.alive ? `Waiting for ${activeParty?.name || game.activeTeam}'s turn.` : 'This character has been defeated.' }}</p>
            <p v-if="ownParty.id === 'frodo'" class="ring-warning">If {{ ownParty.name }} falls in battle, Sauron captures the Ring. The Hobbits take losses first{{ risk ? ', and the attack that takes the last of them can’t also kill ' + ownParty.name : '' }}.</p>
          </template>
        </aside>
      </section>
      <nav v-if="!isHost" class="player-bottom-nav" aria-label="Campaign views">
        <button type="button" :class="{ selected: currentView === 'campaign' }" @click="currentView = 'campaign'">Campaign</button>
        <button type="button" :class="{ selected: currentView === 'character' }" @click="currentView = 'character'">My character</button>
      </nav>
    </template>
  </main>
</template>

<style scoped>
.game-app {
  --ink: #e8eceb;
  --muted: #9ba6a0;
  --panel: #132127;
  --panel-raised: #192b30;
  --line: #33464a;
  --gold: #d6b66f;
  --green: #64a48d;
  --red: #a85b4b;
  height: 100dvh;
  min-height: 540px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: var(--ink);
  background: #101b20;
  font: 13px 'DM Sans', sans-serif;
}
.game-app * { box-sizing: border-box; }
.game-topbar {
  min-height: 60px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 22px;
  padding: 0 20px;
  border-bottom: 1px solid #29383d;
  background: #111d22;
  z-index: 4;
}
.game-brand { display: flex; align-items: center; gap: 10px; color: inherit; text-decoration: none; }
.game-brand-mark { width: 35px; height: 35px; display: grid; place-items: center; border: 1px solid #a68b57; color: var(--gold); font: 700 24px 'Barlow Condensed', sans-serif; }
.game-brand strong { display: block; font: 700 16px 'Barlow Condensed', sans-serif; letter-spacing: 1.5px; }
.game-brand small { display: block; margin-top: 2px; color: #8d9994; font-size: 8px; letter-spacing: 1.5px; }
.game-topbar-title { flex: 1; padding-left: 20px; border-left: 1px solid #324248; color: var(--gold); font-size: 10px; font-weight: 700; letter-spacing: 1.7px; }
.game-topbar-actions { display: flex; align-items: center; gap: 16px; }
.game-view-switcher { display: flex; gap: 4px; padding: 3px; border: 1px solid #34494a; border-radius: 6px; background: #0e1a1f; }
.game-view-switcher button { min-height: 28px; padding: 0 9px; border: 0; border-radius: 4px; background: transparent; color: #aab8ad; font: 600 10px 'DM Sans',sans-serif; cursor: pointer; }
.game-view-switcher button.selected { background: #34443c; color: #e2d096; }
.game-status { display: flex; align-items: center; gap: 8px; color: #aab8ad; font-size: 9px; font-weight: 700; letter-spacing: 1.3px; white-space: nowrap; }
.game-status i,.seat-status i { width: 8px; height: 8px; display: inline-block; border-radius: 50%; background: #687678; }
.game-status i { background: #8bb895; }
.map-editor-link { border: 0; background: transparent; color: #a3b0aa; font: inherit; font-size: 10px; cursor: pointer; }
.game-message { position: relative; z-index: 3; display: flex; justify-content: space-between; padding: 10px 16px; font-size: 12px; }
.game-message button { border: 0; background: transparent; color: inherit; font-size: 18px; cursor: pointer; }
.error-message { border-bottom: 1px solid #a75f50; background: #3c2523; color: #f0c4b8; }
.notice-message { border-bottom: 1px solid #647a62; background: #26342a; color: #d6dfbb; }
.victory-banner { padding: 11px 16px; border-bottom: 1px solid #b2944e; background: #3b3424; color: #f1df9c; font-weight: 700; text-align: center; }
.eyebrow,.setup-label,.welcome-card label,.invite-panel label { display: block; color: #aeb8a9; font-size: 9px; font-weight: 700; letter-spacing: 1.5px; }
.game-app h1 { margin: 8px 0; color: #f2efe4; font: 600 26px/1.1 'Barlow Condensed', sans-serif; }
.muted-copy { color: var(--muted); font-size: 11px; line-height: 1.55; }
.welcome-screen { flex: 1; min-height: 0; overflow-y: auto; display: grid; place-items: safe center; padding: 24px 16px; background: linear-gradient(#101b20b8,#101b20d9), url('/map-assets/middle-earth/map.webp') center / cover; }
.thrones-link { width: 100%; margin-top: 16px; display: grid; gap: 3px; padding: 11px 14px; border: 1px solid #7a3a2e; border-radius: 10px; background: linear-gradient(90deg, #2a1417, #1b1a1f); color: #f2dfb4; text-align: left; cursor: pointer; font: inherit; }
.thrones-link strong { font: 600 15px 'Cinzel', 'Barlow Condensed', serif; letter-spacing: 1px; }
.thrones-link small { color: #c7a98d; font-size: 11px; }
.thrones-link:hover { border-color: #c79a4c; }
.welcome-card { width: min(100%, 560px); padding: 32px clamp(22px, 6vw, 78px) 25px; border: 1px solid #927743; border-radius: 17px; background: #142329ec; box-shadow: 0 24px 70px #080f13aa; text-align: center; }
.ring-emblem { width: 48px; height: 48px; display: grid; place-items: center; margin: 0 auto 10px; border: 1px solid var(--gold); border-radius: 50%; }
.ring-emblem span { width: 16px; height: 16px; border: 4px solid var(--gold); border-radius: 50%; box-shadow: 0 0 9px #d6b66f77; }
.welcome-card .eyebrow { margin: 0; color: #b7a56c; }
.welcome-card h1 { margin: 5px 0; color: #e6c982; font: 700 31px 'Barlow Condensed', sans-serif; letter-spacing: 1.1px; text-transform: uppercase; }
.welcome-subtitle { margin: 0 0 22px; color: #b6c0b9; font: 16px Georgia, serif; }
.saved-sessions { display: grid; gap: 7px; margin-top: 20px; text-align: left; }
.saved-sessions>.eyebrow { margin: 0 0 2px; color: #d6b66f; }
.saved-session-button { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 42px; padding: 8px 11px; border: 1px solid #405954; border-radius: 6px; background: #17292c; color: #e2e8de; text-align: left; cursor: pointer; }
.recent-games { margin: 0 0 20px; }
.recent-games .saved-session-button { text-decoration: none; }
.recent-games small { font-size: 12px; }
.saved-session-button:disabled { opacity: .55; cursor: wait; }
.saved-session-button small { color: #aab8ad; font-size: 9px; }
.saved-session-row { display: grid; grid-template-columns: 1fr auto; gap: 6px; }
.saved-session-forget { min-height: 42px; padding: 0 10px; border: 1px solid #405954; border-radius: 6px; background: transparent; color: #aab8ad; font-size: 10px; cursor: pointer; }
.saved-session-forget:hover { color: #e2e8de; border-color: #6b8580; }
.saved-session-forget:disabled { opacity: .55; cursor: wait; }
.join-form { display: grid; gap: 9px; text-align: left; }
.join-form input,.host-sidebar input,.seat-card input { width: 100%; height: 48px; padding: 0 14px; border: 1px solid #496367; border-radius: 7px; outline: none; background: #0d191e; color: #e9ece5; font: inherit; font-size: 14px; }
.join-form input:focus,.host-sidebar input:focus,.seat-card input:focus { border-color: #b4995d; }
.gold-button { min-height: 45px; border: 1px solid #e4c78c; border-radius: 8px; background: linear-gradient(#e9c980,#aa793c); color: #1d211e; font: 700 13px 'DM Sans',sans-serif; cursor: pointer; }
.gold-button:hover:not(:disabled) { filter: brightness(1.08); }
.gold-button:disabled { opacity: .48; cursor: not-allowed; }
.welcome-divider { display: flex; align-items: center; gap: 12px; margin: 18px 0; color: #94a49a; font-size: 10px; }
.welcome-divider::before,.welcome-divider::after { height: 1px; flex: 1; content: ''; background: #35474a; }
.text-button { border: 0; background: transparent; color: #d9b866; font: 700 12px 'DM Sans',sans-serif; cursor: pointer; }
.welcome-footnote { margin: 13px 0 0; color: #99a59e; font-size: 10px; }
.host-layout { flex: 1; min-height: 0; display: flex; }
.host-sidebar { width: 350px; flex: none; overflow-y: auto; padding: 23px 20px 16px; border-right: 1px solid #2c3b3e; background: #142127; }
.host-sidebar h1 { margin-bottom: 4px; font-size: 29px; }
.host-sidebar .muted-copy { margin: 0 0 22px; }
.setup-label { margin: 15px 0 7px; }
.host-sidebar input { height: 39px; border-radius: 5px; font-size: 12px; }
.scale-input { display: flex; align-items: center; gap: 10px; }
.scale-input input { width: 115px; }
.scale-input span,.scale-help { color: #97a69f; font-size: 10px; }
.scale-help { margin: 7px 0 15px; line-height: 1.5; }
.roster-group { margin-top: 13px; overflow: hidden; border: 1px solid #35675c; border-radius: 8px; background: #10251f; }
.roster-group h2,.lobby-team h2,.seat-list h2 { margin: 0; padding: 11px 13px; font-size: 10px; letter-spacing: 1px; }
.free-group h2,.free-group.seat-list h2 { background: #1b4037; color: #bfd6c9; }
.dark-group { border-color: #72443a; background: #2a201f; }
.dark-group h2 { background: #512e2a; color: #e2b9a2; }
.roster-row { min-height: 34px; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 5px 12px; }
.roster-row strong { color: #e4e6dc; font-size: 11px; }
.roster-row span { color: #9dada5; font-size: 9px; text-align: right; }
.host-summary { margin: 14px 0 10px; color: #b0bbb2; font-size: 10px; font-weight: 700; }
.create-game-button { width: 100%; }
.map-stage { position: relative; min-width: 0; overflow: hidden; background: #132128; }
.setup-map { flex: 1; display: grid; place-items: center; padding: 18px; }
.game-map-world { position: relative; width: min(100%, 1600px); aspect-ratio: 1774 / 887; }
.game-map-world>img { display: block; width: 100%; height: 100%; user-select: none; }
.map-icon-marker { position: absolute; z-index: 2; width: 0; height: 0; transform: translate(-50%,-50%) scale(var(--marker-scale, 1)); }
.map-icon-city { z-index: 1; }
.map-icon-marker.active { z-index: 4; }
.map-icon-marker.own { z-index: 3; }
.map-icon-marker.selected { z-index: 6; }
.map-icon-marker.travelling { z-index: 5; }
.travel-trails { position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.map-ways, .move-ways { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.map-ways polyline, .move-ways polyline { vector-effect: non-scaling-stroke; stroke-linecap: round; stroke-linejoin: round; fill: none; }
.way-road { --way: #ffd65c; } .way-river { --way: #86eaff; } .way-wilds { --way: #a9d18e; }
.map-ways { opacity: .38; transition: opacity .25s; }
.move-mode .map-ways { opacity: .75; }
.map-ways .way-edge { stroke: #1a0f06; stroke-width: 3.5; }
.map-ways .way-line { stroke: var(--way); stroke-width: 1.6; }
.move-ways { z-index: 1; }
.move-ways g { opacity: .5; }
.move-ways g.chosen { opacity: 1; }
.move-ways .way-edge { stroke: #0b0a0d; stroke-width: 6; }
.move-ways .way-line { stroke: var(--way); stroke-width: 3; }
.move-ways .chosen .way-edge { stroke-width: 8; }
.move-ways .chosen .way-line { stroke-width: 4; }
/* The rest of a road march that stops partway: where it goes on next turn. */
.move-ways .way-rest-edge { stroke: #0b0a0d; stroke-width: 6; stroke-dasharray: 5 6; opacity: .7; }
.move-ways .way-rest { stroke: var(--way); stroke-width: 3; stroke-dasharray: 5 6; }
/* The line from your party to the pointer while you drag a march. */
.route-drag { position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.route-drag line { vector-effect: non-scaling-stroke; stroke-linecap: round; }
.route-drag-edge { stroke: var(--cine-void); stroke-width: calc(7px * var(--marker-scale, 1)); }
.route-drag-line { stroke: var(--cine-gold-hi); stroke-width: calc(3px * var(--marker-scale, 1)); }
.way-stop { position: absolute; z-index: 2; width: 14px; height: 14px; border: 3px solid #fff; border-radius: 50%; background: #0b0a0d; transform: translate(-50%,-50%) scale(var(--marker-scale, 1)); pointer-events: none; }
.way-picker { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 6px; }
.way-picker button { min-height: 48px; padding: 7px 9px; border: 1px solid #5b4b33; border-left: 4px solid var(--way); border-radius: 6px; background: rgba(12,11,14,.85); color: #efe6d2; font-family: inherit; text-align: left; cursor: pointer; }
.way-picker button[aria-pressed="true"] { border-color: var(--way); background: rgba(70,56,32,.9); }
.way-picker b { display: block; font-size: 13px; }
.way-picker span { display: block; margin-top: 2px; color: #cfc4ab; font-size: 11.5px; line-height: 1.3; }
.character-actions .way-picker { grid-column: 1 / -1; }
.trail-day { position: absolute; z-index: 1; width: 6px; height: 6px; border-radius: 50%; background: #f2d578; box-shadow: 0 0 5px #f2d578; transform: translate(-50%,-50%) scale(var(--marker-scale, 1)); pointer-events: none; }
.trail-day.trail-dark { background: #e0583f; box-shadow: 0 0 5px #e0583f; }
.travel-trails polyline { vector-effect: non-scaling-stroke; stroke-linecap: round; fill: none; }
.travel-trails .trail-ghost { stroke: rgba(10,9,12,.55); stroke-width: 2; stroke-dasharray: 2 6; }
.travel-trails .trail-path { stroke-width: 3; stroke-dasharray: 9 6; filter: drop-shadow(0 0 3px rgba(0,0,0,.9)); }
.travel-trails .trail-free .trail-path { stroke: #f2d578; }
.travel-trails .trail-dark .trail-path { stroke: #e0583f; }
.trail-origin { position: absolute; z-index: 1; width: 10px; height: 10px; border: 2px solid #f2d578; border-radius: 50%; background: rgba(10,9,12,.7); transform: translate(-50%,-50%) scale(var(--marker-scale, 1)); pointer-events: none; }
.trail-origin.trail-dark { border-color: #e0583f; }
.host-party-pin,.campaign-party-icon,.objective-pin,.stronghold-icon { display: grid; place-items: center; padding: 0; cursor: pointer; }
.host-party-pin,.campaign-party-icon { width: 30px; height: 30px; border: 2px solid #e3d39e; border-radius: 50%; background: #428478; color: #fff4d0; box-shadow: 0 2px 6px #101c20; font: 700 11px 'DM Sans',sans-serif; }
.host-party-pin { width: 27px; height: 27px; }
.host-party-pin.dark,.campaign-party-icon.dark { background: #a45749; }
.campaign-party-icon.multi-initial { font-size: 9px; }
.ring-site-icon { width: 23px; height: 23px; display: grid; place-items: center; padding: 0; border: 2px solid #f3df9e; border-radius: 50%; background: #8c492f; color: #fff0b0; box-shadow: 0 0 0 3px #8c492f77,0 2px 6px #101c20; font: 700 17px Georgia,serif; cursor: pointer; }
.map-icon-ring-site { z-index: 2; }
.map-icon-marker.active .campaign-party-icon { outline: 2px solid #f3df9e; outline-offset: 3px; }
.map-icon-marker.own .campaign-party-icon { box-shadow: 0 0 0 5px #f4de7b4a,0 2px 7px #101b20; }
/* Strongholds: a small keep in team colors, with one pip per garrison unit underneath. */
.stronghold-icon { position: relative; width: 20px; height: 20px; border: 0; background: transparent; filter: drop-shadow(0 1px 2px #101b20); }
.stronghold-icon svg { width: 100%; height: 100%; display: block; overflow: visible; }
.stronghold-icon .keep { fill: #3f8a78; stroke: #f3e7c1; stroke-width: 1.4; stroke-linejoin: round; }
.stronghold-icon.dark .keep { fill: #a65949; }
.garrison-pips { position: absolute; top: 100%; left: 50%; display: flex; gap: 2px; margin-top: 1px; transform: translateX(-50%); pointer-events: none; }
.garrison-pips i { width: 4px; height: 4px; border-radius: 50%; background: #f3e7c1; box-shadow: 0 0 0 1px #101b20aa; }
.garrison-pips i.lost { background: transparent; box-shadow: inset 0 0 0 1px #f3e7c1, 0 0 0 1px #101b2066; }
.objective-pin { width: 18px; height: 18px; }
.map-icon-marker button:focus-visible { outline: 2px solid #fff0a7; outline-offset: 3px; }
.map-marker-info { position: absolute; top: 19px; left: 0; z-index: 1; display: grid; gap: 4px; min-width: max-content; max-width: 190px; padding: 7px 9px; border: 1px solid #697b6d; border-radius: 5px; background: #101b20f2; color: #e6ebdf; box-shadow: 0 3px 12px #080f13aa; transform: translateX(-50%); pointer-events: auto; }
.map-marker-info strong { font-size: 10px; }
.map-marker-info span { color: #afbeb3; font-size: 8px; white-space: normal; }
.marker-battle-button { min-height: 28px; padding: 4px 7px; border: 1px solid #a68b57; border-radius: 4px; background: #3a3222; color: #ead9a2; font: 600 9px 'DM Sans',sans-serif; cursor: pointer; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; clip-path: inset(50%); }
.seat-screen { flex: 1; min-height: 0; overflow-y: auto; display: grid; place-items: safe center; padding: 20px; }
.seat-card { width: min(100%, 940px); padding: clamp(20px,4vw,36px); border: 1px solid #445755; border-radius: 13px; background: #142329; }
.seat-card>.eyebrow,.seat-card>h1,.seat-card>.muted-copy { text-align: center; }
.seat-card>.eyebrow { color: #d6b66f; }
.seat-card>.muted-copy { max-width: 520px; margin: 0 auto 20px; }
.seat-card input { max-width: 330px; height: 42px; }
.seat-columns { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 14px; margin: 20px 0; }
.seat-list { overflow: hidden; border: 1px solid #35675c; border-radius: 8px; background: #10251f; }
.seat-option,.lobby-seat { width: 100%; min-height: 62px; display: flex; align-items: center; gap: 11px; padding: 9px 12px; border: 1px solid #326b5d; border-radius: 7px; background: #17292c; color: inherit; text-align: left; }
.seat-option { border-color: transparent; border-radius: 0; border-top-color: #254c43; cursor: pointer; }
.seat-option.chosen { background: #23453b; box-shadow: inset 0 0 0 1px #d4b366; }
.seat-option.unavailable { opacity: .55; cursor: not-allowed; }
.portrait { width: 100%; height: 100%; display: block; border-radius: 50%; object-fit: cover; }
.seat-avatar, .host-party-pin, .campaign-party-icon { overflow: hidden; }
.character-portrait { width: 96px; height: 96px; margin: 6px 0 4px; border: 2px solid #ba9d5a; border-radius: 50%; object-fit: cover; }
.seat-avatar { width: 34px; height: 34px; flex: none; display: grid; place-items: center; border: 1px solid #ba9d5a; border-radius: 50%; background: #33776f; color: #f4e3b5; font-weight: 700; }
.dark-group .seat-avatar,.lobby-team.dark-group .seat-avatar { background: #9d5548; }
.seat-details { min-width: 0; display: grid; gap: 5px; }
.seat-details strong { overflow: hidden; color: #e2e8de; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.seat-details small { color: #9aaba3; font-size: 9px; }
.seat-status { display: flex; align-items: center; gap: 7px; margin-left: auto; color: #aab7b0; font-size: 9px; text-align: right; }
.seat-status i.connected { background: #8fc69f; }
.seat-card>.gold-button { display: block; width: min(100%,400px); margin: 0 auto; }
.lobby-screen { flex: 1; min-height: 0; overflow-y: auto; padding: 16px clamp(14px,4vw,48px) 22px; text-align: center; background: linear-gradient(#0f1b20a8,#0f1b20db), url('/map-assets/middle-earth/map.webp') center / cover; }
.lobby-screen>h1 { margin: 4px 0 10px; text-align: center; font: 600 18px Georgia,serif; }
.invite-panel { min-height: 85px; display: grid; grid-template-columns: 1fr 1fr auto; margin: 0 auto 18px; border: 1px solid #3c5353; border-radius: 10px; background: #122126ec; text-align: left; }
.invite-panel>div { position: relative; display: grid; align-content: center; gap: 6px; padding: 12px 20px; }
.invite-panel>div+div { border-left: 1px solid #35494a; }
.invite-panel strong { color: #dfe5dc; font-size: 13px; }
.invite-panel .invite-code { color: #e2c36e; font-size: 24px; letter-spacing: 1px; }
.invite-panel button { position: absolute; right: 12px; padding: 7px 13px; border: 1px solid #4a6262; border-radius: 6px; background: #1b2a2e; color: #e5e9e2; cursor: pointer; }
.invite-panel small { position: absolute; right: 14px; top: 50%; color: #bac4bd; font-size: 10px; transform: translateY(-50%); }
.invite-panel .invite-qr { justify-items: center; gap: 4px; padding: 10px 14px; }
.invite-qr span { width: 112px; height: 112px; display: block; border-radius: 6px; overflow: hidden; }
.invite-qr span :deep(svg) { width: 100%; height: 100%; display: block; }
.invite-panel .invite-qr small { position: static; transform: none; }
.lobby-teams { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; text-align: left; }
.lobby-team { min-height: 290px; overflow: hidden; border: 1px solid #35675c; border-radius: 10px; background: #10251fe8; }
.lobby-team.dark-group { border-color: #72443a; background: #2a201fe8; }
.lobby-team h2 { padding: 13px 16px; }
.lobby-seat { min-height: 65px; width: calc(100% - 24px); margin: 9px 12px; padding: 8px 11px; }
.lobby-footnote,.lobby-hint { color: #b6c2b9; font-size: 10px; }
.start-campaign-button { width: min(100%,360px); min-height: 45px; margin-top: 3px; }
.lobby-hint { margin: 8px 0; }
.campaign-layout { flex: 1; min-height: 0; display: grid; grid-template-columns: 250px minmax(0,1fr); }
.campaign-sidebar { display: flex; flex-direction: column; gap: 12px; overflow-y: auto; padding: 19px 13px 12px; border-right: 1px solid #304145; background: #132127; }
/* Cards keep their full height (the sidebar scrolls) so no party or stronghold row is clipped. */
.campaign-sidebar > * { flex-shrink: 0; }
.campaign-sidebar h1 { margin: 1px 0 0; font-size: 28px; }
.active-party-label { margin: 0 0 2px; color: #afc0b4; font-size: 10px; }
.sidebar-card { overflow: hidden; border: 1px solid #35675c; border-radius: 8px; background: #11251f; }
.sidebar-card h2 { margin: 0; padding: 8px 10px; background: #1b4037; color: #c3d8cd; font-size: 9px; letter-spacing: 1px; }
.sidebar-card.dark-card { border-color: #72443a; background: #2a201f; }
.sidebar-card.dark-card h2 { background: #512e2a; color: #e2b9a2; }
.party-list-row { min-height: 30px; display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 5px 9px; color: #d1d9d2; font-size: 10px; }
.party-list-row.active { background: #3a4938; }
.party-list-row small { max-width: 65%; color: #9db0a4; font-size: 8px; text-align: right; }
.party-list-row small.free { color: #74b49f; }
.party-list-row small.dark { color: #d09076; }
.objective-list { border-color: #5a5d48; }
.objective-list h2 { background: #393b2f; color: #d1c997; }
.recent-events { margin-top: auto; color: #aebbb2; font-size: 9px; line-height: 1.4; }
.recent-events .eyebrow { margin-bottom: 6px; }
.recent-events p:not(.eyebrow) { margin: 3px 0; }
.game-map-panel { min-width: 0; display: flex; flex-direction: column; background: #131f24; }
.campaign-mobile-heading { display: none; }
/* The stage takes whatever height is left after the footer, Ring strip and last battle (which
   keep their size), and the map fits inside it by width and height, so nothing below it is
   ever pushed off a laptop screen. */
.play-map-stage { flex: 1; min-height: 0; overflow: hidden; container-type: size; display: grid; place-items: center; touch-action: none; user-select: none; }

.play-map-stage.move-mode { cursor: crosshair; }
.play-map-world { width: min(100cqw, 200cqh, 1600px); cursor: inherit; transform-origin: center; }
.play-map-world.gesturing { will-change: transform; }
.play-map-world img { pointer-events: none; }
.play-map-world > img.map-hd-tile { position: absolute; max-width: none; user-select: none; }
.map-zoom-controls { position: absolute; z-index: 8; top: 10px; right: 10px; display: grid; grid-template-columns: 38px 55px 38px; gap: 4px; padding: 5px; border: 1px solid #536464; border-radius: 7px; background: #101b20eF; box-shadow: 0 3px 12px #080f1399; }
.map-zoom-controls button { min-height: 34px; border: 1px solid #405456; border-radius: 4px; background: #1d2c30; color: #e6e9df; font: 700 17px 'DM Sans',sans-serif; cursor: pointer; }
.map-zoom-controls button:disabled { opacity: .45; cursor: not-allowed; }
.map-zoom-controls span { display: grid; place-items: center; color: #dbc783; font-size: 9px; font-weight: 700; }
.map-zoom-controls .map-follow[aria-pressed="true"] { border-color: #c9a45a; color: #f2d58b; }
.map-zoom-controls button[aria-label="Reset map view"], .map-zoom-controls .map-locate, .map-zoom-controls .map-follow { grid-column: 1 / -1; min-height: 27px; font-size: 9px; letter-spacing: 1px; }
.region-label { position: absolute; z-index: 0; transform: translate(-50%,-50%) scale(var(--marker-scale, 1)); color: #fff4d9; font: 700 clamp(10px,1.3vw,20px) 'Barlow Condensed',sans-serif; text-shadow: 0 1px 3px #111,1px 0 3px #111,-1px 0 3px #111; pointer-events: none; }
.detail-place-label { position: absolute; z-index: 1; padding: 1px 3px; border-radius: 3px; background: #101b20b8; color: #f3ead0; font: 600 clamp(7px,.65vw,10px) 'DM Sans',sans-serif; text-shadow: 0 1px 2px #101b20; transform: translate(-50%,-50%) scale(var(--marker-scale, 1)); white-space: nowrap; pointer-events: none; }
.detail-place-label.landmark { color: #d3ded5; font-size: clamp(6px,.55vw,8px); font-weight: 500; }
.destination-marker { position: absolute; z-index: 4; width: 18px; height: 18px; border: 3px solid #f2d578; border-radius: 50%; box-shadow: 0 0 0 4px #f2d57855; transform: translate(-50%,-50%) scale(var(--marker-scale, 1)); pointer-events: none; }
.map-locate { grid-column: 1 / -1; font-size: 15px !important; }
.mobile-dock, .mobile-sheet { display: none; }
.map-instruction { position: absolute; top: 12px; left: 50%; padding: 8px 12px; border: 1px solid #62765c; border-radius: 6px; background: #142229ed; color: #f1e4bb; font-size: 11px; transform: translateX(-50%); }
.battle-sides { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.battle-sides>div { display: grid; gap: 3px; }
.battle-sides>b { color: #7f8d86; font-weight: 600; }
.dice-row { display: flex; gap: 4px; }
.die { width: 22px; height: 22px; display: grid; place-items: center; border-radius: 5px; background: #e9dfc4; color: #2a2420; font: 700 12px 'DM Sans',sans-serif; font-style: normal; box-shadow: inset 0 -2px 0 #0002; }
.die.defender { background: #a85b4b; color: #fff3e6; }
.battle-outcome { color: #e0d6bd; }
.battle-overlay { position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; padding: 16px; background: #0b1316b3; }
.battle-card { width: min(520px, 100%); padding: 18px 20px; border: 1px solid #3a4f53; border-radius: 12px; background: #132127; color: #e8eceb; box-shadow: 0 12px 40px #000a; }
.battle-card-title { margin: 0 0 14px; color: var(--gold); font-size: 11px; font-weight: 700; letter-spacing: 1.5px; text-align: center; }
.battle-card-sides { display: grid; grid-template-columns: 1fr 36px 1fr; align-items: start; gap: 8px; }
.battle-card-side { display: grid; justify-items: center; gap: 3px; text-align: center; }
.battle-card-side strong { font-size: 16px; }
.battle-card-side small { color: #9ba6a0; font-size: 11px; }
.battle-card-army { margin: 4px 0 10px; color: #cdd6cf; font-size: 12px; }
.battle-card-vs { padding-top: 64px; color: #7f8d86; font-size: 12px; text-align: center; }
.battle-card-dice { display: flex; flex-wrap: wrap; justify-content: center; align-content: start; gap: 6px; max-width: 168px; min-height: 84px; }
.battle-card-total { margin-top: 8px; color: var(--gold); font-weight: 700; font-size: 15px; }
.battle-card-total.hidden { visibility: hidden; }
.battle-die { width: 36px; height: 36px; display: grid; place-items: center; border-radius: 9px; font: 700 21px 'DM Sans',sans-serif; font-style: normal; transition: transform .3s, opacity .4s, box-shadow .3s; }
.battle-die-attacker { background: #e9dfc4; color: #2a2420; }
.battle-die-defender { background: #a85b4b; color: #fff3e6; }
.battle-die.rolling { animation: battle-tumble .14s linear infinite; }
.battle-die.won { box-shadow: 0 0 0 3px var(--gold); transform: scale(1.06); }
.battle-die.lost { opacity: .35; transform: scale(.88); }
.battle-card-result { min-height: 20px; margin: 14px 0; color: #e0d6bd; font-size: 13px; text-align: center; }
.battle-card-actions { display: flex; gap: 10px; justify-content: center; }
.battle-card-actions button { width: auto; min-width: 140px; padding: 0 14px; }
@keyframes battle-tumble { 0% { transform: rotate(0) } 50% { transform: rotate(14deg) scale(1.06) } 100% { transform: rotate(-14deg) } }
@media (prefers-reduced-motion: reduce) { .battle-die.rolling { animation: none; } }
.rules-toggle { min-height: 26px; padding: 0 10px; border: 1px solid #3f5458; border-radius: 13px; background: transparent; color: #c9d2cb; font: 600 10px 'DM Sans',sans-serif; letter-spacing: .5px; cursor: pointer; }
.rules-toggle:hover, .rules-toggle[aria-expanded="true"] { border-color: var(--gold); color: var(--gold); }
.rules-backdrop { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; padding: 16px; background: rgba(6, 12, 15, .72); }
.rules-sheet { width: min(560px, 100%); max-height: min(86vh, 760px); overflow-y: auto; padding: 18px 22px 20px; border: 1px solid #4a5d55; border-radius: 12px; background: #142228; color: #d6ddd6; font-size: 13px; line-height: 1.5; box-shadow: 0 18px 50px rgba(0,0,0,.5); }
.rules-sheet header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
.rules-sheet h2 { margin: 0; color: var(--gold); font-size: 20px; }
.rules-sheet header button { width: 32px; height: 32px; border: 0; background: transparent; color: #aab8ad; font-size: 22px; cursor: pointer; }
.rules-sheet h3 { margin: 14px 0 4px; color: #e2d096; font-size: 11px; letter-spacing: 1.2px; text-transform: uppercase; }
.rules-sheet ul { margin: 0; padding-left: 18px; }
.rules-sheet li { margin: 3px 0; }
.rules-sheet b { color: #f0e6c8; }
.player-count { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 12px; }
.player-count button, .representative-picker button { padding: 7px 8px; border: 1px solid #3f5458; border-radius: 6px; background: #0e1a1f; color: #c9d2cb; font: 600 12px 'DM Sans',sans-serif; cursor: pointer; text-align: center; }
.player-count button small { display: block; margin-top: 2px; color: #8e9c94; font-size: 9px; font-weight: 500; }
.player-count button.selected, .representative-picker button.selected { border-color: var(--gold); background: #2c3427; color: #f0e2ad; }
.roster-row strong small { color: #8e9c94; font-size: 10px; font-weight: 500; }
.representative-picker { margin: 4px 0 14px; }
.representative-picker div { display: flex; flex-wrap: wrap; gap: 6px; }
.representative-picker button { min-width: 78px; }
.tv-toggle[aria-pressed="true"] { border-color: var(--gold); color: var(--gold); }
/* "While you were away" */
.away-recap { position: absolute; top: 12px; left: 50%; z-index: 9; width: min(360px, calc(100% - 24px)); max-height: calc(100% - 24px); overflow-y: auto; padding: 12px 14px 14px; border: 1px solid #5d6b55; border-radius: 10px; background: #142228f2; color: #d6ddd6; font-size: 12px; line-height: 1.45; text-align: left; box-shadow: 0 10px 30px #0008; transform: translateX(-50%); cursor: default; }
.away-recap header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.away-recap header strong { color: var(--gold); font-size: 13px; letter-spacing: .5px; }
.away-recap header button { width: 28px; height: 28px; border: 0; background: transparent; color: #aab8ad; font-size: 20px; cursor: pointer; }
.away-recap ul { margin: 0 0 10px; padding-left: 16px; }
.away-recap li { margin: 3px 0; }
.away-recap .away-more { margin: 0 0 4px; color: #8e9c94; font-size: 11px; }
.away-recap .gold-button { width: 100%; }
/* TV mode: bigger type, a larger battle card, and a map that glides to the active party. */
.tv-mode .play-map-world { transition: transform .9s ease; }
.tv-mode .play-map-world.gesturing { transition: none; }
.tv-mode .campaign-layout { grid-template-columns: 330px minmax(0,1fr); }
.tv-mode .campaign-sidebar h1 { font-size: 38px; }
.tv-mode .active-party-label { font-size: 16px; }
.tv-mode .sidebar-card h2 { font-size: 12px; }
.tv-mode .party-list-row { min-height: 38px; font-size: 15px; }
.tv-mode .party-list-row small { font-size: 12px; }
.tv-mode .recent-events { font-size: 13px; }
.tv-mode .battle-card { width: min(780px, 100%); padding: 28px 32px; font-size: 18px; }
.tv-mode .battle-card-title { font-size: 14px; }
.tv-mode .battle-card-side strong { font-size: 24px; }
.tv-mode .battle-die { width: 52px; height: 52px; font-size: 28px; }
.tv-mode .battle-card-dice { max-width: 240px; gap: 8px; }
.tv-mode .battle-card-total { font-size: 22px; }
.tv-mode .battle-card-result { font-size: 19px; }
.character-layout { grid-template-columns: minmax(0,1fr) 300px; }
.character-sidebar { overflow-y: auto; padding: 16px 15px; border-left: 1px solid #304145; background: #132127; }
.back-link { margin: 0 0 17px; padding: 5px 0; border: 0; background: transparent; color: #d6b66f; font: 600 11px 'DM Sans',sans-serif; cursor: pointer; }
.character-sidebar h1 { margin: 5px 0; }
.character-stats { margin: 15px 0; padding: 11px 12px; border: 1px solid #35544e; border-radius: 8px; background: #172a2c; }
.character-stats div { display: flex; justify-content: space-between; gap: 8px; padding: 6px 0; border-bottom: 1px solid #334649; }
.character-stats div:last-child { border: 0; }
.character-stats dt { color: #9fb0a7; font-size: 8px; font-weight: 700; letter-spacing: 1px; }
.character-stats dd { margin: 0; color: #e6e9df; font-size: 10px; text-align: right; }
.character-actions { display: grid; gap: 8px; }
.character-actions .gold-button,.action-button { width: 100%; min-height: 42px; }
.action-button { border: 1px solid #3b5558; border-radius: 7px; background: #1a2a2f; color: #e1e6de; font: 600 11px 'DM Sans',sans-serif; cursor: pointer; }
.action-button:disabled { opacity: .5; cursor: not-allowed; }
.danger-button { border-color: #9b594b; background: #3a2422; color: #f1c1ad; }
.terrain-select { display: grid; gap: 5px; color: #acb7ac; font-size: 9px; }
.terrain-select select { width: 100%; min-height: 38px; padding: 5px 8px; border: 1px solid #455b5d; border-radius: 5px; background: #17262b; color: #e5e9df; font: inherit; }
.move-preview { display: grid; gap: 5px; padding: 9px; border: 1px solid #50624f; border-radius: 6px; background: #22312b; }
.move-preview strong { color: #e0d092; font-size: 11px; }
.move-preview span { color: #aebcb1; font-size: 9px; }
.move-preview .gold-button { margin-top: 4px; }
.move-preview-loading { margin: 0; padding: 8px; border: 1px solid #50624f; border-radius: 6px; color: #c7d0c4; font-size: 9px; }
.attack-title { margin: 5px 0 0; color: #d0bd7d; font-size: 9px; font-weight: 700; letter-spacing: 1px; }
.battle-panel { display: grid; gap: 7px; padding: 9px; border: 1px solid #765742; border-radius: 7px; background: #2b2420; }
.battle-panel .attack-title { margin: 0; color: #e7c38c; }
.battle-explainer,.battle-hint { margin: 0; color: #b6c0b9; font-size: 9px; line-height: 1.4; }
.battle-hint { padding: 8px; border: 1px solid #3b5558; border-radius: 6px; background: #17262b; }
.battle-button { display: grid; gap: 3px; min-height: 42px; padding: 7px 9px; border: 1px solid #765742; border-radius: 5px; background: #3a2b24; color: #f0e2c6; text-align: left; cursor: pointer; }
.battle-button:disabled { opacity: .5; cursor: not-allowed; }
.battle-button strong { font: 700 10px 'DM Sans',sans-serif; }
.battle-button span { color: #d3bda1; font-size: 8px; }
.turn-notice,.ring-warning { padding: 10px; border: 1px solid #4b5a4a; border-radius: 6px; background: #202b25; color: #c9d2bd; font-size: 10px; line-height: 1.45; }
.ring-warning { margin-top: 15px; border-color: #7d4a3f; background: #35211f; color: #e0c3b3; }
.player-bottom-nav { display: none; }
/* ===================================================================================
 * Cinematic theme (shared tokens in src/theme.css). Layout and sizing live above; this
 * layer sets surfaces, type, color and light. Phone sizing (the 760px block) still wins.
 * =================================================================================== */
.game-app {
  --ink: var(--cine-ink);
  --muted: var(--cine-muted);
  --panel: var(--cine-panel);
  --panel-raised: var(--cine-panel-2);
  --line: var(--cine-line);
  --gold: var(--cine-gold);
  /* Free Peoples: elven silver-teal. Sauron's Forces: ember and blood. */
  --free: #6fb3a2;
  --free-deep: #173731;
  --free-ink: #cfe6dd;
  --dark: #c9563a;
  --dark-deep: #3d1712;
  --dark-ink: #f1c7b6;
  --green: var(--free);
  --red: var(--dark);
  background: radial-gradient(120% 80% at 50% 0%, #15120f 0%, var(--cine-bg) 45%, var(--cine-void) 100%);
  color: var(--cine-ink);
  font-family: var(--cine-body);
}

/* ---------- Header ---------- */
.game-topbar {
  border-bottom: 1px solid var(--cine-line);
  background: linear-gradient(180deg, #100e12 0%, #0a090c 100%);
  box-shadow: 0 1px 0 rgba(0,0,0,.6), 0 10px 30px rgba(0,0,0,.45);
}
.game-brand-mark {
  border: 1px solid var(--cine-line-strong);
  border-radius: 50%;
  background: radial-gradient(circle, #2a2114 0%, #0d0b0e 70%);
  color: var(--cine-gold-hi);
  font-family: var(--cine-title);
  font-size: 18px;
  box-shadow: 0 0 18px var(--cine-glow), inset 0 0 10px rgba(217,178,106,.18);
}
.game-brand strong { font: 700 15px var(--cine-title); letter-spacing: 3px; color: #f3e5c0; }
.game-brand small { color: var(--cine-dim); letter-spacing: 2.6px; }
.game-topbar-title { border-left-color: var(--cine-line); color: var(--cine-gold); font: 600 11px var(--cine-title); letter-spacing: 2.6px; }
.game-status { color: var(--cine-muted); }
.game-status i { background: var(--cine-gold); box-shadow: 0 0 8px var(--cine-glow); }
.game-view-switcher { border-color: var(--cine-line); background: #0a090c; }
.game-view-switcher button { color: var(--cine-muted); }
.game-view-switcher button.selected { background: linear-gradient(#2a2216, #1b160f); color: var(--cine-gold-hi); box-shadow: inset 0 0 0 1px var(--cine-line-strong); }
.rules-toggle {
  border-color: var(--cine-line-strong);
  background: rgba(217,178,106,.04);
  color: #e1d3b0;
}
.rules-toggle:hover, .rules-toggle[aria-expanded="true"], .tv-toggle[aria-pressed="true"] {
  border-color: var(--cine-gold);
  color: var(--cine-gold-hi);
  box-shadow: 0 0 12px var(--cine-glow);
}
.map-editor-link { color: var(--cine-dim); }
.map-editor-link:hover { color: var(--cine-muted); }

/* ---------- Messages ---------- */
.error-message { border-bottom-color: #7a2f22; background: linear-gradient(90deg, #2a0f0b, #1a0b09); color: #f6c4b4; }
.notice-message { border-bottom-color: var(--cine-line-strong); background: linear-gradient(90deg, #1d180f, #120f0b); color: #eadcb2; }
.war-over { display: block; width: 100%; min-height: 44px; flex: none; border: 0; border-bottom: 1px solid #b2944e; background: #3b3424; color: #f7e3a4; font: 700 15px 'DM Sans', sans-serif; cursor: pointer; }
.troops-hint { margin: 0 0 8px; color: #dbe6a8; font-size: 13px; line-height: 1.4; }
.dock-muster { border-color: #8d9c62; color: #e8efc4; }
.victory-banner {
  border-bottom: 1px solid var(--cine-gold-lo);
  background: linear-gradient(90deg, #120d07, #3a2a12 50%, #120d07);
  color: var(--cine-gold-hi);
  font: 700 17px var(--cine-title);
  letter-spacing: 3px;
  text-shadow: 0 0 18px var(--cine-glow);
}

/* ---------- Type ---------- */
.game-app h1 { color: #f4e8c8; font-family: var(--cine-title); font-weight: 700; letter-spacing: 1.2px; }
.eyebrow, .setup-label, .welcome-card label, .invite-panel label { color: #b39a6a; letter-spacing: 2.4px; }
.muted-copy { color: var(--cine-muted); }

/* ---------- Buttons and inputs ---------- */
.gold-button {
  position: relative;
  border: 1px solid #f0d390;
  background: linear-gradient(180deg, #f3d792 0%, #d3a75a 48%, #a7772f 100%);
  color: #1c1307;
  font: 700 12px var(--cine-title);
  letter-spacing: 1.6px;
  text-transform: uppercase;
  box-shadow: inset 0 1px 0 rgba(255,250,225,.65), 0 6px 18px rgba(0,0,0,.45), 0 0 0 1px rgba(0,0,0,.4);
  transition: box-shadow .2s, filter .2s, transform .1s;
}
.gold-button:hover:not(:disabled) { filter: brightness(1.06); box-shadow: inset 0 1px 0 rgba(255,250,225,.7), 0 6px 22px rgba(0,0,0,.5), 0 0 22px var(--cine-glow); }
.gold-button:active:not(:disabled) { transform: translateY(1px); }
.action-button {
  border: 1px solid var(--cine-line-strong);
  background: linear-gradient(180deg, #1d191f, #141117);
  color: #eadfc6;
  box-shadow: var(--cine-inset);
  transition: border-color .2s, box-shadow .2s;
}
.action-button:hover:not(:disabled) { border-color: var(--cine-gold); box-shadow: var(--cine-inset), 0 0 14px rgba(217,178,106,.18); }
.danger-button {
  border-color: #b6502f;
  background: linear-gradient(180deg, #4a1c12, #2a0f0a);
  color: #ffd0bc;
}
.danger-button:hover:not(:disabled) { border-color: var(--cine-ember); box-shadow: 0 0 18px var(--cine-ember-glow); }
.text-button, .back-link { color: var(--cine-gold); }
.text-button:hover, .back-link:hover { color: var(--cine-gold-hi); text-shadow: 0 0 10px var(--cine-glow); }
.join-form input, .host-sidebar input, .seat-card input {
  border: 1px solid var(--cine-line-strong);
  background: rgba(6,5,8,.75);
  color: var(--cine-ink);
}
.join-form input:focus, .host-sidebar input:focus, .seat-card input:focus { border-color: var(--cine-gold); box-shadow: 0 0 0 3px rgba(217,178,106,.14), 0 0 18px rgba(217,178,106,.12); }
.join-form input { font: 600 18px var(--cine-title); letter-spacing: 6px; text-align: center; text-transform: uppercase; }

/* ---------- Home ---------- */
.welcome-screen {
  position: relative;
  background:
    radial-gradient(60% 55% at 50% 45%, rgba(11,10,13,.35), rgba(6,5,8,.92) 75%),
    linear-gradient(180deg, rgba(6,5,8,.55), rgba(6,5,8,.2) 40%, rgba(30,10,4,.55) 100%),
    url('/map-assets/middle-earth/map.webp') center / cover;
}
.welcome-screen::after { content: ''; position: absolute; inset: auto 0 0; height: 30%; background: radial-gradient(60% 100% at 50% 100%, rgba(224,112,60,.16), transparent 70%); pointer-events: none; }
.welcome-card {
  position: relative;
  z-index: 1;
  border: 1px solid var(--cine-line-strong);
  border-radius: 4px;
  background: linear-gradient(180deg, rgba(20,17,22,.92), rgba(10,9,12,.95));
  box-shadow: 0 30px 90px rgba(0,0,0,.75), inset 0 0 0 1px rgba(0,0,0,.6), inset 0 0 60px rgba(217,178,106,.05);
  animation: cine-rise .7s ease-out both;
}
.welcome-card::before { content: ''; position: absolute; inset: 7px; border: 1px solid var(--cine-line); pointer-events: none; }
.ring-emblem { width: 58px; height: 58px; border-color: var(--cine-line-strong); box-shadow: 0 0 30px var(--cine-glow), inset 0 0 14px rgba(217,178,106,.2); }
.ring-emblem span { width: 20px; height: 20px; border-color: var(--cine-gold-hi); box-shadow: 0 0 14px rgba(244,220,156,.7), 0 0 36px var(--cine-ember-glow); animation: cine-flicker 4s ease-in-out infinite; }
.welcome-card .eyebrow { color: #b39a6a; letter-spacing: 4px; }
.welcome-card h1 {
  margin: 8px 0 4px;
  font: 800 clamp(30px, 6vw, 44px)/1.05 var(--cine-title);
  letter-spacing: 3px;
  background: linear-gradient(180deg, #fff1c4 0%, #e3bd70 55%, #9c7230 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  filter: drop-shadow(0 2px 14px rgba(217,178,106,.25));
}
.welcome-subtitle { color: #cbbd9c; font: italic 500 19px var(--cine-serif); letter-spacing: .4px; }
.welcome-divider { color: var(--cine-dim); font-family: var(--cine-serif); font-style: italic; font-size: 13px; }
.welcome-divider::before, .welcome-divider::after { background: linear-gradient(90deg, transparent, var(--cine-line-strong), transparent); }
.welcome-footnote { color: var(--cine-dim); }
.saved-sessions>.eyebrow { color: var(--cine-gold); }
.saved-session-button, .saved-session-forget { border-color: var(--cine-line); background: rgba(20,17,22,.85); color: var(--cine-ink); }
.saved-session-button:hover:not(:disabled), .saved-session-forget:hover { border-color: var(--cine-line-strong); }
.saved-session-button small { color: var(--cine-muted); }
.thrones-link {
  border: 1px solid #6e2a20;
  border-radius: 4px;
  background: linear-gradient(90deg, #22090a, #120a0e 60%, #0d0b10);
  box-shadow: inset 0 0 30px rgba(179,52,43,.12);
  transition: border-color .2s, box-shadow .2s;
}
.thrones-link strong { font: 700 15px var(--cine-title); letter-spacing: 2.4px; color: #f2d9a6; }
.thrones-link small { color: #b99b86; font-family: var(--cine-serif); font-style: italic; font-size: 14px; }
.thrones-link:hover { border-color: #b3342b; box-shadow: inset 0 0 30px rgba(179,52,43,.2), 0 0 24px rgba(179,52,43,.25); }

/* ---------- Campaign chooser ---------- */
.welcome-card.chooser-card { width: min(100%, 680px); }
.siege-preview {display:block;margin:12px 0 0;padding:10px;border:1px solid #ac895666;border-radius:6px;color:var(--cine-gold-hi);font:16px Georgia,serif;text-align:center;text-decoration:none;background:#211c18}
.siege-preview:hover,.siege-preview:focus-visible {border-color:var(--cine-gold-hi)}
.campaign-list { display: grid; gap: 12px; margin-top: 6px; }
.campaign-choice {
  position: relative; display: grid; grid-template-columns: 112px 1fr auto; align-items: stretch; gap: 0;
  overflow: hidden; padding: 0; border: 1px solid var(--cine-line-strong); border-radius: 4px;
  background: rgba(10,9,12,.85); color: var(--cine-ink); font: inherit; text-align: left; cursor: pointer;
  transition: border-color .2s, box-shadow .2s, transform .2s;
}
.campaign-choice:hover, .campaign-choice:focus-visible { border-color: var(--cine-gold); box-shadow: 0 0 26px var(--cine-glow); transform: translateY(-1px); outline: none; }
.campaign-choice-art { min-height: 112px; background-size: cover; background-position: center; filter: saturate(.85) brightness(.85); }
.campaign-choice-wotr .campaign-choice-art { background-image: linear-gradient(90deg, transparent 60%, rgba(10,9,12,.9)), url('/map-assets/middle-earth/map.webp'); background-position: 72% 60%; }
.campaign-choice-thrones .campaign-choice-art { background-image: linear-gradient(90deg, transparent 60%, rgba(10,9,12,.9)), url('/map-assets/westeros/map.webp'); background-position: 30% 40%; }
.campaign-choice-vesper .campaign-choice-art { background: radial-gradient(circle at 46% 50%, #fff3c9 0 2%, #f2b85a 5%, transparent 24%), radial-gradient(ellipse at 40% 60%, #5a3aa0aa, transparent 60%), linear-gradient(120deg, #0a0d1c, #1c1238 55%, #07131f); }
.campaign-choice-vesper { border-color: #4a3f86; }
.campaign-choice-vesper:hover, .campaign-choice-vesper:focus-visible { border-color: #a98bff; box-shadow: 0 0 26px rgba(140,110,255,.3); }
.campaign-choice-saturnine .campaign-choice-art { background-image: linear-gradient(90deg, transparent 60%, rgba(10,9,12,.9)), url('/map-assets/saturnine/card.webp'); }
.campaign-choice-saturnine { border-color: #6d5330; }
.campaign-choice-saturnine:hover, .campaign-choice-saturnine:focus-visible { border-color: #d8ab58; box-shadow: 0 0 26px rgba(216,171,88,.28); }
.campaign-choice-thrones { border-color: #6e2a20; }
.campaign-choice-thrones:hover, .campaign-choice-thrones:focus-visible { border-color: #b3342b; box-shadow: 0 0 26px rgba(179,52,43,.3); }
.campaign-choice-copy { display: grid; align-content: center; gap: 4px; padding: 14px 16px; }
.campaign-choice-copy small { color: #b39a6a; font-size: 9px; font-weight: 700; letter-spacing: 2.4px; text-transform: uppercase; }
.campaign-choice-copy strong { color: #f2d9a6; font: 700 18px var(--cine-title); letter-spacing: 2px; }
.campaign-choice-copy span { color: var(--cine-muted); font: 500 14px/1.35 var(--cine-serif); }
.campaign-choice-copy em { color: var(--cine-dim); font-size: 10px; font-style: normal; letter-spacing: 1px; }
.campaign-choice-go { display: grid; place-items: center; padding: 0 18px; color: var(--cine-gold); font-size: 20px; }
.all-campaigns-link { margin-top: 14px; padding: 6px; border: 0; background: none; color: var(--cine-muted); font: italic 500 14px var(--cine-serif); cursor: pointer; }
.all-campaigns-link:hover { color: var(--cine-gold); }
@media (max-width: 520px) {
  .campaign-choice { grid-template-columns: 1fr auto; }
  .campaign-choice-art { display: none; }
}

/* ---------- Host setup, seats and lobby ---------- */
.host-sidebar { border-right-color: var(--cine-line); background: linear-gradient(180deg, #121015, #0c0b0e); }
.scale-input span, .scale-help, .host-summary { color: var(--cine-muted); }
.map-stage { background: #050406; }
.roster-group, .seat-list, .lobby-team, .sidebar-card {
  border: 1px solid rgba(111,179,162,.28);
  border-radius: 6px;
  background: linear-gradient(180deg, rgba(23,55,49,.35), rgba(12,11,14,.9));
  box-shadow: var(--cine-inset);
}
.dark-group, .lobby-team.dark-group, .sidebar-card.dark-card {
  border-color: rgba(201,86,58,.32);
  background: linear-gradient(180deg, rgba(61,23,18,.45), rgba(12,11,14,.9));
}
.roster-group h2, .lobby-team h2, .seat-list h2, .sidebar-card h2 { font: 700 11px var(--cine-title); letter-spacing: 2.6px; }
.sidebar-card h2 { letter-spacing: 1.6px; white-space: nowrap; }
.free-group h2, .free-group.seat-list h2, .sidebar-card h2 { background: linear-gradient(90deg, rgba(111,179,162,.22), transparent); color: var(--free-ink); }
.dark-group h2, .sidebar-card.dark-card h2 { background: linear-gradient(90deg, rgba(201,86,58,.28), transparent); color: var(--dark-ink); }
.objective-list { border-color: var(--cine-line-strong); background: linear-gradient(180deg, rgba(58,44,20,.35), rgba(12,11,14,.9)); }
.objective-list h2 { background: linear-gradient(90deg, rgba(217,178,106,.22), transparent); color: #ecd9a4; }
.roster-row strong, .seat-details strong { color: var(--cine-ink); font-family: var(--cine-title); letter-spacing: .6px; }
.roster-row span, .seat-details small, .seat-status, .roster-row strong small { color: var(--cine-muted); }
.player-count button, .representative-picker button { border-color: var(--cine-line); background: rgba(6,5,8,.7); color: #ddd1b6; font-family: var(--cine-title); letter-spacing: .6px; }
.player-count button small { color: var(--cine-dim); font-family: var(--cine-body); letter-spacing: 0; }
.player-count button.selected, .representative-picker button.selected { border-color: var(--cine-gold); background: linear-gradient(#2a2216, #17120c); color: var(--cine-gold-hi); box-shadow: 0 0 16px rgba(217,178,106,.16); }
.seat-card { border: 1px solid var(--cine-line-strong); border-radius: 4px; background: linear-gradient(180deg, #141117, #0c0b0e); box-shadow: var(--cine-shadow); animation: cine-rise .5s ease-out both; }
.seat-card>.eyebrow { color: var(--cine-gold); }
.seat-option, .lobby-seat { border-color: rgba(217,178,106,.1); background: rgba(10,9,12,.6); }
.seat-option { border-top-color: rgba(217,178,106,.08); }
.seat-option:hover:not(:disabled) { background: rgba(217,178,106,.06); }
.seat-option.chosen { background: linear-gradient(90deg, rgba(217,178,106,.16), rgba(217,178,106,.04)); box-shadow: inset 0 0 0 1px var(--cine-gold), 0 0 18px rgba(217,178,106,.12); }
.seat-avatar { border: 1px solid var(--cine-gold); background: var(--free-deep); color: var(--cine-gold-hi); box-shadow: 0 0 10px rgba(0,0,0,.6); }
.dark-group .seat-avatar, .lobby-team.dark-group .seat-avatar { background: var(--dark-deep); }
.seat-status i.connected { background: #9be0b8; box-shadow: 0 0 8px rgba(155,224,184,.6); }
.lobby-screen {
  background:
    radial-gradient(70% 60% at 50% 30%, rgba(11,10,13,.55), rgba(6,5,8,.95) 80%),
    url('/map-assets/middle-earth/map.webp') center / cover;
}
.lobby-screen>h1 { font: 700 22px var(--cine-title); letter-spacing: 4px; color: var(--cine-gold-hi); text-shadow: 0 0 20px var(--cine-glow); }
.invite-panel { border: 1px solid var(--cine-line-strong); border-radius: 4px; background: var(--cine-glass); box-shadow: var(--cine-shadow); backdrop-filter: blur(6px); }
.invite-panel>div+div { border-left-color: var(--cine-line); }
.invite-panel strong { color: var(--cine-ink); }
.invite-panel .invite-code { font: 700 30px var(--cine-title); letter-spacing: 6px; color: var(--cine-gold-hi); text-shadow: 0 0 22px var(--cine-glow); }
.invite-panel button { border-color: var(--cine-line-strong); background: rgba(217,178,106,.06); color: #eadcb8; }
.invite-panel small, .lobby-footnote, .lobby-hint { color: var(--cine-muted); }
.invite-qr span { box-shadow: 0 0 0 1px var(--cine-line-strong), 0 0 24px rgba(217,178,106,.18); }

/* ---------- Campaign layout ---------- */
.campaign-sidebar, .character-sidebar { border-color: var(--cine-line); background: linear-gradient(180deg, #121015 0%, #0b0a0d 100%); }
.campaign-sidebar h1 { font-size: 26px; letter-spacing: 2px; color: var(--cine-gold-hi); text-shadow: 0 0 22px rgba(217,178,106,.2); }
.active-party-label { color: var(--cine-muted); font-family: var(--cine-serif); font-style: italic; font-size: 14px; }
.party-list-row { color: #e6dcc6; border-top: 1px solid rgba(217,178,106,.06); }
.party-list-row.active { background: linear-gradient(90deg, rgba(217,178,106,.2), transparent); box-shadow: inset 2px 0 0 var(--cine-gold); }
.party-list-row small { color: var(--cine-muted); }
.party-list-row small.free { color: var(--free); }
.party-list-row small.dark { color: var(--dark); }
.recent-events { color: var(--cine-muted); font-family: var(--cine-serif); font-size: 13px; line-height: 1.35; }
.recent-events .eyebrow { font-family: var(--cine-body); }
.game-map-panel { background: var(--cine-void); }
/* Around the map: a dim, warm hall rather than flat black. */
.play-map-stage { background: radial-gradient(70% 60% at 50% 50%, #1a1410 0%, #0b0908 60%, #050406 100%); }

/* The map, framed like a lit table in a dark hall. */
.play-map-stage::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 5;
  pointer-events: none;
  box-shadow: inset 0 0 140px 40px rgba(4,3,5,.78), inset 0 0 0 1px rgba(217,178,106,.08);
}
.map-instruction { z-index: 7; }
.region-label {
  color: #fff1d0;
  font-family: var(--cine-title);
  font-weight: 700;
  letter-spacing: .25em;
  text-transform: uppercase;
  text-shadow: 0 0 6px #000, 0 0 14px rgba(0,0,0,.9), 0 0 2px #000;
}
.detail-place-label { background: rgba(8,7,10,.72); color: #f0e4c6; box-shadow: 0 0 0 1px rgba(217,178,106,.12); }
.host-party-pin, .campaign-party-icon {
  border: 2px solid var(--cine-gold);
  background: radial-gradient(circle at 35% 30%, #4b8f80, #1f4a41);
  color: #fff3d2;
  box-shadow: 0 0 0 1px rgba(0,0,0,.75), 0 3px 10px rgba(0,0,0,.7), 0 0 12px rgba(111,179,162,.35);
}
.host-party-pin.dark, .campaign-party-icon.dark {
  background: radial-gradient(circle at 35% 30%, #c4583b, #5a1c12);
  box-shadow: 0 0 0 1px rgba(0,0,0,.75), 0 3px 10px rgba(0,0,0,.7), 0 0 12px var(--cine-ember-glow);
}
.map-icon-marker.active .campaign-party-icon { outline: 2px solid var(--cine-gold-hi); outline-offset: 3px; box-shadow: 0 0 0 1px rgba(0,0,0,.75), 0 0 22px rgba(244,220,156,.55); }
.map-icon-marker.own .campaign-party-icon { box-shadow: 0 0 0 5px rgba(244,220,156,.28), 0 0 18px rgba(244,220,156,.35), 0 3px 10px rgba(0,0,0,.7); }
.stronghold-icon .keep { fill: #2f6d60; stroke: #f4e2b0; }
.stronghold-icon.dark .keep { fill: #a8432c; }
.stronghold-icon { filter: drop-shadow(0 1px 3px rgba(0,0,0,.9)) drop-shadow(0 0 6px rgba(217,178,106,.25)); }
.garrison-pips i { background: var(--cine-gold-hi); }
.garrison-pips i.lost { box-shadow: inset 0 0 0 1px var(--cine-gold-hi), 0 0 0 1px rgba(0,0,0,.6); }
.ring-site-icon {
  border-color: var(--cine-gold-hi);
  background: radial-gradient(circle, #ffb36b 0%, #d0531f 45%, #561605 100%);
  color: #fff4cf;
  animation: cine-glow-pulse 2.8s ease-in-out infinite;
}
.map-marker-info {
  border: 1px solid var(--cine-line-strong);
  border-radius: 4px;
  background: var(--cine-glass);
  color: var(--cine-ink);
  box-shadow: var(--cine-shadow);
  backdrop-filter: blur(6px);
}
.map-marker-info strong { font: 700 11px var(--cine-title); letter-spacing: 1px; color: var(--cine-gold-hi); }
.map-marker-info span { color: var(--cine-muted); }
.marker-battle-button { border-color: #b6502f; background: linear-gradient(#4a1c12, #2a0f0a); color: #ffd6c4; font-family: var(--cine-title); letter-spacing: .8px; }
.destination-marker { border-color: var(--cine-gold-hi); box-shadow: 0 0 0 4px rgba(244,220,156,.25), 0 0 18px rgba(244,220,156,.6); }
.map-zoom-controls { border: 1px solid var(--cine-line-strong); border-radius: 6px; background: var(--cine-glass); box-shadow: var(--cine-shadow); backdrop-filter: blur(6px); }
.map-zoom-controls button { border-color: var(--cine-line); background: linear-gradient(#1d191f, #131016); color: #eadfc6; }
.map-zoom-controls button:hover:not(:disabled) { border-color: var(--cine-gold); }
.map-zoom-controls span { color: var(--cine-gold); font-family: var(--cine-title); }
.map-instruction { border-color: var(--cine-line-strong); border-radius: 20px; background: var(--cine-glass); color: var(--cine-gold-hi); font-family: var(--cine-title); letter-spacing: 1px; }
.die { background: linear-gradient(#fbf1d6, #dcc99c); color: #241708; box-shadow: inset 0 -2px 0 rgba(0,0,0,.18), 0 1px 3px rgba(0,0,0,.6); }
.die.defender { background: linear-gradient(#d4623f, #7c2615); color: #fff0e4; }
.battle-outcome { color: #eadcb8; }

/* ---------- Character panel ---------- */
.character-sidebar h1 { color: var(--cine-gold-hi); letter-spacing: 1.6px; }
.character-portrait { border: 2px solid var(--cine-gold); box-shadow: 0 0 0 4px rgba(0,0,0,.6), 0 0 28px rgba(217,178,106,.3); }
.character-stats { border: 1px solid var(--cine-line); border-radius: 6px; background: rgba(10,9,12,.7); box-shadow: var(--cine-inset); }
.character-stats div { border-bottom-color: rgba(217,178,106,.08); }
.character-stats dt { color: #a8916a; letter-spacing: 1.8px; }
.character-stats dd { color: var(--cine-ink); }
.move-preview, .move-preview-loading { border-color: var(--cine-line-strong); background: linear-gradient(180deg, rgba(42,34,22,.6), rgba(12,11,14,.9)); }
.move-preview strong { color: var(--cine-gold-hi); font-family: var(--cine-title); letter-spacing: .8px; }
.move-preview span, .move-preview-loading { color: var(--cine-muted); }
.terrain-select select { border-color: var(--cine-line-strong); background: #0b0a0d; color: var(--cine-ink); }
.battle-panel { border-color: rgba(224,112,60,.4); background: linear-gradient(180deg, rgba(74,28,18,.5), rgba(14,10,12,.95)); }
.battle-panel .attack-title, .attack-title { color: #ffc08f; font-family: var(--cine-title); letter-spacing: 2px; }
.battle-explainer, .battle-hint { color: var(--cine-muted); }
.battle-hint { border-color: var(--cine-line); background: rgba(10,9,12,.7); }
.character-sidebar .hold-card, .character-sidebar .press-card { margin-bottom: 10px; }
.battle-button { border-color: #b6502f; background: linear-gradient(180deg, #4a1c12, #2a0f0a); color: #ffe1d2; }
.battle-button:hover:not(:disabled) { border-color: var(--cine-ember); box-shadow: 0 0 18px var(--cine-ember-glow); }
.battle-button strong { font-family: var(--cine-title); letter-spacing: 1px; }
.battle-button span { color: #e8b8a4; }
.turn-notice { border-color: var(--cine-line); background: rgba(10,9,12,.7); color: var(--cine-muted); font-family: var(--cine-serif); font-size: 14px; font-style: italic; }
.ring-warning { border-color: rgba(224,112,60,.45); background: linear-gradient(180deg, rgba(74,28,18,.45), rgba(14,10,12,.9)); color: #f0cbb8; }

/* ---------- Cinematic battle ---------- */
.game-app.camera-move .play-map-world { transition: transform .9s cubic-bezier(.2,.7,.2,1); }
.game-app.camera-move .play-map-world.gesturing { transition: none; }
.cine-battle { position: fixed; inset: 0; z-index: 50; display: grid; grid-template-rows: auto 1fr auto; place-items: center; padding: 11vh 16px; cursor: pointer; overflow: hidden; background: radial-gradient(ellipse at center, transparent 35%, rgba(3,2,4,.55) 100%); transition: background-color .6s; }
.cine-battle:not(.phase-dive) { background-color: rgba(4,3,5,.72); }
.cine-bar { position: absolute; left: 0; right: 0; height: 9vh; background: #000; z-index: 1; animation: cine-bar-in .6s cubic-bezier(.2,.7,.2,1) both; }
.cine-bar-top { top: 0; transform-origin: top; }
.cine-bar-bottom { bottom: 0; transform-origin: bottom; }
@keyframes cine-bar-in { from { transform: scaleY(0); } }
.cine-title { position: relative; z-index: 2; margin: 0; color: var(--cine-gold-hi); font: 700 clamp(18px, 2.6vw, 30px) var(--cine-title); letter-spacing: .18em; text-align: center; text-transform: uppercase; text-shadow: 0 0 24px rgba(0,0,0,.9), 0 0 18px var(--cine-glow); animation: cine-title-in 1s ease-out both; }
.cine-title small { display: block; margin-top: 4px; color: var(--cine-muted); font: italic 500 15px var(--cine-serif); letter-spacing: .05em; text-transform: none; }
@keyframes cine-title-in { from { opacity: 0; letter-spacing: .5em; } }
.cine-stage { position: relative; z-index: 2; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: clamp(12px, 3vw, 48px); width: min(980px, 100%); }
.cine-side { display: grid; justify-items: center; gap: 8px; min-width: 0; text-align: center; opacity: 0; transition: transform .7s cubic-bezier(.2,.8,.2,1.15), opacity .5s, filter .6s; }
.cine-side.attacker { transform: translateX(-60vw); }
.cine-side.defender { grid-column: 3; grid-row: 1; transform: translateX(60vw); }
.cine-battle:not(.phase-dive) .cine-side { opacity: 1; transform: none; }
.cine-portrait { width: clamp(70px, 9vw, 118px); aspect-ratio: 1; display: grid; place-items: center; overflow: hidden; border: 3px solid var(--cine-gold); border-radius: 50%; background: radial-gradient(circle at 35% 30%, #4b8f80, #173731); color: #fff3d2; font: 700 34px var(--cine-title); box-shadow: 0 0 0 3px rgba(0,0,0,.7), 0 0 30px rgba(111,179,162,.4); transition: filter .8s, box-shadow .4s; }
.cine-side.dark .cine-portrait { background: radial-gradient(circle at 35% 30%, #c4583b, #3d1712); box-shadow: 0 0 0 3px rgba(0,0,0,.7), 0 0 30px var(--cine-ember-glow); }
.cine-portrait svg { width: 62%; }
.cine-portrait .keep { fill: #2f6d60; stroke: #f4e2b0; stroke-width: 1.4; stroke-linejoin: round; }
.cine-side.dark .cine-portrait .keep { fill: #a8432c; }
.cine-side.winner .cine-portrait { box-shadow: 0 0 0 3px var(--cine-gold-hi), 0 0 44px rgba(244,220,156,.6); }
.cine-side.fallen .cine-portrait { filter: grayscale(1) brightness(.55); box-shadow: 0 0 0 3px #3a3433; }
.cine-side.fallen.defender.dark .cine-portrait .keep, .siege .cine-side.fallen.defender .cine-portrait .keep { transition: fill .6s .3s; }
.siege .cine-side.defender.fallen .cine-portrait { filter: none; }
.siege.phase-verdict .cine-side.defender.fallen .cine-portrait .keep, .siege.phase-fall .cine-side.defender.fallen .cine-portrait .keep { fill: var(--cine-gold); }
.cine-name { color: #f6e6bd; font: 700 clamp(16px, 2vw, 24px) var(--cine-title); letter-spacing: .06em; }
.cine-role { color: var(--cine-muted); font: italic 500 15px var(--cine-serif); }
.cine-pips { display: flex; flex-wrap: wrap; justify-content: center; gap: 5px; min-height: 14px; }
.cine-pips i { position: relative; width: 12px; height: 12px; border: 1.5px solid var(--cine-gold-hi); border-radius: 50%; opacity: .5; }
.cine-pips i.filled { background: var(--cine-gold-hi); opacity: 1; }
.cine-pips b { position: absolute; left: 50%; bottom: 100%; color: var(--cine-ember); font: 700 15px var(--cine-title); opacity: 0; transform: translateX(-50%); }
.phase-fall .cine-pips i.lost, .phase-verdict .cine-pips i.lost { animation: cine-pip-fall .9s ease-in forwards; }
.phase-fall .cine-pips i.lost b { animation: cine-minus 1.1s ease-out forwards; }
@keyframes cine-pip-fall { 0% { transform: none; } 30% { transform: translateY(-4px) rotate(-10deg); } 100% { transform: translateY(22px) rotate(70deg); opacity: 0; background: var(--cine-ember); } }
@keyframes cine-minus { 0% { opacity: 0; } 25% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -26px); } }
.cine-dice { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; max-width: 260px; min-height: 48px; perspective: 500px; }
.cine-dice .battle-die { width: 44px; height: 44px; font-size: 24px; opacity: 0; transform: translateY(30px) scale(.6); }
.phase-rolling .cine-dice .battle-die, .phase-clash .cine-dice .battle-die, .phase-fall .cine-dice .battle-die, .phase-verdict .cine-dice .battle-die { opacity: 1; transform: none; transition: transform .35s calc(var(--i) * 60ms), opacity .25s calc(var(--i) * 60ms); }
.cine-dice .battle-die.rolling { animation: cine-tumble .5s linear infinite; animation-delay: calc(var(--i) * -90ms); }
@keyframes cine-tumble { 0% { transform: rotateX(0) rotateY(0); } 50% { transform: rotateX(180deg) rotateY(90deg) translateY(-6px); } 100% { transform: rotateX(360deg) rotateY(180deg); } }
.phase-clash .cine-side.attacker .battle-die { animation: cine-slam-right .45s cubic-bezier(.3,1.6,.5,1); }
.phase-clash .cine-side.defender .battle-die { animation: cine-slam-left .45s cubic-bezier(.3,1.6,.5,1); }
@keyframes cine-slam-right { 40% { transform: translateX(26px) scale(1.15); } }
@keyframes cine-slam-left { 40% { transform: translateX(-26px) scale(1.15); } }
.cine-total { min-height: 40px; color: var(--cine-gold-hi); font: 700 clamp(26px, 3.4vw, 40px) var(--cine-title); text-shadow: 0 0 20px var(--cine-glow); opacity: 0; transition: opacity .3s; }
.phase-clash .cine-total, .phase-fall .cine-total, .phase-verdict .cine-total { opacity: 1; }
.cine-side:not(.winner) .cine-total { color: #cdbfa3; text-shadow: none; }
.phase-dive .cine-side .cine-total, .phase-faceoff .cine-side .cine-total, .phase-rolling .cine-side .cine-total { color: var(--cine-gold-hi); }
.cine-vs { position: relative; grid-column: 2; grid-row: 1; display: grid; place-items: center; width: 70px; height: 70px; }
.cine-vs span { color: var(--cine-ember); font: 800 clamp(26px, 3vw, 40px) var(--cine-title); text-shadow: 0 0 22px var(--cine-ember-glow); opacity: 0; }
.cine-battle:not(.phase-dive) .cine-vs span { animation: cine-vs-slam .5s .35s cubic-bezier(.2,1.8,.4,1) both; }
@keyframes cine-vs-slam { from { opacity: 0; transform: scale(3.2); } to { opacity: 1; transform: none; } }
.cine-burst { position: absolute; inset: -60px; border-radius: 50%; background: radial-gradient(circle, rgba(255,236,190,.95) 0, rgba(255,170,90,.6) 18%, rgba(224,112,60,.25) 38%, transparent 62%); opacity: 0; pointer-events: none; }
.phase-clash .cine-burst { animation: cine-burst .6s ease-out; }
@keyframes cine-burst { 0% { opacity: 0; transform: scale(.2); } 25% { opacity: 1; } 100% { opacity: 0; transform: scale(1.6); } }
.phase-clash .cine-stage { animation: cine-shake .45s; }
@keyframes cine-shake { 10%, 90% { transform: translate(-2px, 1px); } 30%, 70% { transform: translate(5px, -3px); } 50% { transform: translate(-6px, 3px); } }
.phase-verdict .cine-stage { opacity: .28; transition: opacity .5s; }
.cine-verdict { position: absolute; inset: 0; z-index: 3; width: fit-content; max-width: calc(100% - 32px); height: fit-content; margin: auto; display: grid; justify-items: center; gap: 6px; padding: 18px 34px 20px; border: 1px solid var(--cine-line-strong); border-radius: 6px; background: linear-gradient(180deg, rgba(23,19,26,.96), rgba(10,9,12,.98)); box-shadow: 0 30px 90px rgba(0,0,0,.85); text-align: center; cursor: default; animation: cine-verdict-in .6s cubic-bezier(.2,.9,.2,1.1) both; }
@keyframes cine-verdict-in { from { opacity: 0; transform: scale(.85) translateY(16px); } }
.cine-verdict h2 { margin: 0; font: 800 clamp(30px, 4.6vw, 54px)/1 var(--cine-title); letter-spacing: .12em; text-transform: uppercase; background: linear-gradient(180deg, #fff1c4, #e3bd70 55%, #9c7230); -webkit-background-clip: text; background-clip: text; color: transparent; }
.cine-verdict.lost h2 { background: linear-gradient(180deg, #ffd2bd, #d9643a 55%, #7a2a17); -webkit-background-clip: text; background-clip: text; }
.cine-verdict-sub { margin: 0; color: #e8dcc0; font: italic 500 18px var(--cine-serif); }
.cine-verdict-fallen { margin: 0; color: #f0a796; font: 700 14px var(--cine-title); letter-spacing: .08em; }
.cine-verdict-score { margin: 2px 0 8px; color: var(--cine-muted); font-size: 13px; }
.cine-verdict .action-button { width: auto; min-width: 150px; padding: 0 18px; }
.cine-skip { position: relative; z-index: 2; margin: 0; color: var(--cine-dim); font: italic 500 14px var(--cine-serif); }
.tv-mode .cine-dice .battle-die { width: 60px; height: 60px; font-size: 32px; }
.tv-mode .cine-portrait { width: 150px; }
@media (max-width: 760px) {
  .cine-battle { padding: 9vh 10px; }
  .cine-stage { gap: 6px; }
  .cine-vs { width: 40px; }
  .cine-dice { gap: 5px; }
  .cine-dice .battle-die { width: 32px; height: 32px; font-size: 18px; }
  .cine-verdict { padding: 14px 18px 16px; }
}
@media (prefers-reduced-motion: reduce) {
  .cine-side { transition: none; }
}

/* ---------- Toasts (in place of the bars under the header) ---------- */
.toasts { position: fixed; top: 70px; left: 50%; z-index: 45; display: grid; gap: 6px; width: min(460px, calc(100% - 24px)); transform: translateX(-50%); pointer-events: none; }
.toast { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 10px 9px 14px; border: 1px solid var(--cine-line-strong); border-radius: 6px; background: var(--cine-glass); color: #eadcb2; font-size: 13px; line-height: 1.4; box-shadow: var(--cine-shadow); backdrop-filter: blur(8px); pointer-events: auto; animation: cine-rise .3s ease-out both; }
.toast button { flex: none; width: 26px; height: 26px; border: 0; background: none; color: var(--cine-muted); font-size: 18px; cursor: pointer; }
.toast-error { border-color: #b6502f; background: rgba(42,14,10,.95); color: #ffd6c4; }

/* ---------- Battle: embers, impact flash, slash and shockwave, lunge and knockback ---------- */
.cine-embers { position: absolute; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; }
.cine-embers i { position: absolute; bottom: -12px; left: var(--x); width: var(--s); height: var(--s); border-radius: 50%; background: #ffbf7a; box-shadow: 0 0 6px 2px rgba(255,140,60,.55); opacity: 0; animation: cine-ember var(--d) linear var(--delay) infinite; }
@keyframes cine-ember { 0% { opacity: 0; transform: translate(0, 0); } 12% { opacity: .9; } 85% { opacity: .5; } 100% { opacity: 0; transform: translate(var(--drift), -105vh); } }
.cine-flash { position: absolute; inset: 0; z-index: 4; background: #fff6dc; opacity: 0; pointer-events: none; }
.phase-clash .cine-flash { animation: cine-flash .4s ease-out; }
@keyframes cine-flash { 15% { opacity: .5; } 100% { opacity: 0; } }
.cine-slash { position: absolute; left: 50%; top: 50%; width: 380px; height: 4px; border-radius: 4px; background: linear-gradient(90deg, transparent, #fffaf0 45%, #ffd28a 55%, transparent); opacity: 0; pointer-events: none; transform: translate(-50%, -50%) rotate(-26deg) scaleX(0); }
.phase-clash .cine-slash { animation: cine-slash .5s ease-out .04s; }
@keyframes cine-slash { 0% { opacity: 1; transform: translate(-50%, -50%) rotate(-26deg) scaleX(0); } 55% { opacity: 1; transform: translate(-50%, -50%) rotate(-26deg) scaleX(1); } 100% { opacity: 0; transform: translate(-50%, -50%) rotate(-26deg) scaleX(1.15); } }
.cine-wave { position: absolute; inset: -6px; border: 3px solid rgba(255,220,160,.85); border-radius: 50%; opacity: 0; pointer-events: none; }
.phase-clash .cine-wave { animation: cine-wave .75s ease-out; }
@keyframes cine-wave { from { opacity: 1; transform: scale(.3); } to { opacity: 0; transform: scale(3.4); } }
.phase-clash .cine-side.attacker .cine-portrait { animation: cine-lunge-right .55s cubic-bezier(.3,1.4,.5,1); }
.phase-clash .cine-side.defender .cine-portrait { animation: cine-lunge-left .55s cubic-bezier(.3,1.4,.5,1); }
@keyframes cine-lunge-right { 35% { transform: translateX(46px) scale(1.1); } }
@keyframes cine-lunge-left { 35% { transform: translateX(-46px) scale(1.1); } }
.phase-fall .cine-side.attacker:not(.winner) .cine-portrait { animation: cine-knock-left .7s ease-out; }
.phase-fall .cine-side.defender:not(.winner) .cine-portrait { animation: cine-knock-right .7s ease-out; }
@keyframes cine-knock-left { 20% { transform: translateX(-30px) rotate(-8deg); box-shadow: 0 0 0 4px #e0703c, 0 0 46px rgba(224,112,60,.95); } }
@keyframes cine-knock-right { 20% { transform: translateX(30px) rotate(8deg); box-shadow: 0 0 0 4px #e0703c, 0 0 46px rgba(224,112,60,.95); } }
.phase-fall .cine-dice .battle-die.lost { animation: cine-crumble .6s ease-in forwards; }
@keyframes cine-crumble { to { opacity: .3; transform: translateY(10px) rotate(-22deg) scale(.82); } }
@keyframes cine-shake { 10%, 90% { transform: translate(-3px, 2px); } 30%, 70% { transform: translate(8px, -4px); } 50% { transform: translate(-9px, 4px); } }
.cine-verdict h2 { animation: cine-verdict-title .8s cubic-bezier(.2,.9,.2,1) both; }
@keyframes cine-verdict-title { from { opacity: 0; letter-spacing: .4em; transform: scale(1.12); } }

/* ---------- Victory screen ---------- */
.cine-victory { position: fixed; inset: 0; z-index: 55; display: grid; place-items: center; padding: 11vh 16px; overflow-y: auto; background: radial-gradient(ellipse at center, rgba(20,14,8,.86) 0%, rgba(3,2,4,.96) 75%); animation: cine-fade-in .8s ease-out both; }
.cine-victory.lost { background: radial-gradient(ellipse at center, rgba(34,8,6,.88) 0%, rgba(3,2,4,.97) 75%); }
@keyframes cine-fade-in { from { opacity: 0; } }
.cine-victory-card { position: relative; z-index: 2; display: grid; justify-items: center; gap: 10px; width: min(760px, 100%); text-align: center; animation: cine-verdict-in .9s .25s cubic-bezier(.2,.9,.2,1.1) both; }
.cine-victory-eyebrow { margin: 0; color: var(--cine-muted); font: 700 12px var(--cine-title); letter-spacing: .35em; text-transform: uppercase; }
.cine-victory h2 { margin: 0; font: 800 clamp(44px, 9vw, 104px)/1 var(--cine-title); letter-spacing: .12em; text-transform: uppercase; background: linear-gradient(180deg, #fff3cc, #e8c172 50%, #9c7230); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 4px 30px rgba(217,178,106,.35)); animation: cine-verdict-title 1.4s .3s cubic-bezier(.2,.9,.2,1) both; }
.cine-victory.lost h2 { background: linear-gradient(180deg, #ffd2bd, #d9643a 50%, #6e2112); -webkit-background-clip: text; background-clip: text; filter: drop-shadow(0 4px 30px rgba(224,112,60,.35)); }
.cine-victory-how { max-width: 560px; margin: 0; color: #eadcbd; font: italic 500 clamp(17px, 2.2vw, 22px)/1.4 var(--cine-serif); }
.cine-victory-heroes { display: flex; flex-wrap: wrap; justify-content: center; gap: 14px; margin: 10px 0 4px; }
.cine-victory-heroes figure { display: grid; justify-items: center; gap: 6px; margin: 0; animation: cine-rise .6s ease-out both; }
.cine-victory-heroes figure:nth-child(2) { animation-delay: .1s; }
.cine-victory-heroes figure:nth-child(3) { animation-delay: .2s; }
.cine-victory-heroes figure:nth-child(4) { animation-delay: .3s; }
.cine-victory-portrait { width: 74px; height: 74px; display: grid; place-items: center; overflow: hidden; border: 2px solid var(--cine-gold); border-radius: 50%; background: radial-gradient(circle at 35% 30%, #4b8f80, #173731); color: #fff3d2; font: 700 26px var(--cine-title); box-shadow: 0 0 0 3px rgba(0,0,0,.6), 0 0 26px rgba(217,178,106,.35); }
.cine-victory-portrait.dark { background: radial-gradient(circle at 35% 30%, #c4583b, #3d1712); }
.cine-victory-heroes figure.fallen .cine-victory-portrait { filter: grayscale(1) brightness(.6); box-shadow: 0 0 0 3px rgba(0,0,0,.6); }
.cine-victory-heroes figcaption { color: #f3e4be; font: 700 13px var(--cine-title); letter-spacing: .06em; }
.cine-victory-heroes figcaption small { display: block; color: var(--cine-muted); font: italic 500 13px var(--cine-serif); letter-spacing: 0; }
.cine-victory-stats { display: flex; gap: 0; margin: 4px 0 8px; border: 1px solid var(--cine-line); border-radius: 6px; background: rgba(6,5,8,.6); }
.cine-victory-stats div { padding: 8px 18px; }
.cine-victory-stats div + div { border-left: 1px solid var(--cine-line); }
.cine-victory-stats dt { color: var(--cine-dim); font: 700 10px var(--cine-title); letter-spacing: .18em; text-transform: uppercase; }
.cine-victory-stats dd { margin: 2px 0 0; color: var(--cine-gold-hi); font: 700 22px var(--cine-title); }
.cine-victory-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
.cine-victory-actions button { width: auto; min-width: 170px; min-height: 44px; padding: 0 20px; }
@media (max-width: 760px) {
  .toasts { top: 60px; }
  .cine-victory { padding: 8vh 12px; }
  .cine-victory-portrait { width: 56px; height: 56px; }
  .cine-victory-stats div { padding: 6px 10px; }
  /* The map's size containment is only for laptop-height fitting; on phones the map is sized by
     height, and containment would trap the recap sheet below inside the map. */
  .play-map-stage { container-type: normal; }
  /* "While you were away" on phones: a solid sheet from the bottom that dims everything else. */
  .game-app .away-recap { position: fixed; top: auto; left: 0; right: 0; bottom: 0; z-index: 36; width: 100%; max-height: 74dvh; padding: 16px 16px calc(16px + env(safe-area-inset-bottom)); border-width: 1px 0 0; border-radius: 16px 16px 0 0; background: #141117; box-shadow: 0 0 0 100vmax rgba(3,2,4,.62), 0 -12px 40px rgba(0,0,0,.6); transform: none; animation: recap-sheet-in .4s cubic-bezier(.2,.8,.2,1) both; }
  .game-app .away-recap header strong { font-size: 16px; }
  .game-app .away-recap .gold-button { min-height: 46px; }
}
@keyframes recap-sheet-in { from { transform: translateY(100%); } }

/* The Ring, in the character panel */
.ring-panel { display: grid; gap: 7px; margin: 0 0 12px; padding: 10px; border: 1px solid rgba(224,112,60,.45); border-radius: 7px; background: linear-gradient(180deg, rgba(74,28,18,.5), rgba(14,10,12,.95)); box-shadow: inset 0 10px 30px rgba(224,112,60,.06); }
.ring-panel .attack-title { margin: 0; color: #ffc08f; text-shadow: 0 0 12px var(--cine-ember-glow); }
.ring-panel-hint { margin: 0; color: #e3cdbb; font-size: 11px; line-height: 1.45; }
.ring-panel .action-button { width: 100%; min-height: 40px; }

/* Map scale, in the corner of the map */
.play-map-stage { position: relative; }
.map-scale-chip { position: absolute; left: 10px; bottom: 10px; z-index: 6; padding: 4px 10px; border: 1px solid var(--cine-line); border-radius: 12px; background: rgba(8,7,10,.78); color: var(--cine-dim); font: 600 9px 'DM Sans', sans-serif; letter-spacing: 1.2px; text-transform: uppercase; pointer-events: none; }

/* The Ring's burden */
.burden-track { display: grid; grid-template-columns: repeat(12, 1fr); gap: 3px; }
.burden-track i { height: 9px; border-radius: 2px; background: rgba(255,255,255,.08); box-shadow: inset 0 0 0 1px rgba(255,255,255,.05); }
.burden-track i.mark { box-shadow: inset 0 0 0 1px rgba(224,112,60,.55); }
.burden-track i.lit { background: linear-gradient(180deg, #f0cf86, #b88a3e); }
.burden-track i.lit.warn { background: linear-gradient(180deg, #ffb070, #d0682c); }
.burden-track i.lit.danger { background: linear-gradient(180deg, #ff7a5c, #b02a17); box-shadow: 0 0 8px rgba(255,80,40,.55); }
.burden-card h2 { display: flex; justify-content: space-between; }
.burden-card h2 span { color: var(--cine-gold-hi); }
.burden-card small { display: block; margin-top: 6px; color: var(--cine-muted); font: italic 500 12px var(--cine-serif); }
.burden-card.eye-2 small, .burden-card.eye-3 small { color: #ff9a7a; }
.burden-card.eye-3 { border-color: rgba(255,90,50,.6); box-shadow: 0 0 22px rgba(255,70,30,.2); }
.ring-panel .attack-title { display: flex; justify-content: space-between; }
.ring-panel .attack-title span { color: #e3cdbb; font-size: 10px; letter-spacing: 1px; }
.burden-label { margin: 0; color: #f0c9a8; font: italic 500 12px var(--cine-serif); }
.ring-panel.eye-3 { border-color: rgba(255,80,40,.75); box-shadow: 0 0 24px rgba(255,60,30,.25), inset 0 10px 30px rgba(224,112,60,.1); }
.ring-buttons { display: grid; grid-template-columns: 1.4fr 1fr; gap: 6px; }
.ring-buttons .action-button { min-height: 36px; font-size: 10px; }

/* Hero ability */
.hero-panel { display: grid; gap: 5px; margin: 0 0 12px; padding: 10px; border: 1px solid var(--cine-line-strong); border-radius: 7px; background: linear-gradient(180deg, rgba(60,48,26,.45), rgba(12,10,13,.95)); }
.hero-panel .attack-title { display: flex; justify-content: space-between; margin: 0; color: var(--cine-gold); }
.hero-panel .attack-title span { color: var(--cine-muted); font-size: 10px; letter-spacing: .5px; text-transform: none; }
.hero-panel strong { color: var(--cine-gold-hi); font: 700 15px var(--cine-title); letter-spacing: .6px; }
.hero-panel p { margin: 0; color: #ddd1b6; font-size: 12px; line-height: 1.45; }
.hero-panel.readied { border-color: var(--cine-gold); box-shadow: 0 0 22px rgba(217,178,106,.25); }
.hero-panel.spent { opacity: .62; }
.hero-button { border-color: var(--cine-gold) !important; color: var(--cine-gold-hi) !important; }
.leader-ability { display: grid; gap: 2px; margin: -4px 0 14px; padding: 9px 11px; border: 1px solid var(--cine-line); border-radius: 6px; background: rgba(6,5,8,.6); color: #ddd1b6; font-size: 12px; line-height: 1.45; }
.leader-ability span { color: var(--cine-gold-hi); font: 700 12px var(--cine-title); letter-spacing: .8px; }
.rules-heroes li { margin: 5px 0; }
.cine-verdict-notes { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 12px; max-width: 520px; margin: -4px 0 8px; color: var(--cine-gold-hi); font: 600 12px var(--cine-title); letter-spacing: .5px; }

/* The chronicle */
.chronicle-icon { display: none; }
@media (max-width: 760px) { .chronicle-icon { display: inline; } }
.tutorial-icon { display: none; }
.chronicle-intro { margin: 0 0 6px; color: var(--cine-muted); font-size: 12px; }
.chronicle-empty { color: var(--cine-muted); font-style: italic; }
.chronicle-entry h3 { margin-top: 16px; }
.chronicle-entry p { margin: 6px 0 0; color: #eadfc6; font: 500 16px/1.6 var(--cine-serif); }
.chronicle-entry:first-of-type p::first-letter { float: left; margin: 4px 6px 0 0; color: var(--cine-gold-hi); font: 700 40px/0.9 var(--cine-title); }
.chronicle-entry.last p { color: var(--cine-gold-hi); }
.chronicle-footer { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 18px; padding-top: 12px; border-top: 1px solid var(--cine-line); }
.chronicle-footer small { color: var(--cine-muted); }
.chronicle-footer .action-button { width: auto; min-height: 34px; margin-left: auto; padding: 0 14px; }

/* The Eye wakes */
.eye-alert { position: fixed; inset: 0; z-index: 58; display: grid; place-content: center; justify-items: center; gap: 10px; padding: 24px; text-align: center; cursor: pointer; background: radial-gradient(ellipse at center, rgba(90,20,6,.55) 0%, rgba(3,2,4,.9) 70%); animation: eye-fade 4.6s ease-in-out both; }
@keyframes eye-fade { 0% { opacity: 0; } 10%, 82% { opacity: 1; } 100% { opacity: 0; } }
.eye-shape { position: relative; width: min(340px, 70vw); aspect-ratio: 2.4; border-radius: 50%; background: radial-gradient(ellipse at center, #ffe9a8 0%, #ff9b2e 22%, #d8400f 45%, #5a0e04 70%, transparent 72%); filter: drop-shadow(0 0 40px rgba(255,90,20,.7)); animation: eye-open 1.2s cubic-bezier(.2,.8,.2,1) both, eye-pulse 1.6s 1.2s ease-in-out infinite; }
.eye-shape i { position: absolute; left: 50%; top: 50%; width: 9%; height: 88%; border-radius: 50%; background: #0a0302; transform: translate(-50%, -50%); box-shadow: 0 0 18px #000; }
@keyframes eye-open { from { transform: scaleY(.04); opacity: .3; } }
@keyframes eye-pulse { 50% { filter: drop-shadow(0 0 70px rgba(255,110,30,.95)); } }
.eye-alert h2 { margin: 8px 0 0; font: 800 clamp(30px, 6vw, 64px)/1 var(--cine-title); letter-spacing: .14em; text-transform: uppercase; background: linear-gradient(180deg, #ffd9a8, #e0622c 60%, #7a1d0c); -webkit-background-clip: text; background-clip: text; color: transparent; }
.eye-alert p { max-width: 460px; margin: 0; color: #f3dcc8; font: italic 500 18px var(--cine-serif); }

/* ---------- Dialogs ---------- */
.battle-overlay, .rules-backdrop { background: radial-gradient(circle at 50% 45%, rgba(20,10,6,.55), rgba(3,2,4,.88)); backdrop-filter: blur(3px); }
.battle-card, .rules-sheet {
  border: 1px solid var(--cine-line-strong);
  border-radius: 6px;
  background: linear-gradient(180deg, #17131a 0%, #0c0a0e 100%);
  box-shadow: 0 40px 120px rgba(0,0,0,.85), inset 0 0 0 1px rgba(0,0,0,.6), inset 0 0 80px rgba(217,178,106,.05);
  animation: cine-rise .35s ease-out both;
}
.battle-card { box-shadow: 0 40px 120px rgba(0,0,0,.85), 0 0 60px rgba(224,112,60,.12), inset 0 0 80px rgba(224,112,60,.05); }
.battle-card-title { color: var(--cine-gold); font: 700 12px var(--cine-title); letter-spacing: 4px; }
.battle-card-side strong { font: 700 18px var(--cine-title); letter-spacing: 1px; color: #f6e6bd; }
.battle-card-side small, .battle-card-army { color: var(--cine-muted); }
.battle-card-vs { color: var(--cine-ember); font: 700 16px var(--cine-title); text-shadow: 0 0 14px var(--cine-ember-glow); }
.battle-die-attacker { background: linear-gradient(#fdf4dc, #d8c497); color: #231607; box-shadow: inset 0 -3px 0 rgba(0,0,0,.2), 0 2px 6px rgba(0,0,0,.7); }
.battle-die-defender { background: linear-gradient(#d8653f, #7a2414); color: #fff2e6; box-shadow: inset 0 -3px 0 rgba(0,0,0,.25), 0 2px 6px rgba(0,0,0,.7); }
.battle-die.won { box-shadow: 0 0 0 2px var(--cine-gold-hi), 0 0 22px rgba(244,220,156,.6); }
.battle-card-total { color: var(--cine-gold-hi); font-family: var(--cine-title); letter-spacing: 1px; text-shadow: 0 0 14px var(--cine-glow); }
.battle-card-result { color: #f0e2c0; font: italic 500 17px var(--cine-serif); }
.rules-sheet { color: #dcd1b9; }
.rules-sheet h2 { font: 700 22px var(--cine-title); letter-spacing: 3px; color: var(--cine-gold-hi); }
.rules-sheet h3 { color: var(--cine-gold); font: 700 11px var(--cine-title); letter-spacing: 3px; border-bottom: 1px solid var(--cine-line); padding-bottom: 4px; }
.rules-sheet b { color: var(--cine-gold-hi); }
.rules-sheet header button, .away-recap header button { color: var(--cine-muted); }
.away-recap {
  border: 1px solid var(--cine-line-strong);
  border-radius: 6px;
  background: var(--cine-glass);
  color: #dcd1b9;
  box-shadow: var(--cine-shadow);
  backdrop-filter: blur(8px);
  animation: cine-rise .35s ease-out both;
}
.away-recap header strong { color: var(--cine-gold-hi); font: 700 13px var(--cine-title); letter-spacing: 2px; }
.away-recap li { font-family: var(--cine-serif); font-size: 15px; line-height: 1.3; }
.away-recap .away-summary { margin: 0 0 8px; color: var(--cine-gold); font: 700 10px var(--cine-title); letter-spacing: 1.6px; text-transform: uppercase; }
.away-recap .away-group h3 { margin: 10px 0 4px; padding-bottom: 3px; border-bottom: 1px solid var(--cine-line); color: var(--cine-muted); font: 700 9px var(--cine-title); letter-spacing: 2px; text-transform: uppercase; }
.away-recap .away-group ul { margin: 0 0 4px; padding: 0; list-style: none; }
.away-recap .away-group li { display: grid; grid-template-columns: 18px 1fr; gap: 6px; align-items: start; margin: 0; padding: 4px 0; font-size: 14px; line-height: 1.25; }
.away-recap .away-icon { color: var(--cine-dim); font-family: 'DM Sans', sans-serif; font-size: 12px; line-height: 1.5; text-align: center; }
.away-recap .away-text b { color: var(--cine-ink); font-weight: 700; }
.away-recap .away-text small { display: block; color: var(--cine-dim); font: 11px 'DM Sans', sans-serif; }
.away-recap .away-battle .away-icon { color: #d08a5a; }
.away-recap .away-fall .away-icon, .away-recap .away-fall b { color: #e0705a; }
.away-recap .away-ring .away-icon, .away-recap .away-ring .away-text { color: var(--cine-gold-hi); }
.away-recap .away-move .away-icon { color: var(--cine-gold); }
.move-preview-over { color: #e0705a !important; font-weight: 600; }
@media (max-width: 760px) {
  .game-app { min-height: 0; }
  .game-topbar { min-height: 44px; gap: 10px; padding: 0 12px; }
  .map-scale-chip { display: none; }
  .game-brand { gap: 7px; }
  .game-brand-mark { width: 30px; height: 30px; font-size: 21px; }
  .game-brand strong { font-size: 14px; }
  .game-brand small { font-size: 7px; }
  .game-topbar-title { padding-left: 10px; font-size: 8px; letter-spacing: 1px; }
  .game-topbar-actions { gap: 7px; }
  .game-view-switcher { display: none; }
  .map-editor-link { font-size: 9px; }
  .game-status { gap: 5px; font-size: 8px; }
  .welcome-card { padding: 25px 22px 20px; }
  .host-layout { flex-direction: column; overflow-y: auto; }
  .host-sidebar { width: 100%; flex: none; overflow: visible; padding: 17px 15px; border-right: 0; }
  .host-sidebar .roster-group { display: inline-block; width: calc(50% - 5px); vertical-align: top; }
  .host-sidebar .dark-group { margin-left: 6px; }
  .roster-row { align-items: flex-start; flex-direction: column; gap: 2px; }
  .roster-row span { text-align: left; }
  .setup-map { min-height: 260px; flex: none; padding: 8px; }
  .seat-screen { display: block; padding: 12px; }
  .seat-card { padding: 18px 13px; }
  .seat-columns { grid-template-columns: 1fr; gap: 10px; margin: 14px 0; }
  .seat-status { max-width: 82px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lobby-screen { padding: 12px 10px 20px; }
  .invite-panel { min-height: 74px; margin-bottom: 12px; }
  .invite-panel>div { padding: 9px; }
  .invite-panel strong { overflow-wrap: anywhere; font-size: 10px; }
  .invite-panel .invite-code { font-size: 19px; }
  .invite-panel button { right: 6px; bottom: 6px; padding: 4px 8px; font-size: 9px; }
  .invite-panel small { position: static; transform: none; font-size: 8px; }
  .lobby-teams { grid-template-columns: 1fr; gap: 10px; }
  .lobby-team { min-height: 0; }
  .lobby-team h2 { padding: 9px 12px; }
  .lobby-seat { min-height: 52px; margin: 5px 7px; width: calc(100% - 14px); gap: 7px; padding: 6px 8px; }
  .lobby-seat .seat-avatar { width: 29px; height: 29px; }
  .lobby-seat .seat-status { max-width: 85px; }
  .campaign-layout,.campaign-layout.character-layout { display: flex; flex: 1; flex-direction: column; min-height: 0; }
  .campaign-sidebar { display: none; }
  .campaign-mobile-heading { min-height: 39px; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 12px; color: #e2d096; font-size: 10px; }
  .campaign-mobile-heading span { overflow: hidden; color: #d2dcd3; text-overflow: ellipsis; white-space: nowrap; }
  /* Phones: the map fills the screen above a compact action dock. */
  .game-map-panel { flex: 1 1 auto; min-height: 0; }
  .campaign-mobile-heading, .character-sidebar, .player-bottom-nav { display: none !important; }
  .game-topbar-title, .map-editor-link { display: none; }
  .play-map-stage { position: relative; min-height: 0; display: block; overflow: hidden; overscroll-behavior: contain; touch-action: none; }
  /* The map is as tall as the stage (twice as wide), centered; drag sideways to pan. */
  .play-map-world { position: absolute; top: 0; left: 50%; height: 100%; width: auto; max-width: none; aspect-ratio: 1774 / 887; translate: -50% 0; }
  .region-label { font-size: 12px; }
  .campaign-party-icon { width: 20px; height: 20px; border-width: 1.5px; font-size: 8px; }
  .campaign-party-icon.multi-initial { font-size: 7px; }
  .map-icon-marker.own .campaign-party-icon { box-shadow: 0 0 0 3px #f4de7b55,0 1px 4px #101b20; }
  .map-icon-marker.active .campaign-party-icon { outline-width: 1.5px; outline-offset: 2px; }
  .stronghold-icon { width: 13px; height: 13px; }
  .garrison-pips { gap: 1px; }
  .garrison-pips i { width: 3px; height: 3px; }
  .ring-site-icon { width: 16px; height: 16px; border-width: 1.5px; font-size: 12px; box-shadow: 0 0 0 2px #8c492f77; }
  .map-zoom-controls { top: 8px; right: 8px; grid-template-columns: minmax(32px, auto); gap: 4px; padding: 4px; }
  .map-zoom-controls button { min-height: 32px; font-size: 16px; }
  .map-zoom-controls .map-follow { padding: 0 5px; letter-spacing: 0; }
  .map-zoom-controls span, .map-zoom-controls button[aria-label="Reset map view"] { display: none; }
  .map-instruction { top: 8px; padding: 6px 10px; font-size: 10px; }
  .mobile-dock { position: relative; z-index: 31; display: grid; gap: 6px; flex: none; padding: 8px 10px calc(8px + env(safe-area-inset-bottom)); border-top: 1px solid #314247; background: #111e23; }
  .dock-status { display: flex; align-items: center; gap: 8px; min-width: 0; color: #cdd6cf; font-size: 11px; }
  .dock-status strong { color: #f0e2b0; font-size: 13px; }
  .dock-status span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dock-turn { margin-left: auto; color: #9ba6a0; }
  .dock-turn.mine { color: #e0c47a; font-weight: 700; }
  .dock-details { flex: none; height: 26px; padding: 0 10px; border: 1px solid #3f5458; border-radius: 13px; background: transparent; color: #cdd6cf; font: 600 10px 'DM Sans',sans-serif; }
  .dock-hint { margin: 0; color: #e0c3b3; font-size: 10px; }
  .dock-actions { display: flex; flex-wrap: wrap; gap: 6px; }
  .dock-actions button { flex: 1 1 0; min-width: 88px; min-height: 40px; margin: 0; padding: 0 8px; font-size: 11px; }
  .dock-actions .gold-button { flex-grow: 2; }
  .chronicle-label, .tutorial-label { display: none; }
  .tutorial-icon { display: inline; font-weight: 800; }
  .game-topbar-actions .rules-toggle { min-width: 36px; min-height: 36px; }
  .dock-burden { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 8px; color: var(--cine-muted); font-size: 10px; letter-spacing: .4px; }
  .dock-burden .burden-track i { height: 6px; }
  .dock-burden.eye-2 span, .dock-burden.eye-3 span { color: #ff9a7a; }
  .map-scale-chip { left: 8px; bottom: 8px; font-size: 8px; }
  .dock-attack { border-color: #a85b4b; color: #f1d2c6; }
  .mobile-sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 30; display: grid; gap: 12px; max-height: 70dvh; overflow-y: auto; padding: 14px 14px calc(96px + env(safe-area-inset-bottom)); border-top: 1px solid #3f5458; border-radius: 14px 14px 0 0; background: #132127; box-shadow: 0 -10px 30px #0009; }
  .mobile-sheet .eyebrow { margin: 0 0 4px; }
  .mobile-sheet .character-stats { margin: 0; }
  .sheet-section p { display: flex; justify-content: space-between; gap: 10px; margin: 0; padding: 5px 0; border-bottom: 1px solid #22343a; color: #d2dcd3; font-size: 11px; }
  .sheet-section p.active span { color: #e0c47a; }
  .sheet-section small { color: #9ba6a0; }
  .sheet-section .sheet-event { display: block; color: #c4c6b5; }
  .map-marker-info { max-width: 150px; padding: 6px 7px; }
  .map-marker-info strong { font-size: 9px; }
  .battle-panel,.battle-hint { grid-column: 1 / -1; }
  .character-sidebar { flex: 1; overflow-y: auto; padding: 10px 14px 14px; border: 0; }
  .character-sidebar .back-link { display: none; }
  .character-sidebar>.eyebrow { margin: 0; }
  .character-sidebar h1 { margin: 3px 0; font-size: 24px; }
  .character-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 0 12px; margin: 9px 0; padding: 6px 9px; }
  .character-stats div { min-height: 37px; flex-direction: column; justify-content: center; gap: 3px; padding: 4px 0; }
  .character-stats dd { text-align: left; }
  .character-actions { grid-template-columns: 1fr 1fr; gap: 7px; }
  .character-actions .gold-button,.action-button { min-height: 42px; font-size: 10px; }
  .character-actions .move-preview,.character-actions .attack-title { grid-column: 1 / -1; }
  .move-preview .gold-button { grid-column: auto; }
  .ring-warning,.turn-notice { margin: 8px 0; padding: 8px; font-size: 9px; }
  .player-bottom-nav { min-height: 53px; display: flex; flex: none; border-top: 1px solid #314247; background: #111e23; padding-bottom: env(safe-area-inset-bottom); }
  .player-bottom-nav button { flex: 1; border: 0; background: transparent; color: #a8b7ae; font: 600 11px 'DM Sans',sans-serif; }
  .player-bottom-nav button.selected { color: #e0c47a; box-shadow: inset 0 2px #c7a660; }
}
@media (max-width: 430px) {
  .game-brand > span:not(.game-brand-mark) { display: none; }
}
@media (max-width: 390px) {
  .game-topbar { gap: 6px; padding: 0 8px; }
  .game-topbar-title { padding-left: 7px; }
  .map-editor-link { max-width: 42px; overflow: hidden; }
  .game-brand > span:not(.game-brand-mark) { display: none; }
  .host-sidebar .roster-group { width: 100%; }
  .host-sidebar .dark-group { margin-left: 0; }
}
/* Table talk choice on the host's setup screen */
.chat-mode { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; margin-bottom: 12px; }
.chat-mode button { padding: 7px 4px; border: 1px solid var(--cine-line, rgba(217,178,106,.16)); border-radius: 6px; background: rgba(6,5,8,.7); color: #ddd1b6; font: 600 11px var(--cine-title, serif); letter-spacing: .4px; cursor: pointer; text-align: center; }
.chat-mode button small { display: block; margin-top: 2px; color: var(--cine-dim, #6d6557); font: 500 9px var(--cine-body, sans-serif); letter-spacing: 0; }
.chat-mode button.selected { border-color: var(--cine-gold, #d9b26a); background: linear-gradient(#2a2216, #17120c); color: var(--cine-gold-hi, #f4dc9c); box-shadow: 0 0 16px rgba(217,178,106,.16); }
/* Bots */
.bot-actions { display: flex; gap: 4px; margin-left: 6px; }
.bot-actions button, .bot-fill button { min-height: 26px; padding: 0 8px; border: 1px solid var(--cine-line-strong); border-radius: 13px; background: rgba(217,178,106,.05); color: #e1d3b0; font: 600 10px var(--cine-title); letter-spacing: .6px; cursor: pointer; white-space: nowrap; }
.bot-actions button:hover:not(:disabled), .bot-fill button:hover:not(:disabled) { border-color: var(--cine-gold); color: var(--cine-gold-hi); box-shadow: 0 0 10px var(--cine-glow); }
.bot-actions button:disabled, .bot-fill button:disabled, .bot-remove:disabled { opacity: .45; cursor: wait; }
.bot-remove { width: 24px; height: 24px; flex: none; margin-left: 6px; border: 1px solid var(--cine-line); border-radius: 50%; background: transparent; color: var(--cine-muted); font-size: 15px; line-height: 1; cursor: pointer; }
.bot-remove:hover:not(:disabled) { border-color: var(--cine-ember); color: #ffd0bc; }
.bot-fill { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; margin: 12px 0 4px; color: var(--cine-muted); font: italic 500 15px var(--cine-serif); }
.bot-tag { margin-left: 6px; padding: 1px 6px; border: 1px solid var(--cine-line-strong); border-radius: 8px; color: var(--cine-gold); font: 600 8px var(--cine-title); font-style: normal; letter-spacing: 1px; text-transform: uppercase; vertical-align: middle; }
@media (max-width: 760px) {
  .lobby-seat { flex-wrap: wrap; }
  .bot-actions { width: 100%; justify-content: flex-end; margin: 4px 0 0; }
}
/* Cinematic theme on phones: dock, sheet and bottom nav surfaces. */
@media (max-width: 760px) {
  .mobile-dock { border-top: 1px solid var(--cine-line-strong); background: linear-gradient(180deg, rgba(18,16,21,.97), rgba(8,7,10,.99)); box-shadow: 0 -12px 30px rgba(0,0,0,.6); }
  .dock-status { color: var(--cine-muted); }
  .dock-status strong { color: var(--cine-gold-hi); font-family: var(--cine-title); letter-spacing: 1px; }
  .dock-turn.mine { color: var(--cine-gold-hi); text-shadow: 0 0 10px var(--cine-glow); }
  .dock-details { border-color: var(--cine-line-strong); color: #e1d3b0; }
  .dock-hint { color: #f0cbb8; }
  .dock-attack { border-color: #b6502f; background: linear-gradient(180deg, #4a1c12, #2a0f0a); color: #ffd6c4; }
  .mobile-sheet { border-top: 1px solid var(--cine-line-strong); background: linear-gradient(180deg, #151217, #0b0a0d); box-shadow: 0 -20px 50px rgba(0,0,0,.8); }
  .sheet-section p { border-bottom-color: rgba(217,178,106,.08); color: #e6dcc6; }
  .sheet-section p.active span { color: var(--cine-gold-hi); }
  .sheet-section small { color: var(--cine-muted); }
  .sheet-section .sheet-event { color: var(--cine-muted); font-family: var(--cine-serif); font-size: 14px; }
  .player-bottom-nav { border-top-color: var(--cine-line-strong); background: #0a090c; }
  .player-bottom-nav button { color: var(--cine-muted); font-family: var(--cine-title); letter-spacing: 1px; }
  .player-bottom-nav button.selected { color: var(--cine-gold-hi); box-shadow: inset 0 2px var(--cine-gold); }
  .play-map-stage::after { box-shadow: inset 0 0 60px 14px rgba(4,3,5,.7); }
  .welcome-card h1 { letter-spacing: 2px; }
}
.pyre {position:absolute;z-index:4;transform:translate(-50%,-85%);width:32px;height:38px;cursor:pointer;border:none;padding:4px;background:none;color:#ffbd57;filter:drop-shadow(0 1px 2px black)}
.pyre svg {display:block;width:100%;height:100%;fill:#311c12;stroke:currentColor;stroke-width:1.5}
.pyre .fire {fill:currentColor;stroke:#ffefb4;transform-origin:50% 62%;filter:drop-shadow(0 0 4px currentColor)}
.pyre.lit {pointer-events:none;color:#a6ffda}
.pyre.dark {color:#ff5d38}
@media(prefers-reduced-motion:no-preference){
  .pyre:not(.lit) .fire {animation:flare 1.2s ease-in-out alternate infinite}
  @keyframes flare {from {transform:scale(.85) rotate(-7deg)} to {transform:scale(1.12) rotate(6deg)}}
}
</style>
