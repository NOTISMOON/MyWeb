import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createArticleModel } from './models/articleModels.js'
import { createDocumentStage, createDustBelt } from './space.js'

export class ArticleAmbientScene {
  constructor(canvas, frame, article) {
    this.frame = frame
    this.stage = createDocumentStage(canvas)
    this.stage.tint.set(article.visual.glow)
    this.model = createArticleModel(article)
    this.dust = createDustBelt(1.88, 4400, article.visual.accent)
    this.dust.rotation.set(.34, 0, -.27)
    this.stage.scene.add(this.model.group, this.dust)
    this.controls = new OrbitControls(this.stage.camera, frame)
    this.controls.enableDamping = true
    this.controls.enablePan = this.controls.enableZoom = false
    this.controls.minDistance = 4
    this.controls.maxDistance = 14
    frame.style.touchAction = 'pan-y pinch-zoom'
    this.progress = 0
    this.time = 0
    this.clock = new THREE.Clock()
    this.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
    this.paused = this.reduceMotion.matches
    this.onMotionChange = () => { this.paused = this.reduceMotion.matches }
    this.reduceMotion.addEventListener('change', this.onMotionChange)
    this.resize = new ResizeObserver(() => this.fit())
    this.resize.observe(frame)
    this.resize.observe(canvas)
    this.fit()
    this.animate()
  }

  fit() {
    const rect = this.frame.getBoundingClientRect()
    this.onScreen = rect.bottom > 0 && rect.top < window.innerHeight
    if (!this.onScreen) return
    this.stage.fit(rect, 4.36, Math.min(rect.width, rect.height))
    this.dirty = true
  }

  setScrollProgress(progress) {
    this.progress = progress
    this.fit()
  }

  setExpanded(open) {
    this.controls.enableZoom = open
    this.frame.style.touchAction = open ? 'none' : 'pan-y pinch-zoom'
    if (open) {
      this.controls.saveState()
      this.previewProgress = this.progress
    } else {
      this.controls.reset()
      this.previewProgress = null
      if (this.reduceMotion.matches) this.paused = true
    }
    this.fit()
  }

  animate = () => {
    this.raf = requestAnimationFrame(this.animate)
    const delta = Math.min(this.clock.getDelta(), .05)
    if (!this.onScreen) return
    const changed = this.controls.update()
    if (this.paused && !changed && !this.dirty) return
    this.dirty = false
    if (!this.paused) this.time += delta
    const progress = this.previewProgress ?? this.progress
    this.dust.material.uniforms.time.value = this.time
    this.dust.rotation.z = -.27 + progress * .48
    this.model.update(this.time, progress)
    this.stage.render(this.time)
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.resize.disconnect()
    this.reduceMotion.removeEventListener('change', this.onMotionChange)
    this.controls.dispose()
    this.dust.geometry.dispose()
    this.dust.material.dispose()
    this.model.dispose()
    this.stage.dispose()
  }
}
