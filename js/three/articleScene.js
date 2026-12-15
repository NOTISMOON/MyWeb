import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

import { createStarfieldSystem, createHorizonGrid, createFresnelMaterial } from './shaders.js'

/**
 * 文章阅读页全屏 3D 伴生动效场景
 * 根据阅读滚动进度与鼠标视差实时驱动雕塑形态、视角倾角与光影律动，不劫持页面滚动
 */
export class ArticleAmbientScene {
  constructor(canvas, sceneId) {
    this.canvas = canvas
    this.sceneId = sceneId
    this.scrollProgress = 0
    this.pointerNDC = new THREE.Vector2(0, 0)
    this.isDragging = false
    this.isDisposed = false
    this.disposables = []
    this.onAnimate = null

    this.stageGroup = new THREE.Group()
    this._initRenderer()
    this._initScene()
    this._initPostProcessing()
    this._initControls()
    this._buildSculpture(sceneId)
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
    this.renderer.toneMappingExposure = 1.08
  }

  _initScene() {
    this.scene = new THREE.Scene()
    this.scene.fog = new THREE.FogExp2('#050914', 0.026)

    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 120)
    this.camera.position.set(0, 0.45, 7.2)

    const ambient = new THREE.AmbientLight('#b8c7e0', 0.72)
    const key = new THREE.DirectionalLight('#e0f2fe', 2.2)
    key.position.set(4, 6, 5)
    const fill = new THREE.PointLight('#818cf8', 16, 22, 1.4)
    fill.position.set(-5, -1.5, 3)
    const rim = new THREE.PointLight('#7dd3fc', 18, 24, 1.4)
    rim.position.set(1.5, 4.5, -5)

    this.starfield = createStarfieldSystem(1300)
    this.horizonGrid = createHorizonGrid()

    this.scene.add(
      ambient,
      key,
      fill,
      rim,
      this.starfield.points,
      this.horizonGrid.mesh,
      this.stageGroup
    )
  }

  _initPostProcessing() {
    this.composer = null
    try {
      const renderPass = new RenderPass(this.scene, this.camera)
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.42,
        0.52,
        0.78
      )
      this.composer = new EffectComposer(this.renderer)
      this.composer.addPass(renderPass)
      this.composer.addPass(this.bloomPass)
      this.composer.addPass(new OutputPass())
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
  }

  _buildSculpture(sceneId) {
    if (sceneId === 'prompt-schema') {
      // 嵌套结构化晶格核心：立方矩阵 + 轨道约束环
      const outerGeom = new THREE.BoxGeometry(1.75, 1.75, 1.75)
      const edgeGeom = new THREE.EdgesGeometry(outerGeom)
      const edgeMat = new THREE.LineBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.72 })
      const lattice = new THREE.LineSegments(edgeGeom, edgeMat)

      const coreGeom = new THREE.OctahedronGeometry(0.75, 0)
      const coreMat = new THREE.MeshPhysicalMaterial({
        color: '#bae6fd',
        emissive: '#38bdf8',
        emissiveIntensity: 0.7,
        roughness: 0.16,
        metalness: 0.35,
        clearcoat: 1.0
      })
      const core = new THREE.Mesh(coreGeom, coreMat)

      const ringGeom = new THREE.TorusGeometry(1.48, 0.02, 16, 96)
      const ringMat = new THREE.MeshStandardMaterial({
        color: '#818cf8',
        emissive: '#6366f1',
        emissiveIntensity: 0.9
      })
      const ring = new THREE.Mesh(ringGeom, ringMat)
      ring.rotation.set(0.6, 0.3, 0)

      this.stageGroup.add(lattice, core, ring)
      this.disposables.push(outerGeom, edgeGeom, edgeMat, coreGeom, coreMat, ringGeom, ringMat)
      this.onAnimate = (elapsed, delta) => {
        lattice.rotation.y += delta * 0.25
        lattice.rotation.x = this.scrollProgress * 1.1 + Math.sin(elapsed * 0.5) * 0.15
        core.rotation.y -= delta * 0.55
        ring.rotation.z += delta * 0.35
      }
    } else if (sceneId === 'rag-vector-space') {
      // 3D 语义向量星群：16 个浮动多面体节点与动态激光召回连线
      const centerGeom = new THREE.SphereGeometry(0.28, 24, 24)
      const centerMat = new THREE.MeshStandardMaterial({
        color: '#e0f2fe',
        emissive: '#7dd3fc',
        emissiveIntensity: 1.2
      })
      const center = new THREE.Mesh(centerGeom, centerMat)
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 24, 24),
        createFresnelMaterial({ color: '#7dd3fc', intensity: 0.85, power: 2.4 })
      )
      this.stageGroup.add(center, halo)
      this.disposables.push(centerGeom, centerMat, halo.geometry, halo.material)

      const nodeGeom = new THREE.OctahedronGeometry(0.13, 0)
      const lineMat = new THREE.LineBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.42 })
      this.disposables.push(nodeGeom, lineMat)

      const nodes = Array.from({ length: 14 }, (_, i) => {
        const theta = (i / 14) * Math.PI * 2
        const r = 0.82 + (i % 3) * 0.32
        const y = ((i % 5) - 2) * 0.38
        const pos = new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r)

        const mat = new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? '#7dd3fc' : '#a5b4fc',
          emissive: i % 2 === 0 ? '#38bdf8' : '#6366f1',
          emissiveIntensity: 0.65,
          roughness: 0.25
        })
        const mesh = new THREE.Mesh(nodeGeom, mat)
        mesh.position.copy(pos)
        const beamGeom = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), pos])
        const beam = new THREE.Line(beamGeom, lineMat)
        this.stageGroup.add(mesh, beam)
        this.disposables.push(mat, beamGeom)
        return { mesh, basePos: pos, phase: i * 0.7 }
      })

      this.onAnimate = (elapsed, delta) => {
        this.stageGroup.rotation.y += delta * 0.22 + this.scrollProgress * 0.004
        nodes.forEach((n) => {
          n.mesh.rotation.y += delta * 0.9
          n.mesh.position.y = n.basePos.y + Math.sin(elapsed * 1.4 + n.phase) * 0.1
        })
      }
    } else if (sceneId === 'agent-loop') {
      // ReAct 四相循环轨道与巡航脉冲球
      const ringGeom = new THREE.TorusGeometry(1.26, 0.022, 16, 100)
      const ringMat = new THREE.MeshStandardMaterial({
        color: '#818cf8',
        emissive: '#38bdf8',
        emissiveIntensity: 0.8
      })
      const ring = new THREE.Mesh(ringGeom, ringMat)
      ring.rotation.x = Math.PI / 2 - 0.35

      const nodeGeom = new THREE.OctahedronGeometry(0.22, 0)
      const colors = ['#7dd3fc', '#818cf8', '#fbbf24', '#34d399']
      const stations = colors.map((hex, i) => {
        const a = (i / 4) * Math.PI * 2
        const m = new THREE.Mesh(
          nodeGeom,
          new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.9 })
        )
        m.position.set(Math.cos(a) * 1.26, Math.sin(a) * 1.26, 0)
        ring.add(m)
        this.disposables.push(m.material)
        return m
      })

      const pulseGeom = new THREE.SphereGeometry(0.11, 16, 16)
      const pulseMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe' })
      const pulse = new THREE.Mesh(pulseGeom, pulseMat)
      ring.add(pulse)

      this.stageGroup.add(ring)
      this.disposables.push(ringGeom, ringMat, nodeGeom, pulseGeom, pulseMat)
      this.onAnimate = (elapsed, delta) => {
        const a = elapsed * 1.15 + this.scrollProgress * Math.PI * 2
        pulse.position.set(Math.cos(a) * 1.26, Math.sin(a) * 1.26, 0)
        ring.rotation.z += delta * 0.15
        stations.forEach((s) => {
          s.rotation.y += delta * 1.1
        })
      }
    } else if (sceneId === 'mcp-topology') {
      // MCP 协议多节点星环网络
      const hostGeom = new THREE.IcosahedronGeometry(0.48, 0)
      const hostMat = new THREE.MeshPhysicalMaterial({
        color: '#e0f2fe',
        emissive: '#38bdf8',
        emissiveIntensity: 0.95,
        roughness: 0.15
      })
      const host = new THREE.Mesh(hostGeom, hostMat)
      this.stageGroup.add(host)
      this.disposables.push(hostGeom, hostMat)

      const satGeom = new THREE.BoxGeometry(0.28, 0.28, 0.28)
      const lineMat = new THREE.LineBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.55 })
      this.disposables.push(satGeom, lineMat)

      const sats = ['#7dd3fc', '#818cf8', '#34d399', '#38bdf8'].map((c, i) => {
        const mat = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.8 })
        const m = new THREE.Mesh(satGeom, mat)
        const lineGeom = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(),
          new THREE.Vector3(1, 0, 0)
        ])
        const line = new THREE.Line(lineGeom, lineMat)
        this.stageGroup.add(m, line)
        this.disposables.push(mat, lineGeom)
        return { mesh: m, lineGeom, angle: (i / 4) * Math.PI * 2 }
      })

      this.onAnimate = (elapsed, delta) => {
        host.rotation.y += delta * 0.55
        sats.forEach((s, idx) => {
          s.angle += delta * 0.38
          const x = Math.cos(s.angle) * 1.28
          const z = Math.sin(s.angle) * 1.28
          const y = Math.sin(elapsed * 1.4 + idx * 1.5) * 0.35
          s.mesh.position.set(x, y, z)
          s.mesh.rotation.x += delta * 0.8
          const arr = s.lineGeom.attributes.position.array
          arr[3] = x
          arr[4] = y
          arr[5] = z
          s.lineGeom.attributes.position.needsUpdate = true
        })
      }
    } else {
      // 流式 SSE 光缆与连续流动的 Token 粒子
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.4, -1.2, 0.4),
        new THREE.Vector3(-0.3, -0.2, -0.5),
        new THREE.Vector3(0.4, 0.6, 0.5),
        new THREE.Vector3(-0.4, 1.5, -0.2)
      ])
      const tubeGeom = new THREE.TubeGeometry(curve, 72, 0.036, 12, false)
      const tubeMat = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#1d4ed8',
        emissiveIntensity: 0.5,
        transparent: true,
        opacity: 0.7
      })
      const tube = new THREE.Mesh(tubeGeom, tubeMat)

      const beadGeom = new THREE.SphereGeometry(0.085, 14, 14)
      const beadMat = new THREE.MeshBasicMaterial({ color: '#bae6fd' })
      const beads = Array.from({ length: 12 }, (_, i) => {
        const m = new THREE.Mesh(beadGeom, beadMat)
        this.stageGroup.add(m)
        return { mesh: m, t: i / 12 }
      })

      this.stageGroup.add(tube)
      this.disposables.push(tubeGeom, tubeMat, beadGeom, beadMat)
      this.onAnimate = (_, delta) => {
        this.stageGroup.rotation.y = Math.sin(this.scrollProgress * Math.PI) * 0.55
        beads.forEach((b) => {
          b.t = (b.t + delta * 0.42) % 1
          b.mesh.position.copy(curve.getPointAt(b.t))
        })
      }
    }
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
      this.pointerNDC.x = (e.clientX / window.innerWidth) * 2 - 1
      this.pointerNDC.y = -(e.clientY / window.innerHeight) * 2 + 1
    }

    this._onPointerDown = (e) => {
      if (e.target === this.canvas) this.isDragging = true
    }

    this._onPointerUp = () => {
      this.isDragging = false
    }

    window.addEventListener('resize', this._onResize)
    window.addEventListener('pointermove', this._onPointerMove, { passive: true })
    window.addEventListener('pointerdown', this._onPointerDown, { passive: true })
    window.addEventListener('pointerup', this._onPointerUp, { passive: true })
  }

  setScrollProgress(progress) {
    this.scrollProgress = THREE.MathUtils.clamp(progress, 0, 1)
  }

  _animate = () => {
    if (this.isDisposed) return
    this._rafId = requestAnimationFrame(this._animate)

    const delta = Math.min(this.clock.getDelta(), 0.05)
    const elapsed = this.clock.elapsedTime
    const smooth = 1 - Math.exp(-delta * 4.5)
    const isMobile = window.innerWidth < 960

    this.starfield.update(elapsed)
    this.horizonGrid.update(elapsed)

    // 桌面端悬浮在左侧留白舞台，与右侧阅读栏保持清晰间距
    const targetX = isMobile ? 0 : -2.58
    const targetY = isMobile ? 0.4 : 0.14 - this.scrollProgress * 0.32
    this.stageGroup.position.lerp(new THREE.Vector3(targetX, targetY, 0), smooth)
    this.stageGroup.scale.setScalar(
      THREE.MathUtils.lerp(this.stageGroup.scale.x, isMobile ? 0.68 : 0.88, smooth)
    )

    if (!this.isDragging) {
      this.camera.position.x = THREE.MathUtils.lerp(
        this.camera.position.x,
        this.pointerNDC.x * 0.25,
        smooth
      )
      this.camera.position.y = THREE.MathUtils.lerp(
        this.camera.position.y,
        0.45 + this.pointerNDC.y * 0.16,
        smooth
      )
    }

    this.onAnimate?.(elapsed, delta)
    this.controls.update()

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
    this.disposables.forEach((d) => d.dispose?.())
    this.renderer.dispose()
  }
}
