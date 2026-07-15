import { Issue } from '../../types';
import { Avatar } from '../ui/Avatar';
import { Select } from '../ui/Input';
import { IssueSidebarField } from './IssueSidebarField';

interface Member {
  id: string;
  name: string;
}

interface IssueSidebarProps {
  issue: Issue;
  isEditMode: boolean;
  members?: Member[];
  onAssigneeChange?: (assigneeId: string | null) => void;
}

export function IssueSidebar({ issue, isEditMode, members = [], onAssigneeChange }: IssueSidebarProps) {
  return (
    <aside className="w-72 shrink-0 border-l border-jira-gray-200 bg-jira-gray-50 px-4">
      <IssueSidebarField label="Assignee">
        {isEditMode && onAssigneeChange ? (
          <Select
            value={issue.assignee?.id ?? ''}
            onChange={(e) => onAssigneeChange(e.target.value || null)}
          >
            <option value="">Unassigned</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        ) : issue.assignee ? (
          <div className="flex items-center gap-2">
            <Avatar name={issue.assignee.name} size="sm" />
            <span>{issue.assignee.name}</span>
          </div>
        ) : (
          <span className="text-jira-gray-500">Unassigned</span>
        )}
      </IssueSidebarField>

      <IssueSidebarField label="Reporter">
        <div className="flex items-center gap-2">
          <Avatar name={issue.reporter.name} size="sm" />
          <span>{issue.reporter.name}</span>
        </div>
      </IssueSidebarField>

      {issue.sprint && (
        <IssueSidebarField label="Sprint">
          <span>{issue.sprint.name}</span>
        </IssueSidebarField>
      )}

      <IssueSidebarField label="Updated">
        <span className="text-jira-gray-700">{new Date(issue.updatedAt).toLocaleString()}</span>
      </IssueSidebarField>

      <IssueSidebarField label="Created">
        <span className="text-jira-gray-700">{new Date(issue.createdAt).toLocaleString()}</span>
      </IssueSidebarField>
    </aside>
  );
}
