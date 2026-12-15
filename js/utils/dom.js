/**
 * HTML 特殊字符转义，防止注入
 */
export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// 保留标题原文，允许阅读器和窄屏画廊在第一个冒号处拆行。
export function setArticleTitle(heading, title) {
  const split = title.indexOf('：')
  if (split < 0) {
    heading.textContent = title
    return
  }
  const separator = document.createElement('span')
  separator.className = 'title-separator'
  separator.textContent = '：'
  const subtitle = document.createElement('span')
  subtitle.className = 'title-subtitle'
  subtitle.textContent = title.slice(split + 1)
  heading.replaceChildren(title.slice(0, split), separator, subtitle)
}

/**
 * 轻量全局 Toast 消息提示
 */
export function showToast(message, duration = 2400) {
  const container = document.getElementById('toast-container')
  if (!container) return

  const toast = document.createElement('div')
  toast.className = 'toast'
  toast.textContent = message
  container.appendChild(toast)

  window.setTimeout(() => {
    toast.style.opacity = '0'
    toast.style.transform = 'translateY(8px)'
    toast.style.transition = 'opacity 0.2s ease, transform 0.2s ease'
    window.setTimeout(() => toast.remove(), 220)
  }, duration)
}
