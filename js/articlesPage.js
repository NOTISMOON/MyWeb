import { ARTICLES_DATA } from './data/articles.data.js'
import { OrbitalGalleryScene } from './three/orbitalGalleryScene.js'
import { initNavbar } from './ui/navbar.js'
import { escapeHtml } from './utils/dom.js'

function initArticlesGalleryPage() {
  initNavbar()

  const canvas = document.getElementById('gallery-canvas')
  const categoriesEl = document.getElementById('gallery-categories')
  const searchInput = document.getElementById('gallery-search')
  const emptyEl = document.getElementById('gallery-empty')
  const resetBtn = document.getElementById('gallery-reset')
  const spotlightEl = document.getElementById('gallery-spotlight')

  const counterEl = document.getElementById('spotlight-counter')
  const catEl = document.getElementById('spotlight-category')
  const dateEl = document.getElementById('spotlight-date')
  const titleEl = document.getElementById('spotlight-title')
  const summaryEl = document.getElementById('spotlight-summary')
  const enterLink = document.getElementById('spotlight-enter')
  const dotsEl = document.getElementById('orbital-dots')
  const prevBtn = document.getElementById('orbit-prev')
  const nextBtn = document.getElementById('orbit-next')

  const tooltip = document.getElementById('scene-tooltip')
  const tooltipTag = document.getElementById('tooltip-tag')
  const tooltipTitle = document.getElementById('tooltip-title')

  const categories = ['全部', ...new Set(ARTICLES_DATA.map((a) => a.category))]
  let activeCategory = '全部'
  let keyword = ''
  let currentFocusedArticle = ARTICLES_DATA[0]

  const openArticlePage = (article) => {
    if (!article) return
    window.location.href = `./articles/${encodeURIComponent(article.id)}.html`
  }

  const updateSpotlight = (article, index, total) => {
    currentFocusedArticle = article
    if (!spotlightEl || !emptyEl) return

    if (!article || total === 0) {
      spotlightEl.hidden = true
      emptyEl.hidden = false
      return
    }

    emptyEl.hidden = true
    spotlightEl.hidden = false

    if (counterEl) {
      counterEl.textContent = `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`
    }
    if (catEl) catEl.textContent = article.category
    if (dateEl) dateEl.textContent = article.date
    if (titleEl) titleEl.textContent = article.title
    if (summaryEl) summaryEl.textContent = article.summary
    if (enterLink) enterLink.href = `./articles/${encodeURIComponent(article.id)}.html`

    spotlightEl.classList.remove('is-switching')
    void spotlightEl.offsetWidth
    spotlightEl.classList.add('is-switching')

    if (dotsEl) {
      dotsEl.innerHTML = Array.from({ length: total })
        .map(
          (_, i) => `
          <button
            type="button"
            class="orbital-dot ${i === index ? 'is-active' : ''}"
            data-dot-index="${i}"
            aria-label="跳转至第 ${i + 1} 篇"
          ></button>
        `
        )
        .join('')
    }
  }

  let galleryScene = null
  if (canvas) {
    try {
      galleryScene = new OrbitalGalleryScene(canvas, ARTICLES_DATA, {
        onFocusChange: updateSpotlight,
        onOpenArticle: openArticlePage,
        onHoverInfo(info) {
          if (!tooltip) return
          if (!info) {
            tooltip.hidden = true
            return
          }
          if (tooltipTag) tooltipTag.textContent = info.tag
          if (tooltipTitle) tooltipTitle.textContent = info.title

          const maxLeft = window.innerWidth - 240
          const maxTop = window.innerHeight - 90
          tooltip.style.left = `${Math.min(info.x, maxLeft)}px`
          tooltip.style.top = `${Math.min(info.y, maxTop)}px`
          tooltip.hidden = false
        }
      })
    } catch (err) {
      console.error('3D 画廊初始化失败：', err)
      updateSpotlight(ARTICLES_DATA[0], 0, ARTICLES_DATA.length)
    }
  }

  const renderCategories = () => {
    if (!categoriesEl) return
    categoriesEl.innerHTML = categories
      .map(
        (cat) => `
        <button
          type="button"
          class="category-tab ${cat === activeCategory ? 'is-active' : ''}"
          data-category="${escapeHtml(cat)}"
          role="tab"
          aria-selected="${cat === activeCategory}"
        >${escapeHtml(cat)}</button>
      `
      )
      .join('')
  }

  const applyFilter = () => {
    const q = keyword.trim().toLowerCase()
    const filtered = ARTICLES_DATA.filter((item) => {
      const matchCat = activeCategory === '全部' || item.category === activeCategory
      if (!matchCat) return false
      if (!q) return true
      const text = `${item.title} ${item.summary} ${item.category} ${item.tags.join(' ')}`.toLowerCase()
      return text.includes(q)
    })

    if (galleryScene) {
      galleryScene.setVisibleArticles(filtered)
    }
    if (filtered.length === 0) {
      updateSpotlight(null, 0, 0)
    }
  }

  categoriesEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-category]')
    if (!btn) return
    activeCategory = btn.dataset.category
    renderCategories()
    applyFilter()
  })

  searchInput?.addEventListener('input', (e) => {
    keyword = e.target.value || ''
    applyFilter()
  })

  resetBtn?.addEventListener('click', () => {
    activeCategory = '全部'
    keyword = ''
    if (searchInput) searchInput.value = ''
    renderCategories()
    applyFilter()
  })

  prevBtn?.addEventListener('click', () => galleryScene?.step(-1))
  nextBtn?.addEventListener('click', () => galleryScene?.step(1))

  dotsEl?.addEventListener('click', (e) => {
    const dot = e.target.closest('[data-dot-index]')
    if (!dot) return
    galleryScene?.focusIndex(Number(dot.dataset.dotIndex))
  })

  // 键盘左右切篇 & 回车进入阅读学习页
  document.addEventListener('keydown', (e) => {
    if (document.activeElement === searchInput) return
    if (e.key === 'ArrowLeft') {
      galleryScene?.step(-1)
    } else if (e.key === 'ArrowRight') {
      galleryScene?.step(1)
    } else if (e.key === 'Enter' && currentFocusedArticle) {
      openArticlePage(currentFocusedArticle)
    }
  })

  renderCategories()
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initArticlesGalleryPage)
} else {
  initArticlesGalleryPage()
}
