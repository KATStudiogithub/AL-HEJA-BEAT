import React, { useState } from 'react';
import { Check, Copy, Home, Play, RotateCcw, Trophy, X } from 'lucide-react';
import type { RunSummary } from '../game/gameEngine';

interface PauseModalProps {
  showTransliteration: boolean;
  onToggleTransliteration: () => void;
  onResume: () => void;
  onRestart: () => void;
  onQuitToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  showTransliteration,
  onToggleTransliteration,
  onResume,
  onRestart,
  onQuitToTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-modal-title"
    >
      <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <h2 id="pause-modal-title" className="text-xl font-extrabold text-slate-900 dark:text-slate-50">
          Game Paused
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Microphone listening is paused while you rest.
        </p>

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-700"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>Resume</span>
          </button>

          <button
            type="button"
            onClick={onToggleTransliteration}
            className="flex min-h-[44px] w-full items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {showTransliteration ? 'Hide Rumi Guide' : 'Show Rumi Guide'}
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Restart Run</span>
          </button>

          <button
            type="button"
            onClick={onQuitToTitle}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Back to Title</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  summary: RunSummary;
  onPlayAgain: () => void;
  onQuitToTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  summary,
  onPlayAgain,
  onQuitToTitle,
}) => {
  const isNewBest = summary.score > 0 && summary.score >= summary.bestScore;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-modal-title"
    >
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-7 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-6 w-6 text-amber-500" aria-hidden="true" />
            <h2 id="gameover-modal-title" className="text-2xl font-extrabold text-slate-900 dark:text-slate-50">
              {isNewBest ? 'New High Score!' : 'Beat Ended'}
            </h2>
          </div>
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {summary.mode === 'endless' ? 'Endless Beat' : 'Practice'}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-center dark:border-slate-800 dark:bg-slate-800/70">
            <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Score
            </span>
            <span className="mt-1 block font-mono-num text-xl font-extrabold text-slate-900 dark:text-slate-50">
              {summary.score.toLocaleString()}
            </span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-center dark:border-slate-800 dark:bg-slate-800/70">
            <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Best Streak
            </span>
            <span className="mt-1 block font-mono-num text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {summary.bestStreak}
            </span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-center dark:border-slate-800 dark:bg-slate-800/70">
            <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Accuracy
            </span>
            <span className="mt-1 block font-mono-num text-xl font-extrabold text-amber-600 dark:text-amber-400">
              {summary.accuracy}%
            </span>
          </div>
        </div>

        <p className="mt-4 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
          All-Time Best: <span className="font-mono-num font-bold text-slate-700 dark:text-slate-200">{summary.bestScore.toLocaleString()}</span> · Hits: <span className="font-mono-num">{summary.hits}</span>
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-emerald-700"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Play Again</span>
          </button>
          <button
            type="button"
            onClick={onQuitToTitle}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Change Mode</span>
          </button>
        </div>
      </div>
    </div>
  );
};

const MANIFEST_SNIPPET = `{
  "id": "/",
  "name": "Hijaiyah Beat",
  "short_name": "HijaiyahBeat",
  "start_url": "/",
  "scope": "/",
  "display": "standalone",
  "theme_color": "#064e3b",
  "background_color": "#FAF7F2",
  "icons": [
    { "src": "/pwa-192x192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
    { "src": "/pwa-512x512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
    { "src": "/pwa-maskable-512x512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}`;

const SW_SNIPPET = `const CACHE_NAME = 'hijaiyah-beat-v1';
const ASSETS = ['/', '/index.html', '/manifest.json', '/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});`;

interface PWAGuideModalProps {
  onClose: () => void;
}

export const PWAGuideModal: React.FC<PWAGuideModalProps> = ({ onClose }) => {
  const [copiedBlock, setCopiedBlock] = useState<'manifest' | 'sw' | null>(null);

  const handleCopy = async (kind: 'manifest' | 'sw', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBlock(kind);
      window.setTimeout(() => setCopiedBlock(null), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-guide-title"
    >
      <div className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-4">
          <h2 id="pwa-guide-title" className="text-lg font-extrabold text-slate-900 dark:text-slate-50">
            PWA &amp; HTTPS Deployment Guide
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PWA guide"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          This app ships with an active Service Worker and Web App Manifest (<code className="font-mono-num text-xs">/manifest.json</code>). To use the Microphone and install the PWA on mobile devices, host over <strong>HTTPS</strong>:
        </p>

        <ol className="mt-3 space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
          <li>1. <strong>Vercel / Netlify:</strong> Connect your repository or run <code className="font-mono-num text-xs">npm run build</code> and deploy <code className="font-mono-num text-xs">dist/</code> — automatic HTTPS is enabled.</li>
          <li>2. <strong>GitHub Pages:</strong> Deploy the built static files with HTTPS enforced in repository settings.</li>
          <li>3. <strong>Browser Support:</strong> Web Speech API (<code className="font-mono-num text-xs">ar-SA</code>) works best in Chrome, Edge, and Android Chrome.</li>
        </ol>

        <div className="mt-5 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">manifest.json</span>
              <button
                type="button"
                onClick={() => void handleCopy('manifest', MANIFEST_SNIPPET)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
              >
                {copiedBlock === 'manifest' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedBlock === 'manifest' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
              <code>{MANIFEST_SNIPPET}</code>
            </pre>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">sw.js (Standalone Reference)</span>
              <button
                type="button"
                onClick={() => void handleCopy('sw', SW_SNIPPET)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
              >
                {copiedBlock === 'sw' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedBlock === 'sw' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
              <code>{SW_SNIPPET}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
