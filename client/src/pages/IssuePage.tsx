import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Issue, Priority, ProjectDetail } from '../types';
import { Button } from '../components/ui/Button';
import { Textarea, Input } from '../components/ui/Input';
import { normalizeEditorHtml } from '../lib/richText';
import { RichTextEditor } from '../components/issues/RichTextEditor';
import { RichTextContent } from '../components/issues/RichTextContent';
import { IssueMetadataBlock } from '../components/issues/IssueMetadataBlock';
import { IssueSidebar } from '../components/issues/IssueSidebar';
import { CommentItem } from '../components/issues/CommentItem';

export function IssuePage() {
  const { key } = useParams<{ key: string }>();
  const queryClient = useQueryClient();
  const [comment, setComment] = useState('');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [isEditMode, setIsEditMode] = useState(false);
  const [isEditingDescription, setIsEditingDescription] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['issue', key],
    queryFn: () => api<{ issue: Issue }>(`/api/issues/${key}`),
    enabled: !!key,
  });

  const issue = data?.issue;
  const projectId = issue?.projectId;

  const { data: projectData } = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api<{ project: ProjectDetail }>(`/api/projects/${projectId}`),
    enabled: !!projectId,
  });

  const statuses = projectData?.project.workflows[0]?.statuses ?? [];
  const members = projectData?.project.members.map((m) => m.user) ?? [];

  const updateMutation = useMutation({
    mutationFn: (body: Partial<{ summary: string; description: string; priority: Priority; statusId: string; assigneeId: string | null }>) =>
      api<{ issue: Issue }>(`/api/issues/${key}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: (result) => {
      queryClient.setQueryData(['issue', key], result);
      if (projectId) {
        queryClient.invalidateQueries({ queryKey: ['issues', projectId] });
        queryClient.invalidateQueries({ queryKey: ['board'] });
      }
    },
  });

  const commentMutation = useMutation({
    mutationFn: (body: string) =>
      api(`/api/issues/${key}/comments`, { method: 'POST', body: JSON.stringify({ body }) }),
    onSuccess: () => {
      setComment('');
      queryClient.invalidateQueries({ queryKey: ['issue', key] });
    },
  });

  if (isLoading) {
    return <div className="p-6 text-jira-gray-500">Loading issue...</div>;
  }

  if (error || !issue) {
    return <div className="p-6 text-jira-gray-500">Issue not found.</div>;
  }

  const currentSummary = summary || issue.summary;
  const currentDescription = isEditingDescription
    ? description
    : description || issue.description;
  const descriptionChanged =
    normalizeEditorHtml(currentDescription) !== (issue.description || '');

  const startEditingDescription = () => {
    setDescription(issue.description || '');
    setIsEditingDescription(true);
  };

  const cancelEditingDescription = () => {
    setDescription('');
    setIsEditingDescription(false);
  };

  const saveDescription = () => {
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
    const trimmed = value.trim();
    if (trimmed && trimmed !== issue.summary) {
      updateMutation.mutate({ summary: trimmed });
    } else {
      setSummary('');
    }
  };

  return (
    <div className="flex min-h-full bg-jira-surface">
      <div className="min-w-0 flex-1 p-6">
        <div className="mb-2 flex items-center gap-2 text-sm">
          {projectId && (
            <Link to={`/projects/${projectId}/issues`} className="text-jira-blue hover:underline">
              Issues
            </Link>
          )}
        </div>

        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="shrink-0 rounded bg-jira-gray-100 px-2 py-0.5 text-xs font-semibold text-jira-blue">
              {issue.key}
            </span>
            {isEditMode ? (
              <Input
                className="min-w-0 flex-1 border-transparent px-0 text-2xl font-semibold shadow-none focus:border-jira-blue"
                value={currentSummary}
                onChange={(e) => setSummary(e.target.value)}
                onBlur={(e) => handleSummaryBlur(e.target.value)}
              />
            ) : (
              <h1 className="min-w-0 text-2xl font-semibold text-jira-gray-900">{currentSummary}</h1>
            )}
          </div>
          <Button
            className="shrink-0"
            size="sm"
            variant={isEditMode ? 'primary' : 'secondary'}
            onClick={() => {
              setIsEditMode((v) => !v);
              cancelEditingDescription();
            }}
          >
            {isEditMode ? 'Done' : 'Edit'}
          </Button>
        </div>

        <IssueMetadataBlock
          issue={issue}
          statuses={statuses}
          isEditMode={isEditMode}
          onStatusChange={(statusId) => updateMutation.mutate({ statusId })}
          onPriorityChange={(priority) => updateMutation.mutate({ priority })}
        />

        <div className="mb-6 flex flex-wrap gap-2 border-b border-jira-gray-200 pb-4">
          <Button size="sm" variant="ghost" disabled title="Coming soon">
            Attach
          </Button>
          <Button size="sm" variant="ghost" disabled title="Coming soon">
            Link issue
          </Button>
          <Button size="sm" variant="ghost" disabled title="Coming soon">
            Add subtask
          </Button>
        </div>

        <div className="mb-8">
          <h3 className="mb-2 text-sm font-semibold uppercase text-jira-gray-500">Description</h3>
          {isEditingDescription ? (
            <div>
              <RichTextEditor
                value={description}
                onChange={setDescription}
                minHeight="240px"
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
              className="min-h-[120px] cursor-text rounded border border-transparent px-3 py-2 hover:border-jira-gray-200 hover:bg-jira-gray-50"
            >
              <RichTextContent html={currentDescription} />
            </div>
          )}
        </div>

        <div className="rounded-lg border border-jira-gray-200 bg-jira-surface p-4">
          <h3 className="mb-4 text-sm font-semibold uppercase text-jira-gray-500">Activity</h3>
          <div className="mb-4 border-b border-jira-gray-200 pb-2">
            <span className="text-sm font-medium text-jira-blue">Comments</span>
          </div>
          <div className="space-y-3">
            {issue.comments.length === 0 ? (
              <p className="text-sm text-jira-gray-500">No comments yet.</p>
            ) : (
              issue.comments.map((c) => (
                <CommentItem key={c.id} comment={c} issueKey={issue.key} />
              ))
            )}
          </div>
          <div className="mt-4 flex gap-2">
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
  );
}
