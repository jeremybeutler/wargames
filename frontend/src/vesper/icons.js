import { h } from 'vue'
import { SIGILS } from './data.js'

const ICONS = {
  gate: 'M4 21V10a8 8 0 0 1 16 0v11M8 21V11a4 4 0 0 1 8 0v10M12 2V0M2 21h20',
  depot: 'M3 8l9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9',
  fort: 'M4 21V6h3v3h3V6h4v3h3V6h3v15zM10 21v-5a2 2 0 0 1 4 0v5',
  bounty: 'M12 2l3 6.500 7 .8-5.200 4.800L18.200 21 12 17.500 5.800 21l1.400-6.900L2 9.300l7-.8z',
  swords: 'M4 4l12 12M20 4L8 16M6 14l4 4M18 14l-4 4M5 19l2-2M19 19l-2-2',
  jump: 'M3 12h13M11 6l6 6-6 6M20 5v14',
  ships: 'M12 2l4 9-4 11-4-11zM8 11l-5 6 6-1M16 11l5 6-6-1',
  supply: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',
  eye: 'M2 12c4-7 16-7 20 0-4 7-16 7-20 0zM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  book: 'M4 4h7a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-5a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h5z',
  back: 'M15 4l-8 8 8 8', close: 'M5 5l14 14M19 5L5 19', copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
}
/** One line-drawn mark: a fleet's emblem or an interface icon. */
export const Mark = ({ name }) => h('svg', { class: 'mark', viewBox: '0 0 24 24', 'aria-hidden': 'true' },
  [h('path', { d: SIGILS[name] || ICONS[name] || '' })])
Mark.props = ['name']
/** The same marks as a bare path, for use inside a drawing. */
export const Glyph = ({ name }) => h('path', { class: 'glyph', d: SIGILS[name] || ICONS[name] || '' })
Glyph.props = ['name']
