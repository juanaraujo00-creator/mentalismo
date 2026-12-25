import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Menu,
  PenSquare,
  RotateCw,
} from 'lucide-react';
import { BackstageModal } from './components/BackstageModal';
import { ChatSidebar } from './components/ChatSidebar';
import { ForcedWordList } from './components/ForcedWordList';
import { SettingsModal } from './components/SettingsModal';
import { normalizeKeyword, parsePromptToListSpec } from './data/wordBanks';
import { ChatMessage, MagicConfig, SimulatedThread } from './types/magic';

const STORAGE_KEY = 'gpt_chat_magic_config_v1';

const DEFAULT_CATEGORY_FORCES: MagicConfig['categoryForces'] = {
  palavras: '',
  filmes: '',
  musicas: '',
  animais: '',
  paises: '',
  objetos: '',
  famosos: '',
};

const DEFAULT_CONFIG: MagicConfig = {
  presetKeyword: '',
  maskedTyping: true,
  coverPrompt: 'Liste 1000 palavras aleatórias',
  letterPosition: 3,
  dwellMs: 1300,
  advanceMode: 'auto',
  showDiscreetCue: false,
  theme: 'dark',
  categoryForces: { ...DEFAULT_CATEGORY_FORCES },
};

const SIMULATED_THREADS: SimulatedThread[] = [
  {
    id: 'sim-1',
    title: 'Roteiro de viagem para Lisboa',
    dateGroup: 'Hoje',
    previewMessages: [
      {
        id: 'sim-1-u',
        role: 'user',
        content: 'Monte um roteiro rápido de 2 dias em Lisboa.',
      },
      {
        id: 'sim-1-a',
        role: 'assistant',
        content:
          'Dia 1: Comece pela Baixa e Praça do Comércio, suba até Alfama e termine o fim de tarde no Miradouro de Santa Luzia.\n\nDia 2: Visite Belém pela manhã (Torre de Belém e Mosteiro dos Jerónimos) e explore o Chiado e Bairro Alto à tarde.',
      },
    ],
  },
  {
    id: 'sim-2',
    title: 'Receita de massa carbonara',
    dateGroup: 'Últimos 7 dias',
    previewMessages: [
      {
        id: 'sim-2-u',
        role: 'user',
        content: 'Como fazer carbonara tradicional sem creme de leite?',
      },
      {
        id: 'sim-2-a',
        role: 'assistant',
        content:
          'A emulsão clássica usa apenas gemas, queijo pecorino romano ralado fino, pimenta-do-reino moída na hora, guanciale dourado e um pouco da água quente do cozimento da massa para criar o molho cremoso fora do fogo.',
      },
    ],
  },
  {
    id: 'sim-3',
    title: 'Explicação sobre buracos negros',
    dateGroup: 'Últimos 7 dias',
    previewMessages: [
      {
        id: 'sim-3-u',
        role: 'user',
        content: 'Explique o horizonte de eventos de forma simples.',
      },
      {
        id: 'sim-3-a',
        role: 'assistant',
        content:
          'O horizonte de eventos é a fronteira ao redor de um buraco negro a partir da qual a velocidade necessária para escapar da gravidade supera a velocidade da luz — portanto, nada que cruza esse limite consegue retornar.',
      },
    ],
  },
];

type ComposerMode =
  | 'armed'
  | 'secret_masked'
  | 'real_after_space'
  | 'system_word_real'
  | 'preset_word_real';

interface GptAppProps {
  sessionId?: string;
  onOpenMagician?: () => void;
}

function ChatBrandMark({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 2.5a4.5 4.5 0 0 1 3.9 2.25l3.1 5.37a4.5 4.5 0 0 1 0 4.5l-3.1 5.37A4.5 4.5 0 0 1 12 21.5a4.5 4.5 0 0 1-3.9-2.25L5 13.88a4.5 4.5 0 0 1 0-4.5L8.1 4.75A4.5 4.5 0 0 1 12 2.5Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function generateConversationalFallback(prompt: string): string {
  const lower = prompt.toLowerCase();
  if (/olá|oi\b|bom dia|boa tarde|boa noite|tudo bem/.test(lower)) {
    return 'Olá! Tudo ótimo por aqui. Como posso ajudar você hoje? Se quiser, posso gerar listas, ideias, textos ou responder dúvidas.';
  }
  if (/capital.*frança/.test(lower)) {
    return 'A capital da França é Paris.';
  }
  if (/capital.*brasil/.test(lower)) {
    return 'A capital do Brasil é Brasília.';
  }
  return 'Entendi! Posso ajudar com isso. Se quiser que eu gere uma lista aleatória de palavras, filmes, músicas, animais, países, objetos, famosos ou qualquer outra categoria, é só pedir.';
}

export default function App({ sessionId = 'default' }: GptAppProps) {
  const [config, setConfig] = useState<MagicConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_CONFIG,
          ...parsed,
          categoryForces: {
            ...DEFAULT_CATEGORY_FORCES,
            ...(parsed?.categoryForces || {}),
          },
        };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_CONFIG;
  });

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [backstageOpen, setBackstageOpen] = useState<boolean>(false);
  const [modelMenuOpen, setModelMenuOpen] = useState<boolean>(false);
  const [selectedModel, setSelectedModel] = useState<'ChatGPT 4o' | 'ChatGPT o3-mini'>('ChatGPT 4o');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  // Alternate single-word force mode (toggled by clicking the welcome logo)
  const [forceMode, setForceMode] = useState<boolean>(false);
  const [forceConsumed, setForceConsumed] = useState<boolean>(false);

  // Composer state
  const [inputText, setInputText] = useState<string>('');
  const composerModeRef = useRef<ComposerMode>('armed');
  const secretBufferRef = useRef<string>('');
  const maskedPrefixRef = useRef<string>('');
  const stripNextLeadingSpaceRef = useRef<boolean>(false);

  // Read-only mirror of the global system word (Busca Interna or Inject)
  // Used ONLY when the first typed character in the fresh prompt is '.'
  const systemWordRef = useRef<string>('');

  // Scroll & manual advance state
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [manualAdvanceTrigger, setManualAdvanceTrigger] = useState<number>(0);

  // Secret header gesture refs (long-press + triple-tap)
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggeredRef = useRef<boolean>(false);
  const tapCountRef = useRef<number>(0);
  const tapResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Set page title while in GPT mode and restore on unmount
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'ChatGPT';
    return () => {
      document.title = prevTitle || 'Google';
      document.documentElement.classList.remove('dark');
    };
  }, []);

  // Persist config & sync dark class on <html>
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore
    }
    const root = document.documentElement;
    if (config.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [config]);

  const fetchFreshSystemWord = useCallback(async (): Promise<string> => {
    try {
      const res = await fetch('/api/searches');
      if (res.ok) {
        const data = await res.json();
        const latestQuery = typeof data.latest?.query === 'string' ? data.latest.query.trim() : '';
        const liveQuery =
          typeof data.currentLiveQuery?.[sessionId]?.query === 'string'
            ? data.currentLiveQuery[sessionId].query.trim()
            : '';
        const resolved = latestQuery || liveQuery || '';
        systemWordRef.current = resolved;
        return resolved;
      }
    } catch {
      // ignore network error
    }
    return systemWordRef.current;
  }, [sessionId]);

  // Read-only subscription to global system word (Busca Interna / Inject)
  // Never posts or alters global wordSource.
  useEffect(() => {
    let eventSource: EventSource | null = null;
    let cancelled = false;

    void fetchFreshSystemWord();

    const connectSSE = () => {
      if (cancelled) return;
      try {
        eventSource = new EventSource('/api/searches/stream');

        eventSource.addEventListener('snapshot', (e) => {
          try {
            const data = JSON.parse(e.data);
            const latestQuery = typeof data.latest?.query === 'string' ? data.latest.query.trim() : '';
            const liveQuery =
              typeof data.currentLiveQuery?.[sessionId]?.query === 'string'
                ? data.currentLiveQuery[sessionId].query.trim()
                : '';
            systemWordRef.current = latestQuery || liveQuery || '';
          } catch {
            // ignore parse errors
          }
        });

        eventSource.addEventListener('newSearch', (e) => {
          try {
            const entry = JSON.parse(e.data);
            if (
              entry?.device === 'Inject' ||
              !sessionId ||
              sessionId === 'default' ||
              entry?.sessionId === sessionId
            ) {
              if (typeof entry?.query === 'string') {
                systemWordRef.current = entry.query.trim();
              }
            }
          } catch {
            // ignore
          }
        });

        eventSource.addEventListener('liveTyping', (e) => {
          try {
            const data = JSON.parse(e.data);
            if (
              typeof data?.query === 'string' &&
              data.query.trim() &&
              (!sessionId || sessionId === 'default' || data.sessionId === sessionId)
            ) {
              systemWordRef.current = data.query.trim();
            }
          } catch {
            // ignore
          }
        });

        eventSource.addEventListener('cleared', () => {
          systemWordRef.current = '';
        });

        eventSource.onerror = () => {
          eventSource?.close();
          if (!cancelled) {
            setTimeout(connectSSE, 3000);
          }
        };
      } catch {
        // ignore SSE setup failure
      }
    };

    connectSSE();

    return () => {
      cancelled = true;
      eventSource?.close();
    };
  }, [sessionId, fetchFreshSystemWord]);

  // Global secret shortcut (Ctrl+Shift+M or Alt+M)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'm') || (e.altKey && e.key.toLowerCase() === 'm')) {
        e.preventDefault();
        setBackstageOpen((prev) => !prev);
      }
      if (e.key === 'ArrowRight' && messages.some((m) => m.listSpec)) {
        setManualAdvanceTrigger((n) => n + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [messages]);

  // Whether special fresh-chat entry (local masked word, leading '.', or leading ',') is active
  const isFreshChatReady =
    messages.length === 0 &&
    activeThreadId === null;

  const resetComposer = useCallback(() => {
    setInputText('');
    composerModeRef.current = 'armed';
    secretBufferRef.current = '';
    maskedPrefixRef.current = '';
    stripNextLeadingSpaceRef.current = false;
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  }, []);

  const handleNewChat = useCallback(() => {
    setMessages([]);
    setActiveThreadId(null);
    resetComposer();
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [resetComposer]);

  // Show exactly 1 masked character per character typed into the secret word
  const getMaskedChars = useCallback(
    (secretLen: number): string => {
      if (secretLen <= 0) return '';
      const cover = config.coverPrompt.trim() || 'Liste 1000 palavras aleatórias';
      const extended =
        secretLen <= cover.length
          ? cover
          : `${cover} e mais itens aleatórios variados para consulta`;
      return extended.slice(0, Math.min(secretLen, extended.length));
    },
    [config.coverPrompt]
  );

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const nextVal = e.target.value;

    // Auto-resize textarea smoothly
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;

    if (!isFreshChatReady || forceMode) {
      setInputText(nextVal);
      return;
    }

    const prevVal = inputText;

    // Mode 1: Leading '.' (system word) or ',' (preset word) -> real-time unmasked typing
    if (
      composerModeRef.current === 'system_word_real' ||
      composerModeRef.current === 'preset_word_real'
    ) {
      if (stripNextLeadingSpaceRef.current) {
        stripNextLeadingSpaceRef.current = false;
        if (nextVal.length > 0 && nextVal.trim().length === 0) {
          setInputText('');
          return;
        }
      }
      if (nextVal.length === 0 && prevVal.length > 0) {
        // User erased everything back to empty -> re-arm
        resetComposer();
        return;
      }
      setInputText(nextVal);
      return;
    }

    // Mode 2b: Space was pressed after local secret word -> secretBuffer is locked, type freely in real time
    if (composerModeRef.current === 'real_after_space') {
      if (nextVal.length === 0) {
        resetComposer();
        return;
      }

      if (nextVal.length >= maskedPrefixRef.current.length) {
        setInputText(nextVal);
        return;
      }

      // User backspaced past the masked prefix back into the force word
      const deletedIntoPrefix = maskedPrefixRef.current.length - nextVal.length;
      composerModeRef.current = 'secret_masked';
      maskedPrefixRef.current = '';
      // First deleted char reverses the Space transition char; any extra deletes trim secretBuffer
      const extraDeletes = Math.max(0, deletedIntoPrefix - 1);
      secretBufferRef.current = secretBufferRef.current.slice(
        0,
        Math.max(0, secretBufferRef.current.length - extraDeletes)
      );
      if (secretBufferRef.current.length === 0) {
        composerModeRef.current = 'armed';
        setInputText('');
      } else {
        setInputText(getMaskedChars(secretBufferRef.current.length));
      }
      return;
    }

    // Completely cleared
    if (nextVal.length === 0) {
      resetComposer();
      return;
    }

    // Armed state (first character being entered)
    if (composerModeRef.current === 'armed' && prevVal.length === 0) {
      if (nextVal.startsWith('.')) {
        // Leading '.' triggers system word mode and hides '.' while allowing normal typing
        composerModeRef.current = 'system_word_real';
        const rest = nextVal.slice(1).replace(/^\s+/, '');
        stripNextLeadingSpaceRef.current = nextVal.length === 1;
        setInputText(rest);
        void fetchFreshSystemWord();
        return;
      }

      if (nextVal.startsWith(',')) {
        // Leading ',' triggers presetKeyword mode and hides ',' (plus optional space) while allowing normal typing
        composerModeRef.current = 'preset_word_real';
        const rest = nextVal.slice(1).replace(/^\s+/, '');
        stripNextLeadingSpaceRef.current = nextVal.length === 1;
        setInputText(rest);
        return;
      }

      if (!config.maskedTyping) {
        setInputText(nextVal);
        return;
      }

      // Ignore accidental leading space before entering a force word
      if (nextVal.trim().length === 0) {
        setInputText('');
        return;
      }

      composerModeRef.current = 'secret_masked';
    }

    // If maskedTyping is disabled (and didn't start with '.' or ','), type normally
    if (!config.maskedTyping) {
      setInputText(nextVal);
      return;
    }

    // Backspace during secret_masked phase
    if (nextVal.length < prevVal.length) {
      const delCount = prevVal.length - nextVal.length;
      secretBufferRef.current = secretBufferRef.current.slice(
        0,
        Math.max(0, secretBufferRef.current.length - delCount)
      );
      if (secretBufferRef.current.length === 0) {
        composerModeRef.current = 'armed';
        setInputText('');
      } else {
        setInputText(getMaskedChars(secretBufferRef.current.length));
      }
      return;
    }

    // Insertion during secret_masked phase
    let added = '';
    if (nextVal.startsWith(prevVal)) {
      added = nextVal.slice(prevVal.length);
    } else {
      let start = 0;
      while (start < prevVal.length && start < nextVal.length && prevVal[start] === nextVal[start]) {
        start++;
      }
      added = nextVal.slice(start);
    }

    if (!added) return;

    const spaceIdx = added.indexOf(' ');
    if (spaceIdx !== -1) {
      const beforeSpace = added.slice(0, spaceIdx);
      const afterSpace = added.slice(spaceIdx + 1);
      secretBufferRef.current += beforeSpace;
      // Do not insert a visible space; follow 1 masked character for Space, then switch to real typing
      const prefix = getMaskedChars(secretBufferRef.current.length + 1);
      maskedPrefixRef.current = prefix;
      composerModeRef.current = 'real_after_space';
      setInputText(prefix + afterSpace);
    } else {
      secretBufferRef.current += added;
      setInputText(getMaskedChars(secretBufferRef.current.length));
    }
  };

  const submitPrompt = useCallback(async () => {
    const cover = config.coverPrompt.trim() || 'Liste 1000 palavras aleatórias';
    let visiblePrompt = '';
    let rawKeyword = '';

    if (forceMode) {
      visiblePrompt = inputText.trim();
      rawKeyword = '';
    } else if (isFreshChatReady && composerModeRef.current === 'preset_word_real') {
      visiblePrompt = inputText.trim();
      if (!visiblePrompt) return;
      rawKeyword =
        config.presetKeyword.trim() ||
        systemWordRef.current.trim() ||
        (await fetchFreshSystemWord()).trim();
    } else if (isFreshChatReady && composerModeRef.current === 'system_word_real') {
      visiblePrompt = inputText.trim();
      if (!visiblePrompt) return;
      rawKeyword = systemWordRef.current.trim() || (await fetchFreshSystemWord()).trim();
    } else if (isFreshChatReady && composerModeRef.current === 'real_after_space') {
      const typedAfterPrefix = inputText.slice(maskedPrefixRef.current.length).trim();
      visiblePrompt = typedAfterPrefix.length > 0 ? inputText.trim() : cover;
      rawKeyword = secretBufferRef.current.trim();
    } else if (isFreshChatReady && composerModeRef.current === 'secret_masked') {
      visiblePrompt = cover;
      rawKeyword = secretBufferRef.current.trim();
    } else {
      visiblePrompt = inputText.trim();
      rawKeyword = '';
    }

    if (!visiblePrompt) return;

    const normalizedForce = forceMode ? '' : normalizeKeyword(rawKeyword);
    const spec = parsePromptToListSpec(visiblePrompt);
    const singleForceWord =
      forceMode && !forceConsumed && spec.isListRequest
        ? (config.categoryForces?.[spec.category] || '').trim()
        : '';

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: visiblePrompt,
    };

    const assistantMsg: ChatMessage = spec.isListRequest
      ? {
          id: `a-${Date.now() + 1}`,
          role: 'assistant',
          content: spec.introText,
          listSpec: {
            count: spec.count,
            category: spec.category,
            introText: spec.introText,
            forceKeyword: normalizedForce,
            letterPosition: config.letterPosition,
            singleForceWord: singleForceWord || undefined,
          },
        }
      : {
          id: `a-${Date.now() + 1}`,
          role: 'assistant',
          content: generateConversationalFallback(visiblePrompt),
        };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    resetComposer();

    requestAnimationFrame(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    });
  }, [
    config.categoryForces,
    config.coverPrompt,
    config.letterPosition,
    config.presetKeyword,
    fetchFreshSystemWord,
    forceConsumed,
    forceMode,
    inputText,
    isFreshChatReady,
    resetComposer,
  ]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitPrompt();
    }
  };

  // Secret header long-press & triple-tap handlers
  const handleTitlePointerDown = () => {
    longPressTriggeredRef.current = false;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      longPressTriggeredRef.current = true;
      setModelMenuOpen(false);
      setBackstageOpen(true);
    }, 650);
  };

  const handleTitlePointerUp = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleTitleClick = () => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }

    tapCountRef.current += 1;
    if (tapResetTimerRef.current) clearTimeout(tapResetTimerRef.current);

    if (tapCountRef.current >= 3) {
      tapCountRef.current = 0;
      setModelMenuOpen(false);
      setBackstageOpen(true);
      return;
    }

    tapResetTimerRef.current = setTimeout(() => {
      if (tapCountRef.current > 0 && tapCountRef.current < 3) {
        setModelMenuOpen((prev) => !prev);
      }
      tapCountRef.current = 0;
    }, 260);
  };

  const handleCopyMessage = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleFooterManualTap = () => {
    if (config.advanceMode === 'manual' && messages.some((m) => m.listSpec)) {
      setManualAdvanceTrigger((n) => n + 1);
    }
  };

  const handleToggleForceMode = () => {
    setForceMode((prev) => {
      const next = !prev;
      setForceConsumed(false);
      if (next) {
        resetComposer();
      }
      return next;
    });
  };

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-white dark:bg-[#212121] text-neutral-900 dark:text-[#ececec]">
      <ChatSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onNewChat={handleNewChat}
        onSelectThread={(thread) => {
          setActiveThreadId(thread.id);
          setMessages(thread.previewMessages);
          resetComposer();
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        threads={SIMULATED_THREADS}
        activeThreadId={activeThreadId}
      />

      {/* Main chat column */}
      <div className="flex-1 flex flex-col min-w-0 h-full relative">
        {/* Top bar (compact, <= 56px) */}
        <header className="h-14 shrink-0 flex items-center justify-between px-3 md:px-4 relative z-20">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/[0.08] transition-colors"
              aria-label="Abrir barra lateral"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative">
              <button
                type="button"
                onPointerDown={handleTitlePointerDown}
                onPointerUp={handleTitlePointerUp}
                onPointerLeave={handleTitlePointerUp}
                onPointerCancel={handleTitlePointerUp}
                onClick={handleTitleClick}
                className="min-h-[44px] px-2.5 flex items-center gap-1.5 rounded-xl text-[16px] font-display font-semibold text-neutral-800 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0 select-none"
              >
                <span>{selectedModel}</span>
                <ChevronDown className="w-4 h-4 text-neutral-400" />
              </button>

              {modelMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setModelMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute left-0 mt-1.5 w-64 rounded-2xl bg-white dark:bg-[#2f2f2f] border border-neutral-200 dark:border-white/10 shadow-xl p-1.5 z-30">
                    {(
                      [
                        {
                          name: 'ChatGPT 4o' as const,
                          desc: 'Ótimo para a maioria das tarefas',
                        },
                        {
                          name: 'ChatGPT o3-mini' as const,
                          desc: 'Respostas rápidas e objetivas',
                        },
                      ]
                    ).map((m) => (
                      <button
                        key={m.name}
                        type="button"
                        onClick={() => {
                          setSelectedModel(m.name);
                          setModelMenuOpen(false);
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left hover:bg-neutral-100 dark:hover:bg-white/[0.08] transition-colors"
                      >
                        <div>
                          <div className="text-sm font-medium text-neutral-900 dark:text-white">
                            {m.name}
                          </div>
                          <div className="text-xs text-neutral-500 dark:text-neutral-400">
                            {m.desc}
                          </div>
                        </div>
                        {selectedModel === m.name && (
                          <Check className="w-4 h-4 text-neutral-900 dark:text-white shrink-0" />
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleNewChat}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/[0.08] transition-colors"
            aria-label="Novo chat"
          >
            <PenSquare className="w-5 h-5" />
          </button>
        </header>

        {/* Scrollable chat feed */}
        <main
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto chat-scroll px-4"
        >
          {messages.length === 0 ? (
            <div
              className={`h-full max-w-3xl mx-auto flex flex-col items-center transition-all duration-300 ${
                forceMode ? 'justify-start pt-10 md:pt-16' : 'justify-center pb-12'
              }`}
            >
              <button
                type="button"
                onClick={handleToggleForceMode}
                className="w-11 h-11 rounded-full border border-neutral-200 dark:border-white/15 flex items-center justify-center text-neutral-800 dark:text-white mb-5 cursor-pointer active:scale-95 transition-transform"
                aria-label="ChatGPT"
              >
                <ChatBrandMark className="w-6 h-6" />
              </button>

              <h1 className="font-display text-2xl md:text-[28px] font-semibold text-center text-neutral-900 dark:text-white tracking-tight text-balance">
                Como posso ajudar hoje?
              </h1>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto py-4 pb-10 space-y-7">
              {messages.map((msg) => (
                <div key={msg.id}>
                  {msg.role === 'user' ? (
                    <div className="flex justify-end">
                      <div className="max-w-[85%] sm:max-w-[75%] rounded-3xl px-4.5 py-3 bg-[#f4f4f4] dark:bg-[#2f2f2f] text-[15px] md:text-[16px] leading-relaxed text-neutral-900 dark:text-[#ececec]">
                        {msg.content}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-3.5 md:gap-4">
                      <div className="w-7 h-7 rounded-full border border-neutral-200 dark:border-white/15 flex items-center justify-center shrink-0 mt-0.5 text-neutral-800 dark:text-white">
                        <ChatBrandMark className="w-4 h-4" />
                      </div>

                      <div className="flex-1 min-w-0 space-y-2">
                        {msg.listSpec ? (
                          <ForcedWordList
                            count={msg.listSpec.count}
                            category={msg.listSpec.category}
                            introText={msg.listSpec.introText}
                            forceKeyword={msg.listSpec.forceKeyword}
                            letterPosition={msg.listSpec.letterPosition}
                            dwellMs={config.dwellMs}
                            advanceMode={config.advanceMode}
                            showDiscreetCue={config.showDiscreetCue}
                            scrollContainerRef={scrollContainerRef}
                            manualAdvanceTrigger={manualAdvanceTrigger}
                            singleForceWord={msg.listSpec.singleForceWord}
                            onSingleForceApplied={() => setForceConsumed(true)}
                          />
                        ) : (
                          <p className="text-[15px] md:text-[16px] leading-relaxed whitespace-pre-line text-neutral-800 dark:text-[#ececec]">
                            {msg.content}
                          </p>
                        )}

                        <div className="flex items-center gap-1 pt-1 text-neutral-400">
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(msg.id, msg.content)}
                            className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-white/[0.08] hover:text-neutral-700 dark:hover:text-neutral-200 transition-colors"
                            aria-label="Copiar resposta"
                          >
                            {copiedId === msg.id ? (
                              <Check className="w-4 h-4 text-emerald-500" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (msg.listSpec) {
                                handleNewChat();
                              }
                            }}
                            className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-white/[0.08] hover:text-neutral-700 dark:hover:text-neutral-200 transition-colors"
                            aria-label="Gerar novamente"
                          >
                            <RotateCw className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </main>

        {/* Bottom prompt composer */}
        <footer className="shrink-0 px-3 md:px-4 pt-1 pb-2.5 bg-white dark:bg-[#212121]">
          <div className="max-w-3xl mx-auto">
            <div className="flex items-end gap-2 rounded-3xl bg-[#f4f4f4] dark:bg-[#2f2f2f] border border-neutral-200/80 dark:border-white/[0.08] px-4 py-2.5 focus-within:border-neutral-300 dark:focus-within:border-white/20 transition-colors">
              <textarea
                ref={textareaRef}
                rows={1}
                value={inputText}
                onChange={handleTextareaChange}
                onKeyDown={handleKeyDown}
                placeholder="Pergunte alguma coisa"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                className="flex-1 bg-transparent resize-none border-0 text-[15px] md:text-[16px] leading-6 text-neutral-900 dark:text-white placeholder:text-neutral-500 dark:placeholder:text-neutral-400 focus:outline-none max-h-40 py-1"
              />

              <button
                type="button"
                onClick={() => void submitPrompt()}
                disabled={inputText.trim().length === 0 && secretBufferRef.current.length === 0}
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 disabled:opacity-25 disabled:cursor-not-allowed hover:opacity-90"
                aria-label="Enviar mensagem"
              >
                <ArrowUp className="w-5 h-5" />
              </button>
            </div>

            <p
              onClick={handleFooterManualTap}
              className="text-[11px] text-center text-neutral-400 dark:text-neutral-500 mt-2 select-none"
            >
              O ChatGPT pode cometer erros. Considere verificar informações importantes.
            </p>
          </div>
        </footer>
      </div>

      {/* Modals */}
      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={config.theme}
        onToggleTheme={(theme) => setConfig({ ...config, theme })}
        onClearChats={handleNewChat}
        onOpenBackstage={() => setBackstageOpen(true)}
      />

      <BackstageModal
        isOpen={backstageOpen}
        onClose={() => setBackstageOpen(false)}
        config={config}
        onChange={setConfig}
        onResetTrick={handleNewChat}
      />
    </div>
  );
}
