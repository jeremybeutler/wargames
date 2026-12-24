/** Renderer, sky, light, fog and the final picture. Everything here is atmosphere: no game rules. */
import { BackSide, BufferAttribute, Color, DirectionalLight, FogExp2, HalfFloatType, HemisphereLight, Mesh, MeshStandardMaterial, OrthographicCamera, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Scene, ShaderMaterial, SphereGeometry, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget } from 'three'
import { hash } from './kit.js'
import { grain, NOISE } from './paint.js'

/** Light for each stage of the story. */
export const MOODS = {
  ash: { sun: '#ffd9ac', power: 3.6, dir: [-0.62, 0.66, 0.42], fill: '#9db4d6', back: 1.5, sky: '#97959a', low: '#d3a075', high: '#45464e', ground: '#453a34', ambient: 1.7, fog: '#6f635b', dense: 0.0042, glow: 0.5 },
  smoke: { sun: '#ffcf98', power: 3.6, dir: [-0.7, 0.6, 0.34], fill: '#94aed2', back: 1.6, sky: '#87858c', low: '#cf8450', high: '#383941', ground: '#3f342c', ambient: 1.6, fog: '#5f534b', dense: 0.005, glow: 0.8 },
  ember: { sun: '#ffb877', power: 3.6, dir: [0.72, 0.52, 0.38], fill: '#8aa2d0', back: 1.7, sky: '#7b737a', low: '#dc6c30', high: '#2f2d36', ground: '#3f2e26', ambient: 1.55, fog: '#5a453b', dense: 0.0052, glow: 1.1 },
  flare: { sun: '#ff9b6e', power: 3.4, dir: [-0.5, 0.6, 0.5], fill: '#989ed0', back: 1.7, sky: '#80686c', low: '#e84428', high: '#2f242c', ground: '#402824', ambient: 1.55, fog: '#573532', dense: 0.005, glow: 1.4 },
  night: { sun: '#a9c0ee', power: 2.7, dir: [-0.45, 0.76, 0.36], fill: '#ff9a58', back: 2.1, sky: '#56607c', low: '#cc5c30', high: '#171b28', ground: '#30282a', ambient: 1.6, fog: '#2f3140', dense: 0.0052, glow: 1.2 },
}
export const QUALITY = [
  { name: 'Low', scale: 0.8, samples: 0, shadow: 1024, bloom: false, detail: 0 },
  { name: 'Balanced', scale: 1, samples: 2, shadow: 2048, bloom: true, detail: 1 },
  { name: 'High', scale: 1.5, samples: 4, shadow: 4096, bloom: true, detail: 2 },
]

const SKY = `${NOISE}
varying vec3 vDir; uniform vec3 uLow,uHigh,uSky; uniform float uTime,uGlow; uniform vec4 uFlash;
void main(){
  vec3 d=normalize(vDir); float up=max(d.y,0.); vec2 p=d.xz/(up+.22);
  float cloud=fbm(vec3(p*1.15+uTime*.006,uTime*.012)), wisps=fbm(vec3(p*3.2-uTime*.01,4.));
  vec3 c=mix(uSky,uHigh,smoothstep(.02,.62,up)); c=mix(c,uHigh*.55,smoothstep(.42,.72,cloud*.75+wisps*.25)*smoothstep(0.,.2,up));
  float rim=pow(1.-min(1.,up*2.6),3.); c=mix(c,uLow,rim*.62*(.55+cloud*.7));
  c+=uLow*smoothstep(.56,.74,cloud)*rim*.8*uGlow;
  float hit=max(0.,dot(d,normalize(uFlash.xyz))); c+=vec3(1.,.62,.32)*uFlash.w*(pow(hit,60.)*1.6+pow(hit,9.)*.34)*(.35+cloud);
  if(d.y<0.) c=mix(c,uSky*.35,smoothstep(0.,-.12,d.y));
  gl_FragColor=vec4(c*c,1.);
}`
const BLUR = 'varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uStep; uniform float uCut; void main(){ vec3 c=vec3(0.); float w[5]; w[0]=.227; w[1]=.1946; w[2]=.1216; w[3]=.054; w[4]=.0162; for(int i=-4;i<=4;i++){ vec3 s=texture2D(tMap,vUv+uStep*float(i)).rgb; if(uCut>0.){ s=min(s,vec3(12.)); float l=max(s.r,max(s.g,s.b)); s*=smoothstep(uCut,uCut*2.2,l); } c+=s*w[i<0?-i:i]; } gl_FragColor=vec4(c,1.); }'
const FINAL = `varying vec2 vUv; uniform sampler2D tMap,tNear,tWide; uniform float uBloom,uExposure,uTime,uGrain,uVignette,uDrain; uniform vec3 uHurt;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){
  vec3 c=texture2D(tMap,vUv).rgb; c+=(texture2D(tNear,vUv).rgb*.55+texture2D(tWide,vUv).rgb*.6)*uBloom; c*=uExposure;
  c=aces(c); c=pow(c,vec3(1./2.2)); float l=dot(c,vec3(.3,.59,.11));
  c=mix(vec3(l),c,1.06-uDrain); c=mix(c,c*vec3(1.05,.99,.93),smoothstep(.35,1.,l)); c=mix(c,c*vec3(.94,.98,1.06),smoothstep(.4,0.,l)); c=mix(c,smoothstep(0.,1.,c),.22);
  vec2 q=vUv-.5; float v=dot(q,q); c*=1.-uVignette*smoothstep(.16,.62,v); c=mix(c,uHurt,smoothstep(.2,.7,v)*max(uHurt.r,max(uHurt.g,uHurt.b))*.5);
  c+=(fract(sin(dot(gl_FragCoord.xy+uTime*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*uGrain;
  gl_FragColor=vec4(c,1.);
}`
const QUAD = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }'

export class Scenery {
  constructor(canvas, { quality = 1, mood = 'ash' } = {}) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false })
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = PCFShadowMap; this.renderer.shadowMap.autoUpdate = false; this.renderer.info.autoReset = false
    this.scene = new Scene(); this.camera = new PerspectiveCamera(32, 1, 0.25, 420)
    this.shared = { time: { value: 0 }, mood: { value: new Vector2(1, 0) }, tilt: { value: 0 }, focus: { value: new Vector3() } }
    this.sun = new DirectionalLight(); this.sun.castShadow = true; this.back = new DirectionalLight(); this.hemi = new HemisphereLight(); this.scene.add(this.sun, this.sun.target, this.back, this.hemi)
    // A fixed handful of lights for muzzle flashes and explosions: adding lights on the fly would recompile shaders.
    this.flashes = Array.from({ length: 3 }, () => { const l = new PointLight('#ffb066', 0, 14, 1.7); this.scene.add(l); return { light: l, life: 0, span: 1, power: 0 } })
    const quad = new PlaneGeometry(2, 2); this.flat = new OrthographicCamera(); this.flatScene = new Scene(); this.quad = new Mesh(quad); this.quad.frustumCulled = false; this.flatScene.add(this.quad)
    this.blur = new ShaderMaterial({ uniforms: { tMap: { value: null }, uStep: { value: new Vector2() }, uCut: { value: 0 } }, vertexShader: QUAD, fragmentShader: BLUR, depthTest: false, depthWrite: false })
    this.final = new ShaderMaterial({ uniforms: { tMap: { value: null }, tNear: { value: null }, tWide: { value: null }, uBloom: { value: 1 }, uExposure: { value: 1.12 }, uTime: this.shared.time, uGrain: { value: 0.022 }, uVignette: { value: 0.5 }, uDrain: { value: 0 }, uHurt: { value: new Vector3() } }, vertexShader: QUAD, fragmentShader: FINAL, depthTest: false, depthWrite: false })
    this.sky = new Mesh(new SphereGeometry(300, 24, 16), new ShaderMaterial({ side: BackSide, depthWrite: false, fog: false, uniforms: { uGrain3: grain, uLow: { value: new Color() }, uHigh: { value: new Color() }, uSky: { value: new Color() }, uTime: this.shared.time, uGlow: { value: 1 }, uFlash: { value: { x: 0, y: 0.1, z: -1, w: 0, isVector4: true } } }, vertexShader: 'varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: SKY })); this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.scene.add(this.sky)
    this.scene.fog = new FogExp2('#000', 0.004); this.scale = 1; this.size = [1, 1]; this.setQuality(quality); this.setMood(mood); this.rumble = 3; this.calm = false
  }
  setQuality(level) {
    this.level = level; const q = QUALITY[level]; this.spec = q; this.sun.shadow.mapSize.set(q.shadow, q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.targets?.forEach(t => t.dispose()); this.targets = null; this.renderer.shadowMap.needsUpdate = true
  }
  setMood(id) {
    const m = MOODS[id] || MOODS.ash, u = this.sky.material.uniforms; this.mood = m
    this.sun.color.set(m.sun); this.sun.intensity = m.power; this.back.color.set(m.fill); this.back.intensity = m.back; this.hemi.color.set(m.sky); this.hemi.groundColor.set(m.ground); this.hemi.intensity = m.ambient
    const srgb = (c, hex) => { c.set(hex).convertLinearToSRGB() }; srgb(u.uLow.value, m.low); srgb(u.uHigh.value, m.high); srgb(u.uSky.value, m.sky); u.uGlow.value = m.glow; this.scene.fog.color.set(m.fog); this.scene.fog.density = m.dense
    const pm = new PMREMGenerator(this.renderer), s = new Scene(), dome = new Mesh(this.sky.geometry, this.sky.material); s.add(dome)
    const lamp = new Mesh(new SphereGeometry(26, 12, 8), new ShaderMaterial({ uniforms: { c: { value: new Color(m.sun).multiplyScalar(9) } }, vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor=vec4(c,1.); }' })); lamp.position.set(...m.dir).multiplyScalar(180); s.add(lamp)
    this.env?.dispose(); this.env = pm.fromScene(s, 0.02, 0.5, 400); this.scene.environment = this.env.texture; this.scene.environmentIntensity = 0.85; pm.dispose(); lamp.geometry.dispose(); lamp.material.dispose()
  }
  /** Fit light and surroundings to a table. */
  frame(board, heightAt) {
    this.board = board; const m = this.mood, r = Math.hypot(board.w, board.h) / 2 + 2, dir = new Vector3(...m.dir).normalize()
    this.sun.position.copy(dir).multiplyScalar(r + 30); this.back.position.set(-m.dir[0] * 40, 26, -34); const c = this.sun.shadow.camera; Object.assign(c, { left: -r, right: r, top: r * 0.86, bottom: -r * 0.86, near: 5, far: r * 2 + 50 }); c.updateProjectionMatrix(); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.045; this.sun.shadow.radius = 2.2; this.renderer.shadowMap.needsUpdate = true
    this.land?.geometry.dispose(); this.land?.material.dispose(); this.land?.removeFromParent()
    const g = new PlaneGeometry(520, 520, 90, 90); g.rotateX(-Math.PI / 2); const p = g.attributes.position, col = new Float32Array(p.count * 3)
    const n = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = t => t * t * (3 - 2 * t), h = (u, v) => hash(u * 1.7 + v * 37.3); return (h(i, j) * (1 - s(a)) + h(i + 1, j) * s(a)) * (1 - s(b)) + (h(i, j + 1) * (1 - s(a)) + h(i + 1, j + 1) * s(a)) * s(b) }
    for (let i = 0; i < p.count; i += 1) { const x = p.getX(i), z = p.getZ(i), d = Math.max(Math.abs(x) - board.w / 2, Math.abs(z) - board.h / 2), far = Math.max(0, d - 8), h = n(x * 0.035 + 50, z * 0.035 + 50) * 16 + n(x * 0.12, z * 0.12) * 4; p.setY(i, -4.2 + (far > 0 ? Math.min(1, far / 70) * (h + far * 0.035) : 0)); const q = 0.5 + n(x * 0.2, z * 0.2) * 0.7; col.set([0.05 * q, 0.043 * q, 0.04 * q], i * 3) }
    g.setAttribute('color', new BufferAttribute(col, 3)); g.computeVertexNormals(); this.land = new Mesh(g, new MeshStandardMaterial({ vertexColors: true, roughness: 1 })); this.scene.add(this.land); void heightAt
  }
  resize(w, h) { this.size = [w, h]; this.camera.aspect = w / h; this.camera.fov = w < h ? 44 : 32; this.camera.updateProjectionMatrix(); this.renderer.setPixelRatio(1); this.targets?.forEach(t => t.dispose()); this.targets = null }
  prepare() {
    const q = this.spec, ratio = Math.min(q.scale, Math.max(1, window.devicePixelRatio) * (q.scale < 1 ? q.scale : 1)) * this.scale, w = Math.max(2, Math.round(this.size[0] * ratio)), h = Math.max(2, Math.round(this.size[1] * ratio))
    if (this.targets && this.targets[0].width === w && this.targets[0].height === h) return
    this.targets?.forEach(t => t.dispose()); this.renderer.setSize(w, h, false)
    const make = (d, extra) => new WebGLRenderTarget(Math.max(1, w / d | 0), Math.max(1, h / d | 0), { type: HalfFloatType, depthBuffer: false, ...extra }); this.targets = [make(1, { depthBuffer: true, samples: q.samples }), make(4), make(4), make(10), make(10)]
  }
  flash(at, power = 60, span = 0.12, color = '#ffb066', reach = 14) { const slot = this.flashes.reduce((a, b) => (a.life * a.power < b.life * b.power ? a : b)); slot.light.position.set(...at); slot.light.color.set(color); slot.light.distance = reach; Object.assign(slot, { life: 1, span, power }) }
  tick(dt) {
    this.shared.time.value += dt
    for (const f of this.flashes) { f.life = Math.max(0, f.life - dt / f.span); f.light.intensity = f.power * f.life * f.life }
    const u = this.sky.material.uniforms.uFlash.value; u.w = Math.max(0, u.w - dt * 3.2); this.rumble -= dt
    if (this.rumble < 0 && !this.calm) { this.rumble = 2.5 + Math.random() * 7; const a = Math.random() * 6.283; u.x = Math.cos(a); u.z = Math.sin(a); u.y = 0.04 + Math.random() * 0.12; u.w = 0.5 + Math.random() * 0.9; this.onRumble?.(u.w, a) }
    const h = this.final.uniforms.uHurt.value; h.multiplyScalar(Math.exp(-dt * 2.4))
  }
  pass(material, target) { this.quad.material = material; this.renderer.setRenderTarget(target); this.renderer.render(this.flatScene, this.flat) }
  render() {
    this.prepare(); const [main, a, b, c, d] = this.targets, r = this.renderer, u = this.final.uniforms; r.info.reset(); this.sky.position.copy(this.camera.position)
    r.setRenderTarget(main); r.render(this.scene, this.camera)
    if (this.spec.bloom) {
      const go = (from, to, x, y, cut) => { const v = this.blur.uniforms; v.tMap.value = from.texture; v.uStep.value.set(x / to.width, y / to.height); v.uCut.value = cut; this.pass(this.blur, to) }
      go(main, a, 1, 0, 1.15); go(a, b, 0, 1, 0); go(b, c, 1, 0, 0); go(c, d, 0, 1, 0)
    }
    u.tMap.value = main.texture; u.tNear.value = b.texture; u.tWide.value = d.texture; u.uBloom.value = this.spec.bloom ? 1 : 0; this.pass(this.final, null)
  }
  dispose() { this.targets?.forEach(t => t.dispose()); this.env?.dispose(); this.land?.geometry.dispose(); this.land?.material.dispose(); this.sky.geometry.dispose(); this.sky.material.dispose(); this.blur.dispose(); this.final.dispose(); this.quad.geometry.dispose(); this.renderer.dispose() }
}
