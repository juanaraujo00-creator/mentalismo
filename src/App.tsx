/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { GoogleClone } from "./components/GoogleClone";
import { WikipediaClone } from "./components/WikipediaClone";
import { MagicianDashboard } from "./components/MagicianDashboard";
import { PredictionMode } from "./components/PredictionMode";
import { DrawingPeekApp } from "./components/DrawingPeekApp";
import { AcronimoMode } from "./components/AcronimoMode";
import GptMode from "./gpt/gpt";
import { AppViewMode } from "./types";

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  declare props: { children: React.ReactNode };
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error("App ErrorBoundary caught error:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6 text-center">
          <div className="max-w-sm space-y-3">
            <p className="text-base font-semibold">Algo deu errado ao carregar a página.</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-medium cursor-pointer"
            >
              Recarregar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppContent />
    </AppErrorBoundary>
  );
}

function AppContent() {
  const [currentView, setCurrentView] = useState<AppViewMode>("spectator");
  const [sessionId, setSessionId] = useState("default");
  const currentViewRef = React.useRef<AppViewMode>("spectator");
  currentViewRef.current = currentView;

  useEffect(() => {
    // Check initial route / hash / query params and domain
    const checkRoute = () => {
      const hash = window.location.hash.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const pathname = window.location.pathname.toLowerCase();
      const hostname = window.location.hostname.toLowerCase();

      // Check if domain is a Wikipedia clone domain
      const isWikiDomain =
        hostname.includes("wikipedia") ||
        hostname.includes("wkipedia") ||
        hostname.includes("wiki.");
      
      const isMagicianParam =
        hash === "#peek" ||
        hash === "#magico" ||
        hash === "#control" ||
        hash === "#p" ||
        params.get("mode") === "peek" ||
        params.get("mode") === "magico" ||
        params.get("mode") === "p" ||
        params.get("peek") === "1" ||
        params.get("magico") === "1" ||
        params.get("p") === "1" ||
        pathname === "/p" ||
        pathname.startsWith("/p/") ||
        pathname.includes("/peek") ||
        pathname.includes("/magico");

      const isPredictionParam =
        hash === "#prediction" ||
        hash === "#previsao" ||
        params.get("mode") === "previsao" ||
        params.get("mode") === "prediction" ||
        params.get("previsao") === "1" ||
        params.get("prediction") === "1" ||
        pathname.includes("/previsao") ||
        pathname.includes("/prediction");

      const isDrawingParam =
        hash === "#desenho" ||
        hash === "#drawing" ||
        hash === "#paint" ||
        params.get("mode") === "desenho" ||
        params.get("mode") === "drawing" ||
        params.get("mode") === "paint" ||
        params.get("desenho") === "1" ||
        pathname.includes("/desenho");

      const isAcronimoParam =
        hash === "#acronimo" ||
        hash === "#acronym" ||
        hash === "#letras" ||
        hash === "#a" ||
        params.get("mode") === "acronimo" ||
        params.get("mode") === "acronym" ||
        params.get("mode") === "a" ||
        params.get("acronimo") === "1" ||
        params.get("a") === "1" ||
        pathname === "/a" ||
        pathname.startsWith("/a/") ||
        pathname.includes("/acronimo");

      const isWikiParam =
        hash === "#wiki" ||
        hash === "#wikipedia" ||
        hash === "#w" ||
        params.get("mode") === "wiki" ||
        params.get("mode") === "wikipedia" ||
        params.get("mode") === "w" ||
        params.get("wiki") === "1" ||
        params.get("w") === "1" ||
        pathname === "/w" ||
        pathname.startsWith("/w/") ||
        pathname.includes("/wiki");

      const isGptParam =
        hash === "#gpt" ||
        hash === "#g" ||
        params.get("mode") === "gpt" ||
        params.get("mode") === "g" ||
        params.get("gpt") === "1" ||
        params.get("g") === "1" ||
        pathname === "/g" ||
        pathname.startsWith("/g/") ||
        pathname === "/gpt" ||
        pathname.startsWith("/gpt/");

      const isGoogleAppParam =
        hash === "#google" ||
        params.get("mode") === "google" ||
        params.get("google") === "1" ||
        pathname === "/google" ||
        pathname.startsWith("/google/");

      const session = params.get("s") || params.get("session") || "default";
      setSessionId(session);

      if (isGptParam) {
        if (pathname !== "/g" && !pathname.startsWith("/g/")) {
          try {
            window.history.replaceState(null, "", "/g" + window.location.search);
          } catch {}
        }
        setCurrentView("gpt");
      } else if (isMagicianParam) {
        setCurrentView("magician");
      } else if (isAcronimoParam) {
        setCurrentView("acronimo");
      } else if (isDrawingParam) {
        if (!pathname.includes("/desenho")) {
          try {
            window.history.replaceState(null, "", "/desenho" + window.location.search);
          } catch {}
        }
        setCurrentView("desenho");
      } else if (isGoogleAppParam) {
        if (pathname !== "/google" && !pathname.startsWith("/google/")) {
          try {
            window.history.replaceState(null, "", "/google" + window.location.search);
          } catch {}
        }
        setCurrentView("google_app");
      } else if (isWikiParam) {
        setCurrentView("wiki");
      } else if (isPredictionParam) {
        setCurrentView("prediction");
      } else if (isWikiDomain) {
        // Automatic default for wikipedia domains (e.g. wkipedia.org.br, wikipedia.app.br)
        setCurrentView("wiki");
      } else {
        // Default Google clone search for googlee.net.br / googlee.app.br / others (normal website, no manifest)
        setCurrentView("spectator");
      }
    };

    checkRoute();

    window.addEventListener("hashchange", checkRoute);
    window.addEventListener("popstate", checkRoute);

    // Keyboard shortcut for magician: Alt + M or Ctrl + Shift + M (skip in gpt mode so its own backstage panel opens)
    const handleKeyDown = (e: KeyboardEvent) => {
      if (currentViewRef.current === "gpt") return;
      if ((e.altKey && e.key.toLowerCase() === "m") || (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "m")) {
        e.preventDefault();
        setCurrentView((prev) => (prev === "spectator" ? "magician" : "spectator"));
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("hashchange", checkRoute);
      window.removeEventListener("popstate", checkRoute);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const appleIcon = document.getElementById("app-apple-icon");
    const appleTitle = document.getElementById("app-apple-title");
    const appleStatus = document.getElementById("app-apple-status");
    const themeColor = document.getElementById("app-theme-color");
    const favicon = document.getElementById("app-favicon");

    const attachManifest = (href: string) => {
      let manifest = document.getElementById("app-manifest") as HTMLLinkElement | null;
      if (!manifest) {
        manifest = document.createElement("link");
        manifest.id = "app-manifest";
        manifest.rel = "manifest";
        document.head.appendChild(manifest);
      }
      manifest.setAttribute("href", href);
    };

    const detachManifest = () => {
      document.getElementById("app-manifest")?.remove();
    };

    if (currentView === "gpt") {
      document.title = "ChatGPT";
      attachManifest("/manifest-gpt.json");
      appleIcon?.setAttribute("href", "/apple-touch-icon-gpt.png");
      appleTitle?.setAttribute("content", "ChatGPT");
      appleStatus?.setAttribute("content", "black-translucent");
      themeColor?.setAttribute("content", "#212121");
      favicon?.setAttribute("href", "/pwa-gpt-192.png");
    } else if (currentView === "desenho") {
      document.title = "SketchPad";
      attachManifest("/manifest-desenho.json");
      appleIcon?.setAttribute("href", "/apple-touch-icon-desenho.png");
      appleTitle?.setAttribute("content", "SketchPad");
      appleStatus?.setAttribute("content", "default");
      themeColor?.setAttribute("content", "#ffffff");
      favicon?.setAttribute("href", "/pwa-desenho-192.png");
    } else if (currentView === "google_app") {
      document.title = "Google";
      attachManifest("/manifest-google.json");
      appleIcon?.setAttribute("href", "/apple-touch-icon.png");
      appleTitle?.setAttribute("content", "Google");
      appleStatus?.setAttribute("content", "default");
      themeColor?.setAttribute("content", "#ffffff");
      favicon?.setAttribute("href", "https://www.google.com/favicon.ico");
    } else if (currentView === "magician") {
      detachManifest();
      document.title = "Painel do Mágico";
      appleIcon?.setAttribute("href", "/apple-touch-icon.png");
      appleTitle?.setAttribute("content", "Painel do Mágico");
      appleStatus?.setAttribute("content", "default");
      themeColor?.setAttribute("content", "#020617");
      favicon?.setAttribute("href", "https://www.google.com/favicon.ico");
    } else if (currentView === "wiki" || currentView === "acronimo") {
      detachManifest();
      document.title = "Wikipédia";
      appleIcon?.setAttribute("href", "/apple-touch-icon.png");
      appleTitle?.setAttribute("content", "Wikipédia");
      appleStatus?.setAttribute("content", "default");
      themeColor?.setAttribute("content", "#ffffff");
      favicon?.setAttribute("href", "https://pt.wikipedia.org/static/favicon/wikipedia.ico");
    } else {
      detachManifest();
      document.title = "Google";
      appleIcon?.setAttribute("href", "/apple-touch-icon.png");
      appleTitle?.setAttribute("content", "Google");
      appleStatus?.setAttribute("content", "default");
      themeColor?.setAttribute("content", "#ffffff");
      favicon?.setAttribute("href", "https://www.google.com/favicon.ico");
    }
  }, [currentView]);

  const handleOpenMagician = () => {
    try {
      window.history.pushState(null, "", "/p");
    } catch {
      window.location.hash = "p";
    }
    setCurrentView("magician");
  };

  const handleSwitchToSpectator = () => {
    try {
      window.history.pushState(null, "", "/");
    } catch {
      window.location.hash = "";
    }
    setCurrentView("spectator");
  };

  const handleSwitchToAcronimo = () => {
    try {
      window.history.pushState(null, "", "/a");
    } catch {
      window.location.hash = "a";
    }
    setCurrentView("acronimo");
  };

  const handleSwitchToWiki = () => {
    try {
      window.history.pushState(null, "", "/w");
    } catch {
      window.location.hash = "w";
    }
    setCurrentView("wiki");
  };

  if (currentView === "gpt") {
    return (
      <GptMode
        sessionId={sessionId}
        onOpenMagician={handleOpenMagician}
      />
    );
  }

  if (currentView === "magician") {
    return <MagicianDashboard onSwitchToSpectator={handleSwitchToSpectator} />;
  }

  if (currentView === "acronimo") {
    return (
      <AcronimoMode
        sessionId={sessionId}
        onOpenMagician={handleOpenMagician}
      />
    );
  }

  if (currentView === "desenho") {
    return (
      <DrawingPeekApp
        sessionId={sessionId}
        onOpenMagician={handleOpenMagician}
      />
    );
  }

  if (currentView === "wiki") {
    return (
      <WikipediaClone
        sessionId={sessionId}
        onOpenMagician={handleOpenMagician}
        onSwitchToAcronimo={handleSwitchToAcronimo}
      />
    );
  }

  if (currentView === "prediction") {
    return (
      <PredictionMode
        sessionId={sessionId}
        onOpenMagician={handleOpenMagician}
      />
    );
  }

  return (
    <GoogleClone
      sessionId={sessionId}
      onOpenMagician={handleOpenMagician}
    />
  );
}
