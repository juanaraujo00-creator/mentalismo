/**
 * Web Notifications and Smartwatch forwarding helper with cross-platform support (iOS / Android / Desktop)
 */

export function isIOSSafari(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return isIOS;
}

export function isStandalonePWA(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as any).standalone === true
  );
}

export async function requestNotificationPermission(): Promise<{
  granted: boolean;
  reason?: "ios_needs_pwa" | "denied" | "unsupported" | "granted";
}> {
  if (typeof window === "undefined") {
    return { granted: false, reason: "unsupported" };
  }

  // Check if it's iOS and not yet in standalone PWA mode
  if (isIOSSafari() && !isStandalonePWA()) {
    if (!("Notification" in window)) {
      return { granted: false, reason: "ios_needs_pwa" };
    }
  }

  if (!("Notification" in window)) {
    return { granted: false, reason: "unsupported" };
  }

  if (Notification.permission === "granted") {
    return { granted: true, reason: "granted" };
  }

  if (Notification.permission === "denied") {
    return { granted: false, reason: "denied" };
  }

  try {
    // Handle both Promise and Callback implementations of requestPermission
    let permission: NotificationPermission;
    const requestPromise = Notification.requestPermission();
    
    if (requestPromise && typeof requestPromise.then === "function") {
      permission = await requestPromise;
    } else {
      permission = await new Promise((resolve) => {
        Notification.requestPermission((p) => resolve(p));
      });
    }

    if (permission === "granted") {
      return { granted: true, reason: "granted" };
    } else {
      return { granted: false, reason: "denied" };
    }
  } catch (err) {
    console.warn("Notification request error:", err);
    return { granted: false, reason: "unsupported" };
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return "";
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function getOrRegisterServiceWorker(forceUpdate = false): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    let reg = await navigator.serviceWorker.getRegistration("/");
    if (!reg) {
      reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    }
    if (reg && forceUpdate) {
      await reg.update().catch(() => {});
    }
    if (reg?.active) return reg;
    const readyReg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
    ]);
    return readyReg || reg || null;
  } catch {
    return null;
  }
}

export async function subscribeToWebPush(options?: {
  discreet?: boolean;
  sessionId?: string;
  forceNew?: boolean;
}): Promise<{ ok: boolean; endpoint?: string; reason?: string }> {
  if (typeof window === "undefined") {
    return { ok: false, reason: "ssr" };
  }
  if (!("Notification" in window)) {
    return { ok: false, reason: "unsupported" };
  }
  if (Notification.permission !== "granted") {
    return { ok: false, reason: `permission_${Notification.permission}` };
  }
  if (!("serviceWorker" in navigator)) {
    return { ok: false, reason: "no_service_worker" };
  }
  if (!("PushManager" in window)) {
    return { ok: false, reason: "no_push_manager" };
  }

  try {
    const keyRes = await fetch("/api/push/public-key");
    if (!keyRes.ok) return { ok: false, reason: "key_fetch_failed" };
    const { publicKey } = await keyRes.json();
    if (!publicKey) return { ok: false, reason: "no_public_key" };

    const reg = await getOrRegisterServiceWorker(Boolean(options?.forceNew));
    if (!reg?.pushManager) return { ok: false, reason: "sw_not_ready" };

    let sub = await reg.pushManager.getSubscription();
    if (sub && options?.forceNew) {
      await sub.unsubscribe().catch(() => {});
      sub = null;
    } else if (sub) {
      const currentKey = arrayBufferToBase64Url(sub.options?.applicationServerKey || null);
      if (currentKey && currentKey !== publicKey) {
        await sub.unsubscribe().catch(() => {});
        sub = null;
      }
    }

    if (!sub) {
      const appServerKey = urlBase64ToUint8Array(publicKey);
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey as unknown as BufferSource,
      });
    }

    const saveRes = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subscription: sub.toJSON(),
        discreet: Boolean(options?.discreet),
        sessionId: options?.sessionId || "default",
      }),
    });

    return {
      ok: saveRes.ok,
      endpoint: sub.endpoint,
      reason: saveRes.ok ? undefined : "save_failed",
    };
  } catch (err: any) {
    console.warn("Web Push subscription error:", err);
    return { ok: false, reason: err?.message || "subscribe_error" };
  }
}

export async function unsubscribeFromWebPush(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg?.pushManager?.getSubscription();
    if (sub) {
      await fetch("/api/push/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
  } catch {
    // ignore
  }
}

export async function hasDeliveredNotificationTag(tag: string): Promise<boolean> {
  if (!tag || typeof window === "undefined" || !("serviceWorker" in navigator)) return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    if (!reg?.getNotifications) return false;
    const list = await Promise.race([
      reg.getNotifications({ tag }),
      new Promise<Notification[]>((resolve) => setTimeout(() => resolve([]), 600)),
    ]);
    return list.length > 0;
  } catch {
    return false;
  }
}

export async function sendTestWebPush(
  query: string,
  discreet: boolean
): Promise<{ ok: boolean; sent?: number; error?: string; testTag: string; entryId: string }> {
  const entryId = `test-${Date.now()}`;
  const testTag = `magic-peek-${entryId}`;
  try {
    const res = await fetch("/api/push/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, discreet, entryId }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.success) {
      return {
        ok: true,
        sent: data.sent,
        testTag: data.tag || testTag,
        entryId: data.entryId || entryId,
      };
    }
    await sendPeekNotification(query, { camouflaged: discreet, entryId });
    return {
      ok: false,
      sent: data?.sent || 0,
      error: data?.error || `HTTP ${res.status}`,
      testTag: data?.tag || testTag,
      entryId: data?.entryId || entryId,
    };
  } catch (err: any) {
    await sendPeekNotification(query, { camouflaged: discreet, entryId });
    return {
      ok: false,
      error: err?.message || "network_error",
      testTag,
      entryId,
    };
  }
}

export async function sendPeekNotification(
  query: string,
  options?: {
    camouflaged?: boolean;
    customTitle?: string;
    entryId?: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return { ok: false, error: "Navegador sem suporte a notificações" };
  }
  if (Notification.permission !== "granted") {
    return { ok: false, error: `Permissão: ${Notification.permission}` };
  }

  const isCamouflaged = options?.camouflaged ?? false;

  // Clean, direct presentation so on smartwatches the word appears immediately in large bold text
  const title = options?.customTitle || (isCamouflaged ? "Lembrete" : query);
  const body = query;
  const tag = options?.entryId ? `magic-peek-${options.entryId}` : `magic-peek-${Date.now()}`;

  // Try Service Worker registration first (required on Android Chrome)
  if ("serviceWorker" in navigator) {
    try {
      const reg = await getOrRegisterServiceWorker();
      if (!reg) throw new Error("Service Worker indisponível");
      await reg.showNotification(title, {
        body,
        icon: "/pwa-192x192.png",
        badge: "/pwa-192x192.png",
        tag,
        renotify: true,
        silent: false,
        timestamp: Date.now(),
        vibrate: [200, 100, 200, 100, 300] as any,
        data: { url: "/p" },
      } as any);
      return { ok: true };
    } catch (e: any) {
      console.warn("ServiceWorker showNotification failed, trying standard Notification:", e);
      const fb = fallbackNotification(title, body, tag);
      return fb.ok ? fb : { ok: false, error: e?.message || fb.error };
    }
  }

  return fallbackNotification(title, body, tag);
}

function fallbackNotification(title: string, body: string, tag: string): { ok: boolean; error?: string } {
  try {
    const notification = new Notification(title, {
      body: body,
      icon: "/pwa-192x192.png",
      tag,
    });

    setTimeout(() => {
      try {
        notification.close();
      } catch {}
    }, 15000);
    return { ok: true };
  } catch (e: any) {
    console.warn("Fallback Notification error:", e);
    return { ok: false, error: e?.message || "Notification error" };
  }
}
