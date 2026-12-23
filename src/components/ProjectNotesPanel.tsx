import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus, StickyNote, X } from 'lucide-react';
import { ProjectNoteTab } from '../types/project';

interface ProjectNotesPanelProps {
  projectId: string;
  notes: string;
  noteTabs?: ProjectNoteTab[];
  onChangeNoteTabs: (nextTabs: ProjectNoteTab[]) => void;
}

function getStorageKey(projectId: string): string {
  return `hubpro_active_note_tab_${projectId}`;
}

function readStoredActiveTabId(projectId: string): string | null {
  try {
    return sessionStorage.getItem(getStorageKey(projectId));
  } catch {
    return null;
  }
}

function writeStoredActiveTabId(projectId: string, tabId: string): void {
  try {
    sessionStorage.setItem(getStorageKey(projectId), tabId);
  } catch {
    // Ignore storage errors
  }
}

export const ProjectNotesPanel: React.FC<ProjectNotesPanelProps> = ({
  projectId,
  notes,
  noteTabs,
  onChangeNoteTabs,
}) => {
  const { t } = useTranslation();
  const idPrefix = useId();

  const tabs = useMemo<ProjectNoteTab[]>(() => {
    if (Array.isArray(noteTabs) && noteTabs.length > 0) {
      return noteTabs;
    }
    return [
      {
        id: `note-tab-${projectId}-default`,
        title: t('board.notesSection.defaultTabTitle'),
        content: notes || '',
      },
    ];
  }, [noteTabs, projectId, notes, t]);

  const [activeTabId, setActiveTabId] = useState<string>(() => {
    const stored = readStoredActiveTabId(projectId);
    if (stored && tabs.some((tab) => tab.id === stored)) {
      return stored;
    }
    return tabs[0].id;
  });

  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteTabId, setConfirmDeleteTabId] = useState<string | null>(
    null
  );

  const tablistRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const editInputRef = useRef<HTMLInputElement | null>(null);
  const isNewTabEditRef = useRef(false);
  const renameHandledRef = useRef(false);

  // Sync active tab when switching projects or when tabs change
  useEffect(() => {
    const stored = readStoredActiveTabId(projectId);
    setActiveTabId((prev) => {
      if (tabs.some((tab) => tab.id === prev)) {
        return prev;
      }
      if (stored && tabs.some((tab) => tab.id === stored)) {
        return stored;
      }
      return tabs[0].id;
    });
  }, [projectId, tabs]);

  // Reset inline UI state when switching projects
  useEffect(() => {
    setEditingTabId(null);
    setConfirmDeleteTabId(null);
    isNewTabEditRef.current = false;
  }, [projectId]);

  // Persist active tab per project for the session
  useEffect(() => {
    if (activeTabId && tabs.some((tab) => tab.id === activeTabId)) {
      writeStoredActiveTabId(projectId, activeTabId);
    }
  }, [projectId, activeTabId, tabs]);

  // Scroll active tab into view inside the tablist
  useEffect(() => {
    const el = tabRefs.current[activeTabId] ?? (editingTabId === activeTabId ? editInputRef.current : null);
    if (el) {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [activeTabId, tabs.length, editingTabId]);

  // Focus and select inline rename input when opened
  useEffect(() => {
    if (!editingTabId) return;
    renameHandledRef.current = false;
    requestAnimationFrame(() => {
      const input = editInputRef.current;
      if (input) {
        input.focus();
        input.select();
      }
    });
  }, [editingTabId]);

  // Clear pending delete confirmation if the target tab disappeared
  useEffect(() => {
    if (
      confirmDeleteTabId &&
      !tabs.some((tab) => tab.id === confirmDeleteTabId)
    ) {
      setConfirmDeleteTabId(null);
    }
  }, [confirmDeleteTabId, tabs]);

  // IntersectionObserver fallback for horizontal scroll edge fades
  useEffect(() => {
    const scroller = tablistRef.current;
    if (!scroller) return;
    if (typeof CSS !== 'undefined' && CSS.supports('animation-timeline', 'scroll()')) {
      return;
    }

    const startSentinel = document.createElement('div');
    const endSentinel = document.createElement('div');
    for (const sentinel of [startSentinel, endSentinel]) {
      sentinel.setAttribute('aria-hidden', 'true');
      sentinel.style.cssText = 'min-inline-size: 1px; min-block-size: 1px; flex-shrink: 0; pointer-events: none;';
    }
    scroller.prepend(startSentinel);
    scroller.append(endSentinel);

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === startSentinel) {
            scroller.classList.toggle('more-start', !entry.isIntersecting);
          } else if (entry.target === endSentinel) {
            scroller.classList.toggle('more-end', !entry.isIntersecting);
          }
        }
      },
      { root: scroller, threshold: 0 }
    );

    observer.observe(startSentinel);
    observer.observe(endSentinel);

    return () => {
      observer.disconnect();
      startSentinel.remove();
      endSentinel.remove();
      scroller.classList.remove('more-start', 'more-end');
    };
  }, [tabs.length]);

  const selectTab = (tabId: string) => {
    setActiveTabId(tabId);
    setConfirmDeleteTabId(null);
  };

  const startRename = (tab: ProjectNoteTab, isNew = false) => {
    isNewTabEditRef.current = isNew;
    renameHandledRef.current = false;
    setConfirmDeleteTabId(null);
    setEditingTabId(tab.id);
    setEditingTitle(tab.title);
    requestAnimationFrame(() => {
      tabRefs.current[tab.id]?.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
      });
    });
  };

  const commitRename = (tabId: string, focusTextareaIfNew = false) => {
    if (renameHandledRef.current) return;
    renameHandledRef.current = true;

    const existing = tabs.find((tab) => tab.id === tabId);
    const trimmed = editingTitle.trim();
    const shouldFocusTextarea = focusTextareaIfNew && isNewTabEditRef.current;

    setEditingTabId(null);
    isNewTabEditRef.current = false;

    if (existing && trimmed && trimmed !== existing.title) {
      const nextTabs = tabs.map((tab) =>
        tab.id === tabId ? { ...tab, title: trimmed } : tab
      );
      onChangeNoteTabs(nextTabs);
    }

    if (shouldFocusTextarea) {
      requestAnimationFrame(() => {
        textareaRefs.current[tabId]?.focus();
      });
    } else if (focusTextareaIfNew) {
      requestAnimationFrame(() => {
        tabRefs.current[tabId]?.focus();
      });
    }
  };

  const cancelRename = (tabId: string) => {
    if (renameHandledRef.current) return;
    renameHandledRef.current = true;
    setEditingTabId(null);
    isNewTabEditRef.current = false;
    requestAnimationFrame(() => {
      tabRefs.current[tabId]?.focus();
    });
  };

  const handleAddTab = () => {
    const usedTitles = new Set(tabs.map((tab) => tab.title.trim().toLowerCase()));
    let index = tabs.length + 1;
    let title = t('board.notesSection.newTabTitle', { index });
    while (usedTitles.has(title.toLowerCase())) {
      index += 1;
      title = t('board.notesSection.newTabTitle', { index });
    }

    const newTab: ProjectNoteTab = {
      id: `note-tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      content: '',
    };

    const nextTabs = [...tabs, newTab];
    onChangeNoteTabs(nextTabs);
    setActiveTabId(newTab.id);
    setConfirmDeleteTabId(null);
    startRename(newTab, true);
  };

  const performDeleteTab = (tabId: string) => {
    if (tabs.length <= 1) return;
    const deletedIdx = tabs.findIndex((tab) => tab.id === tabId);
    if (deletedIdx === -1) return;

    const nextTabs = tabs.filter((tab) => tab.id !== tabId);
    if (editingTabId === tabId) {
      renameHandledRef.current = true;
      setEditingTabId(null);
      isNewTabEditRef.current = false;
    }
    setConfirmDeleteTabId(null);

    if (activeTabId === tabId) {
      const fallback =
        nextTabs[Math.min(deletedIdx, nextTabs.length - 1)] || nextTabs[0];
      setActiveTabId(fallback.id);
    }

    onChangeNoteTabs(nextTabs);
  };

  const requestDeleteTab = (tab: ProjectNoteTab) => {
    if (tabs.length <= 1) return;
    if (tab.content.trim() === '') {
      performDeleteTab(tab.id);
    } else {
      setConfirmDeleteTabId(tab.id);
    }
  };

  const handleContentChange = (tabId: string, content: string) => {
    const nextTabs = tabs.map((tab) =>
      tab.id === tabId ? { ...tab, content } : tab
    );
    onChangeNoteTabs(nextTabs);
  };

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
    tab: ProjectNoteTab
  ) => {
    if (e.key === 'F2') {
      e.preventDefault();
      startRename(tab);
      return;
    }

    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') {
      nextIdx = (idx + 1) % tabs.length;
    } else if (e.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + tabs.length) % tabs.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = tabs.length - 1;
    }

    if (nextIdx !== null) {
      e.preventDefault();
      const targetTab = tabs[nextIdx];
      selectTab(targetTab.id);
      requestAnimationFrame(() => {
        tabRefs.current[targetTab.id]?.focus();
      });
    }
  };

  const activeTab = tabs.find((tab) => tab.id === activeTabId) || tabs[0];
  const confirmDeleteTab = confirmDeleteTabId
    ? tabs.find((tab) => tab.id === confirmDeleteTabId) || null
    : null;

  return (
    <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 p-5 shadow-sm flex flex-col">
      {/* Header */}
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

      {/* Tab Strip Row */}
      <div className="flex items-center gap-1 border-b border-slate-200/80 dark:border-zinc-800 mb-3">
        <div
          ref={tablistRef}
          role="tablist"
          aria-label={t('board.notesSection.tabListLabel')}
          className="hubpro-note-tabs-scroller no-scrollbar flex items-center gap-1 overflow-x-auto flex-1 min-w-0"
        >
          {tabs.map((tab, idx) => {
            const isActive = tab.id === activeTab.id;
            const isEditing = editingTabId === tab.id;
            const canDelete = tabs.length > 1;
            const tabDomId = `${idPrefix}-tab-${tab.id}`;

            return (
              <div
                key={tab.id}
                onAuxClick={(e) => {
                  if (e.button === 1 && canDelete && !isEditing) {
                    e.preventDefault();
                    requestDeleteTab(tab);
                  }
                }}
                className={`group relative flex items-center shrink-0 rounded-t-lg transition-colors ${
                  isActive
                    ? 'min-w-max max-w-[200px] text-slate-900 dark:text-white bg-slate-50 dark:bg-zinc-950/60'
                    : 'max-w-[160px] text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 hover:bg-slate-100/80 dark:hover:bg-zinc-800/60'
                }`}
              >
                {isEditing ? (
                  <div className="px-2 py-1">
                    <input
                      ref={editInputRef}
                      type="text"
                      maxLength={50}
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onBlur={() => commitRename(tab.id, false)}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitRename(tab.id, true);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          cancelRename(tab.id);
                        }
                      }}
                      aria-label={t('board.notesSection.renameTabInputLabel')}
                      placeholder={t('board.notesSection.renameTabPlaceholder')}
                      className="w-28 sm:w-32 px-1.5 py-0.5 text-xs font-medium rounded bg-white dark:bg-zinc-900 border border-indigo-500 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    />
                  </div>
                ) : (
                  <>
                    <button
                      ref={(el) => {
                        tabRefs.current[tab.id] = el;
                      }}
                      id={tabDomId}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      tabIndex={isActive ? 0 : -1}
                      onClick={() => selectTab(tab.id)}
                      onDoubleClick={() => startRename(tab)}
                      onKeyDown={(e) => handleTabKeyDown(e, idx, tab)}
                      title={tab.title}
                      className={`hubpro-note-tab relative flex items-center py-1.5 pl-2.5 text-xs font-medium min-w-0 rounded-t-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 ${
                        canDelete ? 'pr-6' : 'pr-2.5'
                      }`}
                    >
                      <span className="truncate">{tab.title}</span>
                    </button>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          requestDeleteTab(tab);
                        }}
                        title={t('board.notesSection.deleteTab')}
                        aria-label={t('board.notesSection.deleteTab')}
                        className="absolute right-1 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-rose-500 hover:bg-slate-200/80 dark:hover:bg-zinc-800 opacity-50 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* Toolbar actions kept outside role="tablist" */}
        <div className="flex items-center gap-0.5 shrink-0 pb-0.5 pl-1">
          <button
            type="button"
            onClick={() => startRename(activeTab)}
            title={t('board.notesSection.renameTab')}
            aria-label={t('board.notesSection.renameTab')}
            className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleAddTab}
            title={t('board.notesSection.addTab')}
            aria-label={t('board.notesSection.addTab')}
            className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Delete Confirmation Bar */}
      {confirmDeleteTab && (
        <div
          role="alert"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setConfirmDeleteTabId(null);
            }
          }}
          className="mb-3 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex items-center justify-between gap-2 text-xs"
        >
          <span className="text-rose-800 dark:text-rose-200 truncate">
            {t('board.notesSection.confirmDeleteMessage', {
              title: confirmDeleteTab.title,
            })}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmDeleteTabId(null)}
              className="px-2 py-1 rounded-lg text-slate-600 dark:text-zinc-300 hover:bg-white/80 dark:hover:bg-zinc-800 font-medium transition-colors"
            >
              {t('board.cancel')}
            </button>
            <button
              type="button"
              onClick={() => performDeleteTab(confirmDeleteTab.id)}
              className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold transition-colors"
            >
              {t('board.notesSection.confirmDeleteAction')}
            </button>
          </div>
        </div>
      )}

      {/* Tab Panels */}
      <div className="flex-1 flex flex-col min-h-0">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab.id;
          return (
            <div
              key={tab.id}
              id={`${idPrefix}-panel-${tab.id}`}
              role="tabpanel"
              aria-labelledby={`${idPrefix}-tab-${tab.id}`}
              hidden={!isActive}
              className={isActive ? 'flex-1 flex flex-col min-h-0' : undefined}
            >
              <textarea
                ref={(el) => {
                  textareaRefs.current[tab.id] = el;
                }}
                rows={6}
                value={tab.content}
                onChange={(e) => handleContentChange(tab.id, e.target.value)}
                placeholder={t('board.notesSection.tabPlaceholder', {
                  title: tab.title,
                })}
                className="w-full flex-1 p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-950/60 border border-slate-200/80 dark:border-zinc-800 text-xs font-mono leading-relaxed text-slate-800 dark:text-zinc-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 resize-y"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
