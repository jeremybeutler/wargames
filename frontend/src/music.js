/**
 * Quiet background music, synthesized so there is nothing to download or license. Off until this
 * device turns it on. Your own files play instead where they exist (frontend/public/music/, kept
 * out of git).
 */
import { ref } from 'vue'
import { getAudio, noise, onGesture, tone } from './sounds.js'

const FILES = { lobby: '/music/theme.mp3', campaign: '/music/ambience.mp3', thrones: '/music/winterfell.mp3' }
const BAR = 6
// Notes in Hz. Each chord is bass, then the pad; the melody wanders over the scale.
const MOODS = {
  thrones: { drum: true, cutoff: 620, scale: [293.7, 329.6, 349.2, 392, 440, 466.2, 523.3, 587.3],
    chords: [[73.4, 146.8, 174.6, 220], [58.3, 146.8, 174.6, 233.1], [49, 146.8, 196, 233.1], [55, 164.8, 220, 261.6]] },
  // Slow and wide, over a low pulse: a watch kept through a long night.
  vesper: { drum: true, cutoff: 540, scale: [277.2, 311.1, 370, 415.3, 466.2, 554.4, 622.3, 740],
    chords: [[46.2, 138.6, 207.7, 277.2], [61.7, 123.5, 185, 311.1], [51.9, 155.6, 207.7, 246.9], [55, 138.6, 220, 277.2]] },
  ring: { drum: false, cutoff: 900, scale: [293.7, 329.6, 392, 440, 493.9, 587.3, 659.3, 784],
    chords: [[98, 196, 246.9, 293.7], [82.4, 164.8, 196, 246.9], [65.4, 164.8, 196, 261.6], [73.4, 146.8, 220, 293.7]] },
}

export const musicOn = ref(readPref())
function readPref() {
  try { return localStorage.getItem('wargames:music') === 'on' } catch { return false }
}

let scene = '', files = null, playing = null
const players = {}

export function toggleMusic() {
  musicOn.value = !musicOn.value
  try { localStorage.setItem('wargames:music', musicOn.value ? 'on' : 'off') } catch { /* not saved */ }
  refresh()
}
/** 'thrones', 'vesper', or 'lobby' / 'campaign' for War of the Ring. Empty stops the music. */
export function setMusicScene(next) {
  if (scene === next) return
  scene = next
  if (scene in FILES && !files) void findFiles()
  refresh()
}

async function findFiles() {
  files = {}
  await Promise.all(Object.entries(FILES).map(async ([name, url]) => {
    try {
      const response = await fetch(url, { method: 'HEAD' })
      // Servers may answer unknown paths with the page itself, so check the type too.
      if (response.ok && (response.headers.get('content-type') || '').startsWith('audio/')) files[name] = url
    } catch { /* no file */ }
  }))
  refresh()
}

function wantedSource() {
  if (!musicOn.value || !scene || document.hidden) return ''
  if (scene === 'vesper') return 'vesper'
  if (scene === 'thrones') return files?.thrones || 'thrones'
  return files?.[scene] || files?.lobby || files?.campaign || 'ring'
}

function refresh() {
  // On iPhones, music plays even with the ringer off; sound effects alone respect it.
  try { if (navigator.audioSession) navigator.audioSession.type = musicOn.value ? 'playback' : 'auto' } catch { /* older phones */ }
  const source = wantedSource()
  if (playing?.source === source) return playing.wake?.()
  playing?.stop()
  playing = !source ? null : MOODS[source] ? synth(source) : file(source)
}

function file(source) {
  const audio = players[source] ||= Object.assign(new Audio(source), { loop: true, volume: 0.4 })
  const wake = () => audio.play().catch(error => {
    // Before the first tap this is only "not yet"; anything else means the file is unusable.
    if (['NotAllowedError', 'AbortError'].includes(error.name)) return
    files = {}
    refresh()
  })
  void wake()
  return { source, wake, stop: () => audio.pause() }
}

function room(audio) {
  const length = audio.sampleRate * 2.5
  const impulse = audio.createBuffer(2, length, audio.sampleRate)
  for (let side = 0; side < 2; side += 1) {
    const data = impulse.getChannelData(side)
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3
  }
  const reverb = audio.createConvolver()
  reverb.buffer = impulse
  return reverb
}

function synth(source) {
  const audio = getAudio()
  if (!audio) return { source, stop() {} }
  const mood = MOODS[source]
  const out = audio.createGain(), dry = audio.createGain(), reverb = room(audio)
  out.gain.value = 0.5
  dry.connect(out)
  dry.connect(reverb).connect(out)
  out.connect(audio.destination)
  let next = 0, bar = 0, note = 3
  function pad(freq, at, peak) {
    const osc = audio.createOscillator(), filter = audio.createBiquadFilter(), gain = audio.createGain()
    osc.type = 'sawtooth'
    osc.frequency.value = freq
    osc.detune.value = Math.random() * 12 - 6
    filter.type = 'lowpass'
    filter.frequency.value = mood.cutoff
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(peak, at + 2)
    gain.gain.setValueAtTime(peak, at + BAR - 1)
    gain.gain.linearRampToValueAtTime(0, at + BAR + 1.5)
    osc.connect(filter).connect(gain).connect(dry)
    osc.start(at)
    osc.stop(at + BAR + 1.6)
  }
  function playBar(at) {
    const [bass, ...chord] = mood.chords[Math.floor(bar / 2) % mood.chords.length]
    pad(bass, at, 0.16)
    chord.forEach(freq => pad(freq, at, 0.06))
    // Two bars of melody, then one to breathe.
    if (bar % 3 !== 2) {
      for (let beat = 0; beat < 6; beat += 1) {
        if (Math.random() < 0.4) continue
        note = Math.max(0, Math.min(mood.scale.length - 1, note + Math.floor(Math.random() * 5) - 2))
        tone(audio, dry, { type: 'triangle', freq: mood.scale[note], at: at + beat, attack: 0.02, decay: 2.2, peak: 0.1 })
      }
    }
    if (mood.drum && bar % 2 === 0) {
      for (const offset of [0, 0.75]) {
        tone(audio, dry, { freq: 74, to: 42, at: at + offset, attack: 0.01, decay: 0.7, peak: 0.24 })
        noise(audio, dry, { at: at + offset, seconds: 0.08, freq: 160, type: 'lowpass', q: 0.8, peak: 0.08 })
      }
    }
    bar += 1
  }
  // The clock stands still until a tap allows sound, so the first bar simply waits for it.
  const tick = () => {
    if (audio.state !== 'running') return
    if (next < audio.currentTime) next = audio.currentTime + 0.1
    if (next < audio.currentTime + 2) { playBar(next); next += BAR }
  }
  const timer = setInterval(tick, 400)
  tick()
  return { source, wake: tick, stop() {
    clearInterval(timer)
    out.gain.setTargetAtTime(0, audio.currentTime, 0.25)
    setTimeout(() => out.disconnect(), 1500)
  } }
}

onGesture(refresh)
document.addEventListener('visibilitychange', refresh)
