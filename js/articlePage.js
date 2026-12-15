import { ARTICLES_DATA } from './data/articles.data.js'
import { ArticleAmbientScene } from './three/articleScene.js'
import { initNavbar } from './ui/navbar.js'
import { renderMarkdown } from './utils/markdown.js'
import { escapeHtml } from './utils/dom.js'

function initArticleDetailPage() {
  initNavbar()

  const articleId = document.body.dataset.articleId
  const currentIdx = Math.max(
    0,
    ARTICLES_DATA.findIndex((a) => a.id === articleId)
  )
  const article = ARTICLES_DATA[currentIdx]
  if (!article) return

  // 1. 填充文章头部
  const setText = (id, text) => {
    const el = document.getElementById(id)
    if (el) el.textContent = text
  }
  setText('article-category', article.category)
  setText('article-date', article.date)
  setText('article-title', article.title)

  // 2. 渲染正文与章节交互目录（移除正文首行与页头重复的一级标题）
  const bodyEl = document.getElementById('article-body')
  const tocEl = document.getElementById('article-toc')
  const cleanMarkdown = article.content.replace(/^#\s+.+\n+/, '')
  const { html, headings } = renderMarkdown(cleanMarkdown)

  if (bodyEl) {
    bodyEl.innerHTML = html

    const blocks = Array.from(bodyEl.children)
    blocks.forEach((el, idx) => {
      el.classList.add('reveal-block')
      if (idx < 3) el.classList.add('is-visible')
    })

    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible')
            revealObserver.unobserve(entry.target)
          }
        })
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    )
    blocks.forEach((el) => revealObserver.observe(el))

    // 代码块内联复制动效反馈
    bodyEl.addEventListener('click', async (e) => {
      const btn = e.target.closest('.code-copy-btn')
      if (!btn) return
      const codeText = btn.closest('.code-block')?.querySelector('pre code')?.textContent || ''
      try {
        await navigator.clipboard.writeText(codeText)
        const prev = btn.textContent
        btn.textContent = '已复制 ✓'
        btn.classList.add('is-copied')
        window.setTimeout(() => {
          btn.textContent = prev
          btn.classList.remove('is-copied')
        }, 1600)
      } catch {
        btn.textContent = '请手动复制'
      }
    })
  }

  if (tocEl) {
    tocEl.innerHTML = headings
      .map(
        (h, i) => `
        <button
          type="button"
          class="article-toc__item ${h.level === 3 ? 'is-sub' : ''} ${i === 0 ? 'is-active' : ''}"
          data-target-id="${escapeHtml(h.id)}"
        >${escapeHtml(h.text)}</button>
      `
      )
      .join('')

    tocEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-target-id]')
      if (!btn || !bodyEl) return
      const target = bodyEl.querySelector(`#${CSS.escape(btn.dataset.targetId)}`)
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })

    if (headings.length > 0 && bodyEl) {
      const headingEls = headings.map((h) => bodyEl.querySelector(`#${CSS.escape(h.id)}`)).filter(Boolean)
      const spy = new IntersectionObserver(
        (entries) => {
          const hit = entries.find((e) => e.isIntersecting)
          if (!hit) return
          tocEl.querySelectorAll('.article-toc__item').forEach((item) => {
            item.classList.toggle('is-active', item.dataset.targetId === hit.target.id)
          })
        },
        { rootMargin: '-18% 0px -68% 0px' }
      )
      headingEls.forEach((el) => spy.observe(el))
    }
  }

  // 3. 初始化全屏 3D 伴生动效场景，并与阅读滚动同步
  const canvas = document.getElementById('article-canvas')
  let ambientScene = null
  if (canvas) {
    try {
      ambientScene = new ArticleAmbientScene(canvas, article.sceneId)
    } catch (err) {
      console.error('3D 场景初始化失败：', err)
    }
  }

  const progressBar = document.getElementById('reading-progress-bar')
  const syncScrollState = () => {
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight
    const progress = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0
    if (progressBar) {
      progressBar.style.width = `${(progress * 100).toFixed(1)}%`
    }
    ambientScene?.setScrollProgress(progress)
  }
  syncScrollState()
  window.addEventListener('scroll', syncScrollState, { passive: true })

  // 4. 左侧可搜索文章列表抽屉
  initArticleDrawer(article.id)
}

function initArticleDrawer(currentId) {
  const openBtn = document.getElementById('open-article-drawer')
  const drawer = document.getElementById('article-drawer')
  const closeBtn = document.getElementById('close-article-drawer')
  const searchInput = document.getElementById('drawer-search')
  const listEl = document.getElementById('drawer-article-list')
  const emptyEl = document.getElementById('drawer-empty')

  if (!openBtn || !drawer || !listEl) return

  const renderDrawerList = (keyword = '') => {
    const q = keyword.trim().toLowerCase()
    const filtered = ARTICLES_DATA.filter((item) => {
      if (!q) return true
      const text = `${item.title} ${item.category} ${item.summary}`.toLowerCase()
      return text.includes(q)
    })

    if (emptyEl) emptyEl.hidden = filtered.length > 0
    listEl.innerHTML = filtered
      .map((item) => {
        const num = String(ARTICLES_DATA.findIndex((a) => a.id === item.id) + 1).padStart(2, '0')
        const isCurrent = item.id === currentId
        return `
          <a
            href="./${encodeURIComponent(item.id)}.html"
            class="drawer-item ${isCurrent ? 'is-current' : ''}"
          >
            <span class="drawer-item__num">${num}</span>
            <div class="drawer-item__body">
              <strong class="drawer-item__title">${escapeHtml(item.title)}</strong>
              <span class="drawer-item__meta">${escapeHtml(item.category)} · ${escapeHtml(item.date)}</span>
            </div>
          </a>
        `
      })
      .join('')
  }

  const setOpen = (open) => {
    drawer.hidden = !open
    drawer.classList.toggle('is-open', open)
    openBtn.setAttribute('aria-expanded', String(open))
    if (open) {
      renderDrawerList(searchInput?.value || '')
      window.setTimeout(() => searchInput?.focus(), 60)
    }
  }

  openBtn.addEventListener('click', () => setOpen(true))
  closeBtn?.addEventListener('click', () => setOpen(false))

  drawer.addEventListener('click', (e) => {
    if (e.target === drawer) setOpen(false)
  })

  searchInput?.addEventListener('input', (e) => {
    renderDrawerList(e.target.value || '')
  })

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !drawer.hidden) {
      setOpen(false)
    }
  })

  renderDrawerList('')
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initArticleDetailPage)
} else {
  initArticleDetailPage()
}
