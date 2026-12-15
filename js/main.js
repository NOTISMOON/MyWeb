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

  // 章节滚动坐标 (0=Hero, 1=Profile)
  const heroSec = document.getElementById('hero')
  const profileSec = document.getElementById('profile')

  const syncChapterProgress = () => {
    if (!heroSec || !profileSec) return
    const y = window.scrollY + window.innerHeight * 0.35
    const y0 = heroSec.offsetTop + window.innerHeight * 0.35
    const y1 = profileSec.offsetTop + profileSec.offsetHeight * 0.35

    let progress = 0
    if (y > y0) {
      progress = Math.min(1, (y - y0) / Math.max(1, y1 - y0))
    }
    sceneManager?.setChapterProgress(progress)
  }

  syncChapterProgress()
  window.addEventListener('scroll', syncChapterProgress, { passive: true })
  window.addEventListener('resize', syncChapterProgress, { passive: true })

  initNavbar()
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp)
} else {
  initApp()
}
