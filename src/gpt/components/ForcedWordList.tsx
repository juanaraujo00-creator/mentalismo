import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  generateInitialList,
  getExactAsciiLetterAt,
  pickForcedWords,
  pickNormalWords,
} from '../data/wordBanks';
import { AdvanceMode, ListCategory } from '../types/magic';

interface WordRowProps {
  index: number;
  word: string;
  setRef: (index: number, el: HTMLLIElement | null) => void;
}

const WordRow = memo(function WordRow({ index, word, setRef }: WordRowProps) {
  return (
    <li
      ref={(el) => setRef(index, el)}
      className="flex items-baseline gap-3 py-1.5 leading-relaxed text-[15px] md:text-[16px] text-neutral-800 dark:text-[#ececec] select-text"
    >
      <span className="font-mono-nums text-xs md:text-[13px] text-neutral-400 dark:text-neutral-500 w-10 shrink-0 text-right select-none">
        {index + 1}.
      </span>
      <span className="font-normal tracking-[-0.005em]">{word}</span>
    </li>
  );
});

interface ForcedWordListProps {
  count: number;
  category: ListCategory;
  introText: string;
  forceKeyword: string;
  letterPosition: number;
  dwellMs: number;
  advanceMode: AdvanceMode;
  showDiscreetCue: boolean;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  manualAdvanceTrigger: number;
  onStepChange?: (stepIndex: number, totalSteps: number) => void;
  /** Single forced word for the alternate mode (placed at top visible row on stop-tap after 1st demo scroll) */
  singleForceWord?: string;
  onSingleForceApplied?: () => void;
}

export function ForcedWordList({
  count,
  category,
  introText,
  forceKeyword,
  letterPosition,
  dwellMs,
  advanceMode,
  showDiscreetCue,
  scrollContainerRef,
  manualAdvanceTrigger,
  onStepChange,
  singleForceWord,
  onSingleForceApplied,
}: ForcedWordListProps) {
  const [items, setItems] = useState<string[]>(() => generateInitialList(category, count));
  const [streamedCount, setStreamedCount] = useState<number>(0);
  const [isThinking, setIsThinking] = useState<boolean>(true);
  const [displayStep, setDisplayStep] = useState<number>(-1);

  const itemsRef = useRef<string[]>(items);
  itemsRef.current = items;

  const streamedCountRef = useRef<number>(streamedCount);
  streamedCountRef.current = streamedCount;

  const rowRefs = useRef<(HTMLLIElement | null)[]>([]);
  const setRowRef = useCallback((index: number, el: HTMLLIElement | null) => {
    rowRefs.current[index] = el;
  }, []);

  const engineRef = useRef({
    stepIndex: -1,
    hasStartedScrolling: false,
    stopCommitted: false,
    lastStopScrollTop: 0,
    initialScrollTop: 0,
    isTouching: false,
    hasRestoredAfterFinish: false,
    dwellTimer: null as ReturnType<typeof setTimeout> | null,
    lastManualTrigger: manualAdvanceTrigger,
  });

  // Initial realistic AI streaming sequence (~1.1s total)
  useEffect(() => {
    let cancelled = false;
    setIsThinking(true);
    setStreamedCount(0);

    const startTimeout = setTimeout(() => {
      if (cancelled) return;
      setIsThinking(false);

      const batchSize = count <= 150 ? 12 : 42;
      const interval = setInterval(() => {
        if (cancelled) {
          clearInterval(interval);
          return;
        }
        setStreamedCount((prev) => {
          const next = Math.min(count, prev + batchSize);
          if (next >= count) {
            clearInterval(interval);
          }
          return next;
        });
      }, 24);
    }, 340);

    return () => {
      cancelled = true;
      clearTimeout(startTimeout);
    };
  }, [count]);

  // Manual advance trigger from discreet magician control
  useEffect(() => {
    if (manualAdvanceTrigger === engineRef.current.lastManualTrigger) return;
    engineRef.current.lastManualTrigger = manualAdvanceTrigger;
    if (!forceKeyword) return;

    const eng = engineRef.current;
    const container = scrollContainerRef.current;
    if (eng.stepIndex < forceKeyword.length) {
      eng.stopCommitted = true;
      eng.hasStartedScrolling = true;
      eng.lastStopScrollTop = container ? container.scrollTop : 0;
    }
  }, [manualAdvanceTrigger, forceKeyword, scrollContainerRef]);

  // Binary search visible row range inside scroll container
  const getVisibleRange = useCallback((): { first: number; last: number } => {
    const container = scrollContainerRef.current;
    const maxLen = Math.min(streamedCountRef.current, itemsRef.current.length);
    if (!container || maxLen === 0) return { first: 0, last: 0 };

    const cRect = container.getBoundingClientRect();
    const cTop = cRect.top;
    const cBottom = cRect.bottom;

    // Binary search for first visible row (bottom > cTop)
    let lo = 0;
    let hi = maxLen - 1;
    let first = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const el = rowRefs.current[mid];
      if (!el) {
        hi = mid - 1;
        continue;
      }
      const r = el.getBoundingClientRect();
      if (r.bottom > cTop) {
        first = mid;
        hi = mid - 1;
      } else {
        lo = mid + 1;
      }
    }

    // Scan forward for last visible row (top < cBottom)
    let last = first;
    while (last + 1 < maxLen) {
      const el = rowRefs.current[last + 1];
      if (!el) break;
      const r = el.getBoundingClientRect();
      if (r.top < cBottom) {
        last++;
      } else {
        break;
      }
    }

    return { first, last };
  }, [scrollContainerRef]);

  // Populate a window [startIdx, endIdx] with words matching targetLetter (or normal if null)
  const enforceWindow = useCallback(
    (startIdx: number, endIdx: number, targetLetter: string | null, forceAllInWindow: boolean) => {
      const current = itemsRef.current;
      const len = current.length;
      const clampedStart = Math.max(0, startIdx);
      const clampedEnd = Math.min(len - 1, endIdx);
      if (clampedEnd < clampedStart) return;

      const indicesToUpdate: number[] = [];
      const avoid = new Set<string>();

      for (let i = Math.max(0, clampedStart - 6); i <= Math.min(len - 1, clampedEnd + 6); i++) {
        avoid.add(current[i].toLowerCase());
      }

      for (let i = clampedStart; i <= clampedEnd; i++) {
        if (targetLetter) {
          const existingChar = getExactAsciiLetterAt(current[i], letterPosition);
          if (existingChar !== targetLetter) {
            indicesToUpdate.push(i);
          }
        } else if (forceAllInWindow) {
          indicesToUpdate.push(i);
        }
      }

      if (indicesToUpdate.length === 0) return;

      const replacements = targetLetter
        ? pickForcedWords(category, targetLetter, letterPosition, indicesToUpdate.length, avoid)
        : pickNormalWords(category, indicesToUpdate.length, avoid);

      const next = [...current];
      indicesToUpdate.forEach((rowIdx, idx) => {
        next[rowIdx] = replacements[idx];
      });
      itemsRef.current = next;
      setItems(next);
    },
    [category, letterPosition]
  );

  // Attach scroll & touch/pointer listeners to container
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || !forceKeyword) return;

    const eng = engineRef.current;
    eng.initialScrollTop = container.scrollTop;

    const handlePointerDown = () => {
      eng.isTouching = true;
      if (eng.dwellTimer) {
        clearTimeout(eng.dwellTimer);
        eng.dwellTimer = null;
      }
    };

    const scheduleDwellCheck = () => {
      if (eng.dwellTimer) clearTimeout(eng.dwellTimer);
      eng.dwellTimer = setTimeout(() => {
        if (eng.isTouching) return;
        if (!eng.hasStartedScrolling) return;
        if (eng.stepIndex >= forceKeyword.length) return;

        if (eng.stepIndex >= 0) {
          // Safety-net ensure visible viewport rows match current target letter
          const { first, last } = getVisibleRange();
          const targetChar = forceKeyword[eng.stepIndex];
          enforceWindow(first - 4, last + 4, targetChar, false);
        }

        // Demo scroll (-1) always commits after dwellMs; forced steps respect advanceMode
        if (eng.stepIndex === -1 || advanceMode === 'auto') {
          eng.stopCommitted = true;
          eng.lastStopScrollTop = container.scrollTop;
        }
      }, dwellMs);
    };

    const handlePointerUp = () => {
      eng.isTouching = false;
      scheduleDwellCheck();
    };

    const handleScroll = () => {
      if (streamedCountRef.current < Math.min(count, 35)) return;

      if (eng.dwellTimer) {
        clearTimeout(eng.dwellTimer);
        eng.dwellTimer = null;
      }

      const currentScrollTop = container.scrollTop;
      const { first, last } = getVisibleRange();

      // First scroll is the magician's unforced demonstration scroll (stepIndex === -1)
      if (!eng.hasStartedScrolling) {
        if (Math.abs(currentScrollTop - eng.initialScrollTop) >= 45) {
          eng.hasStartedScrolling = true;
          setDisplayStep(-1);
        }
        scheduleDwellCheck();
        return;
      }

      // Check if previous stop was committed and user scrolled >= 85px away
      if (eng.stopCommitted && Math.abs(currentScrollTop - eng.lastStopScrollTop) >= 85) {
        eng.stepIndex += 1;
        eng.stopCommitted = false;
        setDisplayStep(eng.stepIndex);
        onStepChange?.(eng.stepIndex, forceKeyword.length);

        if (eng.stepIndex < forceKeyword.length) {
          const nextChar = forceKeyword[eng.stepIndex];
          enforceWindow(first - 24, last + 30, nextChar, false);
        } else if (!eng.hasRestoredAfterFinish) {
          // All letters complete — restore full list natural randomness
          eng.hasRestoredAfterFinish = true;
          const fresh = generateInitialList(category, count);
          itemsRef.current = fresh;
          setItems(fresh);
          return;
        }
      }

      // Keep offscreen lookahead buffer stocked for current active forced step
      if (eng.stepIndex >= 0 && eng.stepIndex < forceKeyword.length) {
        const targetChar = forceKeyword[eng.stepIndex];
        enforceWindow(first - 18, last + 26, targetChar, false);
      }

      scheduleDwellCheck();
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    container.addEventListener('pointerdown', handlePointerDown, { passive: true });
    container.addEventListener('pointerup', handlePointerUp, { passive: true });
    container.addEventListener('pointercancel', handlePointerUp, { passive: true });

    return () => {
      container.removeEventListener('scroll', handleScroll);
      container.removeEventListener('pointerdown', handlePointerDown);
      container.removeEventListener('pointerup', handlePointerUp);
      container.removeEventListener('pointercancel', handlePointerUp);
      if (eng.dwellTimer) clearTimeout(eng.dwellTimer);
    };
  }, [
    scrollContainerRef,
    forceKeyword,
    category,
    dwellMs,
    advanceMode,
    count,
    getVisibleRange,
    enforceWindow,
    onStepChange,
  ]);

  const onSingleForceAppliedRef = useRef(onSingleForceApplied);
  onSingleForceAppliedRef.current = onSingleForceApplied;
  const singleForceDoneRef = useRef(false);

  // Alternate single-word force engine:
  // 1) First scroll (demo) never forces.
  // 2) After demo scroll settles, user can scroll up/down freely.
  // 3) When user taps/clicks during active scroll to stop it, immediately forces the first
  //    fully visible row and snaps it cleanly to the top (so no clipped word peeks above it).
  // 4) The force is only permanently consumed after the forced word remains stopped on screen
  //    for 1 full second (1000ms). If the user scrolls again or changes direction before 1s,
  //    it stays armed and quietly restores the old word once offscreen or on the next force.
  useEffect(() => {
    const targetWord = (singleForceWord || '').trim();
    const container = scrollContainerRef.current;
    if (!container || !targetWord || singleForceDoneRef.current) return;

    const state = {
      phase: 'demo' as 'demo' | 'armed' | 'confirming' | 'done',
      initialScrollTop: container.scrollTop,
      demoMoved: false,
      isTouching: false,
      lastScrollTime: 0,
      ignoreScrollUntil: 0,
      forcedAtScrollTop: 0,
      settleTimer: null as ReturnType<typeof setTimeout> | null,
      holdTimer: null as ReturnType<typeof setTimeout> | null,
      confirmTimer: null as ReturnType<typeof setTimeout> | null,
      pendingRestore: null as { idx: number; original: string } | null,
      downX: 0,
      downY: 0,
      isDragging: false,
      wasScrollingAtDown: false,
    };

    const clearTimers = () => {
      if (state.settleTimer) {
        clearTimeout(state.settleTimer);
        state.settleTimer = null;
      }
      if (state.holdTimer) {
        clearTimeout(state.holdTimer);
        state.holdTimer = null;
      }
      if (state.confirmTimer) {
        clearTimeout(state.confirmTimer);
        state.confirmTimer = null;
      }
    };

    const restorePendingIfOffscreen = () => {
      const pending = state.pendingRestore;
      if (!pending) return;
      const el = rowRefs.current[pending.idx];
      if (!el) return;
      const cRect = container.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (r.bottom < cRect.top - 12 || r.top > cRect.bottom + 12) {
        const current = itemsRef.current;
        if (current[pending.idx] !== pending.original) {
          const next = [...current];
          next[pending.idx] = pending.original;
          itemsRef.current = next;
          setItems(next);
        }
        state.pendingRestore = null;
      }
    };

    const cancelConfirmAndRearm = () => {
      if (state.confirmTimer) {
        clearTimeout(state.confirmTimer);
        state.confirmTimer = null;
      }
      if (state.phase === 'confirming') {
        state.phase = 'armed';
      }
    };

    const applyForceAtTop = () => {
      if (state.phase !== 'armed' || singleForceDoneRef.current) return;
      const maxLen = Math.min(streamedCountRef.current, itemsRef.current.length);
      if (maxLen === 0) return;

      const cRect = container.getBoundingClientRect();
      const maxScrollTop = Math.max(0, container.scrollHeight - container.clientHeight);
      const { first } = getVisibleRange();
      let targetIdx = first;

      // Never leave a clipped row peeking above the forced word:
      // If the first intersecting row is partially clipped at the top, pick the next row
      // (as long as we have room to snap it cleanly to the very top of the viewport).
      const firstEl = rowRefs.current[first];
      if (firstEl) {
        const firstRect = firstEl.getBoundingClientRect();
        if (firstRect.top < cRect.top - 10 && first + 1 < maxLen) {
          const nextEl = rowRefs.current[first + 1];
          if (nextEl) {
            const nextRect = nextEl.getBoundingClientRect();
            const neededDelta = nextRect.top - cRect.top;
            if (container.scrollTop + neededDelta <= maxScrollTop + 2) {
              targetIdx = first + 1;
            }
          }
        }
      }

      const current = itemsRef.current;
      const next = [...current];

      // Restore any previous unconfirmed forced word before placing the new one
      let originalAtTarget = next[targetIdx];
      if (state.pendingRestore) {
        if (state.pendingRestore.idx === targetIdx) {
          originalAtTarget = state.pendingRestore.original;
        } else {
          next[state.pendingRestore.idx] = state.pendingRestore.original;
        }
      }

      next[targetIdx] = targetWord;
      itemsRef.current = next;
      setItems(next);
      state.pendingRestore = { idx: targetIdx, original: originalAtTarget };

      // Snap the forced row cleanly to the top edge of the scroll viewport (0px cut-off above)
      const targetEl = rowRefs.current[targetIdx];
      if (targetEl) {
        const tRect = targetEl.getBoundingClientRect();
        const delta = tRect.top - cRect.top;
        if (Math.abs(delta) > 0.5) {
          const snappedTop = Math.max(0, Math.min(maxScrollTop, container.scrollTop + delta));
          state.ignoreScrollUntil = Date.now() + 140;
          container.scrollTop = snappedTop;
        }
      }

      state.forcedAtScrollTop = container.scrollTop;
      state.phase = 'confirming';

      if (state.holdTimer) {
        clearTimeout(state.holdTimer);
        state.holdTimer = null;
      }
      if (state.confirmTimer) clearTimeout(state.confirmTimer);
      state.confirmTimer = setTimeout(() => {
        if (state.phase !== 'confirming' || singleForceDoneRef.current) return;
        if (Math.abs(container.scrollTop - state.forcedAtScrollTop) < 12 && !state.isDragging) {
          state.phase = 'done';
          singleForceDoneRef.current = true;
          state.pendingRestore = null;
          clearTimers();
          onSingleForceAppliedRef.current?.();
        } else {
          cancelConfirmAndRearm();
        }
      }, 1000);
    };

    const scheduleDemoSettle = () => {
      if (state.phase !== 'demo' || !state.demoMoved) return;
      if (state.settleTimer) clearTimeout(state.settleTimer);
      state.settleTimer = setTimeout(() => {
        if (state.phase === 'demo' && state.demoMoved && !state.isTouching) {
          state.phase = 'armed';
        }
      }, 280);
    };

    const handleScroll = () => {
      if (state.phase === 'done' || singleForceDoneRef.current) return;
      if (Date.now() < state.ignoreScrollUntil) return;
      if (streamedCountRef.current < Math.min(count, 35)) return;

      state.lastScrollTime = Date.now();

      if (state.phase === 'confirming') {
        if (Math.abs(container.scrollTop - state.forcedAtScrollTop) >= 12) {
          cancelConfirmAndRearm();
        }
      }

      if (state.phase === 'armed') {
        restorePendingIfOffscreen();
      }

      if (state.phase === 'demo') {
        if (Math.abs(container.scrollTop - state.initialScrollTop) >= 40) {
          state.demoMoved = true;
        }
        scheduleDemoSettle();
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (state.phase === 'done' || singleForceDoneRef.current) return;
      state.isTouching = true;
      state.downX = e.clientX;
      state.downY = e.clientY;
      state.isDragging = false;
      state.wasScrollingAtDown =
        state.lastScrollTime > 0 && Date.now() - state.lastScrollTime < 500;

      if (state.settleTimer) {
        clearTimeout(state.settleTimer);
        state.settleTimer = null;
      }

      if (state.phase === 'armed' && state.wasScrollingAtDown) {
        if (state.holdTimer) clearTimeout(state.holdTimer);
        state.holdTimer = setTimeout(() => {
          if (state.phase === 'armed' && state.isTouching && !state.isDragging) {
            applyForceAtTop();
          }
        }, 160);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!state.isTouching || state.phase === 'done' || singleForceDoneRef.current) return;
      const dx = e.clientX - state.downX;
      const dy = e.clientY - state.downY;
      if (Math.hypot(dx, dy) >= 10) {
        state.isDragging = true;
        if (state.holdTimer) {
          clearTimeout(state.holdTimer);
          state.holdTimer = null;
        }
        if (state.phase === 'confirming') {
          cancelConfirmAndRearm();
        }
      }
    };

    const handlePointerUp = () => {
      if (state.phase === 'done' || singleForceDoneRef.current) return;
      const wasTapToStop =
        state.phase === 'armed' &&
        state.wasScrollingAtDown &&
        !state.isDragging;

      state.isTouching = false;
      state.wasScrollingAtDown = false;
      if (state.holdTimer) {
        clearTimeout(state.holdTimer);
        state.holdTimer = null;
      }

      if (wasTapToStop) {
        applyForceAtTop();
        return;
      }

      if (state.phase === 'demo' && state.demoMoved) {
        scheduleDemoSettle();
      }
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    container.addEventListener('pointerdown', handlePointerDown, { passive: true });
    container.addEventListener('pointermove', handlePointerMove, { passive: true });
    container.addEventListener('pointerup', handlePointerUp, { passive: true });
    container.addEventListener('pointercancel', handlePointerUp, { passive: true });

    return () => {
      container.removeEventListener('scroll', handleScroll);
      container.removeEventListener('pointerdown', handlePointerDown);
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerup', handlePointerUp);
      container.removeEventListener('pointercancel', handlePointerUp);
      clearTimers();
    };
  }, [singleForceWord, scrollContainerRef, count, getVisibleRange]);

  const visibleSlice = items.slice(0, streamedCount);

  return (
    <div className="space-y-3">
      {isThinking ? (
        <div className="flex items-center gap-2 py-1 text-sm text-neutral-500 dark:text-neutral-400">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-neutral-400 dark:bg-neutral-500 animate-pulse" />
          <span>Gerando lista...</span>
        </div>
      ) : (
        <>
          <p className="text-[15px] md:text-[16px] leading-relaxed text-neutral-800 dark:text-[#ececec]">
            {introText}
          </p>

          <ol className="pt-1 pb-2 divide-y divide-neutral-100/80 dark:divide-white/[0.04]">
            {visibleSlice.map((word, idx) => (
              <WordRow key={idx} index={idx} word={word} setRef={setRowRef} />
            ))}
          </ol>

          {streamedCount >= count && (
            <p className="text-[15px] text-neutral-600 dark:text-neutral-400 pt-2">
              Se quiser que eu filtre por tema, número de sílabas ou ordem alfabética, é só pedir.
            </p>
          )}
        </>
      )}

      {showDiscreetCue && forceKeyword && (
        <div
          aria-hidden="true"
          className="fixed bottom-3 right-3 z-10 pointer-events-none select-none text-[10px] font-mono-nums text-neutral-400/35 dark:text-neutral-500/30"
        >
          {displayStep < 0
            ? 'demo'
            : displayStep < forceKeyword.length
              ? `${displayStep + 1}/${forceKeyword.length}·${forceKeyword[displayStep]}`
              : 'ok'}
        </div>
      )}
    </div>
  );
}
