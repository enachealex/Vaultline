import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Issue, ProjectDetail } from '../types';
import { Badge } from '../components/ui/Badge';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { Select, Label } from '../components/ui/Input';
import { IssueDetailDrawer } from '../components/issues/IssueDetailDrawer';
import { CreateIssueModal } from '../components/issues/CreateIssueModal';
import { IssueLink } from '../components/issues/IssueLink';

export function IssuesPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const { data: projectData } = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api<{ project: ProjectDetail }>(`/api/projects/${projectId}`),
    enabled: !!projectId,
  });

  const queryParams = new URLSearchParams();
  if (statusFilter) queryParams.set('statusId', statusFilter);
  if (typeFilter) queryParams.set('issueTypeId', typeFilter);

  const { data, isLoading } = useQuery({
    queryKey: ['issues', projectId, statusFilter, typeFilter],
    queryFn: () => api<{ issues: Issue[] }>(`/api/projects/${projectId}/issues?${queryParams}`),
    enabled: !!projectId,
  });

  const project = projectData?.project;
  const issues = data?.issues ?? [];
  const statuses = project?.workflows[0]?.statuses ?? [];

  return (
    <div className="p-6">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Issues</h1>
        <div className="flex items-end gap-3">
          <Button onClick={() => setCreateModalOpen(true)}>Create</Button>
          <div>
            <Label>Status</Label>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-36">
              <option value="">All</option>
              {statuses.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Type</Label>
            <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-36">
              <option value="">All</option>
              {project?.issueTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-jira-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-jira-gray-200 bg-jira-gray-50">
            <tr>
              <th className="px-4 py-2 text-left font-semibold text-jira-gray-500">Key</th>
              <th className="px-4 py-2 text-left font-semibold text-jira-gray-500">Summary</th>
              <th className="px-4 py-2 text-left font-semibold text-jira-gray-500">Type</th>
              <th className="px-4 py-2 text-left font-semibold text-jira-gray-500">Status</th>
              <th className="px-4 py-2 text-left font-semibold text-jira-gray-500">Assignee</th>
              <th className="px-4 py-2 text-left font-semibold text-jira-gray-500">Priority</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-jira-gray-500">
                  Loading...
                </td>
              </tr>
            ) : issues.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-jira-gray-500">
                  No issues found
                </td>
              </tr>
            ) : (
              issues.map((issue) => (
                <tr
                  key={issue.id}
                  onClick={() => setSelectedKey(issue.key)}
                  className="cursor-pointer border-b border-jira-gray-100 hover:bg-jira-blue-light/30"
                >
                  <td className="px-4 py-2">
                    <IssueLink
                      issueKey={issue.key}
                      className="font-medium text-jira-blue hover:underline"
                    >
                      {issue.key}
                    </IssueLink>
                  </td>
                  <td className="px-4 py-2">
                    <IssueLink
                      issueKey={issue.key}
                      className="hover:text-jira-blue hover:underline"
                    >
                      {issue.summary}
                    </IssueLink>
                  </td>
                  <td className="px-4 py-2">{issue.issueType.name}</td>
                  <td className="px-4 py-2">
                    <span className="rounded bg-jira-gray-100 px-2 py-0.5 text-xs">{issue.status.name}</span>
                  </td>
                  <td className="px-4 py-2">
                    {issue.assignee ? (
                      <div className="flex items-center gap-1">
                        <Avatar name={issue.assignee.name} size="sm" />
                        <span>{issue.assignee.name}</span>
                      </div>
                    ) : (
                      <span className="text-jira-gray-500">—</span>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    <Badge variant={issue.priority}>{issue.priority}</Badge>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {projectId && (
        <>
          <IssueDetailDrawer
            issueKey={selectedKey}
            projectId={projectId}
            onClose={() => setSelectedKey(null)}
          />
          <CreateIssueModal
            open={createModalOpen}
            onClose={() => setCreateModalOpen(false)}
            projectId={projectId}
          />
        </>
      )}
    </div>
  );
}
