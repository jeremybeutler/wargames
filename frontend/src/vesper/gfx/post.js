import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { FULLSCREEN } from './glsl.js'

// The last step of every frame: filmic tone, a cool shadow and warm highlight grade, vignette and fine grain.
const GRADE = /* glsl */`
varying vec2 vUv;uniform sampler2D tDiffuse;uniform float uTime,uFade,uFlash,uVignette;uniform vec3 uFlashColor;
vec3 film(vec3 x){x*=.62;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec2 p=vUv-.5;vec3 c=texture2D(tDiffuse,vUv).rgb;
  c+=uFlashColor*uFlash;c*=1.-uVignette*smoothstep(.28,.95,length(p)*1.18);
  c=film(c*1.32);c=max(c-.012,0.)*1.012;float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(c,c*vec3(.9,.97,1.14),(1.-smoothstep(0.,.45,l))*.55);c=mix(c,c*vec3(1.05,1.,.93),smoothstep(.45,1.,l)*.5);
  c=mix(vec3(l),c,1.07);
  float n=fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.,vec2(12.9898,78.233)))*43758.5453);
  c=pow(max(c*uFade,0.),vec3(1./2.2))+(n-.5)*.014;gl_FragColor=vec4(c,1.);
}`

/** Bloom and colour grading. scale draws the 3D view at a lower resolution on slower devices. */
export function makePost(renderer, scene, camera, { samples = 2, bloom = 0.55 } = {}) {
  renderer.toneMapping = THREE.NoToneMapping
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples })
  const composer = new EffectComposer(renderer, target), render = new RenderPass(scene, camera)
  const glow = new UnrealBloomPass(new THREE.Vector2(4, 4), bloom, 0.6, 1.05)
  const grade = new ShaderPass(new THREE.ShaderMaterial({ vertexShader: FULLSCREEN, fragmentShader: GRADE, depthTest: false, depthWrite: false,
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFade: { value: 1 }, uFlash: { value: 0 }, uVignette: { value: 0.72 }, uFlashColor: { value: new THREE.Color('#ffe6c4') } } }))
  // Glow is soft anyway, so it is worked out at a smaller size.
  const full = glow.setSize.bind(glow)
  glow.setSize = (width, height) => full(Math.round(width * 0.4), Math.round(height * 0.4))
  composer.addPass(render)
  composer.addPass(glow)
  composer.addPass(grade)
  return {
    composer, glow, target, uniforms: grade.uniforms,
    setView(nextScene, nextCamera) { render.scene = nextScene; render.camera = nextCamera },
    resize(width, height, ratio) { composer.setPixelRatio(ratio); composer.setSize(width, height) },
    render(time) { grade.uniforms.uTime.value = time; composer.render() },
    dispose() { composer.dispose(); glow.dispose(); grade.dispose(); target.dispose() },
  }
}
