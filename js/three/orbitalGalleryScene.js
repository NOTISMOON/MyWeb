import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

import { createStarfieldSystem, createHorizonGrid } from './shaders.js'

function createFolioTexture(indexNum, title, category) {
  const w = 360
  const h = 480
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')

  const bg = ctx.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, '#0a1428')
  bg.addColorStop(0.55, '#10203d')
  bg.addColorStop(1, '#060c1a')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  // 精细坐标网格
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)'
  ctx.lineWidth = 1
  for (let x = 30; x < w; x += 30) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, h)
    ctx.stroke()
  }
  for (let y = 30; y < h; y += 30) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
    ctx.stroke()
  }

  // 每篇文章专属几何星纹图腾
  ctx.save()
  ctx.translate(w * 0.5, h * 0.5)
  for (let r = 0; r < 3; r++) {
    ctx.beginPath()
    ctx.arc(0, 0, 44 + r * 26, 0, Math.PI * 2)
    ctx.strokeStyle = r === 0 ? '#7dd3fc' : 'rgba(148, 163, 184, 0.24)'
    ctx.lineWidth = r === 0 ? 2 : 1
    ctx.stroke()
  }

  const sides = 3 + ((indexNum - 1) % 5)
  ctx.beginPath()
  for (let i = 0; i <= sides; i++) {
    const a = (i / sides) * Math.PI * 2 - Math.PI / 2 + indexNum * 0.4
    const rx = Math.cos(a) * 72
    const ry = Math.sin(a) * 72
    if (i === 0) ctx.moveTo(rx, ry)
    else ctx.lineTo(rx, ry)
  }
  ctx.strokeStyle = '#7dd3fc'
  ctx.lineWidth = 1.8
  ctx.stroke()
  ctx.restore()

  // 编号与分类标识
  ctx.fillStyle = 'rgba(226, 232, 240, 0.94)'
  ctx.font = '700 72px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillText(String(indexNum).padStart(2, '0'), 28, 92)

  ctx.fillStyle = '#7dd3fc'
  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText(category.toUpperCase(), 30, 128)

  // 底部标题预览（自动截断两行）
  ctx.fillStyle = 'rgba(241, 245, 249, 0.92)'
  ctx.font = '600 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
  const line1 = title.slice(0, 13)
  const line2 = title.length > 13 ? `${title.slice(13, 25)}${title.length > 25 ? '…' : ''}` : ''
  ctx.fillText(line1, 30, h - 78)
  if (line2) ctx.fillText(line2, 30, h - 48)

  const bar = ctx.createLinearGradient(30, 0, w - 30, 0)
  bar.addColorStop(0, '#7dd3fc')
  bar.addColorStop(1, '#818cf8')
  ctx.fillStyle = bar
  ctx.fillRect(30, h - 26, w - 60, 3)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function createRoundedRectShape(width, height, radius) {
  const s = new THREE.Shape()
  const x = -width / 2
  const y = -height / 2
  s.moveTo(x + radius, y)
  s.lineTo(x + width - radius, y)
  s.quadraticCurveTo(x + width, y, x + width, y + radius)
  s.lineTo(x + width, y + height - radius)
  s.quadraticCurveTo(x + width, y + height, x + width - radius, y + height)
  s.lineTo(x + radius, y + height)
  s.quadraticCurveTo(x, y + height, x, y + height - radius)
  s.lineTo(x, y + radius)
  s.quadraticCurveTo(x, y, x + radius, y)
  return s
}

/**
 * 3D 环轨交互画廊场景
 * 支持拖拽旋转、滚轮步进、点击非焦点棱镜居中、点击当前焦点棱镜跳转阅读页
 */
export class OrbitalGalleryScene {
  constructor(canvas, articles, { onFocusChange, onOpenArticle, onHoverInfo } = {}) {
    this.canvas = canvas
    this.allArticles = articles
    this.visibleArticles = [...articles]
    this.onFocusChange = onFocusChange
    this.onOpenArticle = onOpenArticle
    this.onHoverInfo = onHoverInfo

    this.activeIndex = 0
    this.targetOrbitAngle = 0
    this.currentOrbitAngle = 0
    this.dragOffsetAngle = 0
    this.isDragging = false
    this.pointerDownX = 0
    this.pointerDownY = 0
    this.pointerNDC = new THREE.Vector2(99, 99)
    this.pointerClient = { x: 0, y: 0 }
    this.pointerInside = false
    this.wheelLockUntil = 0
    this.isDisposed = false

    this.raycaster = new THREE.Raycaster()
    this.carouselGroup = new THREE.Group()
    this.folios = []

    this._initRenderer()
    this._initScene()
    this._initPostProcessing()
    this._buildCarouselMeshes()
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

  _initScene() {
    this.scene = new THREE.Scene()
    this.scene.fog = new THREE.FogExp2('#050914', 0.024)

    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 120)
    this.camera.position.set(0, 0.65, 7.2)
    this.camera.lookAt(0, 0.05, 0)

    const ambient = new THREE.AmbientLight('#b8c7e0', 0.75)
    const key = new THREE.DirectionalLight('#e0f2fe', 2.2)
    key.position.set(4, 6, 6)
    const fill = new THREE.PointLight('#818cf8', 16, 24, 1.5)
    fill.position.set(-5, -1, 4)
    const rim = new THREE.PointLight('#7dd3fc', 18, 24, 1.4)
    rim.position.set(2, 4, -5)

    this.starfield = createStarfieldSystem(1500)
    this.horizonGrid = createHorizonGrid()

    // 主环轨发光圆环
    this.trackGeom = new THREE.TorusGeometry(3.0, 0.014, 14, 120)
    this.trackMat = new THREE.MeshStandardMaterial({
      color: '#7dd3fc',
      emissive: '#38bdf8',
      emissiveIntensity: 1.0,
      roughness: 0.25
    })
    this.trackMesh = new THREE.Mesh(this.trackGeom, this.trackMat)
    this.trackMesh.rotation.x = Math.PI / 2

    this.carouselGroup.position.set(0, 0.22, 0)
    this.carouselGroup.rotation.x = 0.08
    this.carouselGroup.add(this.trackMesh)

    this.scene.add(
      ambient,
      key,
      fill,
      rim,
      this.starfield.points,
      this.horizonGrid.mesh,
      this.carouselGroup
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

  _buildCarouselMeshes() {
    this.disposables = [this.trackGeom, this.trackMat]
    const slabW = 1.56
    const slabH = 2.08
    const slabShape = createRoundedRectShape(slabW, slabH, 0.11)
    const slabGeom = new THREE.ExtrudeGeometry(slabShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2
    })
    slabGeom.center()
    const edgeGeom = new THREE.EdgesGeometry(slabGeom, 24)
    const faceGeom = new THREE.PlaneGeometry(slabW - 0.14, slabH - 0.14)
    const spineGeom = new THREE.CylinderGeometry(0.028, 0.028, slabH - 0.18, 12)
    this.disposables.push(slabGeom, edgeGeom, faceGeom, spineGeom)

    this.folioMap = new Map()

    this.allArticles.forEach((article, idx) => {
      const group = new THREE.Group()
      const tex = createFolioTexture(idx + 1, article.title, article.category)
      this.disposables.push(tex)

      const bodyMat = new THREE.MeshPhysicalMaterial({
        color: '#17233b',
        emissive: '#0c1528',
        emissiveIntensity: 0.35,
        roughness: 0.18,
        metalness: 0.35,
        clearcoat: 0.9
      })
      const bodyMesh = new THREE.Mesh(slabGeom, bodyMat)

      const faceMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.96
      })
      const front = new THREE.Mesh(faceGeom, faceMat)
      front.position.z = 0.062
      const back = new THREE.Mesh(faceGeom, faceMat)
      back.position.z = -0.062
      back.rotation.y = Math.PI

      const edgeMat = new THREE.LineBasicMaterial({
        color: '#7dd3fc',
        transparent: true,
        opacity: 0.35
      })
      const edges = new THREE.LineSegments(edgeGeom, edgeMat)

      const spineMat = new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        emissive: '#7dd3fc',
        emissiveIntensity: 0.5,
        metalness: 0.85,
        roughness: 0.2
      })
      const spine = new THREE.Mesh(spineGeom, spineMat)
      spine.position.x = -slabW / 2 - 0.03

      group.add(bodyMesh, front, back, edges, spine)

      const meta = {
        tag: String(idx + 1).padStart(2, '0'),
        title: article.title,
        articleId: article.id
      }
      bodyMesh.userData.inspectable = meta
      front.userData.inspectable = meta
      back.userData.inspectable = meta

      this.carouselGroup.add(group)
      this.disposables.push(bodyMat, faceMat, edgeMat, spineMat)

      this.folioMap.set(article.id, {
        article,
        group,
        edgeMat,
        spineMat,
        orbitAngle: 0,
        targetScale: 1
      })
    })

    this._layoutOrbitalRing()
  }

  _layoutOrbitalRing() {
    const visibleSet = new Set(this.visibleArticles.map((a) => a.id))
    const count = this.visibleArticles.length

    this.folioMap.forEach((item, id) => {
      item.group.visible = visibleSet.has(id)
    })

    if (count === 0) return

    this.activeIndex = Math.min(this.activeIndex, count - 1)
    const step = (Math.PI * 2) / count

    this.visibleArticles.forEach((article, i) => {
      const item = this.folioMap.get(article.id)
      // 第 0 个位于 +Z 正前方
      item.orbitAngle = i * step
      const r = count === 1 ? 0.4 : 2.95
      item.group.position.set(Math.sin(item.orbitAngle) * r, 0, Math.cos(item.orbitAngle) * r)
      item.group.rotation.y = item.orbitAngle
    })

    this._syncTargetAngle()
  }

  _syncTargetAngle() {
    const count = this.visibleArticles.length
    if (count === 0) return
    const step = (Math.PI * 2) / count
    this.targetOrbitAngle = -this.activeIndex * step
    this.onFocusChange?.(this.visibleArticles[this.activeIndex], this.activeIndex, count)
  }

  setVisibleArticles(filteredArticles) {
    this.visibleArticles = filteredArticles
    this.activeIndex = 0
    this.currentOrbitAngle = 0
    this._layoutOrbitalRing()
  }

  step(deltaIndex) {
    const count = this.visibleArticles.length
    if (count <= 1) return
    this.activeIndex = (this.activeIndex + deltaIndex + count) % count
    this._syncTargetAngle()
  }

  focusIndex(index) {
    const count = this.visibleArticles.length
    if (count === 0) return
    this.activeIndex = Math.max(0, Math.min(count - 1, index))
    this._syncTargetAngle()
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

      if (this.isDragging) {
        const dx = e.clientX - this.pointerDownX
        this.dragOffsetAngle = dx * 0.005
      } else if (!this.pointerInside) {
        this.onHoverInfo?.(null)
      }
    }

    this._onPointerDown = (e) => {
      if (e.target !== this.canvas) return
      this.isDragging = true
      this.pointerDownX = e.clientX
      this.pointerDownY = e.clientY
      this.dragOffsetAngle = 0
      this.onHoverInfo?.(null)
    }

    this._onPointerUp = (e) => {
      if (!this.isDragging) return
      this.isDragging = false
      const dx = e.clientX - this.pointerDownX
      const dy = e.clientY - this.pointerDownY
      const dist = Math.hypot(dx, dy)

      if (dist < 7 && e.target === this.canvas) {
        // 短按点击 3D 棱镜：非当前焦点则旋转聚焦，已聚焦则直接打开阅读页
        this.raycaster.setFromCamera(this.pointerNDC, this.camera)
        const hits = this.raycaster.intersectObjects(this.carouselGroup.children, true)
        const hit = hits.find((h) => h.object.userData?.inspectable?.articleId)
        if (hit) {
          const clickedId = hit.object.userData.inspectable.articleId
          const idx = this.visibleArticles.findIndex((a) => a.id === clickedId)
          if (idx !== -1) {
            if (idx === this.activeIndex) {
              this.onOpenArticle?.(this.visibleArticles[idx])
            } else {
              this.focusIndex(idx)
            }
          }
        }
      } else if (Math.abs(dx) > 45) {
        // 横向拖拽旋转超过阈值则步进环轨
        this.step(dx > 0 ? -1 : 1)
      }
      this.dragOffsetAngle = 0
    }

    this._onWheel = (e) => {
      const now = performance.now()
      if (now < this.wheelLockUntil) return
      const dominant = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX
      if (Math.abs(dominant) < 12) return
      this.wheelLockUntil = now + 260
      this.step(dominant > 0 ? 1 : -1)
    }

    window.addEventListener('resize', this._onResize)
    window.addEventListener('pointermove', this._onPointerMove, { passive: true })
    window.addEventListener('pointerdown', this._onPointerDown, { passive: true })
    window.addEventListener('pointerup', this._onPointerUp, { passive: true })
    window.addEventListener('wheel', this._onWheel, { passive: true })
  }

  _updateRaycaster() {
    if (!this.pointerInside || this.isDragging) {
      this.canvas.style.cursor = this.isDragging ? 'grabbing' : 'grab'
      return
    }

    this.raycaster.setFromCamera(this.pointerNDC, this.camera)
    const hits = this.raycaster.intersectObjects(this.carouselGroup.children, true)
    const hit = hits.find((h) => h.object.userData?.inspectable)
    if (hit) {
      const info = hit.object.userData.inspectable
      const isActive = this.visibleArticles[this.activeIndex]?.id === info.articleId
      this.canvas.style.cursor = 'pointer'
      this.onHoverInfo?.({
        tag: isActive ? `${info.tag} · 点击阅读` : `${info.tag} · 点击聚焦`,
        title: info.title,
        x: this.pointerClient.x,
        y: this.pointerClient.y
      })
    } else {
      this.canvas.style.cursor = 'grab'
      this.onHoverInfo?.(null)
    }
  }

  _animate = () => {
    if (this.isDisposed) return
    this._rafId = requestAnimationFrame(this._animate)

    const delta = Math.min(this.clock.getDelta(), 0.05)
    const elapsed = this.clock.elapsedTime
    const smooth = 1 - Math.exp(-delta * 6.5)

    this.starfield.update(elapsed)
    this.horizonGrid.update(elapsed)

    // 最短角路径平滑插值环轨旋转
    const desired = this.targetOrbitAngle + this.dragOffsetAngle
    const diff = Math.atan2(Math.sin(desired - this.currentOrbitAngle), Math.cos(desired - this.currentOrbitAngle))
    this.currentOrbitAngle += diff * smooth
    this.carouselGroup.rotation.y = this.currentOrbitAngle

    const isMobile = window.innerWidth < 768
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, isMobile ? 8.6 : 7.0, smooth)
    if (!this.isDragging && this.pointerInside) {
      this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, this.pointerNDC.x * 0.25, smooth)
      this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, 0.65 + this.pointerNDC.y * 0.16, smooth)
    }
    this.camera.lookAt(0, 0.06, 0)

    // 高亮前景焦点棱镜
    const activeId = this.visibleArticles[this.activeIndex]?.id
    this.folioMap.forEach((item, id) => {
      if (!item.group.visible) return
      const isFocus = id === activeId
      const targetScale = isFocus ? 1.18 : 0.86
      const s = THREE.MathUtils.lerp(item.group.scale.x, targetScale, smooth)
      item.group.scale.setScalar(s)
      item.group.position.y = THREE.MathUtils.lerp(
        item.group.position.y,
        (isFocus ? 0.18 : -0.08) + Math.sin(elapsed * 1.4 + item.orbitAngle) * 0.05,
        smooth
      )
      item.edgeMat.opacity = THREE.MathUtils.lerp(item.edgeMat.opacity, isFocus ? 0.95 : 0.26, smooth)
      item.spineMat.emissiveIntensity = THREE.MathUtils.lerp(
        item.spineMat.emissiveIntensity,
        isFocus ? 1.6 : 0.35,
        smooth
      )
    })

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
    window.removeEventListener('wheel', this._onWheel)
    this.starfield.dispose()
    this.horizonGrid.dispose()
    this.disposables.forEach((d) => d.dispose?.())
    this.renderer.dispose()
  }
}
