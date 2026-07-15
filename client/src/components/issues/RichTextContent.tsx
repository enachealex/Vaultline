import { sanitizeHtml } from '../../lib/richText';

interface RichTextContentProps {
  html: string;
  className?: string;
}

export function RichTextContent({ html, className = '' }: RichTextContentProps) {
  if (!html.trim()) {
    return <p className={`text-sm text-jira-gray-500 ${className}`}>No description</p>;
  }

  return (
    <div
      className={`prose-jira text-sm text-jira-gray-900 ${className}`}
      dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }}
    />
  );
}
