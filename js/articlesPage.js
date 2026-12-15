import { ARTICLES_DATA } from './data/articles.data.js'
import { escapeHtml, setArticleTitle } from './utils/dom.js'

const categories = document.getElementById('gallery-categories')
const search = document.getElementById('gallery-search')
const empty = document.getElementById('gallery-empty')
const reset = document.getElementById('gallery-reset')
const spotlight = document.getElementById('gallery-spotlight')
const dots = document.getElementById('orbital-dots')
const enter = document.getElementById('spotlight-enter')
const view = document.getElementById('gallery-view')
const tooltip = document.getElementById('scene-tooltip')
const links = document.getElementById('gallery-links')

let category = '全部'
let articles = ARTICLES_DATA
let index = 0
let gallery

function select(next) {
  if (!articles.length) return
  index = (next + articles.length) % articles.length
  const article = articles[index]
  document.documentElement.style.setProperty('--signal', article.visual.accent)
  document.documentElement.style.setProperty('--glow', article.visual.glow)
  spotlight.style.setProperty('--position', `${100 * (index + 1) / articles.length}%`)
  const number = n => String(n).padStart(2, '0')
  document.getElementById('spotlight-counter').textContent = `${number(index + 1)} / ${number(articles.length)}`
  document.getElementById('spotlight-category').textContent = article.category
  document.getElementById('spotlight-date').textContent = article.date
  setArticleTitle(document.getElementById('spotlight-title'), article.title)
  document.getElementById('spotlight-summary').textContent = article.summary
  enter.href = `./articles/${encodeURIComponent(article.id)}.html`
  Array.from(dots.children).forEach((dot, i) => dot.setAttribute('aria-pressed', String(i === index)))
  Array.from(links.children).forEach((link, i) => link.classList.toggle('is-current', i === index))
  gallery?.focusIndex(index)
}

function filter(id) {
  const query = search.value.trim().toLowerCase()
  articles = ARTICLES_DATA.filter(item => {
    if (category !== '全部' && item.category !== category) return false
    return `${item.title} ${item.category} ${item.summary}`.toLowerCase().includes(query)
  })
  for (const button of categories.children) {
    button.setAttribute('aria-pressed', String(button.textContent === category))
  }
  tooltip.hidden = true
  view.hidden = spotlight.hidden = articles.length === 0
  empty.hidden = articles.length > 0
  dots.parentElement.hidden = articles.length <= 1
  dots.innerHTML = articles.map(item =>
    `<button type="button" aria-label="${escapeHtml(item.title)}"></button>`
  ).join('')
  if (!links.hidden) {
    links.innerHTML = articles.map(item =>
      `<a href="./articles/${encodeURIComponent(item.id)}.html">${escapeHtml(item.title)}</a>`
    ).join('')
  }
  const start = Math.max(0, articles.findIndex(article => article.id === id))
  gallery?.setVisibleArticles(articles, start)
  select(start)
}

for (const name of new Set(['全部', ...ARTICLES_DATA.map(a => a.category)])) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = name
  button.addEventListener('click', () => {
    category = name
    filter()
  })
  categories.append(button)
}
search.addEventListener('input', () => filter())
reset.addEventListener('click', () => {
  category = '全部'
  search.value = ''
  filter()
  search.focus()
})
document.getElementById('orbit-prev').addEventListener('click', () => select(index - 1))
document.getElementById('orbit-next').addEventListener('click', () => select(index + 1))
dots.addEventListener('click', (event) => {
  const i = Array.from(dots.children).indexOf(event.target)
  if (i >= 0) select(i)
})
document.addEventListener('keydown', (event) => {
  if (event.target === search || event.metaKey || event.altKey || event.ctrlKey) return
  if (event.key === 'ArrowLeft') select(index - 1)
  if (event.key === 'ArrowRight') select(index + 1)
  if (event.key === 'Enter' && event.target === document.body && articles.length) enter.click()
})

filter(location.hash.slice(1))
import('./three/orbitalGalleryScene.js').then(({ OrbitalGalleryScene }) => {
  gallery = new OrbitalGalleryScene(document.getElementById('gallery-canvas'), view, ARTICLES_DATA, {
    select,
    open: () => enter.click(),
    hover(article, x, y) {
      tooltip.hidden = !article
      if (!article) return
      tooltip.textContent = article.title
      tooltip.style.left = Math.min(x + 16, innerWidth - tooltip.offsetWidth - 10) + 'px'
      tooltip.style.top = Math.min(y + 16, innerHeight - tooltip.offsetHeight - 10) + 'px'
    }
  })
  gallery.setVisibleArticles(articles, index)
}).catch(err => {
  console.warn('3D 画廊无法加载', err)
  links.hidden = false
  filter(articles[index]?.id)
})
