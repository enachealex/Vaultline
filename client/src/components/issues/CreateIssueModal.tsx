import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { Issue, Priority, Project, ProjectDetail } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { normalizeEditorHtml } from '../../lib/richText';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Label, Select } from '../ui/Input';
import { RichTextEditor } from './RichTextEditor';

interface CreateIssueModalProps {
  open: boolean;
  onClose: () => void;
  /** Preferred project when the modal opens (e.g. from URL). Falls back to first project. */
  defaultProjectId?: string;
  defaultStatusId?: string;
  onCreated?: (issue: Issue) => void;
}

export function CreateIssueModal({
  open,
  onClose,
  defaultProjectId,
  defaultStatusId,
  onCreated,
}: CreateIssueModalProps) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [issueTypeId, setIssueTypeId] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [assigneeId, setAssigneeId] = useState('');
  const [targetVersion, setTargetVersion] = useState('');
  const [createAnother, setCreateAnother] = useState(false);

  const { data: projectsData } = useQuery({
    queryKey: ['projects'],
    queryFn: () => api<{ projects: Project[] }>('/api/projects'),
    enabled: open,
  });

  const projects = projectsData?.projects ?? [];

  useEffect(() => {
    if (!open) {
      setSelectedProjectId('');
      return;
    }
    if (projects.length === 0) return;
    setSelectedProjectId((current) => {
      if (current && projects.some((p) => p.id === current)) return current;
      if (defaultProjectId && projects.some((p) => p.id === defaultProjectId)) {
        return defaultProjectId;
      }
      return projects[0].id;
    });
  }, [open, projects, defaultProjectId]);

  const { data: projectData } = useQuery({
    queryKey: ['project', selectedProjectId],
    queryFn: () => api<{ project: ProjectDetail }>(`/api/projects/${selectedProjectId}`),
    enabled: open && !!selectedProjectId,
  });

  const project = projectData?.project;
  const issueTypes = project?.issueTypes ?? [];
  const members = project?.members.map((m) => m.user) ?? [];
  const initialStatusId =
    defaultStatusId ?? project?.workflows[0]?.statuses.find((s) => s.isInitial)?.id;

  useEffect(() => {
    if (!open || issueTypes.length === 0) return;
    setIssueTypeId((current) =>
      issueTypes.some((t) => t.id === current) ? current : issueTypes[0].id,
    );
  }, [open, issueTypes, selectedProjectId]);

  const resetForm = (nextIssueTypes = issueTypes) => {
    setSummary('');
    setDescription('');
    setPriority('medium');
    setAssigneeId('');
    setTargetVersion('');
    if (nextIssueTypes.length > 0) {
      setIssueTypeId(nextIssueTypes[0].id);
    } else {
      setIssueTypeId('');
    }
  };

  const handleProjectChange = (nextProjectId: string) => {
    setSelectedProjectId(nextProjectId);
    setIssueTypeId('');
    setAssigneeId('');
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
      api<{ issue: Issue }>(`/api/projects/${selectedProjectId}/issues`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['issues', selectedProjectId] });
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

  const handleCreate = () => {
    const trimmed = summary.trim();
    if (!trimmed || !issueTypeId || !selectedProjectId) return;
    createMutation.mutate({
      summary: trimmed,
      description: normalizeEditorHtml(description) || undefined,
      issueTypeId,
      priority,
      assigneeId: assigneeId || null,
      statusId: initialStatusId,
    });
  };

  const handleClose = () => {
    onClose();
    resetForm();
    setCreateAnother(false);
  };

  const handleAssignToMe = () => {
    if (user?.id) setAssigneeId(user.id);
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
              disabled={
                !summary.trim() || !issueTypeId || !selectedProjectId || createMutation.isPending
              }
            >
              Create
            </Button>
          </div>
        </>
      }
    >
      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-6">
          <Label>
            Project <span className="text-red-500">*</span>
          </Label>
          <Select
            value={selectedProjectId}
            onChange={(e) => handleProjectChange(e.target.value)}
            disabled={projects.length === 0}
          >
            {projects.length === 0 ? (
              <option value="">No projects available</option>
            ) : (
              projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.key})
                </option>
              ))
            )}
          </Select>
        </div>

        <div className="col-span-4">
          <Label>
            Issue type <span className="text-red-500">*</span>
          </Label>
          <Select
            value={issueTypeId}
            onChange={(e) => setIssueTypeId(e.target.value)}
            disabled={issueTypes.length === 0}
          >
            {issueTypes.length === 0 ? (
              <option value="">Loading...</option>
            ) : (
              issueTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))
            )}
          </Select>
        </div>

        <div className="col-span-12">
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

        <div className="col-span-12">
          <Label>Description</Label>
          <RichTextEditor value={description} onChange={setDescription} minHeight="180px" />
        </div>

        <div className="col-span-12">
          <Label>Epic Link</Label>
          <Input value="Coming soon" disabled className="bg-jira-gray-50 text-jira-gray-500" />
        </div>

        <div className="col-span-12">
          <Label>Attachment</Label>
          <div className="flex items-center justify-center rounded border-2 border-dashed border-jira-gray-200 bg-jira-gray-50 px-4 py-6 text-sm text-jira-gray-500">
            Attachments — coming soon
          </div>
        </div>

        <div className="col-span-12">
          <div className="w-1/2 pr-2">
            <Label>Target version</Label>
            <Select
              value={targetVersion}
              onChange={(e) => setTargetVersion(e.target.value)}
              disabled
              className="bg-jira-gray-50 text-jira-gray-500"
            >
              <option value="">Coming soon</option>
            </Select>
          </div>
        </div>

        <div className="col-span-6">
          <Label>Assignee</Label>
          <div className="flex items-center gap-2">
            <Select
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="min-w-0 flex-1"
            >
              <option value="">Automatic</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="shrink-0 whitespace-nowrap"
              onClick={handleAssignToMe}
              disabled={!user}
            >
              Assign to me
            </Button>
          </div>
        </div>

        <div className="col-span-3">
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
