import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { Issue, Priority, ProjectDetail } from '../../types';
import { Button } from '../ui/Button';
import { Textarea, Input } from '../ui/Input';
import { normalizeEditorHtml } from '../../lib/richText';
import { RichTextEditor } from './RichTextEditor';
import { RichTextContent } from './RichTextContent';
import { IssueLink } from './IssueLink';
import { IssueMetadataBlock } from './IssueMetadataBlock';
import { IssueSidebar } from './IssueSidebar';
import { CommentItem } from './CommentItem';

interface IssueDetailDrawerProps {
  issueKey: string | null;
  projectId: string;
  onClose: () => void;
}

export function IssueDetailDrawer({ issueKey, projectId, onClose }: IssueDetailDrawerProps) {
  const queryClient = useQueryClient();
  const [comment, setComment] = useState('');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [isEditMode, setIsEditMode] = useState(false);
  const [isEditingDescription, setIsEditingDescription] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['issue', issueKey],
    queryFn: () => api<{ issue: Issue }>(`/api/issues/${issueKey}`),
    enabled: !!issueKey,
  });

  const { data: projectData } = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api<{ project: ProjectDetail }>(`/api/projects/${projectId}`),
    enabled: !!projectId,
  });

  const issue = data?.issue;
  const statuses = projectData?.project.workflows[0]?.statuses ?? [];
  const members = projectData?.project.members.map((m) => m.user) ?? [];

  const updateMutation = useMutation({
    mutationFn: (body: Partial<{ summary: string; description: string; priority: Priority; statusId: string; assigneeId: string | null }>) =>
      api<{ issue: Issue }>(`/api/issues/${issueKey}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['issue', issueKey] });
      queryClient.invalidateQueries({ queryKey: ['issues', projectId] });
      queryClient.invalidateQueries({ queryKey: ['board'] });
    },
  });

  const commentMutation = useMutation({
    mutationFn: (body: string) =>
      api(`/api/issues/${issueKey}/comments`, { method: 'POST', body: JSON.stringify({ body }) }),
    onSuccess: () => {
      setComment('');
      queryClient.invalidateQueries({ queryKey: ['issue', issueKey] });
    },
  });

  if (!issueKey) return null;

  const currentSummary = issue ? (summary || issue.summary) : '';
  const currentDescription = issue
    ? isEditingDescription
      ? description
      : description || issue.description
    : '';
  const descriptionChanged = issue
    ? normalizeEditorHtml(currentDescription) !== (issue.description || '')
    : false;

  const startEditingDescription = () => {
    if (!issue) return;
    setDescription(issue.description || '');
    setIsEditingDescription(true);
  };

  const cancelEditingDescription = () => {
    setDescription('');
    setIsEditingDescription(false);
  };

  const saveDescription = () => {
    if (!issue) return;
    const normalized = normalizeEditorHtml(description);
    if (normalized !== (issue.description || '')) {
      updateMutation.mutate(
        { description: normalized },
        {
          onSuccess: () => {
            setDescription('');
            setIsEditingDescription(false);
          },
        },
      );
      return;
    }
    setDescription('');
    setIsEditingDescription(false);
  };

  const handleSummaryBlur = (value: string) => {
    if (!issue) return;
    const trimmed = value.trim();
    if (trimmed && trimmed !== issue.summary) {
      updateMutation.mutate({ summary: trimmed });
    } else {
      setSummary('');
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative z-10 flex h-full w-full max-w-4xl flex-col bg-jira-surface shadow-xl">
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-jira-gray-200 px-4 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="shrink-0 rounded bg-jira-gray-100 px-2 py-0.5 text-xs font-semibold text-jira-blue">
              {issueKey}
            </span>
            {!isLoading && issue && (
              isEditMode ? (
                <Input
                  className="min-w-0 flex-1 border-transparent px-0 text-lg font-semibold shadow-none focus:border-jira-blue"
                  value={currentSummary}
                  onChange={(e) => setSummary(e.target.value)}
                  onBlur={(e) => handleSummaryBlur(e.target.value)}
                />
              ) : (
                <h2 className="min-w-0 truncate text-lg font-semibold text-jira-gray-900">{currentSummary}</h2>
              )
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {!isLoading && issue && (
              <Button
                size="sm"
                variant={isEditMode ? 'primary' : 'secondary'}
                onClick={() => {
                  setIsEditMode((v) => !v);
                  cancelEditingDescription();
                }}
              >
                {isEditMode ? 'Done' : 'Edit'}
              </Button>
            )}
            <IssueLink
              issueKey={issueKey}
              className="rounded px-2 py-1 text-xs text-jira-blue hover:bg-jira-blue-light"
            >
              Open full page
            </IssueLink>
            <Button variant="ghost" size="sm" onClick={onClose}>
              ✕
            </Button>
          </div>
        </div>

        {isLoading || !issue ? (
          <div className="p-4 text-jira-gray-500">Loading...</div>
        ) : (
          <div className="flex min-h-0 flex-1">
            <div className="min-w-0 flex-1 overflow-y-auto p-4">
              <IssueMetadataBlock
                issue={issue}
                statuses={statuses}
                isEditMode={isEditMode}
                onStatusChange={(statusId) => updateMutation.mutate({ statusId })}
                onPriorityChange={(priority) => updateMutation.mutate({ priority })}
              />

              <div className="mb-4 flex flex-wrap gap-2 border-b border-jira-gray-200 pb-3">
                <Button size="sm" variant="ghost" disabled title="Coming soon">
                  Attach
                </Button>
                <Button size="sm" variant="ghost" disabled title="Coming soon">
                  Link issue
                </Button>
              </div>

              <div className="mb-6">
                <h3 className="mb-2 text-sm font-semibold uppercase text-jira-gray-500">Description</h3>
                {isEditingDescription ? (
                  <div>
                    <RichTextEditor
                      value={description}
                      onChange={setDescription}
                      autoFocus
                    />
                    <div className="mt-2 flex items-center gap-2">
                      <Button
                        size="sm"
                        onClick={saveDescription}
                        disabled={!descriptionChanged || updateMutation.isPending}
                      >
                        {updateMutation.isPending ? 'Saving...' : 'Save'}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={cancelEditingDescription}
                        disabled={updateMutation.isPending}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={startEditingDescription}
                    onKeyDown={(e) => e.key === 'Enter' && startEditingDescription()}
                    className="min-h-[80px] cursor-text rounded border border-transparent px-2 py-1 hover:border-jira-gray-200 hover:bg-jira-gray-50"
                  >
                    <RichTextContent html={currentDescription} />
                  </div>
                )}
              </div>

              <div>
                <h3 className="mb-3 text-sm font-semibold uppercase text-jira-gray-500">Comments</h3>
                <div className="space-y-3">
                  {issue.comments.map((c) => (
                    <CommentItem key={c.id} comment={c} issueKey={issue.key} />
                  ))}
                </div>
                <div className="mt-3 flex gap-2">
                  <Textarea
                    rows={2}
                    placeholder="Add a comment..."
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    className="flex-1"
                  />
                  <Button
                    onClick={() => commentMutation.mutate(comment)}
                    disabled={!comment.trim() || commentMutation.isPending}
                  >
                    Add
                  </Button>
                </div>
              </div>
            </div>

            <IssueSidebar
              issue={issue}
              isEditMode={isEditMode}
              members={members}
              onAssigneeChange={(assigneeId) => updateMutation.mutate({ assigneeId })}
              isAssigning={updateMutation.isPending}
            />
          </div>
        )}
      </div>
    </div>
  );
}
