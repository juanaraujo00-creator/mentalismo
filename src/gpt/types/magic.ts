export type ListCategory = 'palavras' | 'filmes' | 'musicas' | 'animais' | 'paises' | 'objetos' | 'famosos';

export type AdvanceMode = 'auto' | 'manual';

export type ThemeMode = 'dark' | 'light';

export interface MagicConfig {
  /** Fixed keyword set in Backstage (optional if using live masked typing) */
  presetKeyword: string;
  /** Whether live masked typing is active on a fresh prompt */
  maskedTyping: boolean;
  /** Visible cover text shown while typing the secret keyword */
  coverPrompt: string;
  /** 1-indexed letter position to force (default 3 = 3rd letter) */
  letterPosition: number;
  /** Dwell duration (ms) after stopping scroll before next scroll advances step */
  dwellMs: number;
  /** Auto advance on scroll after dwell, or manual discreet tap */
  advanceMode: AdvanceMode;
  /** Subtle low-contrast step cue for the magician */
  showDiscreetCue: boolean;
  /** UI theme */
  theme: ThemeMode;
  /** Single forced word per list category (used in the alternate logo-toggled mode) */
  categoryForces: Record<ListCategory, string>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  /** If this assistant message is a generated word list */
  listSpec?: {
    count: number;
    category: ListCategory;
    introText: string;
    /** Normalized uppercase ASCII keyword (e.g. "CAVALO"), empty if unforced */
    forceKeyword: string;
    letterPosition: number;
    /** Single word to force at the top visible row on stop-tap (alternate mode) */
    singleForceWord?: string;
  };
}

export interface SimulatedThread {
  id: string;
  title: string;
  dateGroup: string;
  previewMessages: ChatMessage[];
}
