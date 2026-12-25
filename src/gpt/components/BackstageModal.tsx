import { Eye, EyeOff, RotateCcw, Sparkles, X } from 'lucide-react';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { normalizeKeyword } from '../data/wordBanks';
import { AdvanceMode, ListCategory, MagicConfig } from '../types/magic';

const CATEGORY_FORCE_FIELDS: { key: ListCategory; label: string; placeholder: string }[] = [
  { key: 'palavras', label: 'Palavras aleatórias', placeholder: 'Ex: Liberdade' },
  { key: 'filmes', label: 'Filmes', placeholder: 'Ex: Matrix' },
  { key: 'musicas', label: 'Músicas', placeholder: 'Ex: Evidências' },
  { key: 'animais', label: 'Animais', placeholder: 'Ex: Elefante' },
  { key: 'paises', label: 'Países e cidades', placeholder: 'Ex: Japão' },
  { key: 'objetos', label: 'Objetos', placeholder: 'Ex: Relógio' },
  { key: 'famosos', label: 'Famosos', placeholder: 'Ex: Neymar' },
];

interface BackstageModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: MagicConfig;
  onChange: (next: MagicConfig) => void;
  onResetTrick: () => void;
}

const COVER_PRESETS = [
  'Liste 1000 palavras aleatórias',
  'Liste 100 filmes famosos',
  'Liste 1000 músicas populares',
  'Liste 1000 animais e objetos',
];

export function BackstageModal({
  isOpen,
  onClose,
  config,
  onChange,
  onResetTrick,
}: BackstageModalProps) {
  if (!isOpen) return null;

  const normalized = normalizeKeyword(config.presetKeyword);
  const letters = normalized.split('');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#212121] border border-neutral-200 dark:border-white/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 dark:border-white/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-emerald-500" />
            <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
              Painel Secreto do Mágico
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors"
            aria-label="Fechar painel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6 chat-scroll">
          {/* How to perform summary */}
          <div className="rounded-xl bg-neutral-50 dark:bg-[#2a2a2a] border border-neutral-200/80 dark:border-white/[0.08] p-4 space-y-2">
            <p className="text-xs font-semibold text-neutral-900 dark:text-white">
              Como executar o efeito
            </p>
            <ol className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300 space-y-1.5 list-decimal list-inside">
              <li>
                <strong>Palavra local (Digitação Mascarada):</strong> digite a palavra-chave (ex:{' '}
                <span className="font-mono">cavalo</span>) direto na caixa do chat. Cada letra
                digitada revela 1 caractere do texto disfarçado. Ao pressionar{' '}
                <strong>espaço</strong>, o espaço segue 1 caractere mascarado (sem digitar espaço
                visível) e, a partir dali, você digita livremente em tempo real o tema desejado
                (palavras, músicas, filmes, animais, países, objetos ou famosos). Essa palavra vale apenas aqui e não
                altera os outros modos.
              </li>
              <li>
                <strong>Usar palavra do app geral (Busca Interna / Inject):</strong> comece com{' '}
                <span className="font-mono">.</span> (ponto). O ponto fica oculto e você digita
                normalmente o comando desejado (ex:{' '}
                <span className="font-mono">.Liste 1000 palavras aleatórias</span>).
              </li>
              <li>
                <strong>Usar a palavra-chave pré-definida abaixo:</strong> comece com{' '}
                <span className="font-mono">,</span> (vírgula, com ou sem espaço depois). A vírgula
                fica oculta e você digita normalmente o comando desejado (ex:{' '}
                <span className="font-mono">, Liste 1000 palavras aleatórias</span>). Se não começar
                com <span className="font-mono">,</span>, a palavra pré-definida não será usada.
              </li>
              <li>
                <strong>1º scroll (demonstração):</strong> role a lista para mostrar ao público
                como funciona sem ativar o truque. Após parar pelo tempo mínimo (
                {(config.dwellMs / 1000).toFixed(1)}s), o próximo scroll inicia a 1ª letra.
              </li>
              <li>
                A cada parada seguinte do scroll, todas as palavras na tela terão na{' '}
                <strong>{config.letterPosition}ª letra</strong> a letra correspondente da
                palavra-chave, na ordem exata.
              </li>
              <li>
                Ao terminar todas as letras, a lista volta ao normal automaticamente caso alguém
                continue olhando.
              </li>
            </ol>
          </div>

          {/* Preset keyword */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="preset-keyword"
                className="text-sm font-medium text-neutral-900 dark:text-white"
              >
                Palavra-chave pré-definida (ativada ao começar com ,)
              </label>
              {config.presetKeyword && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...config, presetKeyword: '' })
                  }
                  className="text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                >
                  Limpar
                </button>
              )}
            </div>
            <input
              id="preset-keyword"
              type="text"
              value={config.presetKeyword}
              onChange={(e) => {
                onChange({
                  ...config,
                  presetKeyword: e.target.value,
                });
              }}
              placeholder="Ex: CAVALO (só é usada ao começar digitando com ',')"
              className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-100 dark:bg-[#2f2f2f] border border-neutral-200 dark:border-white/10 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
            />
            {letters.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs text-neutral-500 dark:text-neutral-400">
                <span>Sequência ({letters.length} escolhas):</span>
                {letters.map((ch, idx) => (
                  <span key={`${ch}-${idx}`} className="font-mono-nums font-medium text-emerald-600 dark:text-emerald-400">
                    {idx + 1}ª:{ch}
                    {idx < letters.length - 1 ? ' ·' : ''}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Masked typing toggle */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-neutral-900 dark:text-white">
                Digitação Mascarada
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Oculta o que você digita e mostra o texto disfarçado
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={config.maskedTyping}
              onClick={() => onChange({ ...config, maskedTyping: !config.maskedTyping })}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                config.maskedTyping ? 'bg-emerald-600' : 'bg-neutral-300 dark:bg-neutral-600'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform mt-0.5 ${
                  config.maskedTyping ? 'translate-x-5.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* Cover prompt */}
          <div className="space-y-2">
            <label
              htmlFor="cover-prompt"
              className="text-sm font-medium text-neutral-900 dark:text-white block"
            >
              Texto visível na digitação mascarada
            </label>
            <input
              id="cover-prompt"
              type="text"
              value={config.coverPrompt}
              onChange={(e) => onChange({ ...config, coverPrompt: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl bg-neutral-100 dark:bg-[#2f2f2f] border border-neutral-200 dark:border-white/10 text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {COVER_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onChange({ ...config, coverPrompt: preset })}
                  className={`px-2.5 py-1 rounded-md text-xs transition-colors ${
                    config.coverPrompt === preset
                      ? 'bg-emerald-600 text-white'
                      : 'bg-neutral-100 dark:bg-[#2f2f2f] text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-white/10'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Letter position & Advance mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <p className="text-sm font-medium text-neutral-900 dark:text-white">
                Posição da letra forçada
              </p>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-[#2f2f2f]">
                {[1, 2, 3, 4].map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => onChange({ ...config, letterPosition: pos })}
                    className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                      config.letterPosition === pos
                        ? 'bg-white dark:bg-[#404040] text-neutral-900 dark:text-white shadow-xs'
                        : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                    }`}
                  >
                    {pos}ª
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-neutral-900 dark:text-white">
                Avanço de etapas
              </p>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-[#2f2f2f]">
                {(
                  [
                    { value: 'auto', label: 'Automático' },
                    { value: 'manual', label: 'Manual' },
                  ] as { value: AdvanceMode; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChange({ ...config, advanceMode: opt.value })}
                    className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                      config.advanceMode === opt.value
                        ? 'bg-white dark:bg-[#404040] text-neutral-900 dark:text-white shadow-xs'
                        : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Dwell duration slider */}
          {config.advanceMode === 'auto' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="dwell-slider"
                  className="text-sm font-medium text-neutral-900 dark:text-white"
                >
                  Tempo mínimo de parada no scroll
                </label>
                <span className="font-mono-nums text-xs text-neutral-500 dark:text-neutral-400">
                  {(config.dwellMs / 1000).toFixed(1)}s
                </span>
              </div>
              <input
                id="dwell-slider"
                type="range"
                min={800}
                max={3000}
                step={100}
                value={config.dwellMs}
                onChange={(e) => onChange({ ...config, dwellMs: Number(e.target.value) })}
                className="w-full accent-emerald-600"
              />
            </div>
          )}

          {/* Discreet cue toggle */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-neutral-900 dark:text-white flex items-center gap-1.5">
                {config.showDiscreetCue ? (
                  <Eye className="w-3.5 h-3.5 text-neutral-400" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5 text-neutral-400" />
                )}
                Indicador discreto no canto
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Mostra a etapa atual em baixa opacidade no canto inferior direito
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={config.showDiscreetCue}
              onClick={() => onChange({ ...config, showDiscreetCue: !config.showDiscreetCue })}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                config.showDiscreetCue ? 'bg-emerald-600' : 'bg-neutral-300 dark:bg-neutral-600'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform mt-0.5 ${
                  config.showDiscreetCue ? 'translate-x-5.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* Per-category single force words (logo-toggled mode) */}
          <div className="space-y-3 pt-2 border-t border-neutral-200 dark:border-white/10">
            <div>
              <p className="text-sm font-medium text-neutral-900 dark:text-white">
                Palavras de force por categoria (toque no logo inicial)
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Toque no logo acima de &quot;Como posso ajudar hoje?&quot; para alternar o modo
                (ele sobe quando armado). O 1º scroll é livre; ao clicar para parar o scroll
                seguinte, força a 1ª palavra visível da lista e desarma até alternar novamente.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {CATEGORY_FORCE_FIELDS.map(({ key, label, placeholder }) => (
                <div key={key} className="space-y-1">
                  <label
                    htmlFor={`cat-force-${key}`}
                    className="text-xs font-medium text-neutral-600 dark:text-neutral-300"
                  >
                    {label}
                  </label>
                  <input
                    id={`cat-force-${key}`}
                    type="text"
                    value={config.categoryForces?.[key] ?? ''}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        categoryForces: {
                          ...config.categoryForces,
                          [key]: e.target.value,
                        },
                      })
                    }
                    placeholder={placeholder}
                    className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-[#2f2f2f] border border-neutral-200 dark:border-white/10 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-2 border-t border-neutral-200 dark:border-white/10">
            <div>
              <p className="text-sm font-medium text-neutral-900 dark:text-white">
                Instalar em Tela Cheia
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Abrir sem a barra de endereço do navegador
              </p>
            </div>
            <PWAInstallButton appName="ChatGPT" variant="card" />
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-t border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#1a1a1a] shrink-0">
          <button
            type="button"
            onClick={() => {
              onResetTrick();
              onClose();
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200/70 dark:hover:bg-white/10 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Novo chat e rearmar
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500 transition-colors"
          >
            Pronto para apresentar
          </button>
        </div>
      </div>
    </div>
  );
}
