import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  appName: string;
  variant?: 'compact' | 'sidebar' | 'card';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  appName,
  variant = 'card',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Hide automatically when already running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      {variant === 'compact' && (
        <button
          type="button"
          onClick={() => void handleClick()}
          className={`flex items-center gap-1 py-1 px-2 rounded-lg text-[11px] font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition active:scale-95 ${className}`}
          title={`Instalar ${appName} como aplicativo (tela cheia)`}
        >
          <Download size={12} />
          <span className="hidden xs:inline sm:inline">Instalar</span>
        </button>
      )}

      {variant === 'sidebar' && (
        <button
          type="button"
          onClick={() => void handleClick()}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-emerald-700 dark:text-emerald-400 hover:bg-neutral-200/60 dark:hover:bg-white/[0.06] transition-colors font-medium ${className}`}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span className="flex-1 text-left truncate">Instalar {appName}</span>
        </button>
      )}

      {variant === 'card' && (
        <button
          type="button"
          onClick={() => void handleClick()}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors whitespace-nowrap flex items-center gap-1.5 ${className}`}
        >
          <Download className="w-3.5 h-3.5" />
          <span>Instalar App</span>
        </button>
      )}

      {showGuideModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#2a2a2a] border border-neutral-200 dark:border-white/10 p-5 shadow-2xl text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-neutral-900 dark:text-white font-semibold text-sm">
                <Smartphone className="w-4 h-4 text-emerald-500" />
                <span>Instalar {appName} (Tela Cheia)</span>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300 space-y-2">
                <p>No iPhone / iPad (Safari), siga estes passos para abrir sem a barra de endereço:</p>
                <ol className="list-decimal list-inside space-y-1.5">
                  <li>
                    Toque no botão <strong className="inline-flex items-center gap-1">Compartilhar <Share className="w-3 h-3 inline" /></strong> na barra do Safari.
                  </li>
                  <li>
                    Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
                  </li>
                  <li>
                    Confirme em <strong>Adicionar</strong>.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300 space-y-2">
                <p>No Android (Chrome), para abrir sem a barra de endereço:</p>
                <ol className="list-decimal list-inside space-y-1.5">
                  <li>
                    Abra esta página diretamente no navegador <strong>Chrome</strong> (fora do WhatsApp/preview com login).
                  </li>
                  <li>
                    Toque no menu <strong>⋮</strong> (canto superior direito) e selecione <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-4 w-full py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-semibold hover:opacity-90 transition"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
};
