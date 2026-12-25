/** Seeded dice. The whole random state is one integer kept in the game state, so battles save, resume and replay exactly. */
export function next(holder) {
  let t = (holder.rng = (holder.rng + 0x6d2b79f5) >>> 0)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const d6 = holder => 1 + Math.floor(next(holder) * 6)
export const roll = (holder, count) => Array.from({ length: count }, () => d6(holder))
export function seedFrom(text) {
  let hash = 2166136261
  for (const char of String(text)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  return hash >>> 0
}
