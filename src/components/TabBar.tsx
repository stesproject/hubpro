import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderGit2, LayoutGrid, Plus, X } from 'lucide-react';
import { Project } from '../types/project';

export interface AppTab {
  id: string;
  projectId: string | null;
}

interface TabBarProps {
  tabs: AppTab[];
  activeTabId: string;
  projects: Project[];
  onSelectTab: (tabId: string) => void;
  onNewTab: () => void;
  onCloseTab: (tabId: string) => void;
}

export const TabBar: React.FC<TabBarProps> = ({
  tabs,
  activeTabId,
  projects,
  onSelectTab,
  onNewTab,
  onCloseTab,
}) => {
  const { t } = useTranslation();
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const el = tabRefs.current[activeTabId];
    if (el) {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [activeTabId, tabs.length]);

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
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
      onSelectTab(targetTab.id);
      requestAnimationFrame(() => {
        tabRefs.current[targetTab.id]?.focus();
      });
    }
  };

  return (
    <div className="sticky top-0 z-30 bg-slate-100/90 dark:bg-zinc-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-zinc-800 px-3 flex items-center gap-1 select-none">
      <div
        role="tablist"
        aria-label={t('tabs.tabListLabel')}
        className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-1 min-w-0 pt-1.5"
      >
        {tabs.map((tab, idx) => {
          const isActive = tab.id === activeTabId;
          const project = tab.projectId
            ? projects.find((p) => p.id === tab.projectId) || null
            : null;
          const label = project ? project.name : t('tabs.hub');
          const canClose = tabs.length > 1 || tab.projectId !== null;

          return (
            <div
              key={tab.id}
              onAuxClick={(e) => {
                if (e.button === 1 && canClose) {
                  e.preventDefault();
                  onCloseTab(tab.id);
                }
              }}
              className={`group relative flex items-center shrink-0 max-w-[210px] rounded-t-lg transition-colors ${
                isActive
                  ? 'bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-white border-x border-t border-slate-200/80 dark:border-zinc-800'
                  : 'text-slate-500 dark:text-zinc-400 hover:bg-slate-200/60 dark:hover:bg-zinc-800/60 hover:text-slate-800 dark:hover:text-zinc-200'
              }`}
            >
              <button
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                tabIndex={isActive ? 0 : -1}
                onClick={() => onSelectTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`hubpro-tab relative flex items-center gap-1.5 py-2 pl-3 text-xs font-medium min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-tl-lg ${
                  canClose ? 'pr-7' : 'pr-3 rounded-tr-lg'
                }`}
              >
                {project ? (
                  <FolderGit2 className="w-3.5 h-3.5 shrink-0 text-indigo-500" />
                ) : (
                  <LayoutGrid className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" />
                )}
                <span className="truncate">{label}</span>
              </button>

              {canClose && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                  title={t('tabs.closeTab')}
                  aria-label={t('tabs.closeTab')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-200/80 dark:hover:bg-zinc-800 opacity-60 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onNewTab}
        title={t('tabs.newTab')}
        aria-label={t('tabs.newTab')}
        className="shrink-0 p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-zinc-800 transition-colors"
      >
        <Plus className="w-4 h-4" />
      </button>
    </div>
  );
};
