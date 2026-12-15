import { ARTICLES_DATA } from './data/articles.data.js'
import { renderMarkdown } from './utils/markdown.js'
import { escapeHtml, setArticleTitle } from './utils/dom.js'
import { initModelPreview } from './ui/modelPreview.js'

function initArticleDetailPage() {
  const index = ARTICLES_DATA.findIndex((a) => a.id === document.body.dataset.articleId)
  const article = ARTICLES_DATA[index]
  if (!article) return

  document.documentElement.style.setProperty('--signal', article.visual.accent)
  document.documentElement.style.setProperty('--glow', article.visual.glow)
  document.getElementById('article-number').textContent = String(index + 1).padStart(2, '0')
  document.getElementById('article-category').textContent = article.category
  document.getElementById('article-date').textContent = article.date
  setArticleTitle(document.getElementById('article-title'), article.title)

  const next = ARTICLES_DATA[(index + 1) % ARTICLES_DATA.length]
  const link = document.getElementById('next-article')
  link.href = `./${encodeURIComponent(next.id)}.html`
  link.querySelector('strong').textContent = next.title

  const body = document.getElementById('article-body')
  const { html, headings } = renderMarkdown(article.content.replace(/^#\s+.+\n+/, ''))
  body.innerHTML = html
  initCopy(body)
  initArticleDrawer(article.id)
  initReading(article, headings)
}

function initCopy(body) {
  body.addEventListener('click', async (event) => {
    const button = event.target.closest('.code-copy-btn')
    if (!button) return
    const label = button.querySelector('span')
    button.disabled = true
    try {
      await navigator.clipboard.writeText(button.closest('.code-block').querySelector('code').textContent)
      label.textContent = '已复制'
    } catch {
      label.textContent = '请手动复制'
    }
    setTimeout(() => {
      label.textContent = '复制代码'
      button.disabled = false
    }, 1600)
  })
}

function initReading(article, headings) {
  const panel = document.querySelector('.chapter-panel')
  const toggle = panel.querySelector('.chapter-heading')
  const toc = document.getElementById('article-toc')
  const narrow = matchMedia('(max-width: 940px)')
  const sections = headings.map(({ id }) => document.getElementById(id))
  toc.innerHTML = headings.map(({ level, text }) =>
    `<button type="button" class="article-toc__item${level === 3 ? ' is-sub' : ''}">${escapeHtml(text)}</button>`
  ).join('')

  function setExpanded(open) {
    toggle.disabled = !narrow.matches
    toggle.setAttribute('aria-expanded', String(!narrow.matches || open))
  }
  setExpanded(false)
  narrow.addEventListener('change', () => setExpanded(false))
  toggle.addEventListener('click', () => setExpanded(toggle.getAttribute('aria-expanded') !== 'true'))
  document.addEventListener('click', (event) => {
    if (narrow.matches && !panel.contains(event.target)) setExpanded(false)
  })
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && narrow.matches && toggle.getAttribute('aria-expanded') === 'true') {
      setExpanded(false)
      toggle.focus()
    }
  })
  let requested = -1
  let wasAtEnd = false
  sections.forEach((section, i) => {
    toc.children[i].addEventListener('click', () => {
      setExpanded(false)
      requested = i
      section.scrollIntoView({ block: 'start' })
      syncReading()
    })
  })

  const bar = document.getElementById('reading-progress-bar')
  const phase = document.querySelector('.phase path')
  const label = document.querySelector('.phase span')
  let active = -1
  let scene
  function syncReading() {
    const max = document.documentElement.scrollHeight - innerHeight
    const progress = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 1
    const percent = Math.round(progress * 100) + '%'
    bar.style.width = label.textContent = percent
    const radius = Math.abs(8 * Math.cos(progress * Math.PI))
    phase.setAttribute('d', `M10 2 A8 8 0 0 1 10 18 A${radius} 8 0 0 ${progress > .5 ? 1 : 0} 10 2`)
    scene?.setScrollProgress(progress)

    const inset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
    let current = 0
    sections.forEach((section, i) => {
      if (section.getBoundingClientRect().top <= inset + 10) current = i
    })
    // 最后的几个标题可能共享同一个滚动终点，保留用户明确选中的章节。
    const atEnd = max > 0 && max - scrollY <= 1
    if (atEnd) {
      current = requested >= 0 && sections[requested].getBoundingClientRect().top >= inset - 1
        ? requested : sections.length - 1
    } else if (wasAtEnd) {
      requested = -1
    }
    wasAtEnd = atEnd
    if (active !== current) {
      active = current
      Array.from(toc.children).forEach((item, i) => {
        item.classList.toggle('is-active', active === i)
        if (active === i) item.setAttribute('aria-current', 'location')
        else item.removeAttribute('aria-current')
      })
      if (!narrow.matches && toc.scrollHeight > toc.clientHeight && toc.children[current]) {
        const box = toc.getBoundingClientRect()
        const item = toc.children[current].getBoundingClientRect()
        if (item.top < box.top) toc.scrollTop += item.top - box.top
        if (item.bottom > box.bottom) toc.scrollTop += item.bottom - box.bottom
      }
    }
  }
  window.addEventListener('scroll', syncReading, { passive: true })
  window.addEventListener('resize', syncReading)
  syncReading()

  // 正文、代码与目录无需等待外部 WebGL 模块。
  const frame = document.getElementById('article-view')
  import('./three/articleScene.js').then(({ ArticleAmbientScene }) => {
    scene = new ArticleAmbientScene(document.getElementById('article-canvas'), frame, article)
    initModelPreview(scene, frame, article)
    syncReading()
  }).catch((err) => {
    console.warn('文章 3D 场景无法加载', err)
    frame.parentElement.hidden = true
    syncReading()
  })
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
    document.body.classList.toggle('modal-open', open)
    document.querySelector('.reader').inert = open
    document.querySelector('.doc-header').inert = open
    openBtn.setAttribute('aria-expanded', String(open))
    if (open) {
      renderDrawerList(searchInput?.value || '')
      searchInput.focus()
    } else {
      openBtn.focus()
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

initArticleDetailPage()
