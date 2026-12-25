/**
 * Sound effects for every campaign, synthesized (no audio files). Off until this device turns
 * them on; the choice is shared by all the games.
 */
import { ref } from 'vue'

function readSoundPref() {
  // Off unless this device has turned it on.
  try { return window.localStorage.getItem('wargames:sound') === 'on' } catch { return false }
}
export const soundOn = ref(readSoundPref())
export function toggleSound() {
  soundOn.value = !soundOn.value
  try { window.localStorage.setItem('wargames:sound', soundOn.value ? 'on' : 'off') } catch { /* not saved */ }
  if (soundOn.value) playSound('chime')
}
let audioContext = null
export function getAudio() {
  if (!audioContext) {
    const Context = window.AudioContext || window.webkitAudioContext
    if (!Context) return null
    audioContext = new Context()
  }
  // Phones also report 'interrupted' after a call or the lock screen.
  if (audioContext.state !== 'running') audioContext.resume().catch(() => {})
  return audioContext
}
// Browsers only allow audio after a tap, click or key. On phones that counts when the finger lifts,
// not when it lands. Keep listening, because a call or the lock screen can stop audio again.
const gestures = []
export function onGesture(action) { gestures.push(action) }
function unlock() {
  if (!wantsAudio()) return
  getAudio()
  gestures.forEach(action => action())
}
function wantsAudio() {
  try { return soundOn.value || window.localStorage.getItem('wargames:music') === 'on' } catch { return soundOn.value }
}
for (const type of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(type, unlock, { capture: true, passive: true })
function noiseBuffer(audio, seconds) {
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * seconds), audio.sampleRate)
  const data = buffer.getChannelData(0)
  for (let index = 0; index < data.length; index += 1) data[index] = Math.random() * 2 - 1
  return buffer
}
function envelope(audio, at, peak, attack, decay) {
  const gain = audio.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(peak, at + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay)
  return gain
}
export function tone(audio, out, { type = 'sine', freq, to, at, attack = 0.01, decay = 0.4, peak = 0.3 }) {
  const osc = audio.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + attack + decay)
  const gain = envelope(audio, at, peak, attack, decay)
  osc.connect(gain).connect(out)
  osc.start(at)
  osc.stop(at + attack + decay + 0.05)
}
export function noise(audio, out, { at, seconds = 0.05, freq = 2500, q = 1.2, peak = 0.4, type = 'bandpass' }) {
  const source = audio.createBufferSource()
  source.buffer = noiseBuffer(audio, seconds + 0.05)
  const filter = audio.createBiquadFilter()
  filter.type = type
  filter.frequency.value = freq
  filter.Q.value = q
  const gain = envelope(audio, at, peak, 0.004, seconds)
  source.connect(filter).connect(gain).connect(out)
  source.start(at)
}
const sounds = {
  // Dice tumbling in a cup: a scatter of short clicks.
  dice(audio, out, now) {
    for (let index = 0; index < 14; index += 1) {
      noise(audio, out, { at: now + index * 0.055 + Math.random() * 0.03, seconds: 0.035,
        freq: 1800 + Math.random() * 2200, peak: 0.25 + Math.random() * 0.25 })
    }
  },
  // Steel on steel.
  clash(audio, out, now) {
    noise(audio, out, { at: now, seconds: 0.35, freq: 3500, type: 'highpass', q: 0.7, peak: 0.35 })
    tone(audio, out, { type: 'triangle', freq: 1270, at: now, decay: 0.7, peak: 0.12 })
    tone(audio, out, { type: 'triangle', freq: 1893, at: now, decay: 0.55, peak: 0.08 })
  },
  // A war horn for a captured stronghold.
  horn(audio, out, now) {
    const filter = audio.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 900
    filter.connect(out)
    tone(audio, filter, { type: 'sawtooth', freq: 147, at: now, attack: 0.12, decay: 1.1, peak: 0.28 })
    tone(audio, filter, { type: 'sawtooth', freq: 220, at: now + 0.05, attack: 0.15, decay: 1.0, peak: 0.18 })
  },
  // The Ring destroyed: a rising, bright chord.
  victory(audio, out, now) {
    [261.6, 329.6, 392, 523.3, 659.3].forEach((freq, index) =>
      tone(audio, out, { type: 'triangle', freq, at: now + index * 0.18, attack: 0.05, decay: 1.8, peak: 0.16 }))
  },
  // The Ring seized: a low, falling drone.
  doom(audio, out, now) {
    tone(audio, out, { type: 'sawtooth', freq: 110, to: 55, at: now, attack: 0.2, decay: 2.2, peak: 0.2 })
    tone(audio, out, { type: 'sine', freq: 130.8, to: 65, at: now + 0.1, attack: 0.2, decay: 2.0, peak: 0.2 })
  },
  // Three low drum beats as a battle begins.
  drums(audio, out, now) {
    [0, 0.32, 0.64].forEach((offset, index) => {
      tone(audio, out, { freq: index === 2 ? 70 : 82, to: 45, at: now + offset, attack: 0.005, decay: 0.42, peak: index === 2 ? 0.55 : 0.4 })
      noise(audio, out, { at: now + offset, seconds: 0.08, freq: 180, type: 'lowpass', q: 0.8, peak: 0.25 })
    })
  },
  // The Eye wakes: a deep swell under a rush of wind.
  eye(audio, out, now) {
    tone(audio, out, { type: 'sawtooth', freq: 55, to: 41, at: now, attack: 0.5, decay: 2.8, peak: 0.22 })
    tone(audio, out, { type: 'sine', freq: 82.4, to: 61.7, at: now + 0.1, attack: 0.5, decay: 2.6, peak: 0.2 })
    noise(audio, out, { at: now, seconds: 1.8, freq: 420, type: 'lowpass', q: 1, peak: 0.28 })
  },
  // Fleet actions in The Vesper War.
  gun(audio, out, now) {
    noise(audio, out, { at: now, seconds: 0.12, freq: 900 + Math.random() * 700, q: 0.9, peak: 0.1 })
    tone(audio, out, { type: 'square', freq: 340 + Math.random() * 90, to: 90, at: now, attack: 0.004, decay: 0.12, peak: 0.035 })
  },
  lance(audio, out, now) {
    tone(audio, out, { type: 'sawtooth', freq: 70, to: 52, at: now, attack: 0.03, decay: 0.9, peak: 0.2 })
    tone(audio, out, { type: 'sine', freq: 1240, to: 610, at: now, attack: 0.02, decay: 0.7, peak: 0.05 })
    noise(audio, out, { at: now, seconds: 0.6, freq: 2600, q: 2.5, peak: 0.08 })
  },
  hit(audio, out, now) { noise(audio, out, { at: now, seconds: 0.18, freq: 420, type: 'lowpass', q: 0.9, peak: 0.16 }) },
  boom(audio, out, now) {
    noise(audio, out, { at: now, seconds: 0.9, freq: 260, type: 'lowpass', q: 0.7, peak: 0.45 })
    tone(audio, out, { freq: 88, to: 30, at: now, attack: 0.006, decay: 0.8, peak: 0.4 })
  },
  bigboom(audio, out, now) {
    noise(audio, out, { at: now, seconds: 2.4, freq: 190, type: 'lowpass', q: 0.7, peak: 0.6 })
    tone(audio, out, { freq: 72, to: 22, at: now, attack: 0.01, decay: 2.2, peak: 0.55 })
    tone(audio, out, { type: 'triangle', freq: 180, to: 40, at: now + 0.05, attack: 0.01, decay: 1.1, peak: 0.2 })
  },
  engines(audio, out, now) {
    tone(audio, out, { type: 'sawtooth', freq: 41, to: 49, at: now, attack: 0.7, decay: 1.9, peak: 0.13 })
    noise(audio, out, { at: now, seconds: 2.4, freq: 150, type: 'lowpass', q: 0.8, peak: 0.16 })
  },
  jump(audio, out, now) {
    tone(audio, out, { type: 'sine', freq: 90, to: 520, at: now, attack: 0.35, decay: 0.5, peak: 0.14 })
    noise(audio, out, { at: now + 0.35, seconds: 0.7, freq: 1100, q: 0.7, peak: 0.12 })
  },
  pick(audio, out, now) { tone(audio, out, { type: 'triangle', freq: 392, at: now, attack: 0.005, decay: 0.16, peak: 0.08 }); tone(audio, out, { type: 'triangle', freq: 587, at: now + 0.05, attack: 0.005, decay: 0.2, peak: 0.06 }) },
  alarm(audio, out, now) { [0, 0.42].forEach(gap => tone(audio, out, { type: 'triangle', freq: 311, to: 233, at: now + gap, attack: 0.02, decay: 0.4, peak: 0.14 })) },
  chime(audio, out, now) {
    tone(audio, out, { freq: 880, at: now, decay: 0.5, peak: 0.15 })
    tone(audio, out, { freq: 1318.5, at: now + 0.09, decay: 0.6, peak: 0.12 })
  },
}
export function playSound(name) {
  if (!soundOn.value || !sounds[name]) return
  const audio = getAudio()
  if (!audio) return
  if (audio.state === 'running') return start(audio, name)
  // Waking takes a moment; a sound that would arrive late is dropped rather than played out of place.
  const asked = Date.now()
  audio.resume().then(() => { if (Date.now() - asked < 600) start(audio, name) }).catch(() => {})
}
function start(audio, name) {
  const out = audio.createGain()
  out.gain.value = 0.7
  out.connect(audio.destination)
  sounds[name](audio, out, audio.currentTime + 0.01)
}
