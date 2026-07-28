import { useEffect, useReducer, useRef } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import CodeBlock from '@tiptap/extension-code-block';
import { toEditorHtml } from '../../lib/richText';
import { CODE_LANGUAGES } from '../../lib/codeHighlight';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  onBlur?: (html: string) => void;
  placeholder?: string;
  minHeight?: string;
  autoFocus?: boolean;
}

function ToolbarButton({
  onClick,
  active,
  title,
  children,
}: {
  onClick: () => void;
  active?: boolean;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`rounded px-2 py-1 text-sm font-medium transition ${
        active
          ? 'bg-jira-blue text-white'
          : 'text-jira-gray-700 hover:bg-jira-gray-100'
      }`}
    >
      {children}
    </button>
  );
}

export function RichTextEditor({
  value,
  onChange,
  onBlur,
  placeholder = 'Add a description...',
  minHeight = '160px',
  autoFocus = false,
}: RichTextEditorProps) {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const containerRef = useRef<HTMLDivElement>(null);
  // Track last HTML we emitted so external sync does not fight the editor.
  const lastEmittedHtml = useRef<string | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        underline: false,
        // Disable built-in code block so we can use a single CodeBlock with language attrs.
        codeBlock: false,
        bulletList: { keepMarks: true, keepAttributes: false },
        orderedList: { keepMarks: true, keepAttributes: false },
      }),
      Underline,
      Placeholder.configure({ placeholder }),
      // Plain CodeBlock (not Lowlight): language support without decoration crashes in the editor.
      // Syntax coloring is applied on read-only display via highlightCodeBlocks.
      CodeBlock.configure({
        defaultLanguage: 'plaintext',
        HTMLAttributes: {
          class: 'hljs',
        },
      }),
    ],
    content: toEditorHtml(value),
    autofocus: autoFocus ? 'end' : false,
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      lastEmittedHtml.current = html;
      onChange(html);
    },
    onBlur: ({ editor: ed, event }) => {
      const next = event.relatedTarget as Node | null;
      // Keep editing when focus moves to toolbar controls (e.g. language <select>).
      if (next && containerRef.current?.contains(next)) {
        return;
      }
      const html = ed.getHTML();
      lastEmittedHtml.current = html;
      onBlur?.(html);
    },
    onSelectionUpdate: () => {
      rerender();
    },
    editorProps: {
      attributes: {
        class: 'prose-jira min-h-[120px] min-w-0 max-w-full px-3 py-2 text-sm outline-none',
      },
    },
  });

  useEffect(() => {
    if (!editor) return;
    // Avoid clobbering the document while the user is typing or using the toolbar.
    if (editor.isFocused) return;
    if (lastEmittedHtml.current !== null && value === lastEmittedHtml.current) return;

    const next = toEditorHtml(value);
    const current = editor.getHTML();
    if (next !== current) {
      editor.commands.setContent(next, { emitUpdate: false });
    }
  }, [editor, value]);

  if (!editor) return null;

  const inCodeBlock = editor.isActive('codeBlock');
  const currentLanguage =
    (editor.getAttributes('codeBlock').language as string | null) || 'plaintext';

  return (
    <div
      ref={containerRef}
      className="min-w-0 max-w-full overflow-hidden rounded border border-jira-gray-200 bg-jira-surface focus-within:border-jira-blue focus-within:ring-1 focus-within:ring-jira-blue"
    >
      <div className="flex flex-wrap items-center gap-0.5 border-b border-jira-gray-200 bg-jira-gray-50 px-2 py-1">
        <ToolbarButton
          title="Bold"
          active={editor.isActive('bold')}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <strong>B</strong>
        </ToolbarButton>
        <ToolbarButton
          title="Italic"
          active={editor.isActive('italic')}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <em>I</em>
        </ToolbarButton>
        <ToolbarButton
          title="Underline"
          active={editor.isActive('underline')}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <span className="underline">U</span>
        </ToolbarButton>
        <span className="mx-1 w-px self-stretch bg-jira-gray-200" />
        <ToolbarButton
          title="Heading 1"
          active={editor.isActive('heading', { level: 1 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          H1
        </ToolbarButton>
        <ToolbarButton
          title="Heading 2"
          active={editor.isActive('heading', { level: 2 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          H2
        </ToolbarButton>
        <ToolbarButton
          title="Heading 3"
          active={editor.isActive('heading', { level: 3 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          H3
        </ToolbarButton>
        <span className="mx-1 w-px self-stretch bg-jira-gray-200" />
        <ToolbarButton
          title="Bullet list"
          active={editor.isActive('bulletList')}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          • List
        </ToolbarButton>
        <ToolbarButton
          title="Numbered list"
          active={editor.isActive('orderedList')}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          1. List
        </ToolbarButton>
        <span className="mx-1 w-px self-stretch bg-jira-gray-200" />
        <ToolbarButton
          title="Code block"
          active={inCodeBlock}
          onClick={() =>
            editor.chain().focus().toggleCodeBlock({ language: currentLanguage || 'plaintext' }).run()
          }
        >
          {'</>'}
        </ToolbarButton>
        {inCodeBlock && (
          <select
            title="Code language"
            aria-label="Code language"
            value={CODE_LANGUAGES.some((l) => l.value === currentLanguage) ? currentLanguage : 'plaintext'}
            onChange={(e) => {
              const language = e.target.value;
              editor.chain().focus().updateAttributes('codeBlock', { language }).run();
            }}
            className="ml-1 rounded border border-jira-gray-200 bg-jira-surface px-1.5 py-0.5 text-xs text-jira-gray-700 outline-none focus:border-jira-blue"
          >
            {CODE_LANGUAGES.map((lang) => (
              <option key={lang.value} value={lang.value}>
                {lang.label}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="min-w-0 max-w-full overflow-x-auto" style={{ minHeight }}>
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
