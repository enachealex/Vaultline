export type Priority = 'low' | 'medium' | 'high' | 'critical';
export type ProjectRole = 'admin' | 'member' | 'viewer';
export type BoardType = 'kanban' | 'scrum';

export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string | null;
  isSystemAdmin: boolean;
}

export interface Project {
  id: string;
  key: string;
  name: string;
  description?: string | null;
  role?: ProjectRole;
  boards?: Board[];
  _count?: { issues: number };
}

export interface WorkflowStatus {
  id: string;
  name: string;
  order: number;
  isInitial: boolean;
}

export interface WorkflowTransition {
  id: string;
  fromStatusId: string;
  toStatusId: string;
  name?: string | null;
}

export interface Workflow {
  id: string;
  name: string;
  isDefault: boolean;
  statuses: WorkflowStatus[];
  transitions: WorkflowTransition[];
}

export interface IssueType {
  id: string;
  name: string;
  icon: string;
  isActive: boolean;
  workflow?: { id: string; name: string };
}

export interface CommentReactionGroup {
  emoji: string;
  count: number;
  reacted: boolean;
  users: Array<{ id: string; name: string }>;
}

export interface CommentReads {
  count: number;
  users: Array<{ id: string; name: string }>;
}

export interface Comment {
  id: string;
  body: string;
  createdAt: string;
  updatedAt?: string;
  user: User;
  reactions: CommentReactionGroup[];
  reads: CommentReads;
}

export const REACTION_EMOJIS = ['👍', '❤️', '😄', '🎉', '👀'] as const;

export interface Sprint {
  id: string;
  name: string;
  goal?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  isActive: boolean;
  _count?: { issues: number };
}

export interface Issue {
  id: string;
  key: string;
  projectId: string;
  summary: string;
  description: string;
  priority: Priority;
  statusId: string;
  issueTypeId: string;
  sprintId?: string | null;
  issueType: IssueType;
  status: WorkflowStatus;
  reporter: User;
  assignee?: User | null;
  comments: Comment[];
  sprint?: Sprint | null;
  createdAt: string;
  updatedAt: string;
}

export interface BoardColumn {
  id: string;
  name: string;
  order: number;
  statusId: string;
  status?: WorkflowStatus;
  issues?: Issue[];
}

export interface Board {
  id: string;
  name: string;
  type: BoardType;
  columns?: BoardColumn[];
  sprints?: Sprint[];
  activeSprint?: Sprint | null;
  backlogIssues?: Issue[];
}

export interface ProjectMember {
  id: string;
  role: ProjectRole;
  user: User;
}

export interface ProjectDetail extends Project {
  issueTypes: IssueType[];
  workflows: Workflow[];
  members: ProjectMember[];
}
