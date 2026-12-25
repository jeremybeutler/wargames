import * as THREE from 'three'
import { FULLSCREEN, NOISE, noiseUniforms } from './glsl.js'

// Packed floats: bright enough for the glow, at half the memory of the usual kind.
const paint = (renderer, width, height, fragmentShader, uniforms = {}) => {
  const target = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false, format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 })
  const material = new THREE.ShaderMaterial({ vertexShader: FULLSCREEN, fragmentShader, uniforms: { ...noiseUniforms(), ...uniforms }, depthTest: false, depthWrite: false })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material), scene = new THREE.Scene(), before = renderer.getRenderTarget()
  mesh.frustumCulled = false
  scene.add(mesh)
  renderer.setRenderTarget(target)
  renderer.render(scene, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1))
  renderer.setRenderTarget(before)
  material.dispose(); mesh.geometry.dispose()
  return target
}

const HEAD = `precision highp float;precision highp int;varying vec2 vUv;\n${NOISE}`

/** The galaxy under the map: two wound arms, dust lanes, star clouds and a warm core at Vesper. */
export const paintGalaxy = (renderer, width) => paint(renderer, width, width / 2, `${HEAD}
void main(){
  vec2 p=(vUv-.5)*vec2(2.,1.)*1.32;p.y*=1.45;
  vec3 q=vec3(p*2.4,3.7);vec2 w=vec2(fbm(q*1.4,6),fbm(q*1.4+8.3,6));
  vec2 s=p+w*.2;float r=length(s),a=atan(s.y,s.x);
  float wind=a-log(r+.1)*2.35;
  float arm=pow(.5+.5*cos(wind*2.),2.2),dustArm=pow(.5+.5*cos(wind*2.-.75),5.);
  float n=fbm(vec3(p*5.5+w*1.8,1.),8)+.5,fine=fbm(vec3(p*17.+w*3.,5.),6)+.5;
  float disc=exp(-r*r*.95),edge=smoothstep(1.32,.62,length(p*vec2(1.,1.05)));
  float gas=(arm*1.25+.05)*pow(n,1.7)*(.4+.95*fine)*disc*edge;
  vec3 cold=vec3(.12,.24,.62),violet=vec3(.42,.17,.62),rose=vec3(.8,.24,.38),gold=vec3(1.,.72,.4);
  float hue=fbm(vec3(p*1.7,12.),4)+.5;
  vec3 c=mix(cold,violet,smoothstep(.35,.62,hue));c=mix(c,vec3(.1,.44,.5),smoothstep(.45,.2,hue)*.6);
  vec3 col=c*gas*.95;
  col+=rose*pow(max(0.,n-.52),1.6)*arm*disc*edge*2.4;
  float core=exp(-r*9.)*.5+exp(-r*3.2)*.11;col+=gold*core*(.7+.5*fine);
  float dust=smoothstep(.36,.78,dustArm*(.5+fbm(vec3(p*8.+w*2.6,30.),7)*1.5))*smoothstep(1.1,.2,r)*smoothstep(.05,.2,r);
  col*=1.-dust*.82;
  // Star clouds and single stars.
  uvec3 v=uvec3(uvec2(gl_FragCoord.xy),77u);v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;vec3 k=vec3(v)/4294967295.;float many=gas*1.6+core*.6+.03;
  col+=mix(vec3(.6,.75,1.),vec3(1.,.8,.6),k.y)*step(1.-many*.055,k.x)*pow(k.z,5.)*1.5*(1.-dust*.7);
  col=pow(max(col,0.),vec3(1.12))*.72;gl_FragColor=vec4(col,1.);
}`)

/** The far sky, wrapped around everything: faint clouds on black. */
export const paintSky = (renderer, width, tint = ['#101d42', '#2a1240', '#0a2f38']) => paint(renderer, width, width / 2, `${HEAD}
uniform vec3 uA,uB,uC;
void main(){float a=vUv.x*6.2831853,b=(vUv.y-.5)*3.14159265;vec3 d=vec3(cos(b)*cos(a),sin(b),cos(b)*sin(a));
  vec3 w=vec3(fbm(d*2.2+1.,5),fbm(d*2.2+6.,5),fbm(d*2.2+11.,5));
  float n=fbm(d*1.9+w*1.5,8)+.5,m=fbm(d*3.1+w*2.+20.,7)+.5,dark=fbm(d*2.6+w+40.,6)+.5;
  vec3 c=uA*pow(n,3.2)*2.6+uB*pow(m,4.)*3.4+uC*pow(max(0.,n*m*1.7-.2),2.)*2.2;c*=smoothstep(.72,.3,dark)*.85+.15;
  gl_FragColor=vec4(c*.5,1.);}`, { uA: { value: new THREE.Color(tint[0]) }, uB: { value: new THREE.Color(tint[1]) }, uC: { value: new THREE.Color(tint[2]) } })

export function skyDome(texture, radius = 900) {
  texture.mapping = THREE.EquirectangularReflectionMapping
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, depthWrite: false, fog: false }))
  dome.renderOrder = -10
  return dome
}

/** Round stars with a real spread of sizes and colours. place(random) returns a position. */
export function starField(count, place, { size = 1, twinkle = 0.35 } = {}) {
  let seed = 0x9e3779b9
  const random = () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  const at = new Float32Array(count * 3), tone = new Float32Array(count * 3), big = new Float32Array(count)
  const tones = ['#9db8ff', '#cfdcff', '#ffffff', '#ffe9c8', '#ffc08a'].map(c => new THREE.Color(c))
  for (let i = 0; i < count; i++) {
    at.set(place(random), i * 3)
    tones[random() * tones.length | 0].toArray(tone, i * 3)
    big[i] = 0.5 + Math.pow(random(), 9) * 3.6
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3))
  geometry.setAttribute('tone', new THREE.BufferAttribute(tone, 3))
  geometry.setAttribute('big', new THREE.BufferAttribute(big, 1))
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uSize: { value: size }, uTwinkle: { value: twinkle } },
    vertexShader: 'attribute vec3 tone;attribute float big;uniform float uTime,uSize,uTwinkle;varying vec3 vTone;void main(){float k=fract(big*91.7+position.x*.13);vTone=tone*(1.-uTwinkle+uTwinkle*sin(uTime*(.6+k*2.4)+k*40.))*min(1.6,.4+big*.5);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=big*uSize*1.7+.6;}',
    fragmentShader: 'varying vec3 vTone;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,d);gl_FragColor=vec4(vTone*a*a,1.);}' })
  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  return points
}
