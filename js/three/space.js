import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { createStarfieldSystem } from './shaders.js'

// 用低分辨率噪声采样绘制远处星云。中心随镜头偏移，始终在模型后方。
export function createNebula() {
  const noise = new THREE.DataTexture(
    Uint8Array.from({ length: 256 * 256 }, () => Math.random() * 256),
    256, 256, THREE.RedFormat
  )
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping
  noise.magFilter = noise.minFilter = THREE.LinearFilter
  noise.needsUpdate = true
  const material = new THREE.ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms: {
      noiseMap: { value: noise },
      center: { value: new THREE.Vector2(.5, .5) },
      aspect: { value: 1 },
      tint: { value: new THREE.Color('#3366ff') },
      time: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 1., 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D noiseMap;
      uniform vec2 center;
      uniform vec3 tint;
      uniform float time;
      uniform float aspect;
      float clouds(vec2 p) {
        float n = 0.;
        float weight = .52;
        for (int i=0; i<5; i++) {
          n += texture2D(noiseMap,p).r * weight;
          p = mat2(1.72,1.21,-1.21,1.72) * p + .25;
          weight *= .51;
        }
        return n;
      }
      void main() {
        vec2 p = (vUv - center) * vec2(aspect, 1.);
        float d = length(p);
        vec2 q = p * vec2(.042,.062) + vec2(.537 + time*.00008,.36);
        float mist = clouds(q + clouds(q*.83) * .014);
        float band = p.y - p.x*.24 + sin(p.x*5.)*.085 + (mist-.5)*.23;
        float density = exp(-abs(band)*9.) * pow(mist, 3.) * exp(-1.9*d);
        vec3 bg = vec3(.003,.005,.014);
        bg += mix(vec3(.02,.04,.16), tint, .42) * (.52 * density + .078 * exp(-d*5.));
        bg += vec3(.006,.013,.035) * exp(-d*3.);
        gl_FragColor = vec4(bg, 1.);
      }
    `
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -10
  return {
    mesh,
    uniforms: material.uniforms,
    dispose() {
      noise.dispose()
      material.dispose()
      mesh.geometry.dispose()
    }
  }
}

// 一个倾斜的三维尘埃环。不同半径的粒子有各自的公转角速度。
export function createDustBelt(radius, count, color) {
  const geometry = new THREE.BufferGeometry()
  const data = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const spread = Math.random() ** 3
    data[3 * i] = Math.random() * Math.PI * 2
    data[3 * i + 1] = radius * (1 + (Math.random() - .3) * (.12 + spread * .85))
    data[3 * i + 2] = radius * (.03 + spread * .22) * (Math.random() - .5)
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(data, 3))
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      time: { value: 0 },
      tint: { value: new THREE.Color(color) },
      opacity: { value: 1 },
      scale: { value: Math.min(devicePixelRatio, 1.6) }
    },
    vertexShader: /* glsl */ `
      uniform float time, scale;
      varying float energy;
      void main() {
        float angle = position.x + time * .26 / pow(position.y, 1.5);
        vec3 p = vec3(cos(angle)*position.y, position.z, sin(angle)*position.y);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        energy = fract(position.x*142.53);
        gl_PointSize = clamp((.65 + 2.3*pow(energy,6.)) * scale * 7. / max(-mv.z, 1.), 1., 6.);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 tint;
      uniform float opacity;
      varying float energy;
      void main() {
        float intensity = 1. - smoothstep(.02,.5,length(gl_PointCoord-.5));
        gl_FragColor = vec4(mix(tint,vec3(1.),.3*energy), intensity*opacity*(.08 + .55*energy));
      }
    `
  })
  const belt = new THREE.Points(geometry, material)
  belt.frustumCulled = false
  return belt
}

// 画布铺满视口。通过非对称视锥把光轴对准页面留给模型的真实区域。
export function createDocumentStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(44, 1, .1, 120)
  camera.position.z = 8
  const nebula = createNebula()
  const stars = createStarfieldSystem(4000)
  scene.add(nebula.mesh, stars.points)

  const composer = new EffectComposer(renderer)
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), .35, .36, .86)
  const output = new OutputPass()
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(bloom)
  composer.addPass(output)

  function fit(rect, units, pixels) {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (!w || !h || !pixels) return
    const size = renderer.getSize(new THREE.Vector2())
    if (w !== size.x || h !== size.y) {
      renderer.setSize(w, h, false)
      composer.setSize(w, h)
    }
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(h * units / (16 * pixels)))
    camera.setViewOffset(w, h, w / 2 - x, h / 2 - y, w, h)
    // 竖屏视野更广，按投影后的面积缩减可见星点，避免盖住文字。
    const density = Math.min(1, (pixels / units / 115) ** 2)
    stars.points.geometry.setDrawRange(0, Math.floor(4000 * density))
    nebula.uniforms.center.value.set(x / w, 1 - y / h)
    nebula.uniforms.aspect.value = w / h
  }

  return {
    scene, camera, fit,
    tint: nebula.uniforms.tint.value,
    render(time) {
      nebula.uniforms.time.value = time
      stars.update(time)
      composer.render()
    },
    dispose() {
      nebula.dispose()
      stars.dispose()
      bloom.dispose()
      output.dispose()
      composer.dispose()
      renderer.dispose()
    }
  }
}
