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
function getAudio() {
  if (!audioContext) {
    const Context = window.AudioContext || window.webkitAudioContext
    if (!Context) return null
    audioContext = new Context()
  }
  if (audioContext.state === 'suspended') void audioContext.resume()
  return audioContext
}
// Browsers only allow audio after a tap or click, so the first one unlocks it.
export function unlockAudio() {
  getAudio()
  window.removeEventListener('pointerdown', unlockAudio)
}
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
function tone(audio, out, { type = 'sine', freq, to, at, attack = 0.01, decay = 0.4, peak = 0.3 }) {
  const osc = audio.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + attack + decay)
  const gain = envelope(audio, at, peak, attack, decay)
  osc.connect(gain).connect(out)
  osc.start(at)
  osc.stop(at + attack + decay + 0.05)
}
function noise(audio, out, { at, seconds = 0.05, freq = 2500, q = 1.2, peak = 0.4, type = 'bandpass' }) {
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
  chime(audio, out, now) {
    tone(audio, out, { freq: 880, at: now, decay: 0.5, peak: 0.15 })
    tone(audio, out, { freq: 1318.5, at: now + 0.09, decay: 0.6, peak: 0.12 })
  },
}
export function playSound(name) {
  if (!soundOn.value || !sounds[name]) return
  const audio = getAudio()
  if (!audio || audio.state !== 'running') return
  const out = audio.createGain()
  out.gain.value = 0.7
  out.connect(audio.destination)
  sounds[name](audio, out, audio.currentTime + 0.01)
}
