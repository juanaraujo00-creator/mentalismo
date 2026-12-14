import React, { useState, useEffect, useRef } from "react";
import {
  SearchEntry,
  LiveTypingData,
  MagicianViewMode,
} from "../types";
import { GiantPeek } from "./peek_modes/GiantPeek";
import { CalculatorPeek } from "./peek_modes/CalculatorPeek";
import { NotesPeek } from "./peek_modes/NotesPeek";
import { MinimalPeek } from "./peek_modes/MinimalPeek";
import { HistoryPeek } from "./peek_modes/HistoryPeek";
import { QRCodeModal } from "./QRCodeModal";
import { SmartwatchModal } from "./SmartwatchModal";
import { PredictionQRModal } from "./PredictionQRModal";
import { getPublicAppUrl } from "../utils/urls";
import { triggerHapticFeedback, speakSecretText } from "../utils/magicSignals";
import {
  requestNotificationPermission,
  sendPeekNotification,
  subscribeToWebPush,
  unsubscribeFromWebPush,
  sendTestWebPush,
  hasDeliveredNotificationTag,
} from "../utils/notifications";
import {
  Eye,
  Calculator,
  FileText,
  Clock,
  History,
  QrCode,
  Volume2,
  VolumeX,
  Vibrate,
  RefreshCw,
  Sparkles,
  Send,
  Zap,
  Globe,
  Watch,
  Wand2,
  PenTool,
  BookOpen,
  Download,
  MessageSquare,
  SlidersHorizontal,
  Cloud,
  CloudOff,
  LogOut,
  CheckCircle2,
} from "lucide-react";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  ADMIN_EMAIL,
  auth,
  completeRedirectSignIn,
  isAuthorizedAdmin,
  readAcronymSettingsFromCloud,
  saveAcronymSettingsToCloud,
  signInAdminWithGoogle,
  signInAdminWithRedirect,
  signOutAdmin,
} from "../firebase";

interface MagicianDashboardProps {
  onSwitchToSpectator: () => void;
}

export const MagicianDashboard: React.FC<MagicianDashboardProps> = ({
  onSwitchToSpectator,
}) => {
  const [viewMode, setViewMode] = useState<MagicianViewMode>("giant");
  const [searches, setSearches] = useState<SearchEntry[]>([]);
  const [latestSearch, setLatestSearch] = useState<SearchEntry | null>(null);
  const [liveTyping, setLiveTyping] = useState<LiveTypingData | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isQrOpen, setIsQrOpen] = useState(false);
  const [isPredictionQrOpen, setIsPredictionQrOpen] = useState(false);
  const [predictionTarget, setPredictionTarget] = useState<"images" | "web" | "maps">("images");
  const [isSmartwatchModalOpen, setIsSmartwatchModalOpen] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [vibrateEnabled, setVibrateEnabled] = useState(true);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const saved = localStorage.getItem("magic_push_enabled");
    if (saved === "false") return false;
    return "Notification" in window && Notification.permission === "granted";
  });
  const [discreetNotification, setDiscreetNotification] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("magic_push_discreet") === "true";
  });
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushReason, setPushReason] = useState<string | null>(null);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);
  const [serverPushSubscribers, setServerPushSubscribers] = useState<number>(0);
  const [delayedPushCountdown, setDelayedPushCountdown] = useState<number | null>(null);
  const [activeSession, setActiveSession] = useState("default");
  const [testSearchInput, setTestSearchInput] = useState("");
  const [wordSource, setWordSource] = useState<"internal" | "inject">("inject");
  const [isUpdatingSource, setIsUpdatingSource] = useState(false);
  const [acronymPresetKeyword, setAcronymPresetKeyword] = useState("");
  const [acronymMaskedText, setAcronymMaskedText] = useState("História do Brasil");
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudSaveStatus, setCloudSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [cloudErrorMsg, setCloudErrorMsg] = useState<string | null>(null);
  const pushSubscribedRef = useRef(false);
  const serverSubscribersRef = useRef(0);
  const lastPushSyncRef = useRef(0);
  const pushSyncInFlightRef = useRef(false);
  const lastSpeechIdRef = useRef("");
  const lastNotifiedIdRef = useRef("");
  const hasInitialSnapshotRef = useRef(false);
  const notificationsEnabledRef = useRef(notificationsEnabled);
  const discreetNotificationRef = useRef(discreetNotification);
  const audioEnabledRef = useRef(audioEnabled);
  const vibrateEnabledRef = useRef(vibrateEnabled);
  const lastAcronymEditRef = useRef<number>(0);
  const cloudLoadedRef = useRef(false);
  const cloudSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCloudSavedRef = useRef<string>("");

  useEffect(() => {
    notificationsEnabledRef.current = notificationsEnabled;
  }, [notificationsEnabled]);

  useEffect(() => {
    discreetNotificationRef.current = discreetNotification;
  }, [discreetNotification]);

  useEffect(() => {
    audioEnabledRef.current = audioEnabled;
  }, [audioEnabled]);

  useEffect(() => {
    vibrateEnabledRef.current = vibrateEnabled;
  }, [vibrateEnabled]);

  const spectatorUrl = getPublicAppUrl(`?s=${activeSession}`);
  const predictionUrl = getPublicAppUrl(`?s=${activeSession}#previsao`);

  const syncPushSubscription = React.useCallback(async (force = false) => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (pushSyncInFlightRef.current) return;
    if (!force && Date.now() - lastPushSyncRef.current < 60000) return;

    const savedPref = localStorage.getItem("magic_push_enabled");
    if (savedPref === "false") {
      setNotificationsEnabled(false);
      pushSubscribedRef.current = false;
      setPushSubscribed(false);
      setPushReason("disabled");
      return;
    }

    if (Notification.permission === "granted") {
      pushSyncInFlightRef.current = true;
      try {
        setNotificationsEnabled(true);
        lastPushSyncRef.current = Date.now();
        const res = await subscribeToWebPush({
          discreet: discreetNotification,
          sessionId: activeSession,
          forceNew: force,
        });
        pushSubscribedRef.current = res.ok;
        setPushSubscribed(res.ok);
        setPushReason(res.ok ? null : res.reason || "subscribe_failed");
        if (res.ok) {
          serverSubscribersRef.current = Math.max(1, serverSubscribersRef.current);
          setServerPushSubscribers((prev) => Math.max(1, prev));
        }
      } finally {
        pushSyncInFlightRef.current = false;
      }
    } else {
      setPushReason(`permission_${Notification.permission}`);
    }
  }, [discreetNotification, activeSession]);

  // Sync Web Push subscription on initial load and when returning to the tab (max once per 60s)
  useEffect(() => {
    void syncPushSubscription(false);

    const handleVisible = () => {
      if (document.visibilityState === "visible") {
        void syncPushSubscription(false);
      }
    };

    document.addEventListener("visibilitychange", handleVisible);
    return () => {
      document.removeEventListener("visibilitychange", handleVisible);
    };
  }, [syncPushSubscription]);

  // Firebase Auth & initial Firestore load for #acronimo settings
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
    });

    void completeRedirectSignIn().then((redirectedUser) => {
      if (redirectedUser) {
        setFirebaseUser(redirectedUser);
      }
    });

    let cancelled = false;
    void readAcronymSettingsFromCloud()
      .then((cloudCfg) => {
        if (cancelled || !cloudCfg) return;
        cloudLoadedRef.current = true;
        lastCloudSavedRef.current = JSON.stringify({
          p: cloudCfg.presetKeyword,
          m: cloudCfg.maskedText,
        });
        setAcronymPresetKeyword(cloudCfg.presetKeyword);
        setAcronymMaskedText(cloudCfg.maskedText);
        setCloudSaveStatus("saved");
        lastAcronymEditRef.current = Date.now();
        void fetch("/api/config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            acronymPresetKeyword: cloudCfg.presetKeyword,
            acronymMaskedText: cloudCfg.maskedText,
          }),
        }).catch(() => {});
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      unsubAuth();
      if (cloudSaveTimerRef.current) clearTimeout(cloudSaveTimerRef.current);
    };
  }, []);

  // Connect to Real-Time SSE Stream + Lightweight Polling Fallback (paused while phone locked)
  useEffect(() => {
    let disposed = false;
    let eventSource: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    let sseOpen = false;
    let pollInFlight = false;
    let lastSnapshotSig = "";
    let lastLiveSig = "";

    const syncConfigFromServer = (cfg: any, isExplicitUpdate = false) => {
      if (!cfg) return;
      if (cfg.wordSource) {
        setWordSource((prev) => (prev === cfg.wordSource ? prev : cfg.wordSource));
      }
      if ((isExplicitUpdate || !cloudLoadedRef.current) && Date.now() - lastAcronymEditRef.current > 3000) {
        if (typeof cfg.acronymPresetKeyword === "string") {
          setAcronymPresetKeyword((prev) =>
            prev === cfg.acronymPresetKeyword ? prev : cfg.acronymPresetKeyword
          );
        }
        if (typeof cfg.acronymMaskedText === "string" && cfg.acronymMaskedText.trim()) {
          setAcronymMaskedText((prev) =>
            prev === cfg.acronymMaskedText ? prev : cfg.acronymMaskedText
          );
        }
      }
    };

    const triggerFeedbackForSearch = (entry: SearchEntry) => {
      if (!entry?.id || entry.id === lastNotifiedIdRef.current) return;
      lastNotifiedIdRef.current = entry.id;

      // Signal feedback: Haptic Vibration
      if (vibrateEnabledRef.current) {
        triggerHapticFeedback();
      }

      // Signal feedback: Voice Whisper
      if (audioEnabledRef.current && entry.id !== lastSpeechIdRef.current) {
        lastSpeechIdRef.current = entry.id;
        speakSecretText(`Pesquisa: ${entry.query}`);
      }

      // Signal feedback: Smartwatch / Notification with Web Push verification fallback
      if (notificationsEnabledRef.current) {
        const discreet = discreetNotificationRef.current;
        if (!pushSubscribedRef.current || serverSubscribersRef.current === 0) {
          void sendPeekNotification(entry.query, {
            camouflaged: discreet,
            entryId: entry.id,
          });
        } else if (!document.hidden) {
          const expectedTag = `magic-peek-${entry.id}`;
          setTimeout(() => {
            if (disposed || document.hidden) return;
            void hasDeliveredNotificationTag(expectedTag).then((delivered) => {
              if (!delivered && !disposed && notificationsEnabledRef.current) {
                void sendPeekNotification(entry.query, {
                  camouflaged: discreet,
                  entryId: entry.id,
                });
              }
            });
          }, 900);
        }
      }
    };

    const applySnapshotData = (data: any, isExplicitConfig = false) => {
      if (!data || disposed) return;
      const list: SearchEntry[] = data.searches || [];
      const latest: SearchEntry | null = data.latest || null;
      const sig = `${latest?.id || ""}|${latest?.query || ""}|${list.length}|${list[0]?.id || ""}|${data.config?.wordSource || ""}|${data.pushSubscribers ?? ""}`;

      if (sig !== lastSnapshotSig) {
        lastSnapshotSig = sig;
        setSearches(list);
        setLatestSearch(latest);
        syncConfigFromServer(data.config, isExplicitConfig);

        if (typeof data.pushSubscribers === "number") {
          serverSubscribersRef.current = data.pushSubscribers;
          setServerPushSubscribers(data.pushSubscribers);
          if (
            data.pushSubscribers === 0 &&
            notificationsEnabledRef.current &&
            !document.hidden &&
            Date.now() - lastPushSyncRef.current > 60000
          ) {
            void syncPushSubscription(false);
          }
        }
      }

      if (!hasInitialSnapshotRef.current) {
        hasInitialSnapshotRef.current = true;
        if (latest?.id) {
          lastNotifiedIdRef.current = latest.id;
        }
      } else if (latest?.id && latest.id !== lastNotifiedIdRef.current) {
        triggerFeedbackForSearch(latest);
      }

      if (data.currentLiveQuery && data.currentLiveQuery[activeSession]) {
        const q = data.currentLiveQuery[activeSession].query || "";
        if (q !== lastLiveSig) {
          lastLiveSig = q;
          setLiveTyping({
            sessionId: activeSession,
            query: q,
            timestamp: data.currentLiveQuery[activeSession].timestamp,
          });
        }
      } else if (lastLiveSig !== "") {
        lastLiveSig = "";
        setLiveTyping(null);
      }
    };

    const connectSSE = () => {
      if (disposed || eventSource || document.hidden) return;
      try {
        eventSource = new EventSource("/api/searches/stream");

        eventSource.onopen = () => {
          if (disposed) return;
          sseOpen = true;
          setIsConnected(true);
        };

        eventSource.addEventListener("snapshot", (e) => {
          try {
            const data = JSON.parse(e.data);
            applySnapshotData(data, false);
          } catch (err) {
            console.error("SSE snapshot parse error", err);
          }
        });

        eventSource.addEventListener("configUpdate", (e) => {
          try {
            const cfg = JSON.parse(e.data);
            syncConfigFromServer(cfg, true);
          } catch {}
        });

        eventSource.addEventListener("liveTyping", (e) => {
          try {
            const data: LiveTypingData = JSON.parse(e.data);
            if (!activeSession || activeSession === "all" || data.sessionId === activeSession) {
              const q = data.query || "";
              if (q !== lastLiveSig) {
                lastLiveSig = q;
                setLiveTyping(data);
              }
            }
          } catch (err) {
            console.error("SSE liveTyping parse error", err);
          }
        });

        eventSource.addEventListener("newSearch", (e) => {
          try {
            const newEntry: SearchEntry = JSON.parse(e.data);
            hasInitialSnapshotRef.current = true;
            lastSnapshotSig = "";
            lastLiveSig = "";
            setSearches((prev) => [newEntry, ...prev.filter((p) => p.id !== newEntry.id)]);
            setLatestSearch(newEntry);
            setLiveTyping(null);
            triggerFeedbackForSearch(newEntry);
          } catch (err) {
            console.error("SSE newSearch parse error", err);
          }
        });

        eventSource.addEventListener("cleared", () => {
          lastSnapshotSig = "";
          lastLiveSig = "";
          setSearches([]);
          setLatestSearch(null);
          setLiveTyping(null);
        });

        eventSource.onerror = () => {
          sseOpen = false;
          setIsConnected(false);
          eventSource?.close();
          eventSource = null;
          if (reconnectTimer) clearTimeout(reconnectTimer);
          if (!disposed && !document.hidden) {
            reconnectTimer = setTimeout(connectSSE, 4000);
          }
        };
      } catch {
        sseOpen = false;
        setIsConnected(false);
      }
    };

    const pollOnce = async () => {
      if (disposed || document.hidden || pollInFlight) return;
      pollInFlight = true;
      try {
        const res = await fetch("/api/searches");
        if (res.ok && !disposed) {
          const data = await res.json();
          applySnapshotData(data, false);
          setIsConnected(true);
        }
      } catch {
        // network issue
      } finally {
        pollInFlight = false;
      }
    };

    const scheduleFallbackPoll = () => {
      if (disposed) return;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      const delay = document.hidden ? 30000 : sseOpen ? 15000 : 4000;
      fallbackTimer = setTimeout(async () => {
        await pollOnce();
        scheduleFallbackPoll();
      }, delay);
    };

    const handleVisibility = () => {
      if (disposed) return;
      if (document.hidden) {
        if (reconnectTimer) {
          clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
      } else {
        if (!eventSource) connectSSE();
        void pollOnce();
        scheduleFallbackPoll();
      }
    };

    connectSSE();
    scheduleFallbackPoll();
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (fallbackTimer) clearTimeout(fallbackTimer);
      eventSource?.close();
      eventSource = null;
    };
  }, [activeSession, syncPushSubscription]);

  const handleToggleNotifications = async () => {
    if (!notificationsEnabled) {
      const res = await requestNotificationPermission();
      if (res.granted) {
        localStorage.setItem("magic_push_enabled", "true");
        setNotificationsEnabled(true);
        const subRes = await subscribeToWebPush({
          discreet: discreetNotification,
          sessionId: activeSession,
        });
        pushSubscribedRef.current = subRes.ok;
        setPushSubscribed(subRes.ok);
        await fetch("/api/config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pushEnabled: true, pushDiscreet: discreetNotification }),
        }).catch(() => {});

        sendPeekNotification("Notificações Web Push ativadas!", {
          camouflaged: false,
          customTitle: "⌚ Smartwatch Conectado",
        });
      } else {
        // Open guidance modal for blocked permissions
        setIsSmartwatchModalOpen(true);
      }
    } else {
      localStorage.setItem("magic_push_enabled", "false");
      setNotificationsEnabled(false);
      pushSubscribedRef.current = false;
      setPushSubscribed(false);
      await unsubscribeFromWebPush();
      await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pushEnabled: false }),
      }).catch(() => {});
    }
  };

  const handleToggleDiscreet = async () => {
    const next = !discreetNotification;
    setDiscreetNotification(next);
    localStorage.setItem("magic_push_discreet", String(next));
    await fetch("/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pushDiscreet: next }),
    }).catch(() => {});
    if (notificationsEnabled) {
      const subRes = await subscribeToWebPush({ discreet: next, sessionId: activeSession });
      pushSubscribedRef.current = subRes.ok;
      setPushSubscribed(subRes.ok);
    }
  };

  const verifyOrFallbackTestNotification = async (
    term: string,
    res: { ok: boolean; sent?: number; error?: string; testTag: string; entryId: string }
  ) => {
    if (!res.ok) {
      setPushFeedback(`Notificação local enviada (${res.error || "sem inscrição no servidor"}).`);
      return;
    }
    setPushFeedback(`Push enviado (${res.sent || 1} aparelho) — verificando exibição...`);
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const delivered = await hasDeliveredNotificationTag(res.testTag);
    if (delivered) {
      setPushFeedback("Push entregue pelo Service Worker!");
      return;
    }
    const localRes = await sendPeekNotification(term, {
      camouflaged: discreetNotification,
      entryId: res.entryId,
    });
    if (localRes.ok) {
      setPushFeedback("Servidor OK, mas SW não exibiu — notificação local disparada!");
    } else {
      setPushFeedback(`Falha ao exibir no navegador: ${localRes.error || "bloqueado"}`);
    }
  };

  const handleTestNotification = async () => {
    setPushFeedback("Enviando push...");
    const term = latestSearch?.query || "Pensamento Mágico";
    let res = await sendTestWebPush(term, discreetNotification);
    if (!res.ok && res.error === "No push subscribers") {
      await syncPushSubscription(true);
      res = await sendTestWebPush(term, discreetNotification);
    }
    await verifyOrFallbackTestNotification(term, res);
  };

  const handleTestLocalNotification = async () => {
    const term = latestSearch?.query || "Teste Local";
    const localRes = await sendPeekNotification(term, {
      camouflaged: discreetNotification,
    });
    if (localRes.ok) {
      setPushFeedback("Notificação local disparada! Veja se apareceu no celular/relógio.");
    } else {
      setPushFeedback(`Bloqueado no navegador: ${localRes.error || "verifique permissões"}`);
    }
  };

  const handleForceResubscribe = async () => {
    setPushFeedback("Reativando push...");
    const res = await subscribeToWebPush({
      discreet: discreetNotification,
      sessionId: activeSession,
      forceNew: true,
    });
    pushSubscribedRef.current = res.ok;
    setPushSubscribed(res.ok);
    setPushReason(res.ok ? null : res.reason || "subscribe_failed");
    if (res.ok) {
      serverSubscribersRef.current = Math.max(1, serverSubscribersRef.current);
      setServerPushSubscribers((prev) => Math.max(1, prev));
      setPushFeedback("Inscrição Push recriada! Clique em Testar Push Agora.");
    } else {
      setPushFeedback(`Falha ao reativar: ${res.reason || "erro desconhecido"}`);
    }
  };

  const handleDelayedPushTest = () => {
    if (delayedPushCountdown !== null) return;
    let remaining = 5;
    setDelayedPushCountdown(remaining);
    setPushFeedback("Bloqueie a tela do celular agora...");
    const term = latestSearch?.query || "Teste com Tela Bloqueada";
    const timer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(timer);
        setDelayedPushCountdown(null);
        void sendTestWebPush(term, discreetNotification).then((res) => {
          void verifyOrFallbackTestNotification(term, res);
        });
      } else {
        setDelayedPushCountdown(remaining);
      }
    }, 1000);
  };

  const saveToCloudNow = async (nextPreset: string, nextMasked: string) => {
    if (!isAuthorizedAdmin(auth.currentUser)) return;
    const cleanPreset = nextPreset.trim().slice(0, 100);
    const cleanMasked = nextMasked.trim().slice(0, 200) || "História do Brasil";
    const key = JSON.stringify({ p: cleanPreset, m: cleanMasked });
    if (key === lastCloudSavedRef.current) return;

    setCloudSaveStatus("saving");
    setCloudErrorMsg(null);
    try {
      const res = await saveAcronymSettingsToCloud(cleanPreset, cleanMasked);
      if (res.ok) {
        lastCloudSavedRef.current = key;
        cloudLoadedRef.current = true;
        setCloudSaveStatus("saved");
      } else {
        setCloudSaveStatus("error");
        setCloudErrorMsg("Faça login com a conta autorizada para salvar na nuvem.");
      }
    } catch {
      setCloudSaveStatus("error");
      setCloudErrorMsg("Não foi possível salvar na nuvem.");
    }
  };

  const pushAcronymConfig = async (
    nextPreset: string,
    nextMasked: string,
    immediateCloud = false
  ) => {
    lastAcronymEditRef.current = Date.now();
    try {
      await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acronymPresetKeyword: nextPreset,
          acronymMaskedText: nextMasked,
        }),
      });
    } catch {
      // ignore
    }

    if (!isAuthorizedAdmin(auth.currentUser)) return;
    if (cloudSaveTimerRef.current) clearTimeout(cloudSaveTimerRef.current);
    if (immediateCloud) {
      void saveToCloudNow(nextPreset, nextMasked);
    } else {
      setCloudSaveStatus("saving");
      cloudSaveTimerRef.current = setTimeout(() => {
        void saveToCloudNow(nextPreset, nextMasked);
      }, 1200);
    }
  };

  const handleConnectGoogleCloud = async () => {
    setCloudErrorMsg(null);
    try {
      const user = await signInAdminWithGoogle();
      if (!user) return; // Redirect flow started
      setFirebaseUser(user);
      if (!isAuthorizedAdmin(user)) {
        setCloudSaveStatus("error");
        setCloudErrorMsg(
          `Conta detectada: ${user.email || "desconhecida"}${user.emailVerified === false ? " (e-mail não verificado)" : ""}. Entre com ${ADMIN_EMAIL} para salvar na nuvem.`
        );
        return;
      }
      if (!cloudLoadedRef.current || lastAcronymEditRef.current > 0) {
        await saveToCloudNow(acronymPresetKeyword, acronymMaskedText);
      } else {
        const existing = await readAcronymSettingsFromCloud();
        if (existing) {
          cloudLoadedRef.current = true;
          lastCloudSavedRef.current = JSON.stringify({
            p: existing.presetKeyword,
            m: existing.maskedText,
          });
          setAcronymPresetKeyword(existing.presetKeyword);
          setAcronymMaskedText(existing.maskedText);
          setCloudSaveStatus("saved");
        } else {
          await saveToCloudNow(acronymPresetKeyword, acronymMaskedText);
        }
      }
    } catch (err: any) {
      const code = err?.code ? String(err.code) : "";
      if (code === "auth/unauthorized-domain") {
        setCloudErrorMsg(
          `Domínio não autorizado no Firebase Auth (${window.location.hostname}). Adicione este domínio em Authentication > Settings > Authorized domains.`
        );
      } else if (code === "auth/popup-blocked") {
        setCloudErrorMsg(
          "Pop-up bloqueado pelo navegador. Libere pop-ups ou tente entrar por redirecionamento."
        );
      } else {
        setCloudErrorMsg(
          `Login cancelado ou bloqueado pelo navegador${code ? ` (${code})` : ""}.`
        );
      }
    }
  };

  const handleDeleteSearch = async (id?: string) => {
    try {
      await fetch(`/api/searches${id ? `?id=${id}` : ""}`, {
        method: "DELETE",
      });
      if (id) {
        setSearches((prev) => prev.filter((s) => s.id !== id));
        if (latestSearch?.id === id) {
          setLatestSearch(searches.find((s) => s.id !== id) || null);
        }
      } else {
        setSearches([]);
        setLatestSearch(null);
        setLiveTyping(null);
      }
    } catch (err) {
      console.error("Error deleting search", err);
    }
  };

  const handleSimulateTestSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testSearchInput.trim()) return;

    try {
      await fetch("/api/searches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: testSearchInput.trim(),
          sessionId: activeSession,
          isLive: false,
          device: "Teste Simulado",
        }),
      });
      setTestSearchInput("");
    } catch (err) {
      console.error("Error simulating search", err);
    }
  };

  const handleVoiceTest = () => {
    speakSecretText(latestSearch?.query ? `Pesquisa: ${latestSearch.query}` : "Sistema de voz do mágico ativo.");
  };

  const handleChangeWordSource = async (nextSource: "internal" | "inject") => {
    if (isUpdatingSource) return;
    setWordSource(nextSource);
    setIsUpdatingSource(true);
    try {
      const res = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wordSource: nextSource }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.snapshot) {
          setLatestSearch(data.snapshot.latest || null);
          setLiveTyping(null);
        }
      }
    } catch (err) {
      console.error("Error updating word source", err);
    } finally {
      setIsUpdatingSource(false);
    }
  };

  const handleRefreshInject = async () => {
    setIsUpdatingSource(true);
    try {
      const res = await fetch("/api/searches?refresh=1");
      if (res.ok) {
        const data = await res.json();
        setLatestSearch(data.latest || null);
      }
    } catch {}
    finally {
      setIsUpdatingSource(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-emerald-500/30">
      {/* Top Magician Navbar */}
      <header className="border-b border-slate-800/80 bg-slate-900/90 backdrop-blur-md sticky top-0 z-40 px-4 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Logo & Status */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-emerald-950">
              <Sparkles size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-sm sm:text-base text-white tracking-tight">
                  Painel do Mágico
                </h1>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${
                    isConnected
                      ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                      : "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isConnected ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
                    }`}
                  />
                  {isConnected ? "Ao Vivo (SSE)" : "Conectando..."}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Mentalismo • Espionagem de Busca em Tempo Real
              </p>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-2">
            {/* Smartwatch / Push Notification Toggle */}
            <button
              onClick={handleToggleNotifications}
              className={`p-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition ${
                notificationsEnabled
                  ? "bg-cyan-600 text-white border-cyan-500 shadow-md shadow-cyan-900/40"
                  : "bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700"
              }`}
              title={
                notificationsEnabled
                  ? "Notificações para Smartwatch / Celular ATIVAS"
                  : "Ativar Notificações para Smartwatch (Apple Watch / Galaxy Watch / Wear OS)"
              }
            >
              <Watch size={16} />
              <span className="hidden sm:inline">
                {notificationsEnabled ? "Smartwatch Ativo" : "Smartwatch"}
              </span>
            </button>

            {/* Audio Voice Whisper Toggle */}
            <button
              onClick={() => {
                const next = !audioEnabled;
                setAudioEnabled(next);
                if (next) {
                  speakSecretText("Áudio ativado");
                }
              }}
              className={`p-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition ${
                audioEnabled
                  ? "bg-emerald-600 text-white border-emerald-500 shadow-md shadow-emerald-900/40"
                  : "bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700"
              }`}
              title={audioEnabled ? "Sussurro por Voz Ligado" : "Ligar Leitor de Voz (AirPods / Fones)"}
            >
              {audioEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
              <span className="hidden sm:inline">{audioEnabled ? "Voz Ativa" : "Voz"}</span>
            </button>

            {/* Haptic Vibration Toggle */}
            <button
              onClick={() => {
                setVibrateEnabled(!vibrateEnabled);
                if (!vibrateEnabled) triggerHapticFeedback([100, 50, 100]);
              }}
              className={`p-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition ${
                vibrateEnabled
                  ? "bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-900/40"
                  : "bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700"
              }`}
              title="Vibração no Celular ao Receber Busca"
            >
              <Vibrate size={16} />
              <span className="hidden sm:inline">Vibração</span>
            </button>

            {/* QR Code / Share Button for Spectator A */}
            <button
              onClick={() => setIsQrOpen(true)}
              className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-xl border border-emerald-500 flex items-center gap-1.5 shadow-md shadow-emerald-950 transition active:scale-95"
              title="Abrir no celular do Espectador A (quem pesquisa)"
            >
              <QrCode size={15} />
              <span>📱 Espectador A</span>
            </button>

            {/* Prediction Mode QR Button for Spectator B */}
            <button
              onClick={() => setIsPredictionQrOpen(true)}
              className="px-3 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-semibold rounded-xl border border-purple-400/30 flex items-center gap-1.5 shadow-md shadow-purple-950 transition active:scale-95 animate-pulse"
              title="Abrir no celular do Espectador B (onde a foto da previsão vai aparecer automaticamente!)"
            >
              <Wand2 size={15} />
              <span>🔮 Previsão (Celular B)</span>
            </button>

            {/* Drawing Peek App Button */}
            <a
              href={`/desenho?s=${activeSession}`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-indigo-300 hover:text-white text-xs font-semibold rounded-xl border border-slate-700 flex items-center gap-1.5 shadow-xs transition active:scale-95"
              title="Abrir App de Desenho / Sketchpad para Peek Secreto (/desenho)"
            >
              <PenTool size={15} className="text-indigo-400" />
              <span>🎨 Desenho</span>
            </a>

            {/* Acronym Wikipedia Mode Button */}
            <a
              href={getPublicAppUrl(`?s=${activeSession}#acronimo`)}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 hover:text-white text-xs font-semibold rounded-xl border border-slate-700 flex items-center gap-1.5 shadow-xs transition active:scale-95"
              title="Abrir Modo Acrônimo Wikipédia (3ª letra dos links forma a palavra original) (#acronimo)"
            >
              <BookOpen size={15} className="text-amber-400" />
              <span>📚 Acrônimo</span>
            </a>

            {/* GPT Mode Button */}
            <a
              href={`/g?s=${activeSession}`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-emerald-300 hover:text-white text-xs font-semibold rounded-xl border border-slate-700 flex items-center gap-1.5 shadow-xs transition active:scale-95"
              title="Abrir Modo GPT (/g)"
            >
              <MessageSquare size={15} className="text-emerald-400" />
              <span>💬 GPT</span>
            </a>

            {/* Google App Mode Button */}
            <a
              href={`/google?s=${activeSession}`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-sky-300 hover:text-white text-xs font-semibold rounded-xl border border-slate-700 flex items-center gap-1.5 shadow-xs transition active:scale-95"
              title="Abrir App Google instalável (/google)"
            >
              <Globe size={15} className="text-sky-400" />
              <span>🌐 Google App</span>
            </a>

            {/* Direct Download ZIP Button */}
            <a
              href="/api/download-zip"
              download="mentalismo-app.zip"
              onClick={async (e) => {
                e.preventDefault();
                try {
                  const res = await fetch("/api/download-zip", { cache: "no-store" });
                  if (!res.ok) throw new Error(`HTTP ${res.status}`);
                  const blob = await res.blob();
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "mentalismo-app.zip";
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  setTimeout(() => URL.revokeObjectURL(url), 5000);
                } catch {
                  window.location.href = "/api/download-zip";
                }
              }}
              className="px-3 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 hover:text-emerald-200 text-xs font-semibold rounded-xl border border-emerald-500/30 flex items-center gap-1.5 shadow-xs transition active:scale-95 cursor-pointer"
              title="Baixar todo o código-fonte em arquivo .ZIP para instalar no seu servidor / domínio próprio"
            >
              <Download size={15} className="text-emerald-400" />
              <span>📥 Baixar ZIP</span>
            </a>

            {/* Switch to Spectator Google Clone */}
            <button
              onClick={onSwitchToSpectator}
              className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700 transition"
              title="Abrir Google Falso"
            >
              <Globe size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* Mode Switcher Bar */}
      <div className="border-b border-slate-800 bg-slate-900/50 px-4 py-2 overflow-x-auto no-scrollbar">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <nav className="flex items-center gap-1.5 min-w-max">
            <button
              onClick={() => setViewMode("giant")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2 transition ${
                viewMode === "giant"
                  ? "bg-slate-800 text-emerald-400 shadow-sm border border-slate-700"
                  : "text-slate-400 hover:text-white hover:bg-slate-800/50"
              }`}
            >
              <Eye size={15} />
              Visão Gigante
            </button>

            <button
              onClick={() => setViewMode("calculator")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2 transition ${
                viewMode === "calculator"
                  ? "bg-slate-800 text-amber-400 shadow-sm border border-slate-700"
                  : "text-slate-400 hover:text-white hover:bg-slate-800/50"
              }`}
            >
              <Calculator size={15} />
              Calculadora Secreta
            </button>

            <button
              onClick={() => setViewMode("notes")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2 transition ${
                viewMode === "notes"
                  ? "bg-slate-800 text-amber-400 shadow-sm border border-slate-700"
                  : "text-slate-400 hover:text-white hover:bg-slate-800/50"
              }`}
            >
              <FileText size={15} />
              Bloco de Notas
            </button>

            <button
              onClick={() => setViewMode("minimal")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2 transition ${
                viewMode === "minimal"
                  ? "bg-slate-800 text-cyan-400 shadow-sm border border-slate-700"
                  : "text-slate-400 hover:text-white hover:bg-slate-800/50"
              }`}
            >
              <Clock size={15} />
              Modo Relógio
            </button>

            <button
              onClick={() => setViewMode("history")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2 transition ${
                viewMode === "history"
                  ? "bg-slate-800 text-indigo-400 shadow-sm border border-slate-700"
                  : "text-slate-400 hover:text-white hover:bg-slate-800/50"
              }`}
            >
              <History size={15} />
              Histórico ({searches.length})
            </button>

            <button
              onClick={() => setViewMode("config")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2 transition ${
                viewMode === "config"
                  ? "bg-slate-800 text-amber-400 shadow-sm border border-slate-700"
                  : "text-slate-400 hover:text-white hover:bg-slate-800/50"
              }`}
            >
              <SlidersHorizontal size={15} />
              <span>Config #acronimo</span>
              {acronymPresetKeyword.trim() && (
                <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[10px] font-semibold">
                  Ativo
                </span>
              )}
            </button>
          </nav>

          {/* Quick Simulation Input */}
          <form onSubmit={handleSimulateTestSearch} className="hidden md:flex items-center gap-2">
            <input
              type="text"
              value={testSearchInput}
              onChange={(e) => setTestSearchInput(e.target.value)}
              placeholder="Simular busca rápida..."
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1 text-xs text-slate-200 outline-none focus:border-emerald-500 w-48 transition"
            />
            <button
              type="submit"
              className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-xl border border-slate-700 transition"
              title="Testar revelação"
            >
              <Send size={13} />
            </button>
          </form>
        </div>
      </div>

      {/* Word Source Selector Bar (Global: Busca Interna vs Inject) */}
      <div className="border-b border-slate-800/80 bg-slate-900/30 px-4 py-2">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Origem da palavra:
            </span>
            <div className="inline-flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => handleChangeWordSource("internal")}
                disabled={isUpdatingSource}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  wordSource === "internal"
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
                title="Usar a palavra digitada no campo de pesquisa do Google/Wikipédia falso"
              >
                <Globe size={13} />
                <span>Busca Interna</span>
              </button>
              <button
                type="button"
                onClick={() => handleChangeWordSource("inject")}
                disabled={isUpdatingSource}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  wordSource === "inject"
                    ? "bg-purple-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
                title="Pegar automaticamente a palavra do campo 'value' do app Inject"
              >
                <Zap size={13} />
                <span>Inject</span>
              </button>
            </div>

            {wordSource === "inject" && (
              <button
                type="button"
                onClick={handleRefreshInject}
                disabled={isUpdatingSource}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-purple-300 border border-slate-700 transition active:scale-95"
                title="Atualizar agora do Inject"
              >
                <RefreshCw size={13} className={isUpdatingSource ? "animate-spin" : ""} />
              </button>
            )}
          </div>

          <span className="text-[11px] text-slate-500">
            {wordSource === "inject"
              ? "Lendo em tempo real do Inject (11z.co/_w/18088)"
              : "Lendo do campo de pesquisa falso (Google / Wikipédia)"}
          </span>
        </div>
      </div>

      {/* Main Mode View */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 flex flex-col justify-center">
        {viewMode === "giant" && (
          <GiantPeek latestSearch={latestSearch} liveTyping={liveTyping} />
        )}

        {viewMode === "calculator" && (
          <CalculatorPeek latestSearch={latestSearch} liveTyping={liveTyping} />
        )}

        {viewMode === "notes" && (
          <NotesPeek
            searches={searches}
            latestSearch={latestSearch}
            liveTyping={liveTyping}
          />
        )}

        {viewMode === "minimal" && (
          <MinimalPeek latestSearch={latestSearch} liveTyping={liveTyping} />
        )}

        {viewMode === "history" && (
          <HistoryPeek searches={searches} onDelete={handleDeleteSearch} />
        )}

        {viewMode === "config" && (
          <section className="w-full max-w-2xl mx-auto bg-slate-900/90 border border-slate-800 rounded-3xl p-5 sm:p-7 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <BookOpen size={20} />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-white">
                    Configurações do Modo #acronimo
                  </h2>
                  <p className="text-xs text-slate-400">
                    Defina palavra pré-definida ou o texto visível na digitação mascarada da Wikipédia
                  </p>
                </div>
              </div>
            </div>

            {/* Firebase Cloud Persistence Bar */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                    isAuthorizedAdmin(firebaseUser)
                      ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                      : "bg-slate-800/80 border-slate-700 text-slate-400"
                  }`}
                >
                  {isAuthorizedAdmin(firebaseUser) ? <Cloud size={18} /> : <CloudOff size={18} />}
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-white">
                      {isAuthorizedAdmin(firebaseUser)
                        ? "Sincronizado na nuvem (Firebase)"
                        : "Salvar na nuvem (Firebase)"}
                    </span>
                    {isAuthorizedAdmin(firebaseUser) && cloudSaveStatus === "saving" && (
                      <span className="text-[11px] text-amber-300">Salvando...</span>
                    )}
                    {isAuthorizedAdmin(firebaseUser) && cloudSaveStatus === "saved" && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                        <CheckCircle2 size={12} /> Salvo
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {isAuthorizedAdmin(firebaseUser)
                      ? `Conectado como ${firebaseUser?.email}. Suas alterações ficam salvas mesmo se o Render hibernar.`
                      : firebaseUser
                      ? `Conta conectada (${firebaseUser.email || "desconhecida"}) sem permissão. Clique em "Trocar conta" ou "Sair".`
                      : "Conecte sua conta Google (1 vez) para que seu texto nunca volte ao padrão quando o Render hibernar."}
                  </p>
                  {cloudErrorMsg && (
                    <p className="text-[11px] text-rose-400">{cloudErrorMsg}</p>
                  )}
                </div>
              </div>

              <div className="shrink-0">
                {firebaseUser ? (
                  <div className="flex items-center gap-2">
                    {!isAuthorizedAdmin(firebaseUser) && (
                      <button
                        type="button"
                        onClick={() => void handleConnectGoogleCloud()}
                        className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition cursor-pointer"
                      >
                        Trocar conta
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void signOutAdmin()}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium flex items-center gap-1.5 border border-slate-700 transition cursor-pointer"
                      title="Sair da conta Google"
                    >
                      <LogOut size={13} />
                      <span>Sair</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleConnectGoogleCloud()}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer shadow-sm"
                    >
                      Conectar Google
                    </button>
                    {typeof window !== "undefined" && window.self === window.top && cloudErrorMsg && (
                      <button
                        type="button"
                        onClick={() => void signInAdminWithRedirect()}
                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition cursor-pointer"
                      >
                        Entrar na mesma aba
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Predefined Keyword */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="acronym-preset-keyword"
                  className="text-sm font-semibold text-slate-200"
                >
                  Palavra-chave pré-definida (ativada ao começar com ,)
                </label>
                {acronymPresetKeyword && (
                  <button
                    type="button"
                    onClick={() => {
                      setAcronymPresetKeyword("");
                      void pushAcronymConfig("", acronymMaskedText, true);
                    }}
                    className="text-xs text-rose-400 hover:text-rose-300 font-medium cursor-pointer"
                  >
                    Limpar
                  </button>
                )}
              </div>
              <input
                id="acronym-preset-keyword"
                type="text"
                value={acronymPresetKeyword}
                maxLength={100}
                onChange={(e) => {
                  const val = e.target.value;
                  setAcronymPresetKeyword(val);
                  void pushAcronymConfig(val, acronymMaskedText, false);
                }}
                onBlur={() => {
                  void pushAcronymConfig(acronymPresetKeyword, acronymMaskedText, true);
                }}
                placeholder="Ex: CAVALO (só é usada ao começar digitando com ',')"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-amber-500 transition"
              />
              <p className="text-[11px] text-slate-400">
                Preencher aqui apenas deixa a palavra guardada. Para usá-la no #acronimo, comece a digitação com <strong>,</strong> (vírgula): a vírgula fica oculta, a digitação fica livre e os links usam esta palavra.
              </p>
              {acronymPresetKeyword.trim().length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs text-slate-400">
                  <span>Sequência:</span>
                  {acronymPresetKeyword
                    .trim()
                    .toUpperCase()
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "")
                    .replace(/[^A-Z]/g, "")
                    .split("")
                    .map((ch, idx, arr) => (
                      <span key={`${ch}-${idx}`} className="font-mono font-semibold text-amber-400">
                        {idx + 1}ª:{ch}
                        {idx < arr.length - 1 ? " ·" : ""}
                      </span>
                    ))}
                </div>
              )}
            </div>

            {/* Masked Typing Visible Text */}
            <div className="space-y-2">
              <label
                htmlFor="acronym-masked-text"
                className="text-sm font-semibold text-slate-200 block"
              >
                Texto visível na digitação mascarada
              </label>
              <input
                id="acronym-masked-text"
                type="text"
                value={acronymMaskedText}
                maxLength={200}
                onChange={(e) => {
                  const val = e.target.value;
                  setAcronymMaskedText(val);
                  void pushAcronymConfig(acronymPresetKeyword, val, false);
                }}
                onBlur={() => {
                  void pushAcronymConfig(acronymPresetKeyword, acronymMaskedText, true);
                }}
                placeholder="Ex: História do Brasil"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-emerald-500 transition"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {["História do Brasil", "Brasil", "Planeta Terra", "Albert Einstein"].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setAcronymMaskedText(preset);
                      void pushAcronymConfig(acronymPresetKeyword, preset, true);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs border transition cursor-pointer ${
                      acronymMaskedText === preset
                        ? "bg-emerald-600/25 border-emerald-500 text-emerald-300 font-semibold"
                        : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-400">
                Quando você não começar com <strong>.</strong> nem com <strong>,</strong>, cada letra da palavra secreta digitada na busca do #acronimo revela 1 letra deste texto.
              </p>
            </div>

            {/* Quick Usage Summary */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-2 text-xs text-slate-300">
              <p className="font-semibold text-white">Como usar na busca do #acronimo:</p>
              <ul className="space-y-1.5 list-disc list-inside text-slate-400">
                <li>
                  <strong className="text-slate-200">Começando com ponto (.):</strong> oculta o ponto, puxa a palavra do sistema (Inject / Busca Interna) e deixa você digitar qualquer tema normalmente.
                </li>
                <li>
                  <strong className="text-slate-200">Começando com vírgula (,):</strong> oculta a vírgula (e espaço após ela, se houver), usa a palavra pré-definida acima e deixa digitar qualquer assunto normalmente.
                </li>
                <li>
                  <strong className="text-slate-200">Começando com Espaço:</strong> digite a palavra secreta visível e aperte <strong>Espaço</strong> novamente — ela é gravada para o force e apagada da barra na hora, deixando digitar qualquer tema de busca livremente.
                </li>
                <li>
                  <strong className="text-slate-200">Palavra local mascarada + Espaço:</strong> digite direto a palavra secreta (aparece o texto acima letra a letra). Ao apertar <strong>Espaço</strong>, avança 1 caractere mascarado e libera a digitação normal em seguida.
                </li>
              </ul>
            </div>
          </section>
        )}
      </main>

      {/* Instructions Accordion / Footer bar */}
      <footer className="border-t border-slate-900 bg-slate-950/80 px-4 py-3 text-xs text-slate-400">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>
              <strong>Como executar o truque:</strong> Peça o celular do espectador para &quot;abrir o Google&quot;, acesse o link do espectador. O espectador pesquisa qualquer coisa, a busca é capturada aqui e ele é enviado ao Google real!
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
            {notificationsEnabled ? (
              <>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded border ${
                    pushSubscribed && serverPushSubscribers > 0
                      ? "bg-emerald-950/60 border-emerald-800 text-emerald-300"
                      : "bg-slate-800 border-slate-700 text-slate-400"
                  }`}
                  title={pushReason || `Inscritos no servidor: ${serverPushSubscribers}`}
                >
                  {pushSubscribed && serverPushSubscribers > 0
                    ? `Push Android Ativo (${serverPushSubscribers})`
                    : `Push local${pushReason ? `: ${pushReason}` : ""}`}
                </span>
                <button
                  onClick={handleToggleDiscreet}
                  className={`text-xs px-2 py-0.5 rounded border transition ${
                    discreetNotification
                      ? "bg-amber-950/60 border-amber-800 text-amber-300"
                      : "bg-slate-800 border-slate-700 text-slate-300"
                  }`}
                  title="Camuflar notificação no relógio como 'Lembrete'"
                >
                  {discreetNotification ? "⌚ Modo Discreto: Ativo" : "⌚ Notificação Direta"}
                </button>
                <button
                  onClick={handleTestLocalNotification}
                  className="text-xs text-emerald-400 hover:text-emerald-300 underline cursor-pointer"
                >
                  Testar Local
                </button>
                <button
                  onClick={handleTestNotification}
                  className="text-xs text-cyan-400 hover:text-cyan-300 underline cursor-pointer"
                >
                  Testar Push Agora
                </button>
                <button
                  onClick={handleDelayedPushTest}
                  disabled={delayedPushCountdown !== null}
                  className="text-xs text-indigo-400 hover:text-indigo-300 underline cursor-pointer disabled:opacity-60"
                  title="Envia em 5 segundos para você bloquear a tela e testar no relógio"
                >
                  {delayedPushCountdown !== null
                    ? `Enviando em ${delayedPushCountdown}s...`
                    : "Testar em 5s (tela bloqueada)"}
                </button>
                <button
                  onClick={handleForceResubscribe}
                  className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
                  title="Renovar assinatura Web Push neste aparelho"
                >
                  Reativar Push
                </button>
                {pushFeedback && (
                  <span className="text-[11px] text-amber-300">{pushFeedback}</span>
                )}
                <span className="text-slate-700">•</span>
              </>
            ) : (
              <>
                <span className="text-[11px] px-2 py-0.5 rounded border bg-amber-950/50 border-amber-800/80 text-amber-300">
                  Notificações desativadas neste domínio
                </span>
                <button
                  onClick={handleToggleNotifications}
                  className="text-xs text-cyan-400 hover:text-cyan-300 underline cursor-pointer"
                >
                  Ativar Notificações
                </button>
                <span className="text-slate-700">•</span>
              </>
            )}
            <button
              onClick={handleVoiceTest}
              className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
            >
              Testar Voz
            </button>
            <span className="text-slate-700">•</span>
            <button
              onClick={() => setIsQrOpen(true)}
              className="text-xs text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
            >
              Exibir QR Code
            </button>
          </div>
        </div>
      </footer>

      {/* QR Code Modal for Spectator Link */}
      <QRCodeModal
        isOpen={isQrOpen}
        onClose={() => setIsQrOpen(false)}
        url={spectatorUrl}
      />

      {/* QR Code Modal for Prediction Mode (Spectator B) */}
      <PredictionQRModal
        isOpen={isPredictionQrOpen}
        onClose={() => setIsPredictionQrOpen(false)}
        url={predictionUrl}
        predictionTarget={predictionTarget}
        onUpdateTarget={async (target) => {
          setPredictionTarget(target);
          try {
            await fetch("/api/config", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ predictionTarget: target }),
            });
          } catch (e) {
            console.error("Failed to update prediction target", e);
          }
        }}
      />

      {/* Smartwatch Guide & Activation Modal */}
      <SmartwatchModal
        isOpen={isSmartwatchModalOpen}
        onClose={() => setIsSmartwatchModalOpen(false)}
        isEnabled={notificationsEnabled}
        onRequestAgain={async () => {
          const res = await requestNotificationPermission();
          if (res.granted) {
            localStorage.setItem("magic_push_enabled", "true");
            setNotificationsEnabled(true);
            setIsSmartwatchModalOpen(false);
            const subRes = await subscribeToWebPush({
              discreet: discreetNotification,
              sessionId: activeSession,
            });
            pushSubscribedRef.current = subRes.ok;
            setPushSubscribed(subRes.ok);
            await fetch("/api/config", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ pushEnabled: true }),
            }).catch(() => {});
            sendPeekNotification("Notificações Web Push ativadas!", {
              customTitle: "⌚ Smartwatch Conectado",
            });
          }
        }}
      />
    </div>
  );
};
