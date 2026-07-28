import { useDraggable } from '@dnd-kit/core';
import { Issue } from '../../types';
import { Badge } from '../ui/Badge';
import { Avatar } from '../ui/Avatar';
import { IssueLink } from '../issues/IssueLink';

const typeIcons: Record<string, string> = {
  task: '✓',
  bug: '🐛',
  story: '📖',
  epic: '⚡',
};

interface IssueCardProps {
  issue: Issue;
  onClick: () => void;
  draggable?: boolean;
}

export function IssueCard({ issue, onClick, draggable = true }: IssueCardProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: issue.id,
    data: { type: 'issue', issue },
    disabled: !draggable,
  });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`, opacity: isDragging ? 0.5 : 1 }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...(draggable ? listeners : {})}
      {...(draggable ? attributes : {})}
      onClick={onClick}
      className={`rounded border border-jira-gray-200 bg-jira-surface p-3 shadow-sm transition hover:border-jira-blue ${draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
    >
      <div className="mb-1 flex items-center justify-between">
        <IssueLink
          issueKey={issue.key}
          className="text-xs font-medium text-jira-blue hover:underline"
        >
          {issue.key}
        </IssueLink>
        <span className="text-sm">{typeIcons[issue.issueType.icon] || '•'}</span>
      </div>
      <IssueLink
        issueKey={issue.key}
        className="mb-2 block text-sm text-jira-gray-900 hover:text-jira-blue hover:underline"
      >
        {issue.summary}
      </IssueLink>
      <div className="flex items-center justify-between">
        <Badge variant={issue.priority}>{issue.priority}</Badge>
        {issue.assignee && <Avatar name={issue.assignee.name} size="sm" />}
      </div>
    </div>
  );
}
