import { Outlet, NavLink, useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { Project } from '../../types';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';

export function AppShell() {
  const { projectId } = useParams();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const { data: projectsData } = useQuery({
    queryKey: ['projects'],
    queryFn: () => api<{ projects: Project[] }>('/api/projects'),
  });

  const projects = projectsData?.projects ?? [];
  const currentProject = projects.find((p) => p.id === projectId);

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `block rounded px-3 py-2 text-sm ${isActive ? 'bg-jira-blue-light text-jira-blue font-medium' : 'text-jira-gray-700 hover:bg-jira-gray-100'}`;

  return (
    <div className="flex h-screen">
      <aside className="flex w-60 flex-col border-r border-jira-gray-200 bg-white">
        <div className="border-b border-jira-gray-200 px-4 py-4">
          <button onClick={() => navigate('/')} className="flex items-center gap-2 text-left">
            <div className="flex h-8 w-8 items-center justify-center rounded bg-jira-blue text-sm font-bold text-white">
              V
            </div>
            <span className="font-semibold text-jira-gray-900">Vaultline</span>
          </button>
        </div>

        <div className="border-b border-jira-gray-200 px-3 py-3">
          <label className="mb-1 block text-xs font-semibold uppercase text-jira-gray-500">Project</label>
          <select
            className="w-full rounded border border-jira-gray-200 px-2 py-1.5 text-sm"
            value={projectId || ''}
            onChange={(e) => {
              if (e.target.value) navigate(`/projects/${e.target.value}/board`);
              else navigate('/');
            }}
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.key})
              </option>
            ))}
          </select>
        </div>

        {projectId && (
          <nav className="flex-1 space-y-1 px-3 py-3">
            <NavLink to={`/projects/${projectId}/board`} className={navClass}>
              Board
            </NavLink>
            <NavLink to={`/projects/${projectId}/issues`} className={navClass}>
              Issues
            </NavLink>
            <NavLink to={`/projects/${projectId}/settings`} className={navClass}>
              Project settings
            </NavLink>
          </nav>
        )}

        {!projectId && (
          <nav className="flex-1 px-3 py-3">
            <NavLink to="/" className={navClass}>
              Projects
            </NavLink>
          </nav>
        )}
      </aside>

      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-12 items-center justify-between border-b border-jira-gray-200 bg-white px-4">
          <div className="text-sm text-jira-gray-500">
            {currentProject ? (
              <span>
                <span className="font-medium text-jira-gray-900">{currentProject.name}</span>
                <span className="ml-2 text-jira-gray-500">{currentProject.key}</span>
              </span>
            ) : (
              'Projects'
            )}
          </div>
          <div className="flex items-center gap-3">
            <input
              type="search"
              placeholder="Search issues..."
              className="w-48 rounded border border-jira-gray-200 px-3 py-1 text-sm"
              disabled
            />
            {user && (
              <div className="flex items-center gap-2">
                <Avatar name={user.name} size="sm" />
                <span className="text-sm text-jira-gray-700">{user.name}</span>
                <Button variant="ghost" size="sm" onClick={logout}>
                  Log out
                </Button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-auto bg-jira-gray-50">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
