/**
 * The table itself: ground mesh, painted once on the GPU into a texture, plus an overlay canvas that the tactical
 * markings are drawn on so they lie on the terrain instead of floating above it.
 */
import { BufferAttribute, BufferGeometry, CanvasTexture, ClampToEdgeWrapping, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, OrthographicCamera, PlaneGeometry, RepeatWrapping, RGBAFormat, Scene, ShaderMaterial, UnsignedByteType, Vector2, WebGLRenderTarget } from 'three'
import { groundHeight } from '../engine/terrain.js'
import { dist, inPoly, pointPoly, pointSegment, smooth } from '../engine/geometry.js'
import { hash, Kit } from './kit.js'
import { grain, NOISE, sceneryMaterial } from './paint.js'
import { scatter, solidProp } from './props.js'

const noise2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = smooth(x - i), g = smooth(y - j), h = (a, b) => hash(a * 0.73 + b * 41.37); return (h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - g) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * g }
/** Height of the painted table. Craters and rubble dip and swell for looks; the rules only count hills and trenches. */
export function surface(board) {
  const dents = board.areas.filter(a => a.kind === 'crater' || a.kind === 'rubble')
  const at = (x, y) => {
    let h = groundHeight(board, x, y) + (noise2(x * 0.7, y * 0.7) - 0.5) * 0.12
    for (const a of dents) { const d = dist(x, y, a.x, a.y) / a.r; if (d > 1.35) continue; if (a.kind === 'crater') h += d < 0.86 ? -0.62 * smooth((0.86 - d) / 0.7) + 0.2 * smooth(d / 0.86) : 0.2 * smooth((1.35 - d) / 0.49); else h += 0.34 * smooth((1.1 - d) / 0.8) }
    return h
  }
  // Sampled once; everything that stands on the table reads this grid.
  const step = 0.25, cols = Math.ceil(board.w / step) + 1, rows = Math.ceil(board.h / step) + 1, grid = new Float32Array(cols * rows)
  for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) grid[j * cols + i] = at(i * step, j * step)
  return (x, y) => { const u = Math.max(0, Math.min(cols - 1.001, x / step)), v = Math.max(0, Math.min(rows - 1.001, y / step)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = j * cols + i; return (grid[k] * (1 - f) + grid[k + 1] * f) * (1 - g) + (grid[k + cols] * (1 - f) + grid[k + cols + 1] * f) * g }
}

function soilMap(board) {
  const s = 4, w = board.w * s, h = board.h * s, data = new Uint8Array(w * h * 4), road = board.decor.find(d => d.kind === 'road'), feet = board.solids.map(q => (q.r ? null : boxOf(q)))
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
    const x = (i + 0.5) / s, y = (j + 0.5) / s, k = (j * w + i) * 4
    let scorch = 0, paved = 0, mud = 0, stones = 0
    for (const a of board.areas) {
      if (a.r && dist(x, y, a.x, a.y) < a.r * 1.9) { const d = dist(x, y, a.x, a.y) / a.r; if (a.kind === 'crater') scorch = Math.max(scorch, smooth((1.8 - d) / 1.3)); stones = Math.max(stones, smooth((1.3 - d) / 0.5)) }
      if (a.kind === 'ruin' || a.kind === 'wreckage' || a.kind === 'barricade') { const d = inPoly(a.poly, x, y) ? 0 : pointPoly(a.poly, x, y); stones = Math.max(stones, smooth((1.6 - d) / 1.6) * 0.8); if (a.kind === 'wreckage') scorch = Math.max(scorch, smooth((1.4 - d) / 1.4) * 0.8) }
    }
    for (const t of board.trenches) for (let q = 1; q < t.path.length; q += 1) mud = Math.max(mud, smooth((t.width / 2 + 1 - pointSegment(x, y, ...t.path[q - 1], ...t.path[q])) / 1.1))
    for (const q of board.hills) if (q.square) { const u = Math.abs(x - q.x) / q.rx, v = Math.abs(y - q.y) / q.ry, r = (u ** 5 + v ** 5) ** 0.2; paved = Math.max(paved, smooth((0.8 - r) / 0.06) * 0.85) }
    if (road) paved = Math.max(paved, smooth((road.width / 2 - Math.abs(y - road.y)) / 0.4))
    for (const [n, q] of board.solids.entries()) { if (Math.abs(x - q.x) + Math.abs(y - q.y) > 34) continue; const d = q.r ? dist(x, y, q.x, q.y) - q.r : pointPoly(feet[n], x, y); if (d < 2) { stones = Math.max(stones, smooth((1.4 - d) / 1.4) * 0.5); if (['hull', 'tank', 'pod', 'lander'].includes(q.kind)) scorch = Math.max(scorch, smooth((2 - d) / 2) * 0.75) } }
    data[k] = scorch * 255; data[k + 1] = paved * 255; data[k + 2] = mud * 255; data[k + 3] = stones * 255
  }
  const map = new DataTexture(data, w, h, RGBAFormat, UnsignedByteType); map.magFilter = map.minFilter = LinearFilter; map.needsUpdate = true
  return map
}
const boxOf = q => { const a = (q.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [q.x + u * q.w / 2 * c - v * q.d / 2 * s, q.y + u * q.w / 2 * s + v * q.d / 2 * c]) }

const PAINT = `${NOISE}
varying vec2 vUv; uniform sampler2D uSoil; uniform vec2 uSize; uniform float uSeed;
void main(){
  vec2 p=vUv*uSize; vec4 s=texture2D(uSoil,vUv); vec3 q=vec3(p,uSeed);
  float big=fbm(q*.16), mid=fbm(q*.7+3.), fine=fbm(q*3.1+9.), grit=n3(q*13.);
  vec3 ash=mix(vec3(.082,.071,.064),vec3(.15,.128,.112),smoothstep(.3,.75,mid*.6+fine*.4));
  vec3 sand=mix(vec3(.034,.031,.031),vec3(.066,.058,.054),fine);
  vec3 c=mix(ash,sand,smoothstep(.42,.6,big*.75+mid*.25)); float rough=.95;
  c=mix(c,vec3(.17,.1,.062)*(.6+fine*.7),smoothstep(.6,.76,fbm(q*.34+21.))*.45);
  c*=.72+grit*.5;
  float cr=fbm(q*1.6+40.); float crack=smoothstep(.022,.0,abs(cr-.5))*smoothstep(.45,.6,big); c*=1.-crack*.55;
  vec2 tile=p/2.4; vec2 id=floor(tile); vec2 f=fract(tile); float line=min(min(f.x,1.-f.x),min(f.y,1.-f.y));
  float broken=step(.3,n3(vec3(id*1.7,uSeed))+.12); vec3 stone=mix(vec3(.105,.098,.092),vec3(.17,.156,.142),n3(vec3(id*3.1,2.)))*(.68+fine*.55); stone*=smoothstep(.0,.035,line)*.75+.25;
  float pv=s.g*broken*smoothstep(.2,.42,fbm(q*.9+60.)+s.g*.12); c=mix(c,stone,pv); rough=mix(rough,.78,pv);
  vec3 stones=mix(vec3(.09,.083,.078),vec3(.2,.185,.17),n3(q*5.)); c=mix(c,stones*(.5+grit*.7),smoothstep(.35,.8,s.a*.7+n3(q*3.7)*.5)*.7);
  vec3 mud=vec3(.052,.038,.028)*(.7+fine*.6); c=mix(c,mud,s.b*.85); rough=mix(rough,.55,s.b*smoothstep(.45,.7,mid));
  c=mix(c,vec3(.012,.011,.011),smoothstep(.15,.9,s.r*(.55+fine*.8))*.86);
  gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),rough);
}`

function detailMap() {
  const n = 256, h = new Float32Array(n * n), data = new Uint8Array(n * n * 4), tiled = (x, y, f) => { const u = x / n * f, v = y / n * f, i = Math.floor(u), j = Math.floor(v), a = smooth(u - i), b = smooth(v - j), g = (p, q) => hash((p % f) * 1.31 + (q % f) * 57.7 + f); return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b }
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) h[j * n + i] = tiled(i, j, 9) * 0.32 + tiled(i, j, 27) * 0.34 + tiled(i, j, 74) * 0.34
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) { const a = h[j * n + (i + 1) % n] - h[j * n + (i + n - 1) % n], b = h[((j + 1) % n) * n + i] - h[((j + n - 1) % n) * n + i], k = (j * n + i) * 4; data[k] = 128 - a * 520; data[k + 1] = 128 - b * 520; data[k + 2] = h[j * n + i] * 255; data[k + 3] = 255 }
  const map = new DataTexture(data, n, n); map.wrapS = map.wrapT = RepeatWrapping; map.magFilter = LinearFilter; map.minFilter = LinearMipmapLinearFilter; map.generateMipmaps = true; map.anisotropy = 4; map.needsUpdate = true
  return map
}

export const PX = 24 // overlay pixels per inch
export function buildTable(board, renderer, shared, { quality = 2, tints = [] } = {}) {
  const group = new Group(), heightAt = surface(board), { w, h } = board, disposables = []
  const keep = x => { disposables.push(x); return x }
  // Paint the ground once.
  const px = Math.min([18, 26, 34][quality], 4096 / Math.max(w, h)), target = keep(new WebGLRenderTarget(Math.round(w * px), Math.round(h * px), { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, depthBuffer: false })), soil = keep(soilMap(board))
  target.texture.anisotropy = 8; target.texture.wrapS = target.texture.wrapT = ClampToEdgeWrapping
  const painter = new ShaderMaterial({ uniforms: { uGrain3: grain, uSoil: { value: soil }, uSize: { value: new Vector2(w, h) }, uSeed: { value: board.id.length * 7.7 + w } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: PAINT }), quad = new PlaneGeometry(2, 2), stage = new Scene()
  stage.add(new Mesh(quad, painter)); const old = renderer.getRenderTarget(); renderer.setRenderTarget(target); renderer.render(stage, new OrthographicCamera()); renderer.setRenderTarget(old); quad.dispose(); painter.dispose()

  const canvas = document.createElement('canvas'); canvas.width = w * PX; canvas.height = h * PX
  const overlay = keep(new CanvasTexture(canvas)); overlay.flipY = false; overlay.premultiplyAlpha = true; overlay.generateMipmaps = false; overlay.minFilter = LinearFilter
  const uniforms = { uGround: { value: target.texture }, uDetail: { value: keep(detailMap()) }, uOverlay: { value: overlay }, uSize: { value: new Vector2(w, h) }, uTime: shared.time, uMark: { value: 1 } }
  const material = keep(new MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }))
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot; varying vec3 vUp; uniform vec2 uSize;').replace('#include <begin_vertex>', 'vec3 transformed=position; vSpot=position; vUp=normal;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot; varying vec3 vUp; uniform sampler2D uGround,uDetail,uOverlay; uniform vec2 uSize; uniform float uMark;')
      .replace('#include <color_fragment>', `vec2 st=vSpot.xz/uSize; vec4 g=texture2D(uGround,st); vec3 soil=g.rgb*g.rgb; vec3 dt=texture2D(uDetail,vSpot.xz*.31).rgb, dt2=texture2D(uDetail,vSpot.zx*1.27+.37).rgb;
        float steep=smoothstep(.9,.62,normalize(vUp).y); vec3 cliff=mix(vec3(.045,.041,.04),vec3(.12,.105,.095),texture2D(uDetail,vec2((vSpot.x+vSpot.z)*.12,vSpot.y*.55)).b);
        soil=mix(soil,cliff,steep); soil*=.62+dt.b*.42+dt2.b*.36; vec4 mark=texture2D(uOverlay,st)*uMark; mark.rgb/=max(mark.a,.001); mark.rgb*=mark.rgb;
        diffuseColor.rgb=mix(soil,mark.rgb*.5,mark.a*.5);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(g.a,.9,steep);')
      .replace('#include <normal_fragment_maps>', 'vec3 bump=vec3((dt.x-.5)*.9+(dt2.x-.5)*.6,0.,(dt.y-.5)*.9+(dt2.y-.5)*.6); normal=normalize(normal+(viewMatrix*vec4(bump,0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=mark.rgb*mark.a*.5;')
  }
  const cell = [0.6, 0.42, 0.33][quality], cols = Math.ceil(w / cell), rows = Math.ceil(h / cell), pos = new Float32Array((cols + 1) * (rows + 1) * 3), nor = new Float32Array(pos.length), index = []
  for (let j = 0; j <= rows; j += 1) for (let i = 0; i <= cols; i += 1) {
    const x = i / cols * w, y = j / rows * h, k = (j * (cols + 1) + i) * 3, e = 0.16, nx = heightAt(x - e, y) - heightAt(x + e, y), nz = heightAt(x, y - e) - heightAt(x, y + e), l = Math.hypot(nx, 2 * e, nz)
    pos.set([x, heightAt(x, y), y], k); nor.set([nx / l, 2 * e / l, nz / l], k)
    if (i < cols && j < rows) { const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1; index.push(a, c, b, b, c, d) }
  }
  const geometry = keep(new BufferGeometry()); geometry.setAttribute('position', new BufferAttribute(pos, 3)); geometry.setAttribute('normal', new BufferAttribute(nor, 3)); geometry.setIndex(index)
  const ground = new Mesh(geometry, material); ground.receiveShadow = true; ground.castShadow = quality > 0; group.add(ground)

  // The rail around the table, with a notch every six inches.
  const rail = new Kit(1), side = (len, make) => { for (let i = 0; i < len / 6; i += 1) make(i * 6 + 3, 6) }
  for (const y of [0, h]) side(w, (x, l) => { const s = y ? 1 : -1; rail.put({ at: [x, -1.1, y + s * 0.42], slot: 'armour2' }, () => rail.box(l - 0.03, 2.5, 0.8, { b: 0.09 })); rail.put({ at: [x, 0.09, y + s * 0.42], slot: 'trim' }, () => rail.box(l - 0.12, 0.08, 0.34, { b: 0.03 })); rail.put({ at: [x + 3, 0.1, y + s * 0.42], slot: 'trim' }, () => rail.box(0.14, 0.16, 0.78, { b: 0.04 })) })
  for (const x of [0, w]) side(h, (y, l) => { const s = x ? 1 : -1; rail.put({ at: [x + s * 0.42, -1.1, y], slot: 'armour2' }, () => rail.box(0.8, 2.5, l - 0.03, { b: 0.09 })); rail.put({ at: [x + s * 0.42, 0.09, y], slot: 'trim' }, () => rail.box(0.34, 0.08, l - 0.12, { b: 0.03 })); rail.put({ at: [x + s * 0.42, 0.1, y + 3], slot: 'trim' }, () => rail.box(0.78, 0.16, 0.14, { b: 0.04 })) })
  for (const x of [0, w]) for (const y of [0, h]) rail.put({ at: [x + (x ? 0.42 : -0.42), -0.9, y + (y ? 0.42 : -0.42)] }, () => { rail.put({ slot: 'armour2' }, () => rail.box(1.1, 2.5, 1.1, { b: 0.14 })); rail.put({ at: [0, 1.3, 0], slot: 'trim' }, () => rail.box(0.8, 0.2, 0.8, { b: 0.07 })) })
  const common = keep(sceneryMaterial(shared)), railMesh = new Mesh(keep(rail.build({ cell: 0.3, strength: 0.5 })), common); railMesh.receiveShadow = true; group.add(railMesh)
  // Cut earth between a raised edge and the rail.
  const skirt = new Kit(1), strip = (pts, flip) => { const v = [], f = []; pts.forEach(([x, y], i) => { v.push([x, heightAt(x, y), y], [x, -1, y]); if (i) { const a = i * 2 - 2; f.push(flip ? [a, a + 2, a + 3, a + 1] : [a, a + 1, a + 3, a + 2]) } }); skirt.put({ slot: 'rock' }, () => skirt.add(v, f, [], 60)) }, run = (n, fn) => Array.from({ length: n * 2 + 1 }, (_, i) => fn(i / 2))
  strip(run(h, y => [0, y])); strip(run(h, y => [w, y]), true); strip(run(w, x => [x, 0]), true); strip(run(w, x => [x, h]))
  group.add(new Mesh(keep(skirt.build({ strength: 0 })), common))

  const loose = new Mesh(keep(scatter(board, heightAt, quality > 0 ? 1 : 0)), common); loose.castShadow = loose.receiveShadow = true; group.add(loose)
  const solids = board.solids.map((solid, i) => {
    const scorched = { hull: 1, tank: 1, lander: 1, pod: 1, stormbird: 1 }[solid.kind], tint = scorched && tints.length ? { 4: solid.legion ? tints[1] : tints[0] } : null
    const mat = keep(sceneryMaterial(shared, { tint })), mesh = new Mesh(keep(solidProp(solid, quality > 0 ? 1 : 0)), mat); mesh.position.set(solid.x, seatOf(solid, heightAt), solid.y); mesh.rotation.y = -(solid.rot || 0) * Math.PI / 180; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh)
    return { index: i, solid, mesh, fade: mat.userData.fade, want: 0, radius: solid.r || Math.hypot(solid.w, solid.d) / 2, top: mesh.position.y + solid.h }
  })
  group.position.set(-w / 2, 0, -h / 2)
  return { group, board, heightAt, solids, canvas, overlay, uniforms, pen: canvas.getContext('2d'), dispose() { group.removeFromParent(); for (const d of disposables) d.dispose() } }
}
/** Big pieces sit at the lowest ground under them so nothing floats. */
function seatOf(solid, heightAt) { let low = heightAt(solid.x, solid.y); for (const [x, y] of solid.r ? [0, 1, 2, 3].map(i => [solid.x + Math.cos(i * 1.57) * solid.r * 0.8, solid.y + Math.sin(i * 1.57) * solid.r * 0.8]) : boxOf(solid)) low = Math.min(low, heightAt(x, y)); return low - 0.04 }
