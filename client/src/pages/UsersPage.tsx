import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ProjectRole } from '../types';
import { Button } from '../components/ui/Button';
import { Input, Label, Select } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';

type InviteStatus = 'active' | 'pending' | 'expired' | 'accepted' | 'revoked' | 'not_invited';
type DeliveryStatus = 'sent' | 'not_configured' | 'failed';

interface AdminProject {
  id: string;
  key: string;
  name: string;
}

interface AdminMembership {
  id: string;
  role: ProjectRole;
  project: AdminProject;
}

interface AdminUser {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  isSystemAdmin: boolean;
  createdAt: string;
  memberships: AdminMembership[];
  inviteStatus: InviteStatus;
  inviteExpiresAt: string | null;
}

interface UsersResponse {
  users: AdminUser[];
  projects: AdminProject[];
}

interface InviteResponse {
  inviteDelivery: {
    status: DeliveryStatus;
    message: string;
  };
  previewInviteUrl?: string;
}

const statusStyles: Record<InviteStatus, string> = {
  active: 'bg-green-100 text-green-800',
  pending: 'bg-blue-100 text-blue-800',
  expired: 'bg-yellow-100 text-yellow-800',
  accepted: 'bg-green-100 text-green-800',
  revoked: 'bg-jira-gray-100 text-jira-gray-700',
  not_invited: 'bg-jira-gray-100 text-jira-gray-700',
};

const statusLabels: Record<InviteStatus, string> = {
  active: 'Active',
  pending: 'Invite pending',
  expired: 'Invite expired',
  accepted: 'Invite accepted',
  revoked: 'Invite revoked',
  not_invited: 'Not invited',
};

export function UsersPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [projectId, setProjectId] = useState('');
  const [projectRole, setProjectRole] = useState<ProjectRole>('member');
  const [notice, setNotice] = useState<InviteResponse | null>(null);
  const [copyStatus, setCopyStatus] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => api<UsersResponse>('/api/admin/users'),
  });

  const showDeliveryNotice = (result: InviteResponse) => {
    setNotice(result);
    setCopyStatus('');
  };

  const createMutation = useMutation({
    mutationFn: () =>
      api<InviteResponse>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          ...(projectId
            ? {
                projectMembership: {
                  projectId,
                  role: projectRole,
                },
              }
            : {}),
        }),
      }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setModalOpen(false);
      setName('');
      setEmail('');
      setProjectId('');
      setProjectRole('member');
      showDeliveryNotice(result);
    },
  });

  const reinviteMutation = useMutation({
    mutationFn: (userId: string) =>
      api<InviteResponse>(`/api/admin/users/${userId}/invite`, {
        method: 'POST',
      }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      showDeliveryNotice(result);
    },
  });

  const copyPreviewLink = async () => {
    if (!notice?.previewInviteUrl) return;
    try {
      await navigator.clipboard.writeText(notice.previewInviteUrl);
      setCopyStatus('Copied');
    } catch {
      setCopyStatus('Copy failed — select the link and copy it manually.');
    }
  };

  const openCreateModal = () => {
    createMutation.reset();
    setModalOpen(true);
  };

  const closeCreateModal = () => {
    if (!createMutation.isPending) setModalOpen(false);
  };

  const users = data?.users ?? [];
  const projects = data?.projects ?? [];

  return (
    <div className="p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-jira-gray-900">Users</h1>
          <p className="mt-1 text-sm text-jira-gray-500">
            Create accounts and send single-use password setup invitations.
          </p>
        </div>
        <Button onClick={openCreateModal}>Create user</Button>
      </div>

      {notice && (
        <div
          className={`mb-5 rounded border p-4 text-sm ${
            notice.inviteDelivery.status === 'sent'
              ? 'border-green-200 bg-green-50 text-green-800'
              : notice.inviteDelivery.status === 'failed'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-yellow-200 bg-yellow-50 text-yellow-800'
          }`}
        >
          <div className="flex items-start justify-between gap-4">
            <p>{notice.inviteDelivery.message}</p>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="font-medium opacity-70 hover:opacity-100"
              aria-label="Dismiss"
            >
              ✕
            </button>
          </div>
          {notice.previewInviteUrl && (
            <div className="mt-3">
              <Label htmlFor="preview-invite-url">Local development invite link</Label>
              <div className="flex gap-2">
                <Input id="preview-invite-url" value={notice.previewInviteUrl} readOnly />
                <Button type="button" variant="secondary" onClick={copyPreviewLink}>
                  Copy
                </Button>
              </div>
              {copyStatus && <p className="mt-1 text-xs">{copyStatus}</p>}
            </div>
          )}
        </div>
      )}

      {reinviteMutation.isError && (
        <p className="mb-4 text-sm text-red-600">
          {reinviteMutation.error instanceof Error
            ? reinviteMutation.error.message
            : 'Unable to send invitation'}
        </p>
      )}

      {isLoading ? (
        <p className="text-jira-gray-500">Loading users...</p>
      ) : error ? (
        <p className="text-red-600">{error instanceof Error ? error.message : 'Unable to load users'}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-jira-gray-200 bg-jira-surface">
          <table className="w-full text-left text-sm">
            <thead className="bg-jira-gray-50 text-xs uppercase text-jira-gray-500">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3">Projects</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-t border-jira-gray-100">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div>
                        <p className="font-medium text-jira-gray-900">
                          {user.name}
                          {user.isSystemAdmin && (
                            <span className="ml-2 rounded bg-jira-blue-light px-2 py-0.5 text-xs text-jira-blue">
                              System admin
                            </span>
                          )}
                        </p>
                        <p className="text-jira-gray-500">{user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded px-2 py-0.5 text-xs font-medium ${statusStyles[user.inviteStatus]}`}>
                      {statusLabels[user.inviteStatus]}
                    </span>
                    {user.inviteStatus === 'pending' && user.inviteExpiresAt && (
                      <p className="mt-1 text-xs text-jira-gray-500">
                        Expires {new Date(user.inviteExpiresAt).toLocaleString()}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-jira-gray-700">
                    {user.memberships.length
                      ? user.memberships
                          .map((membership) => `${membership.project.key} (${membership.role})`)
                          .join(', ')
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-jira-gray-500">
                    {new Date(user.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {!user.isActive && user.email !== 'system@vaultline.com' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => reinviteMutation.mutate(user.id)}
                        disabled={
                          reinviteMutation.isPending && reinviteMutation.variables === user.id
                        }
                      >
                        {reinviteMutation.isPending && reinviteMutation.variables === user.id
                          ? 'Sending...'
                          : 'Send new invite'}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-jira-gray-500">
                    No users found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={closeCreateModal}
        title="Create user and invitation"
        footer={
          <>
            <Button variant="secondary" onClick={closeCreateModal} disabled={createMutation.isPending}>
              Cancel
            </Button>
            <Button
              onClick={() => createMutation.mutate()}
              disabled={!name.trim() || !email.trim() || createMutation.isPending}
            >
              {createMutation.isPending ? 'Creating...' : 'Create and invite'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="new-user-name">Full name</Label>
            <Input
              id="new-user-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={100}
              autoComplete="off"
              required
            />
          </div>
          <div>
            <Label htmlFor="new-user-email">Email</Label>
            <Input
              id="new-user-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="off"
              required
            />
          </div>
          <div>
            <Label htmlFor="new-user-project">Initial project (optional)</Label>
            <Select
              id="new-user-project"
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
            >
              <option value="">No project membership</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name} ({project.key})
                </option>
              ))}
            </Select>
          </div>
          {projectId && (
            <div>
              <Label htmlFor="new-user-role">Project role</Label>
              <Select
                id="new-user-role"
                value={projectRole}
                onChange={(event) => setProjectRole(event.target.value as ProjectRole)}
              >
                <option value="admin">Admin</option>
                <option value="member">Member</option>
                <option value="viewer">Viewer</option>
              </Select>
            </div>
          )}
          {createMutation.isError && (
            <p className="text-sm text-red-600">
              {createMutation.error instanceof Error
                ? createMutation.error.message
                : 'Unable to create user'}
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
}
