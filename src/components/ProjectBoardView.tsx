import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Plus,
  Settings2,
  Trash2,
  Zap,
  ChevronLeft,
  ChevronRight,
  Search,
  StickyNote,
  FolderOpen,
  Sparkles,
  Check,
  GripVertical,
} from 'lucide-react';
import {
  ButtonVariant,
  ConfiguredAction,
  Project,
  ProjectActionButton,
  TodoCard,
  TodoColumnId,
} from '../types/project';
import { ActionIcon } from './ActionIcon';
import { AutoResizeTextarea } from './AutoResizeTextarea';

interface ProjectBoardViewProps {
  project: Project;
  onBack: () => void;
  onUpdateProject: (updated: Project) => void;
  onEditProject: (project: Project) => void;
  onRunPrimaryActions: (project: Project) => void;
  onRunButtonAction: (btn: ProjectActionButton, project: Project) => void;
  onRunSingleAction: (action: ConfiguredAction, project: Project) => void;
}

const COLUMNS: { id: TodoColumnId; accentClass: string; dotClass: string }[] = [
  {
    id: 'todo',
    accentClass: 'border-t-amber-500',
    dotClass: 'bg-amber-500',
  },
  {
    id: 'in_progress',
    accentClass: 'border-t-indigo-500',
    dotClass: 'bg-indigo-500',
  },
  {
    id: 'done',
    accentClass: 'border-t-emerald-500',
    dotClass: 'bg-emerald-500',
  },
];

const BUTTON_VARIANT_STYLES: Record<ButtonVariant, string> = {
  primary:
    'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-500 shadow-sm',
  emerald:
    'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500 shadow-sm',
  amber:
    'bg-amber-500 hover:bg-amber-400 text-white border-amber-400 shadow-sm',
  violet:
    'bg-violet-600 hover:bg-violet-500 text-white border-violet-500 shadow-sm',
  secondary:
    'bg-white hover:bg-slate-100 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 border-slate-200 dark:border-zinc-700',
};

function moveAndReorderTodo(
  todos: TodoCard[],
  cardId: string,
  targetColumn: TodoColumnId,
  targetVisibleCardIds: string[],
  insertBeforeIndex: number
): TodoCard[] {
  const card = todos.find((td) => td.id === cardId);
  if (!card) return todos;

  const updatedCard: TodoCard = {
    ...card,
    column: targetColumn,
    completed: targetColumn === 'done',
  };

  const remaining = todos.filter((td) => td.id !== cardId);
  const targetIds = targetVisibleCardIds.filter((id) => id !== cardId);

  if (targetIds.length === 0) {
    return [...remaining, updatedCard];
  }

  let insertAt: number;
  if (insertBeforeIndex <= 0) {
    const firstIdx = remaining.findIndex((td) => td.id === targetIds[0]);
    insertAt = firstIdx === -1 ? remaining.length : firstIdx;
  } else if (insertBeforeIndex >= targetIds.length) {
    const lastIdx = remaining.findIndex(
      (td) => td.id === targetIds[targetIds.length - 1]
    );
    insertAt = lastIdx === -1 ? remaining.length : lastIdx + 1;
  } else {
    const refIdx = remaining.findIndex(
      (td) => td.id === targetIds[insertBeforeIndex]
    );
    insertAt = refIdx === -1 ? remaining.length : refIdx;
  }

  const next = [...remaining];
  next.splice(insertAt, 0, updatedCard);
  return next;
}

interface DragState {
  cardId: string;
  pointerId: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  active: boolean;
  sourceColumn: TodoColumnId;
  sourceIndex: number;
}

const DropIndicatorLine: React.FC = () => (
  <div
    aria-hidden="true"
    className="h-0.5 rounded-full bg-indigo-500 relative my-1 pointer-events-none"
  >
    <span className="absolute -left-1 -top-[3px] w-2 h-2 rounded-full bg-indigo-500" />
    <span className="absolute -right-1 -top-[3px] w-2 h-2 rounded-full bg-indigo-500" />
  </div>
);

export const ProjectBoardView: React.FC<ProjectBoardViewProps> = ({
  project,
  onBack,
  onUpdateProject,
  onEditProject,
  onRunPrimaryActions,
  onRunButtonAction,
  onRunSingleAction,
}) => {
  const { t } = useTranslation();
  const [cardFilter, setCardFilter] = useState('');
  const [addingToColumn, setAddingToColumn] = useState<TodoColumnId | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    column: TodoColumnId;
    index: number;
  } | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const columnRefs = useRef<Record<TodoColumnId, HTMLDivElement | null>>({
    todo: null,
    in_progress: null,
    done: null,
  });
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const handleRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const dragStateRef = useRef<DragState | null>(null);
  const dropTargetRef = useRef<{ column: TodoColumnId; index: number } | null>(
    null
  );
  dragStateRef.current = dragState;
  dropTargetRef.current = dropTarget;

  const totalTodos = project.todos.length;
  const completedTodos = project.todos.filter((td) => td.completed).length;
  const percent = totalTodos > 0 ? Math.round((completedTodos / totalTodos) * 100) : 0;

  const handleAddCard = (column: TodoColumnId) => {
    const trimmedTitle = newTitle.trim();
    if (!trimmedTitle) return;

    const newCard: TodoCard = {
      id: `todo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: trimmedTitle,
      description: newDesc.trim(),
      completed: column === 'done',
      column,
      createdAt: new Date().toISOString(),
    };

    onUpdateProject({
      ...project,
      todos: [newCard, ...project.todos],
      updatedAt: new Date().toISOString(),
    });

    setNewTitle('');
    setNewDesc('');
  };

  const handleToggleCompleted = (cardId: string) => {
    const updatedTodos = project.todos.map((td) => {
      if (td.id !== cardId) return td;
      const nextCompleted = !td.completed;
      return {
        ...td,
        completed: nextCompleted,
        column: nextCompleted
          ? ('done' as TodoColumnId)
          : td.column === 'done'
            ? ('todo' as TodoColumnId)
            : td.column,
      };
    });

    onUpdateProject({
      ...project,
      todos: updatedTodos,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleUpdateCardField = (
    cardId: string,
    field: 'title' | 'description',
    value: string
  ) => {
    const updatedTodos = project.todos.map((td) =>
      td.id === cardId ? { ...td, [field]: value } : td
    );
    onUpdateProject({
      ...project,
      todos: updatedTodos,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleMoveCardColumn = (cardId: string, targetColumn: TodoColumnId) => {
    const updatedTodos = project.todos.map((td) => {
      if (td.id !== cardId) return td;
      return {
        ...td,
        column: targetColumn,
        completed: targetColumn === 'done' ? true : false,
      };
    });
    onUpdateProject({
      ...project,
      todos: updatedTodos,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleDeleteCard = (cardId: string) => {
    onUpdateProject({
      ...project,
      todos: project.todos.filter((td) => td.id !== cardId),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleNotesChange = (notes: string) => {
    onUpdateProject({
      ...project,
      notes,
      updatedAt: new Date().toISOString(),
    });
  };

  const filteredTodos = project.todos.filter((td) => {
    if (!cardFilter.trim()) return true;
    const q = cardFilter.toLowerCase();
    return (
      td.title.toLowerCase().includes(q) ||
      td.description.toLowerCase().includes(q)
    );
  });

  const filteredTodosRef = useRef(filteredTodos);
  filteredTodosRef.current = filteredTodos;
  const projectRef = useRef(project);
  projectRef.current = project;

  useEffect(() => {
    if (!dragState) return;

    const cleanupDrag = () => {
      document.documentElement.classList.remove('dragging-card');
      setDragState(null);
      setDropTarget(null);
    };

    const resolveDropTarget = (
      clientX: number,
      clientY: number,
      currentDrag: DragState
    ): { column: TodoColumnId; index: number } | null => {
      let targetCol: TodoColumnId | null = null;
      let nearestCol: TodoColumnId | null = null;
      let nearestDist = Infinity;

      for (const col of COLUMNS) {
        const el = columnRefs.current[col.id];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top - 48 &&
          clientY <= rect.bottom + 96
        ) {
          targetCol = col.id;
          break;
        }
        if (clientY >= rect.top - 48 && clientY <= rect.bottom + 96) {
          const dist =
            clientX < rect.left
              ? rect.left - clientX
              : clientX > rect.right
                ? clientX - rect.right
                : 0;
          if (dist < nearestDist && dist < 48) {
            nearestDist = dist;
            nearestCol = col.id;
          }
        }
      }

      const resolvedCol = targetCol ?? nearestCol;
      if (!resolvedCol) return null;

      const colCards = filteredTodosRef.current.filter(
        (td) => td.column === resolvedCol && td.id !== currentDrag.cardId
      );

      let insertIndex = colCards.length;
      for (let i = 0; i < colCards.length; i++) {
        const cardEl = cardRefs.current[colCards[i].id];
        if (!cardEl) continue;
        const rect = cardEl.getBoundingClientRect();
        const midpoint = rect.top + rect.height / 2;
        if (clientY < midpoint) {
          insertIndex = i;
          break;
        }
      }

      if (
        resolvedCol === currentDrag.sourceColumn &&
        insertIndex === currentDrag.sourceIndex
      ) {
        return null;
      }

      return { column: resolvedCol, index: insertIndex };
    };

    const handlePointerMove = (e: PointerEvent) => {
      const current = dragStateRef.current;
      if (!current || e.pointerId !== current.pointerId) return;

      const dx = e.clientX - current.startX;
      const dy = e.clientY - current.startY;
      const isActive = current.active || Math.hypot(dx, dy) >= 4;

      if (!isActive) return;

      if (!current.active) {
        document.documentElement.classList.add('dragging-card');
      }

      const nextDrag: DragState = {
        ...current,
        dx,
        dy,
        active: true,
      };
      setDragState(nextDrag);
      setDropTarget(resolveDropTarget(e.clientX, e.clientY, nextDrag));
    };

    const handlePointerEnd = (e: PointerEvent) => {
      const current = dragStateRef.current;
      if (!current || e.pointerId !== current.pointerId) return;

      const target = dropTargetRef.current;
      if (e.type === 'pointerup' && current.active && target) {
        const currentProj = projectRef.current;
        const targetVisibleIds = filteredTodosRef.current
          .filter((td) => td.column === target.column)
          .map((td) => td.id);
        const nextTodos = moveAndReorderTodo(
          currentProj.todos,
          current.cardId,
          target.column,
          targetVisibleIds,
          target.index
        );
        onUpdateProject({
          ...currentProj,
          todos: nextTodos,
          updatedAt: new Date().toISOString(),
        });
        const movedCard = currentProj.todos.find(
          (td) => td.id === current.cardId
        );
        if (movedCard) {
          setAnnouncement(
            t('board.movedCardAnnouncement', {
              title: movedCard.title || 'card',
              column: t(`board.columns.${target.column}`),
              position: target.index + 1,
            })
          );
        }
      }

      cleanupDrag();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cleanupDrag();
      }
    };

    document.addEventListener('pointermove', handlePointerMove);
    document.addEventListener('pointerup', handlePointerEnd);
    document.addEventListener('pointercancel', handlePointerEnd);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerup', handlePointerEnd);
      document.removeEventListener('pointercancel', handlePointerEnd);
      document.removeEventListener('keydown', handleKeyDown);
      document.documentElement.classList.remove('dragging-card');
    };
  }, [Boolean(dragState), onUpdateProject, t]);

  const handleDragHandleKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    card: TodoCard,
    colIdx: number,
    cardIdx: number,
    columnCards: TodoCard[]
  ) => {
    let targetCol: TodoColumnId = COLUMNS[colIdx].id;
    let insertIndex = cardIdx;
    let targetVisibleIds = columnCards.map((c) => c.id);

    if (e.key === 'ArrowUp') {
      if (cardIdx === 0) return;
      e.preventDefault();
      insertIndex = cardIdx - 1;
    } else if (e.key === 'ArrowDown') {
      if (cardIdx >= columnCards.length - 1) return;
      e.preventDefault();
      insertIndex = cardIdx + 1;
    } else if (e.key === 'ArrowLeft') {
      if (colIdx === 0) return;
      e.preventDefault();
      targetCol = COLUMNS[colIdx - 1].id;
      targetVisibleIds = filteredTodos
        .filter((td) => td.column === targetCol)
        .map((td) => td.id);
      insertIndex = targetVisibleIds.length;
    } else if (e.key === 'ArrowRight') {
      if (colIdx >= COLUMNS.length - 1) return;
      e.preventDefault();
      targetCol = COLUMNS[colIdx + 1].id;
      targetVisibleIds = filteredTodos
        .filter((td) => td.column === targetCol)
        .map((td) => td.id);
      insertIndex = targetVisibleIds.length;
    } else {
      return;
    }

    const nextTodos = moveAndReorderTodo(
      project.todos,
      card.id,
      targetCol,
      targetVisibleIds,
      insertIndex
    );
    onUpdateProject({
      ...project,
      todos: nextTodos,
      updatedAt: new Date().toISOString(),
    });
    setAnnouncement(
      t('board.movedCardAnnouncement', {
        title: card.title || 'card',
        column: t(`board.columns.${targetCol}`),
        position: insertIndex + 1,
      })
    );
    requestAnimationFrame(() => {
      cardRefs.current[card.id]?.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
      });
      handleRefs.current[card.id]?.focus({ preventScroll: true });
    });
  };

  return (
    <div className="space-y-5 pb-12">
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
      {/* Top Project Header Card */}
      <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 p-4 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <button
              type="button"
              onClick={onBack}
              className="mt-0.5 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t('board.backToHub')}</span>
            </button>

            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {project.name}
                </h1>
                {project.category && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                    {project.category}
                  </span>
                )}
              </div>
              {project.tagline && (
                <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
                  {project.tagline}
                </p>
              )}
              {project.rootDirectory && (
                <p className="text-xs font-mono text-slate-400 dark:text-zinc-500 mt-1">
                  {project.rootDirectory}
                </p>
              )}
            </div>
          </div>

          {/* Right Controls: Launch Primary Actions & Configure */}
          <div className="flex items-center flex-wrap gap-2">
            {project.primaryClickActions.length > 0 && (
              <button
                type="button"
                onClick={() => onRunPrimaryActions(project)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-sm transition-colors"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>
                  {t('board.runCardClickActions', {
                    count: project.primaryClickActions.length,
                  })}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onEditProject(project)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{t('board.configureProject')}</span>
            </button>
          </div>
        </div>

        {/* Project Quick Action Buttons Bar + Overall Task Progress */}
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-zinc-800/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center flex-wrap gap-2">
            {project.buttons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => onRunButtonAction(btn, project)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all active:scale-95 ${
                  BUTTON_VARIANT_STYLES[btn.variant || 'secondary']
                }`}
              >
                <ActionIcon
                  name={btn.icon}
                  fallbackType={btn.action.type}
                  className="w-3.5 h-3.5"
                />
                <span>{btn.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 min-w-[240px]">
            <div className="flex-1">
              <div className="flex justify-between text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
                <span>
                  {t('board.progressSummary', {
                    completed: completedTodos,
                    total: totalTodos,
                    percent,
                  })}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    percent === 100
                      ? 'bg-emerald-500'
                      : 'bg-gradient-to-r from-indigo-500 to-violet-500'
                  }`}
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar for To-Do Cards */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={cardFilter}
            onChange={(e) => setCardFilter(e.target.value)}
            placeholder={t('board.filterCardsPlaceholder')}
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 text-xs text-slate-800 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />
        </div>
      </div>

      {/* Trello-Style 3-Column Card Board */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start">
        {COLUMNS.map((col, colIdx) => {
          const columnCards = filteredTodos.filter((td) => td.column === col.id);
          const isAddingHere = addingToColumn === col.id;
          const isDropColumn = dropTarget?.column === col.id;
          const nonDraggedCards =
            dragState?.active
              ? columnCards.filter((c) => c.id !== dragState.cardId)
              : columnCards;

          return (
            <div
              key={col.id}
              ref={(el) => {
                columnRefs.current[col.id] = el;
              }}
              className={`rounded-2xl bg-slate-100/80 dark:bg-zinc-900/60 border border-slate-200/80 dark:border-zinc-800/90 border-t-4 ${
                col.accentClass
              } p-3.5 transition-colors ${
                isDropColumn
                  ? 'ring-2 ring-indigo-500/40 bg-indigo-50/40 dark:bg-indigo-950/20'
                  : ''
              }`}
            >
              {/* Column Header */}
              <div className="flex items-center justify-between mb-3 px-1">
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${col.dotClass}`} />
                  <h2 className="text-sm font-bold text-slate-800 dark:text-zinc-100">
                    {t(`board.columns.${col.id}`)}
                  </h2>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 border border-slate-200/60 dark:border-zinc-700">
                    {columnCards.length}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setAddingToColumn(isAddingHere ? null : col.id);
                    setNewTitle('');
                    setNewDesc('');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('board.addCard')}</span>
                </button>
              </div>

              {/* Inline Add Card Form */}
              {isAddingHere && (
                <div className="mb-3 p-3 rounded-xl bg-white dark:bg-zinc-900 border border-indigo-500/40 shadow-sm space-y-2">
                  <AutoResizeTextarea
                    autoFocus
                    rows={1}
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleAddCard(col.id);
                      }
                    }}
                    placeholder={t('board.newCardTitlePlaceholder')}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700 text-xs font-semibold leading-snug text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                  <AutoResizeTextarea
                    rows={2}
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                        e.preventDefault();
                        handleAddCard(col.id);
                      }
                    }}
                    placeholder={t('board.newCardDescPlaceholder')}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700 text-xs leading-relaxed text-slate-700 dark:text-zinc-300 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setAddingToColumn(null)}
                      className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800"
                    >
                      {t('board.cancel')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddCard(col.id)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-sm"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t('board.saveCard')}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Cards Stack */}
              <div className="space-y-2.5 min-h-[120px]">
                {columnCards.length === 0 ? (
                  <>
                    {isDropColumn && <DropIndicatorLine />}
                    <div className="rounded-xl border border-dashed border-slate-300/80 dark:border-zinc-800 p-6 text-center">
                      <p className="text-xs font-medium text-slate-400 dark:text-zinc-500">
                        {t('board.emptyColumn')}
                      </p>
                      <p className="text-[11px] text-slate-400/80 dark:text-zinc-600 mt-0.5">
                        {t('board.emptyColumnHint')}
                      </p>
                    </div>
                  </>
                ) : (
                  columnCards.map((card, cardIdx) => {
                    const isBeingDragged =
                      Boolean(dragState?.active) &&
                      dragState?.cardId === card.id;
                    const nonDraggedIdx = nonDraggedCards.findIndex(
                      (c) => c.id === card.id
                    );
                    const showDropBefore =
                      isDropColumn &&
                      nonDraggedIdx !== -1 &&
                      dropTarget?.index === nonDraggedIdx;
                    const showDropAtEnd =
                      isDropColumn &&
                      cardIdx === columnCards.length - 1 &&
                      dropTarget?.index === nonDraggedCards.length;

                    return (
                      <React.Fragment key={card.id}>
                        {showDropBefore && <DropIndicatorLine />}
                        <div
                          ref={(el) => {
                            cardRefs.current[card.id] = el;
                          }}
                          style={
                            isBeingDragged && dragState
                              ? {
                                  transform: `translate3d(${dragState.dx}px, ${dragState.dy}px, 0) scale(1.02)`,
                                  zIndex: 50,
                                  position: 'relative',
                                  pointerEvents: 'none',
                                }
                              : undefined
                          }
                          className={`group rounded-xl bg-white dark:bg-zinc-900 border p-3.5 shadow-sm transition-[border-color,box-shadow,background-color] duration-150 ${
                            isBeingDragged
                              ? 'shadow-xl ring-2 ring-indigo-500/50 border-indigo-500/60'
                              : card.completed
                                ? 'hover:shadow-md border-emerald-500/30 dark:border-emerald-500/25 bg-emerald-50/20 dark:bg-emerald-950/10'
                                : 'hover:shadow-md border-slate-200/90 dark:border-zinc-800 hover:border-indigo-500/40'
                          }`}
                        >
                          {/* Top Row: Drag Handle + Checkbox + Direct Editable Title */}
                          <div className="flex items-start gap-2">
                            <button
                              ref={(el) => {
                                handleRefs.current[card.id] = el;
                              }}
                              type="button"
                              onPointerDown={(e) => {
                                if (e.button !== 0 || dragStateRef.current) return;
                                try {
                                  e.currentTarget.setPointerCapture(e.pointerId);
                                } catch {
                                  // Ignore if capture is unavailable
                                }
                                setDragState({
                                  cardId: card.id,
                                  pointerId: e.pointerId,
                                  startX: e.clientX,
                                  startY: e.clientY,
                                  dx: 0,
                                  dy: 0,
                                  active: false,
                                  sourceColumn: col.id,
                                  sourceIndex: cardIdx,
                                });
                              }}
                              onKeyDown={(e) =>
                                handleDragHandleKeyDown(
                                  e,
                                  card,
                                  colIdx,
                                  cardIdx,
                                  columnCards
                                )
                              }
                              aria-label={t('board.dragCard', {
                                title: card.title || 'card',
                              })}
                              className="drag-handle mt-0.5 -ml-1 p-0.5 rounded text-slate-300 hover:text-slate-500 dark:text-zinc-600 dark:hover:text-zinc-300 cursor-grab active:cursor-grabbing shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                            >
                              <GripVertical className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleCompleted(card.id)}
                              title={
                                card.completed
                                  ? t('board.markIncomplete')
                                  : t('board.markCompleted')
                              }
                              className={`mt-0.5 shrink-0 transition-transform active:scale-90 ${
                                card.completed
                                  ? 'text-emerald-500 hover:text-emerald-600'
                                  : 'text-slate-400 hover:text-indigo-500 dark:text-zinc-500 dark:hover:text-indigo-400'
                              }`}
                            >
                              {card.completed ? (
                                <CheckCircle2 className="w-4 h-4" />
                              ) : (
                                <Circle className="w-4 h-4" />
                              )}
                            </button>

                            <AutoResizeTextarea
                              rows={1}
                              value={card.title}
                              onChange={(e) =>
                                handleUpdateCardField(
                                  card.id,
                                  'title',
                                  e.target.value
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  (e.target as HTMLTextAreaElement).blur();
                                }
                              }}
                              placeholder={t('board.editCardTitlePlaceholder')}
                              className={`w-full min-w-0 bg-transparent text-sm font-semibold leading-snug focus:outline-none focus:bg-slate-50 dark:focus:bg-zinc-800/70 rounded px-1 -mx-1 transition-colors ${
                                card.completed
                                  ? 'line-through text-slate-400 dark:text-zinc-500'
                                  : 'text-slate-800 dark:text-zinc-100'
                              }`}
                            />
                          </div>

                          {/* Direct Editable Description */}
                          <div className="mt-1 pl-10">
                            <AutoResizeTextarea
                              rows={1}
                              value={card.description}
                              onChange={(e) =>
                                handleUpdateCardField(
                                  card.id,
                                  'description',
                                  e.target.value
                                )
                              }
                              placeholder={t('board.editCardDescPlaceholder')}
                              className={`w-full min-w-0 bg-transparent text-xs leading-relaxed focus:outline-none focus:bg-slate-50 dark:focus:bg-zinc-800/70 rounded px-1.5 py-1 -mx-1.5 transition-colors ${
                                card.completed
                                  ? 'text-slate-400 dark:text-zinc-500'
                                  : 'text-slate-600 dark:text-zinc-400 placeholder:text-slate-300 dark:placeholder:text-zinc-600'
                              }`}
                            />
                          </div>

                          {/* Card Footer: Column Move & Delete */}
                          <div className="mt-2 pt-2 border-t border-slate-100 dark:border-zinc-800/70 flex items-center justify-between opacity-70 group-hover:opacity-100 transition-opacity">
                            <div className="flex items-center gap-1">
                              {colIdx > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleMoveCardColumn(
                                      card.id,
                                      COLUMNS[colIdx - 1].id
                                    )
                                  }
                                  title={t('board.moveLeft')}
                                  className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400"
                                >
                                  <ChevronLeft className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {colIdx < COLUMNS.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleMoveCardColumn(
                                      card.id,
                                      COLUMNS[colIdx + 1].id
                                    )
                                  }
                                  title={t('board.moveRight')}
                                  className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400"
                                >
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDeleteCard(card.id)}
                              title={t('board.deleteCard')}
                              className="p-1 rounded-md hover:bg-rose-500/10 text-slate-400 hover:text-rose-500 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        {showDropAtEnd && <DropIndicatorLine />}
                      </React.Fragment>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Overview: Project Notes & Grouped Resources */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2">
        {/* Project Notes / Scratchpad */}
        <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 p-5 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <StickyNote className="w-4 h-4 text-amber-500" />
              <h3 className="text-sm font-bold text-slate-800 dark:text-zinc-100">
                {t('board.notesSection.title')}
              </h3>
            </div>
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
              {t('board.notesSection.savedIndicator')}
            </span>
          </div>
          <textarea
            rows={6}
            value={project.notes}
            onChange={(e) => handleNotesChange(e.target.value)}
            placeholder={t('board.notesSection.placeholder')}
            className="w-full flex-1 p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-950/60 border border-slate-200/80 dark:border-zinc-800 text-xs font-mono leading-relaxed text-slate-800 dark:text-zinc-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 resize-y"
          />
        </div>

        {/* Grouped Directories, Actions & Links */}
        <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 p-5 shadow-sm space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-zinc-100">
              {t('board.resourcesSection.title')}
            </h3>
          </div>

          {project.rootDirectory && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-950/60 border border-slate-200/70 dark:border-zinc-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  {t('board.resourcesSection.rootDirLabel')}
                </div>
                <div className="text-xs font-mono text-slate-700 dark:text-zinc-300 truncate mt-0.5">
                  {project.rootDirectory}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onRunSingleAction(
                      {
                        id: 'quick-root-finder',
                        type: 'open_folder',
                        target: project.rootDirectory,
                      },
                      project
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:border-indigo-500"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>{t('board.resourcesSection.openInFinder')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onRunSingleAction(
                      {
                        id: 'quick-root-ide',
                        type: 'open_ide',
                        target: project.rootDirectory,
                        appName: 'Antigravity',
                      },
                      project
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-500"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{t('board.resourcesSection.openInAntigravity')}</span>
                </button>
              </div>
            </div>
          )}

          {/* Primary Click Sequence Summary */}
          <div>
            <div className="text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-2">
              {t('board.resourcesSection.primaryClickSequence')}
            </div>
            <div className="space-y-1.5">
              {project.primaryClickActions.map((act, idx) => (
                <div
                  key={act.id}
                  onClick={() => onRunSingleAction(act, project)}
                  className="p-2.5 rounded-xl bg-slate-50 hover:bg-indigo-50/50 dark:bg-zinc-950/50 dark:hover:bg-zinc-800/70 border border-slate-200/60 dark:border-zinc-800 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[11px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <ActionIcon
                      fallbackType={act.type}
                      className="w-3.5 h-3.5 text-slate-500 shrink-0"
                    />
                    <span className="text-xs font-medium text-slate-800 dark:text-zinc-200 truncate">
                      {t(`actionTypes.${act.type}`)}
                    </span>
                  </div>
                  <span className="text-xs font-mono text-slate-400 dark:text-zinc-500 truncate max-w-[220px]">
                    {act.target || project.rootDirectory}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
