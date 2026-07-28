import { useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { BoardColumn as BoardColumnType, Issue } from '../../types';
import { IssueCard } from './IssueCard';

interface BoardColumnProps {
  column: BoardColumnType;
  isEditMode?: boolean;
  onIssueClick: (issue: Issue) => void;
  onQuickCreate?: (statusId: string, summary: string) => void;
  onRename?: (statusId: string, name: string) => void;
  dragHandleProps?: Record<string, unknown>;
  issuesDraggable?: boolean;
}

export function BoardColumnComponent({
  column,
  isEditMode = false,
  onIssueClick,
  onQuickCreate,
  onRename,
  dragHandleProps,
  issuesDraggable = true,
}: BoardColumnProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(column.name);

  const { setNodeRef, isOver } = useDroppable({
    id: column.statusId,
    data: { column },
  });

  const issues = column.issues ?? [];

  const commitRename = () => {
    const trimmed = editName.trim();
    if (trimmed && trimmed !== column.name) {
      onRename?.(column.statusId, trimmed);
    } else {
      setEditName(column.name);
    }
    setIsEditing(false);
  };

  return (
    <div className="flex w-72 shrink-0 flex-col rounded-lg bg-jira-gray-100">
      <div className="flex items-center gap-1 px-3 py-2">
        {isEditMode && dragHandleProps && (
          <button
            type="button"
            className="cursor-grab rounded p-0.5 text-jira-gray-400 hover:bg-jira-gray-200 hover:text-jira-gray-600 active:cursor-grabbing"
            aria-label="Drag to reorder column"
            {...dragHandleProps}
          >
            <GripIcon />
          </button>
        )}
        {isEditMode && isEditing ? (
          <input
            autoFocus
            type="text"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            className="min-w-0 flex-1 rounded border border-jira-blue bg-jira-surface px-1.5 py-0.5 text-xs font-semibold uppercase outline-none"
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename();
              if (e.key === 'Escape') {
                setEditName(column.name);
                setIsEditing(false);
              }
            }}
            onBlur={commitRename}
          />
        ) : (
          <h3 className="min-w-0 flex-1 text-xs font-semibold uppercase text-jira-gray-700">
            {column.name}
            <span className="ml-2 rounded bg-jira-gray-200 px-1.5 py-0.5 text-jira-gray-500">{issues.length}</span>
          </h3>
        )}
        {isEditMode && !isEditing && (
          <button
            type="button"
            onClick={() => {
              setEditName(column.name);
              setIsEditing(true);
            }}
            className="rounded p-0.5 text-jira-gray-400 hover:bg-jira-gray-200 hover:text-jira-gray-600"
            aria-label="Edit column name"
          >
            <PencilIcon />
          </button>
        )}
      </div>
      <div
        ref={setNodeRef}
        className={`flex flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2 ${isOver ? 'rounded-b-lg ring-2 ring-inset ring-jira-blue' : ''}`}
        style={{ minHeight: 200 }}
      >
        {issues.map((issue) => (
          <IssueCard
            key={issue.id}
            issue={issue}
            onClick={() => onIssueClick(issue)}
            draggable={issuesDraggable}
          />
        ))}
        {onQuickCreate && (
          <QuickCreateInput statusId={column.statusId} onCreate={onQuickCreate} />
        )}
      </div>
    </div>
  );
}

function PencilIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function GripIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
      <circle cx="9" cy="6" r="1.5" />
      <circle cx="15" cy="6" r="1.5" />
      <circle cx="9" cy="12" r="1.5" />
      <circle cx="15" cy="12" r="1.5" />
      <circle cx="9" cy="18" r="1.5" />
      <circle cx="15" cy="18" r="1.5" />
    </svg>
  );
}

function QuickCreateInput({
  statusId,
  onCreate,
}: {
  statusId: string;
  onCreate: (statusId: string, summary: string) => void;
}) {
  return (
    <input
      type="text"
      placeholder="+ Create issue"
      className="w-full rounded border border-dashed border-jira-gray-300 bg-jira-surface px-2 py-1.5 text-sm outline-none focus:border-jira-blue"
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          const input = e.currentTarget;
          const value = input.value.trim();
          if (value) {
            onCreate(statusId, value);
            input.value = '';
          }
        }
      }}
    />
  );
}
