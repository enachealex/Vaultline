import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
} from '@dnd-kit/sortable';
import { api } from '../lib/api';
import { Board, BoardColumn, Issue, Project, ProjectDetail } from '../types';
import { AddColumnGhost } from '../components/board/AddColumnGhost';
import { columnSortableId, SortableBoardColumn } from '../components/board/SortableBoardColumn';
import { IssueCard } from '../components/board/IssueCard';
import { IssueDetailDrawer } from '../components/issues/IssueDetailDrawer';
import { CreateIssueModal } from '../components/issues/CreateIssueModal';
import { IssueLink } from '../components/issues/IssueLink';
import { Button } from '../components/ui/Button';
import { Input, Label } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';

type ColumnPayload = { statusId: string; name: string; order: number };

function toColumnPayload(columns: BoardColumn[]): ColumnPayload[] {
  return columns.map((col, index) => ({
    statusId: col.statusId,
    name: col.name,
    order: index,
  }));
}

export function BoardPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const queryClient = useQueryClient();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [activeIssue, setActiveIssue] = useState<Issue | null>(null);
  const [sprintModalOpen, setSprintModalOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [sprintName, setSprintName] = useState('');
  const [isEditMode, setIsEditMode] = useState(false);

  const { data: projectsData } = useQuery({
    queryKey: ['projects'],
    queryFn: () => api<{ projects: Project[] }>('/api/projects'),
  });

  const project = projectsData?.projects.find((p) => p.id === projectId);
  const boardId = project?.boards?.[0]?.id;

  const { data: projectDetail } = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api<{ project: ProjectDetail }>(`/api/projects/${projectId}`),
    enabled: !!projectId,
  });

  const { data: boardData, isLoading } = useQuery({
    queryKey: ['board', projectId, boardId],
    queryFn: () => api<{ board: Board }>(`/api/projects/${projectId}/boards/${boardId}`),
    enabled: !!projectId && !!boardId,
  });

  const board = boardData?.board;
  const defaultIssueType = projectDetail?.project.issueTypes[0];

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  const moveMutation = useMutation({
    mutationFn: ({ issueKey, statusId }: { issueKey: string; statusId: string }) =>
      api(`/api/issues/${issueKey}`, { method: 'PATCH', body: JSON.stringify({ statusId }) }),
    onMutate: async ({ issueKey, statusId }) => {
      await queryClient.cancelQueries({ queryKey: ['board', projectId, boardId] });
      const previous = queryClient.getQueryData(['board', projectId, boardId]);
      queryClient.setQueryData(['board', projectId, boardId], (old: { board: Board } | undefined) => {
        if (!old) return old;
        const updatedColumns = old.board.columns?.map((col) => ({
          ...col,
          issues: col.issues?.filter((i) => i.key !== issueKey) ?? [],
        }));
        const issue = old.board.columns?.flatMap((c) => c.issues ?? []).find((i) => i.key === issueKey);
        if (issue) {
          const targetCol = updatedColumns?.find((c) => c.statusId === statusId);
          if (targetCol) {
            targetCol.issues = [...(targetCol.issues ?? []), { ...issue, statusId }];
          }
        }
        return { board: { ...old.board, columns: updatedColumns } };
      });
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['board', projectId, boardId], context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['board', projectId, boardId] });
      queryClient.invalidateQueries({ queryKey: ['issues', projectId] });
    },
  });

  const createMutation = useMutation({
    mutationFn: (body: { summary: string; issueTypeId: string; statusId: string }) =>
      api<{ issue: Issue }>(`/api/projects/${projectId}/issues`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['board', projectId, boardId] });
      queryClient.invalidateQueries({ queryKey: ['issues', projectId] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
  });

  const sprintMutation = useMutation({
    mutationFn: (name: string) =>
      api(`/api/boards/${boardId}/sprints`, {
        method: 'POST',
        body: JSON.stringify({ name, isActive: true }),
      }),
    onSuccess: () => {
      setSprintModalOpen(false);
      setSprintName('');
      queryClient.invalidateQueries({ queryKey: ['board', projectId, boardId] });
    },
  });

  const moveToSprintMutation = useMutation({
    mutationFn: ({ sprintId, issueIds }: { sprintId: string; issueIds: string[] }) =>
      api(`/api/boards/${boardId}/sprints/${sprintId}/issues`, {
        method: 'POST',
        body: JSON.stringify({ issueIds }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['board', projectId, boardId] }),
  });

  const updateColumnsMutation = useMutation({
    mutationFn: (columns: ColumnPayload[]) =>
      api<{ columns: BoardColumn[] }>(`/api/boards/${boardId}/columns`, {
        method: 'PUT',
        body: JSON.stringify({ columns }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['board', projectId, boardId] });
    },
  });

  const addColumnMutation = useMutation({
    mutationFn: ({ name, order }: { name: string; order: number }) =>
      api<{ column: BoardColumn; columns: BoardColumn[] }>(`/api/boards/${boardId}/columns`, {
        method: 'POST',
        body: JSON.stringify({ name, order }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['board', projectId, boardId] });
    },
  });

  const persistColumns = (columns: BoardColumn[]) => {
    if (!boardId) return;
    updateColumnsMutation.mutate(toColumnPayload(columns));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    const dragType = active.data.current?.type as string | undefined;

    if (dragType === 'column') {
      setActiveIssue(null);
      if (!over || active.id === over.id || !board?.columns) return;

      const oldIndex = board.columns.findIndex((col) => columnSortableId(col.id) === active.id);
      const newIndex = board.columns.findIndex((col) => columnSortableId(col.id) === over.id);
      if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return;

      const reordered = arrayMove(board.columns, oldIndex, newIndex);
      queryClient.setQueryData(['board', projectId, boardId], (old: { board: Board } | undefined) => {
        if (!old) return old;
        return { board: { ...old.board, columns: reordered } };
      });
      persistColumns(reordered);
      return;
    }

    setActiveIssue(null);
    if (!over || active.id === over.id) return;

    const issue = active.data.current?.issue as Issue | undefined;
    const targetStatusId = over.id as string;
    if (!issue || issue.statusId === targetStatusId) return;

    moveMutation.mutate({ issueKey: issue.key, statusId: targetStatusId });
  };

  const handleColumnRename = (statusId: string, name: string) => {
    if (!board?.columns) return;
    const updated = board.columns.map((col) =>
      col.statusId === statusId ? { ...col, name } : col
    );
    queryClient.setQueryData(['board', projectId, boardId], (old: { board: Board } | undefined) => {
      if (!old) return old;
      return { board: { ...old.board, columns: updated } };
    });
    persistColumns(updated);
  };

  const handleAddColumn = (name: string) => {
    if (!board?.columns) return;
    addColumnMutation.mutate({ name, order: board.columns.length });
  };

  const handleQuickCreate = (statusId: string, summary: string) => {
    if (!defaultIssueType) return;
    createMutation.mutate({ summary, issueTypeId: defaultIssueType.id, statusId });
  };

  if (isLoading) return <div className="p-6 text-jira-gray-500">Loading board...</div>;
  if (!board) return <div className="p-6 text-jira-gray-500">No board found for this project.</div>;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-jira-gray-200 bg-white px-4 py-3">
        <div>
          <h1 className="text-lg font-semibold">{board.name}</h1>
          <p className="text-xs text-jira-gray-500 capitalize">{board.type} board</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => setCreateModalOpen(true)}>
            Create
          </Button>
          {board.type === 'kanban' && (
            <Button
              size="sm"
              variant={isEditMode ? 'primary' : 'secondary'}
              onClick={() => setIsEditMode((value) => !value)}
            >
              {isEditMode ? 'Done' : 'Edit'}
            </Button>
          )}
          {board.type === 'scrum' && (
            <>
              {board.activeSprint ? (
                <span className="text-sm text-jira-gray-700">Active: {board.activeSprint.name}</span>
              ) : (
                <Button size="sm" onClick={() => setSprintModalOpen(true)}>
                  Start sprint
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {board.type === 'scrum' && (
          <div className="w-64 shrink-0 overflow-y-auto border-r border-jira-gray-200 bg-white p-3">
            <h3 className="mb-2 text-xs font-semibold uppercase text-jira-gray-500">Backlog</h3>
            <div className="space-y-2">
              {(board.backlogIssues ?? []).map((issue) => (
                <div
                  key={issue.id}
                  className="rounded border border-jira-gray-200 bg-jira-gray-50 p-2 text-sm cursor-pointer hover:border-jira-blue"
                  onClick={() => setSelectedKey(issue.key)}
                >
                  <IssueLink issueKey={issue.key} className="text-xs text-jira-blue hover:underline">
                    {issue.key}
                  </IssueLink>
                  <IssueLink issueKey={issue.key} className="block hover:text-jira-blue hover:underline">
                    {issue.summary}
                  </IssueLink>
                  {board.activeSprint && (
                    <button
                      className="mt-1 text-xs text-jira-blue hover:underline"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveToSprintMutation.mutate({
                          sprintId: board.activeSprint!.id,
                          issueIds: [issue.id],
                        });
                      }}
                    >
                      Add to sprint
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={(e) => {
            if (e.active.data.current?.type === 'issue') {
              setActiveIssue(e.active.data.current.issue as Issue);
            }
          }}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={(board.columns ?? []).map((col) => columnSortableId(col.id))}
            strategy={horizontalListSortingStrategy}
          >
            <div className="flex flex-1 gap-4 overflow-x-auto p-4">
              {board.columns?.map((col) => (
                <SortableBoardColumn
                  key={col.id}
                  column={col}
                  isEditMode={isEditMode && board.type === 'kanban'}
                  onIssueClick={(issue) => setSelectedKey(issue.key)}
                  onQuickCreate={handleQuickCreate}
                  onRename={handleColumnRename}
                  dragDisabled={updateColumnsMutation.isPending}
                />
              ))}
              {isEditMode && board.type === 'kanban' && (
                <AddColumnGhost onAdd={handleAddColumn} isPending={addColumnMutation.isPending} />
              )}
            </div>
          </SortableContext>
          <DragOverlay>
            {activeIssue ? <IssueCard issue={activeIssue} onClick={() => {}} /> : null}
          </DragOverlay>
        </DndContext>
      </div>

      {projectId && (
        <>
          <IssueDetailDrawer
            issueKey={selectedKey}
            projectId={projectId}
            onClose={() => setSelectedKey(null)}
          />
          <CreateIssueModal
            open={createModalOpen}
            onClose={() => setCreateModalOpen(false)}
            projectId={projectId}
          />
        </>
      )}

      <Modal
        open={sprintModalOpen}
        onClose={() => setSprintModalOpen(false)}
        title="Create sprint"
        footer={
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" onClick={() => setSprintModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => sprintMutation.mutate(sprintName)}
              disabled={!sprintName || sprintMutation.isPending}
            >
              Create & activate
            </Button>
          </div>
        }
      >
        <Label htmlFor="sprint-name">Sprint name</Label>
        <Input
          id="sprint-name"
          value={sprintName}
          onChange={(e) => setSprintName(e.target.value)}
          placeholder="Sprint 1"
        />
      </Modal>
    </div>
  );
}
