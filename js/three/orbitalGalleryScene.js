import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createArticleModel } from './models/articleModels.js'
import { createDocumentStage, createDustBelt } from './space.js'

const TAU = 2 * Math.PI
const { sin, cos, abs } = Math

// 每一册封面都使用同一篇文章的颜色。以连续的曲线印出晶格、轨道和信号。
function createFolioTexture(article, index) {
  const canvas = document.createElement('canvas')
  canvas.width = 540
  canvas.height = 720
  const ctx = canvas.getContext('2d')
  const { glow, accent, label } = article.visual
  const gradient = ctx.createLinearGradient(0, 0, 540, 720)
  gradient.addColorStop(0, '#14203a')
  gradient.addColorStop(.46, '#080f25')
  gradient.addColorStop(1, '#0b1225')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 540, 720)
  const light = ctx.createRadialGradient(240, 344, 12, 240, 344, 360)
  light.addColorStop(0, glow + '68')
  light.addColorStop(1, glow + '00')
  ctx.fillStyle = light
  ctx.fillRect(0, 0, 540, 720)

  ctx.fillStyle = accent
  for (let i = 0; i < 640; i++) {
    ctx.globalAlpha = Math.random() * .75
    ctx.fillRect(Math.random() * 540, Math.random() * 720, 2, 2)
  }
  ctx.save()
  ctx.translate(270, 337)
  ctx.strokeStyle = accent
  ctx.lineWidth = 1.8
  ctx.globalAlpha = .85
  for (let i = 0; i < 52; i++) {
    const t = i / 52
    ctx.beginPath()
    switch (article.sceneId) {
      case 'prompt-schema': {
        const side = 125 - 90 * t
        ctx.rotate(.044)
        ctx.rect(-side, -side, side * 2, side * 2)
        break
      }
      case 'rag-vector-space':
        ctx.ellipse(0, 0, 171, 54 + 22 * sin(t * TAU * 3), Math.PI * t, 0, TAU)
        break
      case 'agent-loop':
        for (let j = 0; j <= 128; j++) {
          const a = j * TAU / 128
          ctx.lineTo(178 * sin(a), 77 * sin(2 * a) + (t - .5) * cos(a) * 80)
        }
        break
      case 'mcp-topology':
        ctx.arc(93 * cos(t * TAU), 93 * sin(t * TAU), 75 + 19 * cos(5 * t * TAU), 0, TAU)
        break
      default:
        ctx.moveTo(-187, 50 - t * 164)
        ctx.bezierCurveTo(-18, 332 - t * 350, 33, 18 - t * 356, 187, 119 - t * 164)
    }
    ctx.stroke()
  }
  ctx.restore()
  ctx.globalAlpha = 1
  ctx.font = '500 28px monospace'
  ctx.fillText(String(index + 1).padStart(2, '0'), 40, 72)
  ctx.textAlign = 'right'
  ctx.font = '24px monospace'
  ctx.fillText(article.date.replaceAll('-', '.'), 500, 72)
  ctx.textAlign = 'left'
  ctx.font = 'bold 58px Arial, sans-serif'
  ctx.fillStyle = '#e5efff'
  ctx.fillText(label, 40, 607)
  ctx.fillStyle = accent
  ctx.font = '500 32px "PingFang SC", sans-serif'
  ctx.fillText(article.category, 40, 663)
  ctx.strokeStyle = accent + '77'
  ctx.beginPath()
  ctx.moveTo(40, 100)
  ctx.lineTo(500, 100)
  ctx.stroke()
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function createVolume(article, index) {
  const group = new THREE.Group()
  const book = new THREE.Group()
  const texture = createFolioTexture(article, index)
  const shell = new THREE.Mesh(
    new RoundedBoxGeometry(1.62, 2.14, .126, 3, .05),
    new THREE.MeshStandardMaterial({ color: '#23395d', metalness: .5, roughness: .23 })
  )
  const cover = new THREE.Mesh(
    new THREE.PlaneGeometry(1.53, 2.04),
    new THREE.MeshBasicMaterial({ map: texture })
  )
  cover.position.z = .064
  const spine = new THREE.Mesh(
    new THREE.BoxGeometry(.022, 2.02, .018),
    new THREE.MeshBasicMaterial({ color: article.visual.accent })
  )
  spine.position.set(-.79, 0, .059)
  const model = createArticleModel(article)
  book.add(shell, cover, spine)
  group.add(book, model.group)
  return {
    group, book, model, article,
    dispose() {
      model.dispose()
      texture.dispose()
      book.traverse(item => {
        item.geometry?.dispose()
        item.material?.dispose()
      })
    }
  }
}

export class OrbitalGalleryScene {
  constructor(canvas, view, articles, actions) {
    this.view = view
    this.actions = actions
    this.stage = createDocumentStage(canvas)
    this.volumes = new Map()
    this.orbit = []
    this.pointer = new THREE.Vector2()
    this.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
    this.events = new AbortController()
    this.angle = 0
    this.drag = null
    this.time = 0
    this.clock = new THREE.Clock()

    const light = new THREE.DirectionalLight('#aacaff', 3)
    light.position.set(2, 6, 3)
    this.dust = createDustBelt(2.1, 6400, '#76e5ff')
    this.dust.rotation.set(.29, 0, -.18)
    this.track = new THREE.Group()
    for (const r of [1, 1.035, 1.23]) {
      const circle = new THREE.EllipseCurve(0, 0, r, r)
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(circle.getPoints(256)),
        new THREE.LineBasicMaterial({ transparent: true, opacity: r === 1 ? .43 : .15, depthWrite: false })
      )
      this.track.add(line)
    }
    this.track.rotation.x = Math.PI / 2 - .28
    this.track.position.set(0, -.1, -2.5)
    this.stage.scene.add(this.track, light, new THREE.AmbientLight('#9abaff', .9), this.dust)
    articles.forEach((article, i) => {
      const volume = createVolume(article, i)
      this.volumes.set(article.id, volume)
      this.stage.scene.add(volume.group)
    })
    this.bindEvents()
    this.resize = new ResizeObserver(() => this.fit())
    this.resize.observe(view)
    this.resize.observe(canvas)
    this.fit()
  }

  fit() {
    const rect = this.view.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const size = Math.min(rect.height, rect.width * (this.orbit.length === 1 ? 1.04 : .9))
    this.stage.fit(rect, 4.7, size)
    this.radius = 4.7 * rect.width / size * (rect.width < 700 ? .65 : .39)
    this.track.scale.set(this.radius, 2.75, 1)
    this.dirty = true
  }

  setVisibleArticles(articles, index = 0) {
    this.drag = null
    this.volumes.forEach(volume => { volume.group.visible = false })
    this.orbit = articles.map(article => this.volumes.get(article.id))
    this.track.visible = articles.length > 1
    this.dust.visible = articles.length > 0
    // 两篇文章互为邻居，留出空位以免两册在正面视角完全重合。
    this.step = articles.length === 2 ? Math.PI / 2 : TAU / Math.max(1, articles.length)
    this.angle = this.target = -index * this.step
    this.fit()
    if (articles.length) this.focusIndex(index)
    else this.dirty = true
    if (!this.raf) this.animate()
  }

  focusIndex(index) {
    this.index = index
    this.target = -index * this.step
    const { accent, glow } = this.orbit[index].article.visual
    this.stage.tint.set(glow)
    this.dust.material.uniforms.tint.value.set(accent)
    this.track.children.forEach(item => item.material.color.set(accent))
    this.actions.hover(null)
    this.dirty = true
  }

  // 相邻书页沿椭圆轨道到达正面，书脊翻转，书内的模型展开。
  placeVolume({ group, book, model }, i) {
    const a = i * this.step + this.angle
    const offset = Math.acos(THREE.MathUtils.clamp(cos(a), -1, 1)) / this.step
    const open = 1 - THREE.MathUtils.smoothstep(offset, .04, .52)
    const scale = 1 - THREE.MathUtils.smoothstep(offset, 1.05, 1.82)
    group.visible = scale > .001
    if (!group.visible) return
    const side = sin(a)
    group.position.set(this.radius * side, .055 * sin(this.time + i), 2.5 * (cos(a) - 1))
    group.scale.setScalar(scale)
    book.visible = open < .999
    if (book.visible) {
      book.scale.setScalar(1.22 * (1 - open))
      book.rotation.set(.035, -.88 * side + open * Math.PI, -.055 * side)
    }
    model.group.visible = open > .001
    if (model.group.visible) {
      model.group.rotation.set(this.pointer.y * .12, this.pointer.x * .2 + side * 2, 0)
      model.group.scale.setScalar(open)
      model.update(this.time, 0)
    }
  }

  animate = () => {
    this.raf = requestAnimationFrame(this.animate)
    const delta = Math.min(.08, this.clock.getDelta())
    const reduced = this.reduceMotion.matches
    if (!this.dirty && (reduced || !this.orbit.length)) return
    this.dirty = false
    if (!reduced) this.time += delta
    const desired = this.target + (this.drag?.angle || 0)
    const remaining = desired - this.angle
    const diff = this.orbit.length === 2 ? remaining : Math.atan2(sin(remaining), cos(remaining))
    this.angle += diff * (reduced ? 1 : 1 - Math.exp(-delta * 7.2))
    this.orbit.forEach((volume, i) => this.placeVolume(volume, i))
    this.dust.material.uniforms.time.value = this.time
    this.stage.render(this.time)
  }

  // 书页使用实体网格拾取，粒子与纤细轮廓不拦截点击。
  pick(event) {
    const ray = new THREE.Raycaster()
    const ndc = new THREE.Vector2(2 * event.clientX / innerWidth - 1, 1 - 2 * event.clientY / innerHeight)
    ray.setFromCamera(ndc, this.stage.camera)
    return this.orbit.findIndex(({ group, book, model }) => {
      if (!group.visible) return false
      if (book.visible && ray.intersectObject(book).length) return true
      if (!model.group.visible) return false
      const bounds = new THREE.Sphere(group.position, 1.65 * model.group.scale.x)
      return ray.ray.intersectsSphere(bounds)
    })
  }

  bindEvents() {
    const view = this.view
    const options = { signal: this.events.signal }
    const hide = () => {
      this.actions.hover(null)
      view.style.cursor = ''
    }
    view.addEventListener('pointerleave', hide, options)
    view.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return
      hide()
      view.setPointerCapture(event.pointerId)
      this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, angle: 0 }
    }, options)
    view.addEventListener('pointermove', event => {
      if (!event.isPrimary) return
      this.pointer.set(event.clientX / innerWidth * 2 - 1, event.clientY / innerHeight * 2 - 1)
      if (this.drag) {
        const dx = (event.clientX - this.drag.x) / (view.clientWidth * .4)
        const move = this.orbit.length <= 2
          ? THREE.MathUtils.clamp(dx, this.index - this.orbit.length + 1, this.index)
          : THREE.MathUtils.clamp(dx, -1, 1)
        this.drag.angle = move * this.step
        this.dirty = true
      } else if (event.pointerType === 'mouse') {
        const hit = this.pick(event)
        view.style.cursor = hit >= 0 ? 'pointer' : ''
        const article = hit >= 0 && hit !== this.index ? this.orbit[hit].article : null
        this.actions.hover(article, event.clientX, event.clientY)
      }
    }, options)
    view.addEventListener('pointerup', event => {
      if (event.pointerId !== this.drag?.id) return
      const dx = event.clientX - this.drag.x
      const dy = event.clientY - this.drag.y
      this.drag = null
      this.dirty = true
      if (abs(dx) > 42) this.actions.select(this.index - Math.sign(dx))
      else if (Math.hypot(dx, dy) < 7) {
        const hit = this.pick(event)
        if (hit === this.index) this.actions.open()
        else if (hit >= 0) this.actions.select(hit)
      }
    }, options)
    view.addEventListener('lostpointercapture', () => {
      this.drag = null
      this.dirty = true
    }, options)
    let lastWheel = -Infinity
    window.addEventListener('wheel', event => {
      if (event.ctrlKey || event.target.closest('#gallery-categories, input')) return
      if (document.documentElement.scrollHeight > innerHeight && abs(event.deltaY) >= abs(event.deltaX)) return
      const distance = abs(event.deltaY) > abs(event.deltaX) ? event.deltaY : event.deltaX
      if (abs(distance) < 12 || performance.now() - lastWheel < 360) return
      lastWheel = performance.now()
      this.actions.select(this.index + Math.sign(distance))
    }, { ...options, passive: true })
    window.addEventListener('scroll', () => this.fit(), { ...options, passive: true })
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.events.abort()
    this.resize.disconnect()
    this.volumes.forEach(volume => volume.dispose())
    this.track.children.forEach(item => {
      item.geometry.dispose()
      item.material.dispose()
    })
    this.dust.geometry.dispose()
    this.dust.material.dispose()
    this.stage.dispose()
  }
}
