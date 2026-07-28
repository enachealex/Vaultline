import { highlightCodeBlocks } from '../../lib/codeHighlight';
import { sanitizeHtml } from '../../lib/richText';

interface RichTextContentProps {
  html: string;
  className?: string;
}

export function RichTextContent({ html, className = '' }: RichTextContentProps) {
  if (!html.trim()) {
    return <p className={`text-sm text-jira-gray-500 ${className}`}>No description</p>;
  }

  let safeHtml = sanitizeHtml(html);
  try {
    safeHtml = sanitizeHtml(highlightCodeBlocks(safeHtml));
  } catch {
    // Fall back to sanitized (unhighlighted) HTML if highlighting blows up.
  }

  return (
    <div
      className={`prose-jira min-w-0 max-w-full overflow-x-auto text-sm text-jira-gray-900 ${className}`}
      dangerouslySetInnerHTML={{ __html: safeHtml }}
    />
  );
}
