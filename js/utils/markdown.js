import { escapeHtml } from './dom.js'

const CODE_TOKEN_RE =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*)|(`[^`]*`|'[^'\n]*'|"[^"\n]*")|\b(const|let|var|function|return|import|from|export|default|if|else|for|while|new|class|async|await|uniform|varying|attribute|void|float|vec2|vec3|vec4|mat3|mat4|true|false|null)\b|\b(\d+(?:\.\d+)?)\b/g

function highlightCode(rawCode) {
  let result = ''
  let lastIndex = 0
  let match

  CODE_TOKEN_RE.lastIndex = 0
  while ((match = CODE_TOKEN_RE.exec(rawCode)) !== null) {
    if (match.index > lastIndex) {
      result += escapeHtml(rawCode.slice(lastIndex, match.index))
    }

    const [full, comment, str, kw, num] = match
    if (comment) result += `<span class="tok-cmt">${escapeHtml(comment)}</span>`
    else if (str && /^\s*:/.test(rawCode.slice(CODE_TOKEN_RE.lastIndex))) {
      result += `<span class="tok-key">${escapeHtml(str)}</span>`
    } else if (str) result += `<span class="tok-str">${escapeHtml(str)}</span>`
    else if (kw) result += `<span class="tok-kw">${escapeHtml(kw)}</span>`
    else if (num) result += `<span class="tok-num">${escapeHtml(num)}</span>`
    else result += escapeHtml(full)

    lastIndex = CODE_TOKEN_RE.lastIndex
  }

  if (lastIndex < rawCode.length) {
    result += escapeHtml(rawCode.slice(lastIndex))
  }
  return result
}

function sanitizeHref(url) {
  const trimmed = url.trim()
  if (/^(https?:\/\/|#|\/|\.\/)/i.test(trimmed)) return escapeHtml(trimmed)
  return '#'
}

function formatInline(rawText) {
  // 先抽出行内代码避免内部符号被二次解析
  const inlineCodes = []
  const withPlaceholders = rawText.replace(/`([^`]+)`/g, (_, code) => {
    const idx = inlineCodes.push(`<code>${escapeHtml(code)}</code>`) - 1
    return `\u0000CODE${idx}\u0000`
  })

  let safe = escapeHtml(withPlaceholders)
  safe = safe.replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    (_, label, href) => `<a href="${sanitizeHref(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`
  )
  safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  safe = safe.replace(/\*([^*]+)\*/g, '<em>$1</em>')

  return safe.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => inlineCodes[Number(idx)])
}

function renderTable(lines) {
  const parseCells = (line) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => formatInline(cell.trim()))

  const headers = parseCells(lines[0])
  const bodyRows = lines.slice(2).map(parseCells)

  const thead = `<thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>`
  const tbody = `<tbody>${bodyRows
    .map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`)
    .join('')}</tbody>`
  return `<table>${thead}${tbody}</table>`
}

/**
 * 零依赖轻量级 Markdown 渲染器
 * 返回 { html, headings } 供阅读弹窗与自动目录使用
 */
export function renderMarkdown(markdown = '') {
  const lines = String(markdown).replace(/\r\n/g, '\n').split('\n')
  const blocks = []
  const headings = []

  let i = 0
  while (i < lines.length) {
    const line = lines[i]

    // 1. 围栏代码块
    const fenceMatch = line.match(/^```(\w*)\s*$/)
    if (fenceMatch) {
      const lang = fenceMatch[1] || 'text'
      const codeLines = []
      i++
      while (i < lines.length && !lines[i].match(/^```\s*$/)) {
        codeLines.push(lines[i])
        i++
      }
      i++ // 跳过结束 ```
      const rawCode = codeLines.join('\n')
      blocks.push(
        `<div class="code-block">
          <div class="code-block__head">
            <span class="code-language">${escapeHtml(lang.toUpperCase())}</span>
            <button type="button" class="code-copy-btn">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="9" y="9" width="12" height="12" rx="2"/>
                <path d="M15 6V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h1"/>
              </svg>
              <span>复制代码</span>
            </button>
          </div>
          <pre><span class="line-numbers" aria-hidden="true">${codeLines.map((_, index) => index + 1).join('\n')}</span><code>${highlightCode(rawCode)}</code></pre>
        </div>`
      )
      continue
    }

    // 2. 空行
    if (!line.trim()) {
      i++
      continue
    }

    // 3. 标题 (# - ######)
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/)
    if (headingMatch) {
      const level = headingMatch[1].length
      const text = headingMatch[2].trim()
      const id = `sec-${headings.length + 1}`
      if (level >= 2 && level <= 3) {
        headings.push({ id, level, text })
      }
      blocks.push(`<h${level} id="${id}">${formatInline(text)}</h${level}>`)
      i++
      continue
    }

    // 4. 引用块
    if (line.startsWith('>')) {
      const quoteLines = []
      while (i < lines.length && lines[i].startsWith('>')) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''))
        i++
      }
      blocks.push(`<blockquote><p>${formatInline(quoteLines.join(' '))}</p></blockquote>`)
      continue
    }

    // 5. Markdown 表格
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const tableLines = [line, lines[i + 1]]
      i += 2
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        tableLines.push(lines[i])
        i++
      }
      blocks.push(`<div class="table-scroll">${renderTable(tableLines)}</div>`)
      continue
    }

    // 6. 无序列表
    if (/^[-*+]\s+/.test(line)) {
      const items = []
      while (i < lines.length && /^[-*+]\s+/.test(lines[i])) {
        items.push(`<li>${formatInline(lines[i].replace(/^[-*+]\s+/, ''))}</li>`)
        i++
      }
      blocks.push(`<ul>${items.join('')}</ul>`)
      continue
    }

    // 7. 有序列表
    if (/^\d+\.\s+/.test(line)) {
      const items = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push(`<li>${formatInline(lines[i].replace(/^\d+\.\s+/, ''))}</li>`)
        i++
      }
      blocks.push(`<ol>${items.join('')}</ol>`)
      continue
    }

    // 8. 普通段落
    const paraLines = []
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,6}\s|```|>|[-*+]\s|\d+\.\s)/.test(lines[i])
    ) {
      paraLines.push(lines[i].trim())
      i++
    }
    blocks.push(`<p>${formatInline(paraLines.join(' '))}</p>`)
  }

  return { html: blocks.join('\n'), headings }
}
