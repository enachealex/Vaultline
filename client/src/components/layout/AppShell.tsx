import { useEffect, useRef, useState } from 'react';
import { Outlet, NavLink, useParams, useNavigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { Project } from '../../types';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { CreateIssueModal } from '../issues/CreateIssueModal';

export function AppShell() {
  const { projectId } = useParams();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const { data: projectsData } = useQuery({
    queryKey: ['projects'],
    queryFn: () => api<{ projects: Project[] }>('/api/projects'),
  });

  const projects = projectsData?.projects ?? [];
  const currentProject = projects.find((p) => p.id === projectId);

  useEffect(() => {
    if (!menuOpen) return;

    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `block rounded px-3 py-2 text-sm ${isActive ? 'bg-jira-blue-light text-jira-blue font-medium' : 'text-jira-gray-700 hover:bg-jira-gray-100'}`;

  const headerTitle = (() => {
    if (currentProject) return null;
    if (location.pathname === '/admin/users') return 'Users';
    if (location.pathname === '/profile') return 'Profile';
    return 'Projects';
  })();

  return (
    <div className="flex h-screen">
      <aside className="flex w-60 flex-col border-r border-jira-gray-200 bg-jira-surface">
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
            <NavLink to="/" end className={navClass}>
              Projects
            </NavLink>
          </nav>
        )}

        {user?.isSystemAdmin && (
          <div className="border-t border-jira-gray-200 px-3 py-3">
            <label className="mb-1 block px-3 text-xs font-semibold uppercase text-jira-gray-500">
              System administration
            </label>
            <NavLink to="/admin/users" className={navClass}>
              Users
            </NavLink>
          </div>
        )}
      </aside>

      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="grid h-12 grid-cols-[1fr_auto_1fr] items-center border-b border-jira-gray-200 bg-jira-surface px-4">
          <div className="min-w-0 text-sm text-jira-gray-500">
            {currentProject ? (
              <span>
                <span className="font-medium text-jira-gray-900">{currentProject.name}</span>
                <span className="ml-2 text-jira-gray-500">{currentProject.key}</span>
              </span>
            ) : (
              headerTitle
            )}
          </div>
          <div className="flex justify-center px-2">
            <Button
              size="sm"
              onClick={() => setCreateModalOpen(true)}
              disabled={projects.length === 0}
            >
              Create
            </Button>
          </div>
          <div className="flex items-center justify-end gap-3">
            <input
              type="search"
              placeholder="Search issues..."
              className="w-48 rounded border border-jira-gray-200 px-3 py-1 text-sm"
              disabled
            />
            {user && (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen((open) => !open)}
                  className="flex items-center gap-2 rounded px-1.5 py-1 text-sm text-jira-gray-700 hover:bg-jira-gray-100"
                >
                  <Avatar name={user.name} size="sm" />
                  <span>{user.name}</span>
                  <svg
                    className={`h-3.5 w-3.5 text-jira-gray-500 transition-transform ${menuOpen ? 'rotate-180' : ''}`}
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      fillRule="evenodd"
                      d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                      clipRule="evenodd"
                    />
                  </svg>
                </button>

                {menuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 z-20 mt-1 w-52 rounded border border-jira-gray-200 bg-jira-surface py-1 shadow-md"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      className="block w-full px-3 py-2 text-left text-sm text-jira-gray-700 hover:bg-jira-gray-100"
                      onClick={() => {
                        setMenuOpen(false);
                        navigate('/profile');
                      }}
                    >
                      Profile
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-sm text-jira-gray-700 hover:bg-jira-gray-100"
                      onClick={() => toggleTheme()}
                    >
                      <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
                      <span
                        className={`relative inline-flex h-4 w-7 shrink-0 rounded-full transition-colors ${
                          theme === 'dark' ? 'bg-jira-blue' : 'bg-jira-gray-200'
                        }`}
                        aria-hidden="true"
                      >
                        <span
                          className={`absolute top-0.5 h-3 w-3 rounded-full bg-[#ffffff] shadow transition-transform ${
                            theme === 'dark' ? 'left-3.5' : 'left-0.5'
                          }`}
                        />
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="block w-full px-3 py-2 text-left text-sm text-jira-gray-700 hover:bg-jira-gray-100"
                      onClick={() => {
                        setMenuOpen(false);
                        logout();
                      }}
                    >
                      Log out
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-auto bg-jira-gray-50">
          <Outlet />
        </main>
      </div>

      <CreateIssueModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        defaultProjectId={projectId}
      />
    </div>
  );
}
