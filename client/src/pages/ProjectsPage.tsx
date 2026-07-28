import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Project } from '../types';
import { Button } from '../components/ui/Button';
import { Input, Label, Textarea } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';

export function ProjectsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['projects'],
    queryFn: () => api<{ projects: Project[] }>('/api/projects'),
  });

  const createMutation = useMutation({
    mutationFn: (body: { key: string; name: string; description?: string }) =>
      api<{ project: Project }>('/api/projects', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      setOpen(false);
      setKey('');
      setName('');
      setDescription('');
      navigate(`/projects/${result.project.id}/board`);
    },
  });

  const projects = data?.projects ?? [];

  return (
    <div className="p-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-jira-gray-900">Projects</h1>
        <Button onClick={() => setOpen(true)}>Create project</Button>
      </div>

      {isLoading ? (
        <p className="text-jira-gray-500">Loading projects...</p>
      ) : projects.length === 0 ? (
        <div className="rounded-lg border border-dashed border-jira-gray-200 bg-jira-surface p-12 text-center">
          <p className="mb-4 text-jira-gray-500">No projects yet. Create your first project to get started.</p>
          <Button onClick={() => setOpen(true)}>Create project</Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <button
              key={project.id}
              onClick={() => navigate(`/projects/${project.id}/board`)}
              className="rounded-lg border border-jira-gray-200 bg-jira-surface p-4 text-left shadow-sm transition hover:border-jira-blue hover:shadow"
            >
              <div className="mb-2 flex items-center gap-2">
                <span className="rounded bg-jira-blue-light px-2 py-0.5 text-xs font-bold text-jira-blue">
                  {project.key}
                </span>
                <span className="text-xs text-jira-gray-500">{project.role}</span>
              </div>
              <h3 className="font-semibold text-jira-gray-900">{project.name}</h3>
              {project.description && (
                <p className="mt-1 text-sm text-jira-gray-500 line-clamp-2">{project.description}</p>
              )}
              <p className="mt-2 text-xs text-jira-gray-500">{project._count?.issues ?? 0} issues</p>
            </button>
          ))}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Create project"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => createMutation.mutate({ key, name, description: description || undefined })}
              disabled={!key || !name || createMutation.isPending}
            >
              {createMutation.isPending ? 'Creating...' : 'Create'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="proj-key">Project key</Label>
            <Input
              id="proj-key"
              value={key}
              onChange={(e) => setKey(e.target.value.toUpperCase())}
              placeholder="ENG"
              maxLength={10}
            />
          </div>
          <div>
            <Label htmlFor="proj-name">Project name</Label>
            <Input id="proj-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Engineering" />
          </div>
          <div>
            <Label htmlFor="proj-desc">Description</Label>
            <Textarea id="proj-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
          </div>
          {createMutation.isError && (
            <p className="text-sm text-red-600">
              {createMutation.error instanceof Error ? createMutation.error.message : 'Failed to create project'}
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
}
