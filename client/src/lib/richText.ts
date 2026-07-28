import DOMPurify from 'dompurify';

const HTML_TAG_PATTERN = /<\/?[a-z][\s\S]*>/i;

export function isHtmlContent(content: string): boolean {
  return HTML_TAG_PATTERN.test(content);
}

export function plainTextToHtml(content: string): string {
  if (!content) return '';
  const escaped = content
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return escaped
    .split(/\n{2,}/)
    .map((block) => `<p>${block.replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/** Flatten highlighted <span> tokens inside code blocks so TipTap can parse them as plain text. */
export function stripCodeHighlightMarks(html: string): string {
  if (!html || typeof DOMParser === 'undefined') return html;

  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('pre code').forEach((el) => {
    const text = el.textContent ?? '';
    while (el.firstChild) el.removeChild(el.firstChild);
    el.appendChild(doc.createTextNode(text));
  });
  return doc.body.innerHTML;
}

export function toEditorHtml(content: string): string {
  if (!content) return '';
  const html = isHtmlContent(content) ? sanitizeHtml(content) : plainTextToHtml(content);
  return stripCodeHighlightMarks(html);
}

export function normalizeEditorHtml(html: string): string {
  const trimmed = html.trim();
  if (!trimmed || trimmed === '<p></p>' || trimmed === '<p><br></p>' || trimmed === '<p><br/></p>') {
    return '';
  }
  // Persist clean semantic HTML (no highlight spans).
  return stripCodeHighlightMarks(sanitizeHtml(html));
}

export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'p',
      'br',
      'strong',
      'b',
      'em',
      'i',
      'u',
      's',
      'h1',
      'h2',
      'h3',
      'ul',
      'ol',
      'li',
      'blockquote',
      'code',
      'pre',
      'span',
    ],
    ALLOWED_ATTR: ['class'],
    KEEP_CONTENT: true,
  });
}
