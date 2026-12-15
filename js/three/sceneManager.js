import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

import { createStarfieldSystem, createHorizonGrid } from './shaders.js'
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
    this.targetCamPos = new THREE.Vector3(0, 0.35, 6.8)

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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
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

    this.ambientLight = new THREE.AmbientLight('#b8c7e0', 0.65)
    this.keyLight = new THREE.DirectionalLight('#e0f2fe', 2.35)
    this.keyLight.position.set(5, 6, 5)

    this.fillLight = new THREE.PointLight('#818cf8', 16, 22, 1.5)
    this.fillLight.position.set(-4.5, -2.2, 3.2)

    this.rimLight = new THREE.PointLight('#7dd3fc', 20, 24, 1.4)
    this.rimLight.position.set(1.5, 4.2, -5.2)

    this.starfield = createStarfieldSystem(1650)
    this.horizonGrid = createHorizonGrid()
    this.scene.add(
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
        0.44,
        0.55,
        0.76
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
  }

  _initModels() {
    this.models = {
      lunar: createLunarCoreModel(),
      rose: createCrystalRoseModel()
    }

    this.slots = {}
    Object.entries(this.models).forEach(([id, model]) => {
      model.setTheme(THEME)
      const container = new THREE.Group()
      container.add(model.group)
      this.stageRoot.add(container)
      this.slots[id] = {
        container,
        model,
        targetPos: new THREE.Vector3(0, 0, 0),
        targetScale: id === 'lunar' ? 1.14 : 0.001,
        currentScale: id === 'lunar' ? 1.14 : 0.001
      }
      container.visible = id === 'lunar'
      container.scale.setScalar(this.slots[id].currentScale)
    })
  }

  _bindEvents() {
    this._onResize = () => {
      const w = window.innerWidth
      const h = window.innerHeight
      this.camera.aspect = w / h
      this.camera.updateProjectionMatrix()
      this.renderer.setSize(w, h)
      this.composer?.setSize(w, h)
    }

    this._onPointerMove = (e) => {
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
    }

    window.addEventListener('resize', this._onResize)
    window.addEventListener('pointermove', this._onPointerMove, { passive: true })
    window.addEventListener('pointerdown', this._onPointerDown, { passive: true })
    window.addEventListener('pointerup', this._onPointerUp, { passive: true })
  }

  setChapterProgress(progress) {
    this.chapterProgress = THREE.MathUtils.clamp(progress, 0, 1)
  }

  _updateStageChoreography(delta) {
    const smooth = 1 - Math.exp(-delta * 5.2)
    const isMobile = window.innerWidth < 960
    const c = this.chapterProgress
    const heroW = 1 - THREE.MathUtils.smoothstep(c, 0.2, 0.88)
    const roseW = THREE.MathUtils.smoothstep(c, 0.25, 0.92)

    this.slots.lunar.targetPos.set(
      0,
      THREE.MathUtils.lerp(3.4, isMobile ? 0.55 : 0.28, heroW),
      THREE.MathUtils.lerp(-4.2, 0, heroW)
    )
    this.slots.lunar.targetScale = Math.max(0.001, heroW * (isMobile ? 0.78 : 1.14))

    this.slots.rose.targetPos.set(
      isMobile ? 0 : -2.05,
      THREE.MathUtils.lerp(-2.6, isMobile ? 0.52 : 0.02, roseW),
      THREE.MathUtils.lerp(-3.2, 0.15, roseW)
    )
    this.slots.rose.targetScale = Math.max(0.001, roseW * (isMobile ? 0.72 : 1.02))

    this.targetCamPos.set(0, isMobile ? 0.4 : 0.28, isMobile ? 7.6 : 6.75)

    if (!this.isDragging) {
      const parallaxX = this.pointerInside ? this.pointerNDC.x * 0.18 : 0
      const parallaxY = this.pointerInside ? this.pointerNDC.y * 0.12 : 0
      this.camera.position.x = THREE.MathUtils.lerp(
        this.camera.position.x,
        this.targetCamPos.x + parallaxX,
        smooth
      )
      this.camera.position.y = THREE.MathUtils.lerp(
        this.camera.position.y,
        this.targetCamPos.y + parallaxY,
        smooth
      )
      this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, this.targetCamPos.z, smooth)
    }

    const lookX = isMobile ? 0 : roseW * -0.35
    this.controls.target.lerp(new THREE.Vector3(lookX, 0, 0), smooth)

    Object.values(this.slots).forEach((slot) => {
      slot.container.position.lerp(slot.targetPos, smooth)
      slot.currentScale = THREE.MathUtils.lerp(slot.currentScale, slot.targetScale, smooth * 1.25)
      slot.container.visible = slot.currentScale > 0.03
      slot.container.scale.setScalar(slot.currentScale)
    })
  }

  _updateRaycaster() {
    if (!this.pointerInside || this.isDragging) {
      this.canvas.style.cursor = this.isDragging ? 'grabbing' : 'grab'
      return
    }

    this.raycaster.setFromCamera(this.pointerNDC, this.camera)
    const activeGroups = Object.values(this.slots)
      .filter((s) => s.container.visible)
      .map((s) => s.model.group)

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

    const delta = Math.min(this.clock.getDelta(), 0.05)
    const elapsed = this.clock.elapsedTime

    this.starfield.update(elapsed)
    this.horizonGrid.update(elapsed)

    this._updateStageChoreography(delta)

    Object.values(this.slots).forEach((slot) => {
      if (slot.container.visible) {
        slot.model.update(elapsed, delta)
      }
    })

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
    this.controls.dispose()
    this.starfield.dispose()
    this.horizonGrid.dispose()
    this.envMapTarget?.dispose()
    Object.values(this.models).forEach((m) => m.dispose())
    this.renderer.dispose()
  }
}
