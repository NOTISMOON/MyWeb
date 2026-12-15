/**
 * 顶部导航栏交互、当前章节高亮与移动端菜单抽屉
 */
export function initNavbar() {
  const navbar = document.getElementById('navbar')
  const menuToggle = document.getElementById('menu-toggle')
  const mobileMenu = document.getElementById('mobile-menu')
  const navLinks = Array.from(document.querySelectorAll('[data-nav]'))
  const sections = Array.from(document.querySelectorAll('section[data-section]'))

  const setMenuOpen = (open) => {
    if (!mobileMenu || !menuToggle) return
    mobileMenu.hidden = !open
    menuToggle.setAttribute('aria-expanded', String(open))
  }

  menuToggle?.addEventListener('click', () => {
    const isOpen = mobileMenu ? !mobileMenu.hidden : false
    setMenuOpen(!isOpen)
  })

  document.querySelectorAll('.mobile-menu__link').forEach((link) => {
    link.addEventListener('click', () => setMenuOpen(false))
  })

  const updateScrolledState = () => {
    if (!navbar) return
    navbar.classList.toggle('is-scrolled', window.scrollY > 24)
  }
  updateScrolledState()
  window.addEventListener('scroll', updateScrolledState, { passive: true })

  if (sections.length > 0 && navLinks.length > 0) {
    const setActiveNav = (sectionId) => {
      navLinks.forEach((el) => {
        el.classList.toggle('is-active', el.dataset.nav === sectionId)
      })
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (visible) {
          setActiveNav(visible.target.dataset.section)
        }
      },
      {
        rootMargin: '-32% 0px -48% 0px',
        threshold: [0.1, 0.35, 0.6]
      }
    )

    sections.forEach((sec) => observer.observe(sec))
  }
}
