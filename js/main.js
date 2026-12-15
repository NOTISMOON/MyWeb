import { PROFILE_DATA } from './data/profile.data.js'
import { MoonWorldScene } from './three/sceneManager.js'
import { initNavbar } from './ui/navbar.js'
import { initProfileView } from './ui/profileView.js'

function initApp() {
  initProfileView(PROFILE_DATA)

  const canvas = document.getElementById('webgl-canvas')
  const tooltip = document.getElementById('scene-tooltip')
  const tooltipTag = document.getElementById('tooltip-tag')
  const tooltipTitle = document.getElementById('tooltip-title')

  let sceneManager = null
  if (canvas) {
    try {
      sceneManager = new MoonWorldScene(canvas, {
        onInspectHover(info) {
          if (!tooltip) return
          if (!info) {
            tooltip.hidden = true
            return
          }
          if (tooltipTag) tooltipTag.textContent = info.tag
          if (tooltipTitle) tooltipTitle.textContent = info.title

          const maxLeft = window.innerWidth - 220
          const maxTop = window.innerHeight - 90
          tooltip.style.left = `${Math.min(info.x, maxLeft)}px`
          tooltip.style.top = `${Math.min(info.y, maxTop)}px`
          tooltip.hidden = false
        }
      })
    } catch (err) {
      console.error('Three.js 初始化失败：', err)
    }
  }

  document.body.classList.toggle('has-scene', Boolean(sceneManager))
  const hero = document.getElementById('hero')
  const profileSec = document.getElementById('profile')
  const slot = document.querySelector('.profile-stage-slot')
  let end = 1

  const syncChapterProgress = () => {
    if (!sceneManager) return
    const progress = Math.min(1, Math.max(0, window.scrollY / end))
    const rect = slot.getBoundingClientRect()
    sceneManager.setChapterProgress(progress, rect, Math.max(0, end - window.scrollY))
    const opacity = Math.min(1, Math.max(0, (.21 - progress) / .15))
    hero.style.opacity = opacity
    hero.inert = opacity === 0
  }

  const syncLayout = () => {
    const root = document.documentElement
    const inset = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0
    end = Math.max(1, Math.min(profileSec.offsetTop - inset, root.scrollHeight - window.innerHeight))
    syncChapterProgress()
  }
  syncLayout()
  window.addEventListener('scroll', syncChapterProgress, { passive: true })
  window.addEventListener('resize', syncLayout)
  new ResizeObserver(syncLayout).observe(document.getElementById('page-content'))

  initNavbar()
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp)
} else {
  initApp()
}
