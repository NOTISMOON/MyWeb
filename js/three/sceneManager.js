import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

import { createStarfieldSystem, createHorizonGrid } from './shaders.js'
import { createNebula, createDustBelt } from './space.js'
import { createShardTunnel } from './models/fracture.js'
import { createLunarCoreModel } from './models/lunarCore.js'
import { createCrystalRoseModel } from './models/crystalRose.js'

const THEME = {
  primary: '#7dd3fc',
  secondary: '#818cf8',
  tint: '#e0f2fe',
  rim: '#bae6fd',
  bgFog: '#050914'
}

/**
 * 首页 Three.js 全屏 3D 场景管理器
 * 按章节进度 (0=Hero月核, 1=Profile冰蓝玫瑰) 平滑演进
 */
export class MoonWorldScene {
  constructor(canvas, { onInspectHover } = {}) {
    this.canvas = canvas
    this.onInspectHover = onInspectHover

    this.chapterProgress = 0 // 0=hero, 1=profile
    this.isDisposed = false

    this.pointerNDC = new THREE.Vector2(99, 99)
    this.pointerClient = { x: 0, y: 0 }
    this.pointerInside = false
    this.isDragging = false
    this.raycaster = new THREE.Raycaster()

    this.stageRoot = new THREE.Group()
    this.targetCamPos = new THREE.Vector3(0, 0, 7.8)
    this.roseTarget = new THREE.Vector3(0, 0, 1)
    this.flight = 0
    this.time = 0
    this.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')

    this._initRenderer()
    this._initSceneAndLights()
    this._initPostProcessing()
    this._initControls()
    this._initModels()
    this._bindEvents()

    this.clock = new THREE.Clock()
    this._animate()
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6))
    this.renderer.setSize(window.innerWidth, window.innerHeight)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.1
  }

  _initSceneAndLights() {
    this.scene = new THREE.Scene()
    this.scene.fog = new THREE.FogExp2(THEME.bgFog, 0.026)
    this.scene.environment = this._createProceduralEnvMap()

    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 120)
    this.camera.position.copy(this.targetCamPos)

    this.ambientLight = new THREE.AmbientLight('#b8c7e0', 0.42)
    this.keyLight = new THREE.DirectionalLight('#e0f2fe', 2.35)
    this.keyLight.position.set(-6, 6, 2.8)

    this.fillLight = new THREE.PointLight('#818cf8', 16, 22, 1.5)
    this.fillLight.position.set(-4.5, -2.2, 3.2)

    this.rimLight = new THREE.PointLight('#7dd3fc', 20, 24, 1.4)
    this.rimLight.position.set(1.5, 4.2, -5.2)

    this.nebula = createNebula()
    this.nebula.uniforms.aspect.value = this.camera.aspect
    this.dust = createDustBelt(2.62, 7200, THEME.primary)
    this.dust.rotation.set(.19, .14, -.38)
    this.tunnel = createShardTunnel()
    this.starfield = createStarfieldSystem(4500)
    this.horizonGrid = createHorizonGrid()
    this.scene.add(
      this.nebula.mesh,
      this.tunnel,
      this.dust,
      this.ambientLight,
      this.keyLight,
      this.fillLight,
      this.rimLight,
      this.starfield.points,
      this.horizonGrid.mesh,
      this.stageRoot
    )
  }

  _createProceduralEnvMap() {
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const envScene = new THREE.Scene()
    envScene.background = new THREE.Color('#091326')

    const panelGeom = new THREE.PlaneGeometry(8, 8)
    const panels = [
      { pos: [6, 5, 4], color: '#e0f2fe', intensity: 2.0 },
      { pos: [-6, -2, 3], color: '#818cf8', intensity: 1.7 },
      { pos: [0, 6, -6], color: '#7dd3fc', intensity: 1.9 }
    ]

    const tempMats = []
    panels.forEach((p) => {
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(p.color).multiplyScalar(p.intensity),
        side: THREE.DoubleSide
      })
      const mesh = new THREE.Mesh(panelGeom, mat)
      mesh.position.set(...p.pos)
      mesh.lookAt(0, 0, 0)
      envScene.add(mesh)
      tempMats.push(mat)
    })

    const renderTarget = pmrem.fromScene(envScene, 0.04)
    panelGeom.dispose()
    tempMats.forEach((m) => m.dispose())
    pmrem.dispose()
    this.envMapTarget = renderTarget
    return renderTarget.texture
  }

  _initPostProcessing() {
    this.composer = null
    try {
      const renderPass = new RenderPass(this.scene, this.camera)
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.35,
        0.42,
        0.86
      )
      const outputPass = new OutputPass()

      this.composer = new EffectComposer(this.renderer)
      this.composer.addPass(renderPass)
      this.composer.addPass(this.bloomPass)
      this.composer.addPass(outputPass)
    } catch {
      this.composer = null
    }
  }

  _initControls() {
    this.controls = new OrbitControls(this.camera, this.canvas)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.055
    this.controls.enablePan = false
    this.controls.enableZoom = false
    this.controls.target.set(0, 0, 0)
    this.canvas.style.touchAction = 'pan-y pinch-zoom'
  }

  _initModels() {
    this.models = {
      lunar: createLunarCoreModel(),
      rose: createCrystalRoseModel()
    }

    for (const model of Object.values(this.models)) {
      model.setTheme(THEME)
      this.stageRoot.add(model.group)
    }
  }

  _bindEvents() {
    this._onResize = () => {
      this.dirty = true
      const w = window.innerWidth
      const h = window.innerHeight
      this.camera.aspect = w / h
      this.nebula.uniforms.aspect.value = w / h
      this.camera.updateProjectionMatrix()
      this.renderer.setSize(w, h)
      this.composer?.setSize(w, h)
    }

    this._onPointerMove = (e) => {
      this.dirty = true
      this.pointerClient.x = e.clientX
      this.pointerClient.y = e.clientY
      this.pointerNDC.x = (e.clientX / window.innerWidth) * 2 - 1
      this.pointerNDC.y = -(e.clientY / window.innerHeight) * 2 + 1
      this.pointerInside = e.target === this.canvas
      if (!this.pointerInside) this.onInspectHover?.(null)
    }

    this._onPointerDown = (e) => {
      if (e.target === this.canvas) {
        this.isDragging = true
        this.onInspectHover?.(null)
      }
    }

    this._onPointerUp = () => {
      this.isDragging = false
      this.dirty = true
    }

    window.addEventListener('resize', this._onResize)
    window.addEventListener('pointermove', this._onPointerMove, { passive: true })
    window.addEventListener('pointerdown', this._onPointerDown, { passive: true })
    window.addEventListener('pointerup', this._onPointerUp, { passive: true })
    window.addEventListener('pointercancel', this._onPointerUp, { passive: true })
  }

  setChapterProgress(progress, slot, remaining) {
    this.chapterProgress = progress
    // 用镜头落定时的视锥把名片预留区域投到花冠所在的平面。
    const unit = 2 * (10.9 - 4.25) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / innerHeight
    const narrow = innerWidth <= 960
    const centerY = narrow ? slot.top - remaining + slot.height / 2 : innerHeight / 2 + 28
    this.roseTarget.set(
      (slot.left + slot.width / 2 - innerWidth / 2) * unit,
      (innerHeight / 2 - centerY) * unit,
      Math.min(.98, slot.width * unit / 3.8, narrow ? slot.height * unit / 4.55 : 1)
    )
    this.dirty = true
  }

  _updateStageChoreography(delta) {
    const { lerp, smoothstep } = THREE.MathUtils
    const smooth = this.reduceMotion.matches ? 1 : 1 - Math.exp(-delta * 7.5)
    this.flight = this.reduceMotion.matches
      ? Math.round(this.chapterProgress)
      : lerp(this.flight, this.chapterProgress, smooth)
    const p = this.flight
    const mobile = window.innerWidth <= 960
    const { lunar, rose } = this.models
    const fracture = smoothstep(p, .06, .75)
    const emerge = smoothstep(p, .35, .72)
    const unfold = smoothstep(p, .5, .95)
    const settle = smoothstep(p, .69, .99)
    const pass = smoothstep(p, .24, .43) * (1 - smoothstep(p, .59, .8))

    // 镜头从正前方接近月球，连续穿过 z=0，在另一侧花冠前停下。
    const z = lerp(7.8, -4.25, smoothstep(p, 0, .94))
    const compact = mobile && innerHeight < 650
    const moonSize = Math.min(compact ? .68 : 1.04, this.camera.aspect * 1.45)
    lunar.group.position.y = (mobile && this.camera.aspect < 1 ? .6 : .22) * (1 - smoothstep(p, 0, .24))
    lunar.group.scale.setScalar(lerp(moonSize, 1, smoothstep(p, .12, .42)))
    lunar.group.visible = fracture < 1
    if (lunar.group.visible) lunar.update(this.time, delta, fracture)
    this.dust.position.copy(lunar.group.position)
    this.dust.scale.setScalar(lunar.group.scale.x * (1 + fracture * 1.75))
    this.dust.material.uniforms.opacity.value = .85 * (1 - smoothstep(p, .24, .47))
    this.dust.material.uniforms.time.value = this.time
    this.dust.visible = p < .47
    this.tunnel.visible = pass > 0
    this.tunnel.rotation.z = p * 1.5 + this.time * .045
    this.tunnel.material.opacity = pass

    const { x, y, z: roseSize } = this.roseTarget
    rose.group.visible = emerge > 0
    rose.group.position.set(x * settle, lerp(-.42, y, settle), -10.9)
    rose.group.scale.setScalar(emerge * lerp(1.42, roseSize, settle))
    if (rose.group.visible) rose.update(this.time, delta, unfold)
    this.nebula.uniforms.time.value = this.time
    this.nebula.uniforms.center.value.x = .5 + x * settle / (5.51 * this.camera.aspect)
    this.horizonGrid.mesh.material.uniforms.uColor.value.set('#264780').multiplyScalar(1 - pass)

    if (!this.isDragging) {
      const shift = this.pointerInside ? .18 : 0
      this.targetCamPos.set(this.pointerNDC.x * shift, this.pointerNDC.y * shift, z)
      this.camera.position.lerp(this.targetCamPos, smooth)
      this.controls.target.z = this.camera.position.z - 7.8
    }
  }

  _updateRaycaster() {
    if (!this.pointerInside || this.isDragging || (this.flight > .07 && this.flight < .8)) {
      this.onInspectHover?.(null)
      this.canvas.style.cursor = this.isDragging ? 'grabbing' : 'grab'
      return
    }

    this.raycaster.setFromCamera(this.pointerNDC, this.camera)
    const activeGroups = Object.values(this.models).map(model => model.group).filter(group => group.visible)

    const hits = this.raycaster.intersectObjects(activeGroups, true)
    const hitWithInfo = hits.find((h) => h.object.userData?.inspectable)

    if (hitWithInfo) {
      this.canvas.style.cursor = 'pointer'
      this.onInspectHover?.({
        ...hitWithInfo.object.userData.inspectable,
        x: this.pointerClient.x,
        y: this.pointerClient.y
      })
    } else {
      this.canvas.style.cursor = 'grab'
      this.onInspectHover?.(null)
    }
  }

  _animate = () => {
    if (this.isDisposed) return
    this._rafId = requestAnimationFrame(this._animate)

    if (this.reduceMotion.matches && !this.dirty && !this.isDragging && !this.controls.update()) return
    this.dirty = false
    const delta = this.reduceMotion.matches ? 0 : Math.min(this.clock.getDelta(), .065)
    this.time += delta
    this.starfield.update(this.time)
    this.horizonGrid.update(this.time)
    this._updateStageChoreography(delta)
    this.controls.update()
    this._updateRaycaster()

    if (this.composer) {
      this.composer.render()
    } else {
      this.renderer.render(this.scene, this.camera)
    }
  }

  dispose() {
    this.isDisposed = true
    cancelAnimationFrame(this._rafId)
    window.removeEventListener('resize', this._onResize)
    window.removeEventListener('pointermove', this._onPointerMove)
    window.removeEventListener('pointerdown', this._onPointerDown)
    window.removeEventListener('pointerup', this._onPointerUp)
    window.removeEventListener('pointercancel', this._onPointerUp)
    this.controls.dispose()
    this.nebula.dispose()
    this.dust.geometry.dispose()
    this.dust.material.dispose()
    this.tunnel.geometry.dispose()
    this.tunnel.material.dispose()
    this.tunnel.dispose()
    this.composer?.passes.forEach(pass => pass.dispose())
    this.composer?.dispose()
    this.starfield.dispose()
    this.horizonGrid.dispose()
    this.envMapTarget?.dispose()
    Object.values(this.models).forEach((m) => m.dispose())
    this.renderer.dispose()
  }
}
