import { MessageSquare, PanelLeftClose, PenSquare, Settings, X } from 'lucide-react';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { SimulatedThread } from '../types/magic';

interface ChatSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  onNewChat: () => void;
  onSelectThread: (thread: SimulatedThread) => void;
  onOpenSettings: () => void;
  threads: SimulatedThread[];
  activeThreadId: string | null;
}

export function ChatSidebar({
  isOpen,
  onClose,
  onNewChat,
  onSelectThread,
  onOpenSettings,
  threads,
  activeThreadId,
}: ChatSidebarProps) {
  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px] lg:hidden"
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-[260px] shrink-0 flex flex-col bg-[#f9f9f9] dark:bg-[#171717] border-r border-neutral-200/80 dark:border-white/[0.06] transition-transform duration-200 ease-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:hidden'
        }`}
      >
        {/* Top sidebar controls */}
        <div className="flex items-center justify-between px-3 h-14 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-white/[0.08] transition-colors"
            aria-label="Fechar barra lateral"
          >
            <PanelLeftClose className="w-5 h-5 hidden lg:block" />
            <X className="w-5 h-5 lg:hidden" />
          </button>

          <button
            type="button"
            onClick={() => {
              onNewChat();
              if (window.innerWidth < 1024) onClose();
            }}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-white/[0.08] transition-colors"
            aria-label="Novo chat"
          >
            <PenSquare className="w-4 h-4" />
          </button>
        </div>

        {/* Thread history */}
        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-5 chat-scroll">
          <div>
            <button
              type="button"
              onClick={() => {
                onNewChat();
                if (window.innerWidth < 1024) onClose();
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
                activeThreadId === null
                  ? 'bg-neutral-200/80 dark:bg-white/[0.08] text-neutral-900 dark:text-white'
                  : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200/50 dark:hover:bg-white/[0.05]'
              }`}
            >
              <PenSquare className="w-4 h-4 shrink-0" />
              <span className="truncate">Novo chat</span>
            </button>
          </div>

          {(['Hoje', 'Últimos 7 dias'] as const).map((group) => {
            const groupThreads = threads.filter((t) => t.dateGroup === group);
            if (groupThreads.length === 0) return null;
            return (
              <div key={group} className="space-y-1">
                <div className="px-3 pb-1 text-xs font-medium text-neutral-500 dark:text-neutral-500">
                  {group}
                </div>
                {groupThreads.map((thread) => (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => {
                      onSelectThread(thread);
                      if (window.innerWidth < 1024) onClose();
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors text-left ${
                      activeThreadId === thread.id
                        ? 'bg-neutral-200/80 dark:bg-white/[0.08] text-neutral-900 dark:text-white'
                        : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200/50 dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-60" />
                    <span className="truncate">{thread.title}</span>
                  </button>
                ))}
              </div>
            );
          })}
        </div>

        {/* Bottom settings / profile */}
        <div className="p-2 border-t border-neutral-200/80 dark:border-white/[0.06] shrink-0 space-y-1">
          <PWAInstallButton appName="ChatGPT" variant="sidebar" />
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-white/[0.06] transition-colors"
          >
            <div className="w-7 h-7 rounded-full bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
              U
            </div>
            <span className="flex-1 text-left truncate font-medium">Configurações</span>
            <Settings className="w-4 h-4 text-neutral-400 shrink-0" />
          </button>
        </div>
      </aside>
    </>
  );
}
