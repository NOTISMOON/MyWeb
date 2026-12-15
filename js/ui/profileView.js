import { escapeHtml, showToast } from '../utils/dom.js'

const ICONS = {
  github: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.04c-3.34.73-4.04-1.61-4.04-1.61a3.18 3.18 0 0 0-1.33-1.76c-1.09-.74.08-.73.08-.73a2.52 2.52 0 0 1 1.84 1.24 2.56 2.56 0 0 0 3.5 1 2.56 2.56 0 0 1 .76-1.6c-2.67-.31-5.47-1.34-5.47-5.93a4.64 4.64 0 0 1 1.24-3.22 4.3 4.3 0 0 1 .12-3.18s1.01-.32 3.3 1.23a11.38 11.38 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23a4.3 4.3 0 0 1 .12 3.18 4.64 4.64 0 0 1 1.23 3.22c0 4.61-2.81 5.62-5.49 5.92a2.87 2.87 0 0 1 .82 2.23v3.3c0 .32.22.7.83.58A12 12 0 0 0 12 .5Z"/></svg>`,
  mail: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  arrow: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 17 17 7M9 7h8v8" stroke-linecap="round" stroke-linejoin="round"/></svg>`
}

/**
 * 渲染无框 Hero 标题与极简个人名片行
 */
export function initProfileView(profile) {
  const setText = (id, text) => {
    const el = document.getElementById(id)
    if (el) el.textContent = text
  }

  setText('hero-title-highlight', profile.hero.highlight)
  setText('hero-title-sub', profile.hero.subtitle)

  setText('profile-name', profile.alias ? `${profile.name} · ${profile.alias}` : profile.name)
  setText('profile-role', profile.role)

  const avatarEl = document.getElementById('profile-avatar')
  if (avatarEl) {
    avatarEl.src = profile.avatar
  }

  const metaEl = document.getElementById('profile-meta')
  if (metaEl) {
    metaEl.innerHTML = `
      <a class="profile-line" href="${escapeHtml(profile.githubUrl)}" target="_blank" rel="noopener noreferrer">
        <span class="profile-line__left">
          <span class="profile-line__icon">${ICONS.github}</span>
          <span class="profile-line__label">GitHub</span>
        </span>
        <span class="profile-line__right">
          <span class="profile-line__value">${escapeHtml(profile.githubLabel)}</span>
          <span class="profile-line__arrow">${ICONS.arrow}</span>
        </span>
      </a>

      <div class="profile-line">
        <span class="profile-line__left">
          <span class="profile-line__icon">${ICONS.mail}</span>
          <span class="profile-line__label">邮箱</span>
        </span>
        <span class="profile-line__right">
          <span class="profile-line__value">${escapeHtml(profile.email)}</span>
          <button id="copy-email-btn" class="meta-item__copy" type="button">复制</button>
        </span>
      </div>
    `

    const copyBtn = document.getElementById('copy-email-btn')
    copyBtn?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(profile.email)
        showToast(`已复制：${profile.email}`)
      } catch {
        showToast(profile.email)
      }
    })
  }

  const footerCopy = document.getElementById('footer-copy')
  if (footerCopy) {
    footerCopy.textContent = `© ${new Date().getFullYear()} ${profile.brand}`
  }
}
