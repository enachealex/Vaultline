import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { Issue, Priority, ProjectDetail } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { normalizeEditorHtml } from '../../lib/richText';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Label, Select } from '../ui/Input';
import { RichTextEditor } from './RichTextEditor';

interface CreateIssueModalProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  defaultStatusId?: string;
  onCreated?: (issue: Issue) => void;
}

export function CreateIssueModal({
  open,
  onClose,
  projectId,
  defaultStatusId,
  onCreated,
}: CreateIssueModalProps) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [issueTypeId, setIssueTypeId] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [assigneeMode, setAssigneeMode] = useState<'automatic' | 'me' | 'member'>('automatic');
  const [assigneeId, setAssigneeId] = useState('');
  const [createAnother, setCreateAnother] = useState(false);

  const { data: projectData } = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api<{ project: ProjectDetail }>(`/api/projects/${projectId}`),
    enabled: open && !!projectId,
  });

  const project = projectData?.project;
  const issueTypes = project?.issueTypes ?? [];
  const members = project?.members.map((m) => m.user) ?? [];
  const initialStatusId =
    defaultStatusId ?? project?.workflows[0]?.statuses.find((s) => s.isInitial)?.id;

  useEffect(() => {
    if (!open || issueTypes.length === 0) return;
    setIssueTypeId((current) => current || issueTypes[0].id);
  }, [open, issueTypes]);

  const resetForm = () => {
    setSummary('');
    setDescription('');
    setPriority('medium');
    setAssigneeMode('automatic');
    setAssigneeId('');
    if (issueTypes.length > 0) {
      setIssueTypeId(issueTypes[0].id);
    }
  };

  const createMutation = useMutation({
    mutationFn: (body: {
      summary: string;
      description?: string;
      issueTypeId: string;
      priority: Priority;
      assigneeId: string | null;
      statusId?: string;
    }) =>
      api<{ issue: Issue }>(`/api/projects/${projectId}/issues`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['issues', projectId] });
      queryClient.invalidateQueries({ queryKey: ['board'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      onCreated?.(result.issue);
      if (createAnother) {
        resetForm();
      } else {
        onClose();
        resetForm();
        setCreateAnother(false);
      }
    },
  });

  const resolveAssigneeId = (): string | null => {
    if (assigneeMode === 'automatic') return null;
    if (assigneeMode === 'me') return user?.id ?? null;
    return assigneeId || null;
  };

  const handleCreate = () => {
    const trimmed = summary.trim();
    if (!trimmed || !issueTypeId) return;
    createMutation.mutate({
      summary: trimmed,
      description: normalizeEditorHtml(description) || undefined,
      issueTypeId,
      priority,
      assigneeId: resolveAssigneeId(),
      statusId: initialStatusId,
    });
  };

  const handleClose = () => {
    onClose();
    resetForm();
    setCreateAnother(false);
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Create issue"
      size="xl"
      footer={
        <>
          <label className="flex items-center gap-2 text-sm text-jira-gray-700">
            <input
              type="checkbox"
              checked={createAnother}
              onChange={(e) => setCreateAnother(e.target.checked)}
              className="rounded border-jira-gray-300"
            />
            Create another issue
          </label>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={handleClose}>
              Cancel
            </Button>
            <Button
              onClick={handleCreate}
              disabled={!summary.trim() || !issueTypeId || createMutation.isPending}
            >
              Create
            </Button>
          </div>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <Label>
            Project <span className="text-red-500">*</span>
          </Label>
          <Input value={project ? `${project.name} (${project.key})` : 'Loading...'} disabled />
        </div>

        <div>
          <Label>
            Issue type <span className="text-red-500">*</span>
          </Label>
          <Select value={issueTypeId} onChange={(e) => setIssueTypeId(e.target.value)}>
            {issueTypes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <Label>
            Summary <span className="text-red-500">*</span>
          </Label>
          <Input
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Brief summary of the issue"
            autoFocus
          />
        </div>

        <div>
          <Label>Epic Link</Label>
          <Input value="Coming soon" disabled className="bg-jira-gray-50 text-jira-gray-500" />
        </div>

        <div>
          <Label>Attachment</Label>
          <div className="flex items-center justify-center rounded border-2 border-dashed border-jira-gray-200 bg-jira-gray-50 px-4 py-6 text-sm text-jira-gray-500">
            Attachments — coming soon
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Start date</Label>
            <Input type="date" disabled className="bg-jira-gray-50 text-jira-gray-500" />
          </div>
          <div>
            <Label>Due date</Label>
            <Input type="date" disabled className="bg-jira-gray-50 text-jira-gray-500" />
          </div>
        </div>

        <div>
          <Label>Description</Label>
          <RichTextEditor value={description} onChange={setDescription} minHeight="180px" />
        </div>

        <div>
          <Label>Assignee</Label>
          <div className="space-y-2">
            <Select
              value={assigneeMode}
              onChange={(e) => setAssigneeMode(e.target.value as 'automatic' | 'me' | 'member')}
            >
              <option value="automatic">Automatic</option>
              <option value="me">Assign to me</option>
              <option value="member">Select assignee</option>
            </Select>
            {assigneeMode === 'member' && (
              <Select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
                <option value="">Choose assignee</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            )}
          </div>
        </div>

        <div>
          <Label>Priority</Label>
          <Select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </Select>
        </div>
      </div>
    </Modal>
  );
}
