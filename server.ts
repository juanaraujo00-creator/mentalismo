import express, { Request, Response } from "express";
import path from "path";
import fs from "fs";
import {
  generateVAPIDKeys,
  setVapidDetails,
  sendNotification,
  type PushSubscription as WebPushSubscription,
} from "web-push";
import { createServer as createViteServer } from "vite";

interface SearchEntry {
  id: string;
  query: string;
  timestamp: number;
  sessionId: string;
  device?: string;
  isLiveTyping?: boolean;
}

interface ServerState {
  searches: SearchEntry[];
  currentLiveQuery: { [sessionId: string]: { query: string; timestamp: number } };
  config: {
    redirectDomain: string; // e.g. "www.google.com" or "www.google.com.br"
    theme: "system" | "light" | "dark";
    fakeLocation: string;
    predictionTarget: "images" | "web" | "maps";
    predictionDelay: number;
    predictionStyle: "google_wait" | "stealth_black" | "google_images_wait";
    wordSource: "internal" | "inject";
    pushEnabled: boolean;
    pushDiscreet: boolean;
    acronymPresetKeyword: string;
    acronymMaskedText: string;
  };
  injectEntry: SearchEntry | null;
}

interface PushSubscriptionRecord {
  subscription: WebPushSubscription;
  discreet: boolean;
  sessionId: string;
  updatedAt: number;
}

const INJECT_SELECTION_URL = "https://11z.co/_w/18088/selection";
const VAPID_FILE_PATH = path.join(process.cwd(), ".vapid-keys.json");
const PUSH_SUBS_FILE_PATH = path.join(process.cwd(), ".push-subs.json");
let lastInjectFetchTime = 0;

function loadOrCreateVapidKeys(): { publicKey: string; privateKey: string } {
  const envPub = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
  if (envPub && envPriv) {
    return { publicKey: envPub, privateKey: envPriv };
  }

  try {
    if (fs.existsSync(VAPID_FILE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(VAPID_FILE_PATH, "utf8"));
      if (parsed?.publicKey && parsed?.privateKey) {
        return { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
      }
    }
  } catch {
    // ignore read failure and regenerate
  }

  const generated = generateVAPIDKeys();
  try {
    fs.writeFileSync(VAPID_FILE_PATH, JSON.stringify(generated, null, 2), "utf8");
  } catch {
    // ignore write failure on read-only fs
  }
  return generated;
}

const vapidKeys = loadOrCreateVapidKeys();
try {
  setVapidDetails(
    "mailto:push@mentalismo.app",
    vapidKeys.publicKey,
    vapidKeys.privateKey
  );
} catch (err) {
  console.warn("VAPID configuration warning:", err);
}

const pushSubscriptions = new Map<string, PushSubscriptionRecord>();

function loadPushSubscriptions() {
  try {
    if (fs.existsSync(PUSH_SUBS_FILE_PATH)) {
      const arr = JSON.parse(fs.readFileSync(PUSH_SUBS_FILE_PATH, "utf8"));
      if (Array.isArray(arr)) {
        for (const item of arr) {
          if (item?.subscription?.endpoint && item?.subscription?.keys?.p256dh && item?.subscription?.keys?.auth) {
            pushSubscriptions.set(item.subscription.endpoint, item);
          }
        }
      }
    }
  } catch {
    // ignore
  }
}

function savePushSubscriptions() {
  try {
    fs.writeFileSync(
      PUSH_SUBS_FILE_PATH,
      JSON.stringify(Array.from(pushSubscriptions.values()), null, 2),
      "utf8"
    );
  } catch {
    // ignore
  }
}

loadPushSubscriptions();

const state: ServerState = {
  searches: [],
  currentLiveQuery: {},
  config: {
    redirectDomain: "www.google.com",
    theme: "light",
    fakeLocation: "Brasil",
    predictionTarget: "images",
    predictionDelay: 0,
    predictionStyle: "google_wait",
    wordSource: "inject",
    pushEnabled: true,
    pushDiscreet: false,
    acronymPresetKeyword: "",
    acronymMaskedText: "História do Brasil",
  },
  injectEntry: null,
};

async function sendWebPushNotification(
  query: string,
  entryId: string,
  options?: { customTitle?: string; force?: boolean; discreetOverride?: boolean }
): Promise<{ sent: number; failed: number; lastError?: string }> {
  if (!options?.force && !state.config.pushEnabled) {
    return { sent: 0, failed: 0 };
  }
  if (pushSubscriptions.size === 0) {
    return { sent: 0, failed: 0 };
  }

  let sent = 0;
  let failed = 0;
  let lastError: string | undefined;
  let removedAny = false;
  const tasks = Array.from(pushSubscriptions.entries()).map(async ([endpoint, record]) => {
    const useDiscreet =
      typeof options?.discreetOverride === "boolean"
        ? options.discreetOverride
        : state.config.pushDiscreet || record.discreet;

    const payload = JSON.stringify({
      title: options?.customTitle || (useDiscreet ? "Lembrete" : query),
      body: query,
      query,
      tag: `magic-peek-${entryId}`,
      url: "/p",
    });

    try {
      await sendNotification(record.subscription, payload, {
        TTL: 60,
        urgency: "high",
      });
      sent += 1;
    } catch (err: any) {
      failed += 1;
      lastError = err?.statusCode
        ? `HTTP ${err.statusCode}`
        : err?.message || "Push send error";
      if (err?.statusCode === 404 || err?.statusCode === 410) {
        pushSubscriptions.delete(endpoint);
        removedAny = true;
      } else {
        console.warn("Web Push send error:", err?.statusCode || err?.message || err);
      }
    }
  });

  await Promise.allSettled(tasks);
  if (removedAny) {
    savePushSubscriptions();
  }
  return { sent, failed, lastError };
}

// SSE clients for real-time live push
const sseClients: Response[] = [];

function notifyClients(eventType: string, data: any) {
  const payload = `event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`;
  for (let i = sseClients.length - 1; i >= 0; i--) {
    try {
      sseClients[i].write(payload);
    } catch {
      sseClients.splice(i, 1);
    }
  }
}

function getPublicSnapshot() {
  if (state.config.wordSource === "inject") {
    return {
      searches: state.searches,
      currentLiveQuery: {},
      latest: state.injectEntry,
      config: state.config,
      pushSubscribers: pushSubscriptions.size,
    };
  }
  return {
    searches: state.searches,
    currentLiveQuery: state.currentLiveQuery,
    latest: state.searches[0] || null,
    config: state.config,
    pushSubscribers: pushSubscriptions.size,
  };
}

async function refreshInjectEntry(forceFetch = false, broadcastOnChange = true) {
  const now = Date.now();
  if (!forceFetch && state.injectEntry && now - lastInjectFetchTime < 1200) {
    return state.injectEntry;
  }

  lastInjectFetchTime = now;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const extRes = await fetch(INJECT_SELECTION_URL, {
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "Cache-Control": "no-cache, no-store",
        Pragma: "no-cache",
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!extRes.ok) return state.injectEntry;

    const data = await extRes.json();
    const rawValue = typeof data?.value === "string" ? data.value.trim() : "";
    if (!rawValue) return state.injectEntry;

    const changed = !state.injectEntry || state.injectEntry.query !== rawValue;
    if (changed) {
      state.injectEntry = {
        id: "inject-" + Math.random().toString(36).substring(2, 7) + Date.now().toString(36),
        query: rawValue,
        timestamp: Date.now(),
        sessionId: "default",
        device: "Inject",
        isLiveTyping: false,
      };
      if (broadcastOnChange && state.config.wordSource === "inject") {
        notifyClients("newSearch", state.injectEntry);
        void sendWebPushNotification(state.injectEntry.query, state.injectEntry.id);
      }
    }
  } catch {
    // Ignore transient network errors from Inject endpoint
  }

  return state.injectEntry;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Pre-fetch Inject content at startup when default source is inject
  if (state.config.wordSource === "inject") {
    void refreshInjectEntry(true, false);
  }

  app.use(express.json());

  // API Routes
  app.get("/api/health", (req: Request, res: Response) => {
    res.json({ status: "ok", timestamp: Date.now() });
  });

  // Download entire codebase as ZIP
  app.get(["/api/download-zip", "/download-zip", "/download.zip", "/download"], (req: Request, res: Response) => {
    try {
      const zipPath = path.join(process.cwd(), "public", "magic-app.zip");
      if (fs.existsSync(zipPath)) {
        res.setHeader("Content-Type", "application/zip");
        res.setHeader("Content-Disposition", 'attachment; filename="mentalismo-app.zip"');
        return res.sendFile(zipPath);
      } else {
        return res.status(404).send("Arquivo ZIP ainda não gerado.");
      }
    } catch (err) {
      return res.status(500).send("Erro ao baixar ZIP.");
    }
  });

  // Get current searches & live state (honors wordSource: internal vs inject)
  app.get("/api/searches", async (req: Request, res: Response) => {
    if (state.config.wordSource === "inject") {
      await refreshInjectEntry(req.query.refresh === "1", true);
    }
    res.json(getPublicSnapshot());
  });

  // Record a search (or live keystroke)
  app.post("/api/searches", (req: Request, res: Response) => {
    const { query, sessionId = "default", isLive = false, device = "Mobile" } = req.body;
    const cleanQuery = typeof query === "string" ? query.trim() : "";

    if (!cleanQuery && !isLive) {
      return res.status(400).json({ error: "Empty query" });
    }

    if (isLive) {
      // Update live keystroke
      state.currentLiveQuery[sessionId] = {
        query: cleanQuery,
        timestamp: Date.now(),
      };

      // If spectator starts typing in fake Google or #wiki while Inject is selected, auto-switch to internal
      if (cleanQuery && state.config.wordSource === "inject") {
        state.config.wordSource = "internal";
        notifyClients("configUpdate", state.config);
        notifyClients("snapshot", getPublicSnapshot());
      }

      if (state.config.wordSource === "internal") {
        notifyClients("liveTyping", {
          sessionId,
          query: cleanQuery,
          timestamp: Date.now(),
        });
      }
      return res.json({ success: true, isLive: true });
    }

    // Finalized search
    const newEntry: SearchEntry = {
      id: Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
      query: cleanQuery,
      timestamp: Date.now(),
      sessionId,
      device,
      isLiveTyping: false,
    };

    // Prepend to history
    state.searches.unshift(newEntry);
    if (state.searches.length > 100) {
      state.searches.pop();
    }

    // Clear live typing for this session
    delete state.currentLiveQuery[sessionId];

    // If spectator performs a search in fake Google or #wiki while Inject is selected, auto-switch to internal
    if (cleanQuery && state.config.wordSource === "inject") {
      state.config.wordSource = "internal";
      notifyClients("configUpdate", state.config);
    }

    // Real-time broadcast + Android Web Push
    if (state.config.wordSource === "internal") {
      notifyClients("newSearch", newEntry);
      void sendWebPushNotification(newEntry.query, newEntry.id);
    }

    res.json({
      success: true,
      entry: newEntry,
      redirectUrl: `https://${state.config.redirectDomain}/search?q=${encodeURIComponent(cleanQuery)}`,
    });
  });

  // SSE Stream for Instant Real-Time Peek
  app.get("/api/searches/stream", async (req: Request, res: Response) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    if (state.config.wordSource === "inject" && !state.injectEntry) {
      await refreshInjectEntry(true, false);
    }

    // Send initial snapshot
    res.write(`event: snapshot\ndata: ${JSON.stringify(getPublicSnapshot())}\n\n`);

    sseClients.push(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(": ping\n\n");
      } catch {
        clearInterval(heartbeat);
        const idx = sseClients.indexOf(res);
        if (idx !== -1) sseClients.splice(idx, 1);
      }
    }, 25000);

    req.on("close", () => {
      clearInterval(heartbeat);
      const index = sseClients.indexOf(res);
      if (index !== -1) {
        sseClients.splice(index, 1);
      }
    });
  });

  // Clear history
  app.delete("/api/searches", (req: Request, res: Response) => {
    const { id } = req.query;
    if (id && typeof id === "string") {
      state.searches = state.searches.filter((s) => s.id !== id);
    } else {
      state.searches = [];
      state.currentLiveQuery = {};
    }
    notifyClients("cleared", { searches: state.searches });
    res.json({ success: true });
  });

  // Web Push endpoints (Android background/locked-screen notifications)
  app.get("/api/push/public-key", (req: Request, res: Response) => {
    res.json({
      publicKey: vapidKeys.publicKey,
      enabled: state.config.pushEnabled,
      discreet: state.config.pushDiscreet,
      subscribers: pushSubscriptions.size,
    });
  });

  app.post("/api/push/subscribe", (req: Request, res: Response) => {
    const { subscription, discreet = false, sessionId = "default" } = req.body || {};
    if (
      !subscription?.endpoint ||
      !subscription?.keys?.p256dh ||
      !subscription?.keys?.auth
    ) {
      return res.status(400).json({ error: "Invalid push subscription" });
    }

    pushSubscriptions.set(subscription.endpoint, {
      subscription,
      discreet: Boolean(discreet),
      sessionId: typeof sessionId === "string" ? sessionId : "default",
      updatedAt: Date.now(),
    });
    savePushSubscriptions();

    res.json({
      success: true,
      subscribers: pushSubscriptions.size,
      enabled: state.config.pushEnabled,
    });
  });

  app.post("/api/push/unsubscribe", (req: Request, res: Response) => {
    const { endpoint } = req.body || {};
    if (typeof endpoint === "string" && pushSubscriptions.has(endpoint)) {
      pushSubscriptions.delete(endpoint);
      savePushSubscriptions();
    }
    res.json({ success: true, subscribers: pushSubscriptions.size });
  });

  app.post("/api/push/test", async (req: Request, res: Response) => {
    const { query, discreet, entryId } = req.body || {};
    const term =
      (typeof query === "string" && query.trim()) ||
      (state.config.wordSource === "inject"
        ? state.injectEntry?.query
        : state.searches[0]?.query) ||
      "Pensamento Mágico";
    const resolvedEntryId =
      typeof entryId === "string" && entryId.trim()
        ? entryId.trim().slice(0, 64)
        : "test-" + Date.now();

    if (pushSubscriptions.size === 0) {
      return res.status(404).json({
        success: false,
        sent: 0,
        failed: 0,
        subscribers: 0,
        entryId: resolvedEntryId,
        tag: `magic-peek-${resolvedEntryId}`,
        error: "No push subscribers",
      });
    }

    const result = await sendWebPushNotification(term, resolvedEntryId, {
      force: true,
      discreetOverride: typeof discreet === "boolean" ? discreet : undefined,
    });
    const statusCode = result.sent > 0 ? 200 : 502;
    res.status(statusCode).json({
      success: result.sent > 0,
      sent: result.sent,
      failed: result.failed,
      subscribers: pushSubscriptions.size,
      entryId: resolvedEntryId,
      tag: `magic-peek-${resolvedEntryId}`,
      error: result.lastError,
    });
  });

  // Configuration update (including wordSource, push settings, and acronym settings)
  app.post("/api/config", async (req: Request, res: Response) => {
    const {
      redirectDomain,
      theme,
      fakeLocation,
      predictionTarget,
      predictionDelay,
      predictionStyle,
      wordSource,
      pushEnabled,
      pushDiscreet,
      acronymPresetKeyword,
      acronymMaskedText,
    } = req.body || {};
    if (redirectDomain) state.config.redirectDomain = redirectDomain;
    if (theme) state.config.theme = theme;
    if (fakeLocation) state.config.fakeLocation = fakeLocation;
    if (predictionTarget) state.config.predictionTarget = predictionTarget;
    if (typeof predictionDelay === "number") state.config.predictionDelay = predictionDelay;
    if (predictionStyle) state.config.predictionStyle = predictionStyle;
    if (wordSource === "internal" || wordSource === "inject") {
      state.config.wordSource = wordSource;
    }
    if (typeof pushEnabled === "boolean") {
      state.config.pushEnabled = pushEnabled;
    }
    if (typeof pushDiscreet === "boolean") {
      state.config.pushDiscreet = pushDiscreet;
      for (const rec of pushSubscriptions.values()) {
        rec.discreet = pushDiscreet;
      }
      savePushSubscriptions();
    }
    if (typeof acronymPresetKeyword === "string") {
      state.config.acronymPresetKeyword = acronymPresetKeyword;
    }
    if (typeof acronymMaskedText === "string") {
      state.config.acronymMaskedText = acronymMaskedText;
    }

    if (state.config.wordSource === "inject") {
      await refreshInjectEntry(true, false);
    }

    notifyClients("configUpdate", state.config);
    notifyClients("snapshot", getPublicSnapshot());
    res.json({ success: true, config: state.config, snapshot: getPublicSnapshot() });
  });

  // Background Inject poller when Inject source is active & clients or push subscribers are registered
  setInterval(() => {
    if (
      state.config.wordSource === "inject" &&
      (sseClients.length > 0 || (state.config.pushEnabled && pushSubscriptions.size > 0))
    ) {
      refreshInjectEntry(true, true);
    }
  }, 2500);

  // Wikipedia Summary & Images Proxy for the spectator article page
  app.get("/api/wiki-summary", async (req: Request, res: Response) => {
    const q = req.query.q as string;
    const lang = (req.query.lang as string) || "pt";

    if (!q || !q.trim()) {
      return res.status(400).json({ error: "Missing query" });
    }

    const searchTerm = q.trim();

    try {
      // 1. Try direct summary first
      let wikiRes = await fetch(
        `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(searchTerm)}`,
        {
          headers: {
            "User-Agent": "WikiApp/1.0 (magic-peek-applet)",
            Accept: "application/json",
          },
        }
      );

      const cleanHtml = (text: string) => {
        if (!text) return "";
        return text.replace(/<[^>]+>/g, "").trim();
      };

      if (wikiRes.ok) {
        const data = await wikiRes.json();
        return res.json({
          title: cleanHtml(data.title) || searchTerm,
          displaytitle: cleanHtml(data.displaytitle) || cleanHtml(data.title) || searchTerm,
          extract: cleanHtml(data.extract) || "",
          description: cleanHtml(data.description) || "",
          thumbnail: data.thumbnail?.source || null,
          originalimage: data.originalimage?.source || null,
        });
      }

      // 2. If direct title 404, search for the best matching article
      const searchRes = await fetch(
        `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
          searchTerm
        )}&format=json`
      );

      if (searchRes.ok) {
        const searchData = await searchRes.json();
        const topResult = searchData?.query?.search?.[0];
        if (topResult && topResult.title) {
          const matchRes = await fetch(
            `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
              topResult.title
            )}`,
            {
              headers: {
                "User-Agent": "WikiApp/1.0 (magic-peek-applet)",
                Accept: "application/json",
              },
            }
          );
          if (matchRes.ok) {
            const matchData = await matchRes.json();
            return res.json({
              title: cleanHtml(matchData.title) || cleanHtml(topResult.title) || searchTerm,
              displaytitle: cleanHtml(matchData.displaytitle) || cleanHtml(matchData.title) || searchTerm,
              extract: cleanHtml(matchData.extract) || cleanHtml(topResult.snippet) || "",
              description: cleanHtml(matchData.description) || "",
              thumbnail: matchData.thumbnail?.source || null,
              originalimage: matchData.originalimage?.source || null,
            });
          }
        }
      }

      // Fallback
      return res.json({
        title: searchTerm,
        displaytitle: searchTerm,
        extract: `${searchTerm} é um termo ou figura de amplo reconhecimento e relevância cultural e histórica, documentado em diversos registros e estudos.`,
        description: "Artigo da Wikipédia",
        thumbnail: null,
        originalimage: null,
      });
    } catch (err) {
      console.error("Wikipedia API fetch error:", err);
      return res.json({
        title: searchTerm,
        displaytitle: searchTerm,
        extract: `${searchTerm} é um conceito e assunto de notável destaque histórico e documentação enciclopédica.`,
        description: "Artigo da Wikipédia",
        thumbnail: null,
        originalimage: null,
      });
    }
  });

  // Explicitly serve public assets (/einstein.jpg, /aviao.jpg, /mapamundi.jpg, etc.)
  const publicPath = path.join(process.cwd(), "public");
  app.use(express.static(publicPath));

  // Vite middleware for development vs static build in production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req: Request, res: Response) => {
      const indexPath = path.join(distPath, "index.html");
      const reqPath = req.path.toLowerCase();
      const isGpt = reqPath === "/g" || reqPath.startsWith("/g/") || reqPath === "/gpt";
      const isDesenho = reqPath.includes("/desenho");
      const isGoogleApp = reqPath === "/google" || reqPath.startsWith("/google/");

      if ((isGpt || isDesenho || isGoogleApp) && fs.existsSync(indexPath)) {
        try {
          let html = fs.readFileSync(indexPath, "utf8");
          if (isGpt) {
            html = html
              .replace('href="/apple-touch-icon.png"', 'href="/apple-touch-icon-gpt.png"')
              .replace('content="Google"', 'content="ChatGPT"')
              .replace('content="#ffffff"', 'content="#212121"')
              .replace("<title>Google</title>", "<title>ChatGPT</title>")
              .replace(
                "</head>",
                '  <link id="app-manifest" rel="manifest" href="/manifest-gpt.json" />\n  </head>'
              );
          } else if (isDesenho) {
            html = html
              .replace('href="/apple-touch-icon.png"', 'href="/apple-touch-icon-desenho.png"')
              .replace('content="Google"', 'content="SketchPad"')
              .replace("<title>Google</title>", "<title>SketchPad</title>")
              .replace(
                "</head>",
                '  <link id="app-manifest" rel="manifest" href="/manifest-desenho.json" />\n  </head>'
              );
          } else if (isGoogleApp) {
            html = html.replace(
              "</head>",
              '  <link id="app-manifest" rel="manifest" href="/manifest-google.json" />\n  </head>'
            );
          }
          res.setHeader("Content-Type", "text/html");
          return res.send(html);
        } catch {
          // fallback to sendFile below
        }
      }
      res.sendFile(indexPath);
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Magic Peek Server running on http://localhost:${PORT}`);
  });
}

startServer();
