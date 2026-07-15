const priorityColors: Record<string, string> = {
  low: 'bg-jira-gray-100 text-jira-gray-700',
  medium: 'bg-blue-100 text-blue-800',
  high: 'bg-orange-100 text-orange-800',
  critical: 'bg-red-100 text-red-800',
};

export function Badge({ children, variant = 'default' }: { children: React.ReactNode; variant?: string }) {
  const color = priorityColors[variant] || 'bg-jira-gray-100 text-jira-gray-700';
  return (
    <span className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium uppercase ${color}`}>
      {children}
    </span>
  );
}
