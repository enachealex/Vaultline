import { useState } from 'react';

interface AddColumnGhostProps {
  onAdd: (name: string) => void;
  isPending?: boolean;
}

export function AddColumnGhost({ onAdd, isPending }: AddColumnGhostProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [name, setName] = useState('');

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed || isPending) return;
    onAdd(trimmed);
    setName('');
    setIsAdding(false);
  };

  if (isAdding) {
    return (
      <div className="flex w-72 shrink-0 flex-col rounded-lg border-2 border-dashed border-jira-blue bg-jira-surface p-3">
        <input
          autoFocus
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Column name"
          disabled={isPending}
          className="w-full rounded border border-jira-gray-300 px-2 py-1.5 text-sm outline-none focus:border-jira-blue"
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit();
            if (e.key === 'Escape') {
              setIsAdding(false);
              setName('');
            }
          }}
          onBlur={() => {
            if (!name.trim()) {
              setIsAdding(false);
            }
          }}
        />
        <p className="mt-2 text-xs text-jira-gray-500">Press Enter to add, Escape to cancel</p>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setIsAdding(true)}
      className="flex w-72 shrink-0 items-center justify-center rounded-lg border-2 border-dashed border-jira-gray-300 bg-jira-gray-50 text-jira-gray-400 transition hover:border-jira-blue hover:bg-jira-surface hover:text-jira-blue"
      style={{ minHeight: 200 }}
      aria-label="Add column"
    >
      <span className="text-3xl font-light">+</span>
    </button>
  );
}
