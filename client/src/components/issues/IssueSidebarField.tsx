import { ReactNode } from 'react';

interface IssueSidebarFieldProps {
  label: string;
  children: ReactNode;
  className?: string;
}

export function IssueSidebarField({ label, children, className = '' }: IssueSidebarFieldProps) {
  return (
    <div className={`border-b border-jira-gray-200 py-3 ${className}`}>
      <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-jira-gray-500">{label}</div>
      <div className="text-sm text-jira-gray-900">{children}</div>
    </div>
  );
}
