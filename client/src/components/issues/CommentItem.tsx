import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { Comment, Issue, REACTION_EMOJIS } from '../../types';
import { useCommentReadReceipt } from '../../hooks/useCommentReadReceipt';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { Textarea } from '../ui/Input';

interface CommentItemProps {
  comment: Comment;
  issueKey: string;
}

function updateIssueCommentCache(
  queryClient: ReturnType<typeof useQueryClient>,
  issueKey: string,
  comment: Comment
) {
  queryClient.setQueryData<{ issue: Issue }>(['issue', issueKey], (prev) => {
    if (!prev?.issue) return prev;
    return {
      ...prev,
      issue: {
        ...prev.issue,
        comments: prev.issue.comments.map((c) => (c.id === comment.id ? comment : c)),
      },
    };
  });
}

export function CommentItem({ comment, issueKey }: CommentItemProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body);
  const [showReads, setShowReads] = useState(false);
  const [showPicker, setShowPicker] = useState(false);

  const canModify = !!user && (user.id === comment.user.id || user.isSystemAdmin);
  const alreadyRead = !!user && comment.reads.users.some((u) => u.id === user.id);

  const editMutation = useMutation({
    mutationFn: (body: string) =>
      api<{ comment: Comment }>(`/api/issues/${issueKey}/comments/${comment.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ body }),
      }),
    onSuccess: (result) => {
      updateIssueCommentCache(queryClient, issueKey, result.comment);
      setEditing(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () =>
      api(`/api/issues/${issueKey}/comments/${comment.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.setQueryData<{ issue: Issue }>(['issue', issueKey], (prev) => {
        if (!prev?.issue) return prev;
        return {
          ...prev,
          issue: {
            ...prev.issue,
            comments: prev.issue.comments.filter((c) => c.id !== comment.id),
          },
        };
      });
    },
  });

  const reactionMutation = useMutation({
    mutationFn: (emoji: string) =>
      api<{ comment: Comment }>(`/api/issues/${issueKey}/comments/${comment.id}/reactions`, {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      }),
    onSuccess: (result) => {
      updateIssueCommentCache(queryClient, issueKey, result.comment);
      setShowPicker(false);
    },
  });

  const readMutation = useMutation({
    mutationFn: () =>
      api<{ comment: Comment }>(`/api/issues/${issueKey}/comments/${comment.id}/read`, {
        method: 'POST',
      }),
    onSuccess: (result) => {
      updateIssueCommentCache(queryClient, issueKey, result.comment);
    },
  });

  const ref = useCommentReadReceipt({
    enabled: !!user && !alreadyRead && !readMutation.isSuccess,
    onRead: () => {
      if (!readMutation.isPending) {
        readMutation.mutate();
      }
    },
  });

  const startEdit = () => {
    setDraft(comment.body);
    setEditing(true);
    setShowPicker(false);
  };

  const cancelEdit = () => {
    setDraft(comment.body);
    setEditing(false);
  };

  const handleDelete = () => {
    if (window.confirm('Delete this comment?')) {
      deleteMutation.mutate();
    }
  };

  return (
    <div
      ref={ref}
      className="rounded border border-jira-gray-200 bg-jira-surface p-3"
    >
      <div className="mb-1 flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar name={comment.user.name} size="sm" />
          <span className="truncate text-sm font-medium text-jira-gray-900">{comment.user.name}</span>
          <span className="shrink-0 text-xs text-jira-gray-500">
            {new Date(comment.createdAt).toLocaleString()}
          </span>
          {comment.updatedAt && comment.updatedAt !== comment.createdAt && (
            <span className="shrink-0 text-xs text-jira-gray-500">(edited)</span>
          )}
        </div>
        {canModify && !editing && (
          <div className="flex shrink-0 items-center gap-1">
            <Button size="sm" variant="ghost" onClick={startEdit}>
              Edit
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className="text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              Delete
            </Button>
          </div>
        )}
      </div>

      {editing ? (
        <div>
          <Textarea
            rows={3}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="mb-2"
            autoFocus
          />
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => editMutation.mutate(draft.trim())}
              disabled={!draft.trim() || draft.trim() === comment.body || editMutation.isPending}
            >
              {editMutation.isPending ? 'Saving...' : 'Save'}
            </Button>
            <Button size="sm" variant="secondary" onClick={cancelEdit} disabled={editMutation.isPending}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-sm whitespace-pre-wrap text-jira-gray-900">{comment.body}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {comment.reactions.map((group) => (
          <button
            key={group.emoji}
            type="button"
            title={group.users.map((u) => u.name).join(', ')}
            onClick={() => reactionMutation.mutate(group.emoji)}
            disabled={reactionMutation.isPending}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors ${
              group.reacted
                ? 'border-jira-blue bg-jira-blue-light text-jira-blue'
                : 'border-jira-gray-200 bg-jira-gray-50 text-jira-gray-700 hover:border-jira-gray-300'
            }`}
          >
            <span>{group.emoji}</span>
            <span>{group.count}</span>
          </button>
        ))}

        <div className="relative">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setShowPicker((v) => !v)}
            aria-label="Add reaction"
          >
            ☺
          </Button>
          {showPicker && (
            <div className="absolute bottom-full left-0 z-20 mb-1 flex gap-1 rounded border border-jira-gray-200 bg-jira-surface p-1 shadow-lg">
              {REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="rounded px-1.5 py-0.5 text-base hover:bg-jira-gray-100"
                  onClick={() => reactionMutation.mutate(emoji)}
                  disabled={reactionMutation.isPending}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative ml-auto">
          <button
            type="button"
            className="text-xs text-jira-gray-500 hover:text-jira-gray-700 hover:underline"
            onClick={() => setShowReads((v) => !v)}
            title={
              comment.reads.users.length
                ? comment.reads.users.map((u) => u.name).join(', ')
                : 'No reads yet'
            }
          >
            Read by {comment.reads.count}
          </button>
          {showReads && comment.reads.count > 0 && (
            <div className="absolute right-0 bottom-full z-20 mb-1 min-w-[140px] rounded border border-jira-gray-200 bg-jira-surface p-2 text-xs shadow-lg">
              <p className="mb-1 font-medium text-jira-gray-700">Read by</p>
              <ul className="space-y-0.5 text-jira-gray-600">
                {comment.reads.users.map((u) => (
                  <li key={u.id}>{u.name}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
