/** Everything Saturnine keeps on this device: campaign, battle in progress, saved armies and settings. */
import { reactive, watch } from 'vue'

const KEY = 'wargames:saturnine', VERSION = 1
const read = (name, fallback) => { try { return JSON.parse(localStorage.getItem(`${KEY}:${name}`)) ?? fallback } catch { return fallback } }
/** False when the device refuses to store it (private mode, or full). */
const write = (name, value) => { try { if (value === null || value === undefined) localStorage.removeItem(`${KEY}:${name}`); else localStorage.setItem(`${KEY}:${name}`, JSON.stringify(value)); return true } catch { return false } }

export const DEFAULTS = { quality: 1, pace: 'standard', text: 1, calm: false, particles: true, colours: 'legion', confirm: true, follow: true, hints: true, labels: true, effects: 0.8, ambience: 0.6, music: 0.5 }
export const settings = reactive({ ...DEFAULTS, ...read('settings', {}) })
if (matchMedia('(prefers-reduced-motion: reduce)').matches && !read('settings', null)) settings.calm = true
watch(settings, value => write('settings', value))

export const loadCampaign = () => { const c = read('campaign', null); return c?.v === VERSION ? c : null }
export const saveCampaign = c => write('campaign', c)
export const loadBattle = () => { const b = read('battle', null); return b?.state?.v === 1 ? b : null }
export const saveBattle = b => write('battle', b)
export const loadArmies = () => read('armies', [])
export const saveArmies = list => write('armies', list)
export const loadSeen = () => new Set(read('seen', []))
export const saveSeen = set => write('seen', [...set])
export const loadSkirmish = () => read('skirmish', null)
export const saveSkirmish = s => write('skirmish', s)
/** Seats at shared tables, newest last. A cookie the page cannot read is what proves a seat; this only remembers where to look. */
export const loadSeats = () => { const list = read('seats', []); return Array.isArray(list) ? list.filter(s => /^[A-Z0-9]{6}$/.test(s?.code) && /^[a-z]$/.test(s?.seat)) : [] }
export const saveSeat = s => write('seats', [...loadSeats().filter(x => x.code !== s.code || x.seat !== s.seat), s].slice(-8))
export const dropSeat = (code, seat) => write('seats', loadSeats().filter(x => x.code !== code || (seat && x.seat !== seat)))
export const loadName = () => read('name', '')
export const saveName = name => write('name', name)
export const loadReplay = () => read('replay', null)
export const saveReplay = r => write('replay', r)
/** One line for the start page: what is waiting here, or null. */
export function waiting() { const b = loadBattle(), c = loadCampaign(); if (b) return { title: b.state.mission.name, text: `Turn ${b.state.turn} of ${b.state.mission.turns}` }; return c && !c.ended ? { title: 'Isstvan V campaign', text: c.done.length ? `${c.done.length} ${c.done.length === 1 ? 'battle' : 'battles'} fought` : 'Not yet landed' } : null }
