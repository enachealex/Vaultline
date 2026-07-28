import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { IssueType, ProjectDetail, Workflow } from '../types';
import { Button } from '../components/ui/Button';
import { Input, Label } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';

export function SettingsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'types' | 'workflows' | 'members'>('types');
  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [newTypeName, setNewTypeName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState('member');

  const { data } = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api<{ project: ProjectDetail }>(`/api/projects/${projectId}`),
    enabled: !!projectId,
  });

  const project = data?.project;
  const defaultWorkflow = project?.workflows.find((w) => w.isDefault) ?? project?.workflows[0];

  const [workflowState, setWorkflowState] = useState<Workflow | null>(null);

  useEffect(() => {
    if (defaultWorkflow) {
      setWorkflowState(defaultWorkflow);
    }
  }, [defaultWorkflow?.id]);

  const createTypeMutation = useMutation({
    mutationFn: (name: string) =>
      api(`/api/projects/${projectId}/issue-types`, {
        method: 'POST',
        body: JSON.stringify({ name }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      setTypeModalOpen(false);
      setNewTypeName('');
    },
  });

  const updateWorkflowMutation = useMutation({
    mutationFn: (workflow: Workflow) =>
      api(`/api/projects/${projectId}/workflows/${workflow.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: workflow.name,
          statuses: workflow.statuses,
          transitions: workflow.transitions.map((t) => ({
            fromStatusId: t.fromStatusId,
            toStatusId: t.toStatusId,
            name: t.name,
          })),
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      setWorkflowState(null);
    },
  });

  const addMemberMutation = useMutation({
    mutationFn: () =>
      api(`/api/projects/${projectId}/members`, {
        method: 'POST',
        body: JSON.stringify({ email: memberEmail, role: memberRole }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      setMemberEmail('');
    },
  });

  const toggleTransition = (fromId: string, toId: string) => {
    if (!workflowState) return;
    const exists = workflowState.transitions.some(
      (t) => t.fromStatusId === fromId && t.toStatusId === toId
    );
    setWorkflowState({
      ...workflowState,
      transitions: exists
        ? workflowState.transitions.filter(
            (t) => !(t.fromStatusId === fromId && t.toStatusId === toId)
          )
        : [...workflowState.transitions, { id: '', fromStatusId: fromId, toStatusId: toId }],
    });
  };

  if (!project) return <div className="p-6">Loading...</div>;

  return (
    <div className="p-6">
      <h1 className="mb-4 text-xl font-semibold">Project settings</h1>

      <div className="mb-6 flex gap-2 border-b border-jira-gray-200">
        {(['types', 'workflows', 'members'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm capitalize ${tab === t ? 'border-b-2 border-jira-blue font-medium text-jira-blue' : 'text-jira-gray-500'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'types' && (
        <div>
          <div className="mb-4 flex justify-between">
            <h2 className="font-semibold">Issue types</h2>
            <Button size="sm" onClick={() => setTypeModalOpen(true)}>
              Add type
            </Button>
          </div>
          <div className="rounded border border-jira-gray-200 bg-jira-surface">
            {project.issueTypes.map((type: IssueType) => (
              <div key={type.id} className="flex items-center justify-between border-b border-jira-gray-100 px-4 py-3 last:border-0">
                <div>
                  <span className="font-medium">{type.name}</span>
                  {!type.isActive && <span className="ml-2 text-xs text-jira-gray-500">(inactive)</span>}
                </div>
                <span className="text-sm text-jira-gray-500">{type.workflow?.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'workflows' && workflowState && (
        <div>
          <div className="mb-4 flex justify-between">
            <h2 className="font-semibold">{workflowState.name}</h2>
            <Button size="sm" onClick={() => updateWorkflowMutation.mutate(workflowState)} disabled={updateWorkflowMutation.isPending}>
              Save workflow
            </Button>
          </div>

          <h3 className="mb-2 text-sm font-semibold text-jira-gray-500">Statuses</h3>
          <div className="mb-6 flex flex-wrap gap-2">
            {workflowState.statuses.map((s) => (
              <span key={s.id} className="rounded bg-jira-gray-100 px-3 py-1 text-sm">
                {s.name}
                {s.isInitial && <span className="ml-1 text-xs text-jira-blue">(initial)</span>}
              </span>
            ))}
          </div>

          <h3 className="mb-2 text-sm font-semibold text-jira-gray-500">Transition matrix</h3>
          <div className="overflow-x-auto rounded border border-jira-gray-200 bg-jira-surface">
            <table className="text-sm">
              <thead>
                <tr className="bg-jira-gray-50">
                  <th className="px-3 py-2 text-left">From \ To</th>
                  {workflowState.statuses.map((s) => (
                    <th key={s.id} className="px-3 py-2 text-left">
                      {s.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {workflowState.statuses.map((from) => (
                  <tr key={from.id} className="border-t border-jira-gray-100">
                    <td className="px-3 py-2 font-medium">{from.name}</td>
                    {workflowState.statuses.map((to) => {
                      const checked = workflowState.transitions.some(
                        (t) => t.fromStatusId === from.id && t.toStatusId === to.id
                      );
                      return (
                        <td key={to.id} className="px-3 py-2 text-center">
                          <input
                            type="checkbox"
                            checked={checked || from.id === to.id}
                            disabled={from.id === to.id}
                            onChange={() => toggleTransition(from.id, to.id)}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'members' && (
        <div>
          <h2 className="mb-4 font-semibold">Members</h2>
          <div className="mb-4 flex gap-2">
            <Input
              placeholder="user@email.com"
              value={memberEmail}
              onChange={(e) => setMemberEmail(e.target.value)}
              className="max-w-xs"
            />
            <select
              className="rounded border border-jira-gray-200 px-2 py-1 text-sm"
              value={memberRole}
              onChange={(e) => setMemberRole(e.target.value)}
            >
              <option value="admin">Admin</option>
              <option value="member">Member</option>
              <option value="viewer">Viewer</option>
            </select>
            <Button size="sm" onClick={() => addMemberMutation.mutate()} disabled={!memberEmail}>
              Add member
            </Button>
          </div>
          <div className="rounded border border-jira-gray-200 bg-jira-surface">
            {project.members.map((m) => (
              <div key={m.id} className="flex items-center justify-between border-b border-jira-gray-100 px-4 py-3 last:border-0">
                <div>
                  <p className="font-medium">{m.user.name}</p>
                  <p className="text-sm text-jira-gray-500">{m.user.email}</p>
                </div>
                <span className="rounded bg-jira-gray-100 px-2 py-0.5 text-xs capitalize">{m.role}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal
        open={typeModalOpen}
        onClose={() => setTypeModalOpen(false)}
        title="Add issue type"
        footer={
          <>
            <Button variant="secondary" onClick={() => setTypeModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => createTypeMutation.mutate(newTypeName)} disabled={!newTypeName}>
              Add
            </Button>
          </>
        }
      >
        <Label htmlFor="type-name">Name</Label>
        <Input id="type-name" value={newTypeName} onChange={(e) => setNewTypeName(e.target.value)} />
      </Modal>
    </div>
  );
}
