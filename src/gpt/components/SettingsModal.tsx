import { Moon, Sun, X } from 'lucide-react';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { ThemeMode } from '../types/magic';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onToggleTheme: (theme: ThemeMode) => void;
  onClearChats: () => void;
  onOpenBackstage: () => void;
}

export function SettingsModal({
  isOpen,
  onClose,
  theme,
  onToggleTheme,
  onClearChats,
  onOpenBackstage,
}: SettingsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#2f2f2f] border border-neutral-200 dark:border-white/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 dark:border-white/10">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
            Configurações
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Theme */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-neutral-900 dark:text-white">Aparência</p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Escolha o tema da interface
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-[#212121]">
              <button
                type="button"
                onClick={() => onToggleTheme('light')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  theme === 'light'
                    ? 'bg-white text-neutral-900 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                Claro
              </button>
              <button
                type="button"
                onClick={() => onToggleTheme('dark')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  theme === 'dark'
                    ? 'bg-[#2f2f2f] text-white shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                Escuro
              </button>
            </div>
          </div>

          <div className="h-px bg-neutral-200 dark:bg-white/10" />

          {/* Clear history */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-neutral-900 dark:text-white">Conversa atual</p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Reiniciar conversa e limpar tela
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClearChats();
                onClose();
              }}
              className="px-3.5 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-white/15 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              Limpar chat
            </button>
          </div>

          <div className="h-px bg-neutral-200 dark:bg-white/10" />

          {/* Discreet access to Backstage */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-neutral-900 dark:text-white">
                Preferências de resposta
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Parâmetros personalizados e digitação
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenBackstage();
              }}
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              Configurar
            </button>
          </div>

          <div className="h-px bg-neutral-200 dark:bg-white/10" />

          {/* Install PWA in Fullscreen */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-neutral-900 dark:text-white">
                Aplicativo (Tela Cheia)
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Instalar na tela inicial sem barra de link
              </p>
            </div>
            <PWAInstallButton appName="ChatGPT" variant="card" />
          </div>
        </div>
      </div>
    </div>
  );
}
