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
