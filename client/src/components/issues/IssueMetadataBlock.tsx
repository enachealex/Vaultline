import { Issue, Priority } from '../../types';
import { Badge } from '../ui/Badge';
import { Select } from '../ui/Input';

interface WorkflowStatus {
  id: string;
  name: string;
}

interface IssueMetadataBlockProps {
  issue: Issue;
  statuses: WorkflowStatus[];
  isEditMode: boolean;
  onStatusChange: (statusId: string) => void;
  onPriorityChange: (priority: Priority) => void;
}

export function IssueMetadataBlock({
  issue,
  statuses,
  isEditMode,
  onStatusChange,
  onPriorityChange,
}: IssueMetadataBlockProps) {
  const statusName = statuses.find((s) => s.id === issue.statusId)?.name ?? issue.status.name;

  return (
    <div className="mb-6">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-jira-gray-500">Status</div>
      {isEditMode ? (
        <Select
          value={issue.statusId}
          onChange={(e) => onStatusChange(e.target.value)}
          className="mb-3 max-w-xs font-medium"
        >
          {statuses.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      ) : (
        <div className="mb-3 inline-flex">
          <span className="rounded bg-jira-blue-light px-3 py-1 text-sm font-semibold text-jira-blue">
            {statusName}
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-jira-gray-500">Priority</span>
          {isEditMode ? (
            <Select
              value={issue.priority}
              onChange={(e) => onPriorityChange(e.target.value as Priority)}
              className="w-32"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </Select>
          ) : (
            <Badge variant={issue.priority}>{issue.priority}</Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-jira-gray-500">Type</span>
          <span className="rounded bg-jira-gray-100 px-2 py-0.5 text-xs font-medium text-jira-gray-700">
            {issue.issueType.name}
          </span>
        </div>
      </div>
    </div>
  );
}
