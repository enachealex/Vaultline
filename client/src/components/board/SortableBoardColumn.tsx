import { CSS } from '@dnd-kit/utilities';
import { useSortable } from '@dnd-kit/sortable';
import { BoardColumn as BoardColumnType, Issue } from '../../types';
import { BoardColumnComponent } from './BoardColumn';

export const columnSortableId = (columnId: string) => `column-${columnId}`;

interface SortableBoardColumnProps {
  column: BoardColumnType;
  isEditMode: boolean;
  onIssueClick: (issue: Issue) => void;
  onQuickCreate?: (statusId: string, summary: string) => void;
  onRename: (statusId: string, name: string) => void;
  dragDisabled?: boolean;
}

export function SortableBoardColumn({
  column,
  isEditMode,
  onIssueClick,
  onQuickCreate,
  onRename,
  dragDisabled,
}: SortableBoardColumnProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: columnSortableId(column.id),
    data: { type: 'column', column },
    disabled: !isEditMode || dragDisabled,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <BoardColumnComponent
        column={column}
        isEditMode={isEditMode}
        onIssueClick={onIssueClick}
        onQuickCreate={isEditMode ? undefined : onQuickCreate}
        onRename={onRename}
        dragHandleProps={isEditMode ? { ...attributes, ...listeners } : undefined}
        issuesDraggable={!isEditMode}
      />
    </div>
  );
}
