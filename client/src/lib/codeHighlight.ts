import { common, createLowlight } from 'lowlight';
import { toHtml } from 'hast-util-to-html';

export const CODE_LANGUAGES = [
  { value: 'plaintext', label: 'Plain text' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'python', label: 'Python' },
  { value: 'java', label: 'Java' },
  { value: 'csharp', label: 'C#' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'json', label: 'JSON' },
  { value: 'sql', label: 'SQL' },
  { value: 'bash', label: 'Bash' },
] as const;

export type CodeLanguage = (typeof CODE_LANGUAGES)[number]['value'];

export const lowlight = createLowlight(common);

function languageFromClassList(className: string): string {
  const match = className.split(/\s+/).find((c) => c.startsWith('language-'));
  return match ? match.slice('language-'.length) : 'plaintext';
}

function resolveLanguage(language: string): string {
  if (language === 'plaintext' || language === 'text' || !language) {
    return 'plaintext';
  }
  // HTML is registered as xml in some highlight packs; lowlight common includes both.
  if (language === 'html' && !lowlight.registered('html') && lowlight.registered('xml')) {
    return 'xml';
  }
  return lowlight.registered(language) ? language : 'plaintext';
}

/** Apply lowlight highlighting to pre/code blocks for read-only display. */
export function highlightCodeBlocks(html: string): string {
  if (!html || typeof DOMParser === 'undefined') return html;

  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('pre code').forEach((el) => {
      const code = el.textContent ?? '';
      if (!code) {
        el.classList.add('hljs');
        return;
      }

      const language = languageFromClassList(el.className);
      const resolved = resolveLanguage(language);

      try {
        const tree =
          resolved === 'plaintext'
            ? { type: 'root' as const, children: [{ type: 'text' as const, value: code }] }
            : lowlight.highlight(resolved, code);

        el.innerHTML = toHtml({ type: 'root', children: tree.children });
        el.classList.add('hljs');
        const langClass = `language-${language === 'html' ? 'html' : resolved}`;
        if (!el.className.includes('language-')) {
          el.classList.add(langClass);
        }
      } catch {
        // Keep original text if highlighting fails
        el.textContent = code;
        el.classList.add('hljs');
      }
    });

    return doc.body.innerHTML;
  } catch {
    return html;
  }
}
