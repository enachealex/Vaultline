export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  const initials = name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const sizeClass = size === 'sm' ? 'h-6 w-6 text-xs' : 'h-8 w-8 text-sm';
  return (
    <div
      className={`inline-flex items-center justify-center rounded-full bg-jira-blue text-white font-medium ${sizeClass}`}
      title={name}
    >
      {initials}
    </div>
  );
}
