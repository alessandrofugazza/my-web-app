export interface CommentPart {
  text: string
  href?: string
}

export function isWebLink(value: string): boolean {
  try {
    const url = new URL(value)
    return (url.protocol === 'http:' || url.protocol === 'https:') && !/\s/.test(value)
  } catch {
    return false
  }
}

export function commentParts(text: string): CommentPart[] {
  const parts: CommentPart[] = []
  const pattern = /\[([^\]\n]+)\]\((https?:\/\/[^\s]+?)\)|https?:\/\/[^\s<>]+/gi
  let start = 0
  for (const match of text.matchAll(pattern)) {
    let href = match[2] ?? match[0]
    if (!match[2]) {
      href = href.replace(/[.,;:!?]+$/, '')
      while (href.endsWith(')') && (href.match(/\)/g)?.length ?? 0) > (href.match(/\(/g)?.length ?? 0)) {
        href = href.slice(0, -1)
      }
    }
    if (!isWebLink(href)) continue
    if (match.index > start) parts.push({ text: text.slice(start, match.index) })
    parts.push({ text: match[1] ?? href, href })
    start = match.index + (match[2] ? match[0].length : href.length)
  }
  if (start < text.length) parts.push({ text: text.slice(start) })
  return parts
}

export function linkedClipboardText(html: string): string | null {
  const document = new DOMParser().parseFromString(html, 'text/html')
  if (![...document.querySelectorAll('a[href]')].some((a) => isWebLink(a.getAttribute('href') ?? ''))) return null
  function read(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? ''
    if (!(node instanceof Element)) return ''
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(node.tagName)) return ''
    if (node.tagName === 'BR') return '\n'
    const text = [...node.childNodes].map(read).join('')
    const href = node.getAttribute('href') ?? ''
    if (node.tagName === 'A' && isWebLink(href)) {
      const label = (node.textContent?.trim() || href).replace(/[[\]\r\n]/g, ' ')
      return `[${label}](${href.replace(/\(/g, '%28').replace(/\)/g, '%29')})`
    }
    if (node.tagName === 'LI') return `- ${text.trim()}\n`
    if (['P', 'DIV', 'UL', 'OL', 'H1', 'H2', 'H3', 'BLOCKQUOTE'].includes(node.tagName)) return `${text}\n`
    return text
  }
  return [...document.body.childNodes].map(read).join('').replace(/\n{3,}/g, '\n\n').trim()
}
