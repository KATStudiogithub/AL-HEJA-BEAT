import React, { useEffect, useRef } from 'react';
import {
  CheckCircle2,
  FastForward,
  Mic,
  MicOff,
  Moon,
  Pause,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GameMode } from '../game/gameEngine';
import { INITIAL_HEARTS } from '../game/gameEngine';
import { HARAKAT_LABELS, type HijaiyahCard } from '../game/hijaiyahData';
import type { MicStatus } from '../speech/speechService';

interface PlayingHUDProps {
  mode: GameMode;
  card: HijaiyahCard;
  cardSequence: number;
  score: number;
  streak: number;
  multiplier: number;
  hearts: number;
  hits: number;
  beatDurationMs: number;
  cardStartedAt: number;
  paused: boolean;
  showTransliteration: boolean;
  onToggleTransliteration: () => void;
  micStatus: MicStatus;
  micDetail: string;
  micReady: boolean;
  waitingForMic: boolean;
  voiceActive: boolean;
  lastHeard: string;
  feedbackState: 'idle' | 'hit' | 'miss';
  beatPulseKey: number;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onManualHit: () => void;
  onSkipCard: () => void;
  onListenHint: () => void;
  onRetryMic: () => void;
}

const RING_RADIUS = 132;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const PlayingHUD: React.FC<PlayingHUDProps> = ({
  mode,
  card,
  cardSequence,
  score,
  streak,
  multiplier,
  hearts,
  hits,
  beatDurationMs,
  cardStartedAt,
  paused,
  showTransliteration,
  onToggleTransliteration,
  micStatus,
  micDetail,
  micReady,
  waitingForMic,
  voiceActive,
  lastHeard,
  feedbackState,
  beatPulseKey,
  darkMode,
  onToggleDarkMode,
  muted,
  onToggleMute,
  onPause,
  onManualHit,
  onSkipCard,
  onListenHint,
  onRetryMic,
}) => {
  const progressCircleRef = useRef<SVGCircleElement | null>(null);
  const timerTextRef = useRef<HTMLSpanElement | null>(null);

  // Smooth 60fps ring countdown via direct DOM ref mutation (no React 60Hz re-renders)
  useEffect(() => {
    if (mode !== 'endless' || beatDurationMs === 0 || paused || waitingForMic) return;

    let rafId = 0;
    const tick = () => {
      const elapsed = performance.now() - cardStartedAt;
      const remaining = Math.max(0, beatDurationMs - elapsed);
      const ratio = remaining / beatDurationMs;

      if (progressCircleRef.current) {
        progressCircleRef.current.style.strokeDashoffset = String(
          RING_CIRCUMFERENCE * (1 - ratio)
        );
        if (ratio < 0.3) {
          progressCircleRef.current.style.stroke = '#f43f5e';
        } else if (ratio < 0.6) {
          progressCircleRef.current.style.stroke = '#f59e0b';
        } else {
          progressCircleRef.current.style.stroke = '#10b981';
        }
      }

      if (timerTextRef.current) {
        timerTextRef.current.textContent = `${(remaining / 1000).toFixed(1)}s`;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [mode, paused, waitingForMic, beatDurationMs, cardStartedAt, cardSequence]);

  const cardFeedbackClasses =
    feedbackState === 'hit'
      ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 animate-hit-pop'
      : feedbackState === 'miss'
        ? 'border-rose-500 bg-rose-50/70 dark:bg-rose-950/40 animate-miss-shake'
        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';

  return (
    <div className="relative flex min-h-dvh flex-col justify-between px-4 py-3 sm:px-8 sm:py-5">
      {/* Top Perimeter HUD */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
        {/* Left: Vitality Sockets (Hearts) or Practice Counter */}
        <div className="flex items-center gap-3 min-w-0">
          {mode === 'endless' ? (
            <div className="flex items-center gap-1.5" aria-label={`Hearts: ${hearts} of ${INITIAL_HEARTS}`}>
              {Array.from({ length: INITIAL_HEARTS }, (_, idx) => {
                const filled = idx < hearts;
                return (
                  <svg
                    key={idx}
                    viewBox="0 0 24 24"
                    className={`h-7 w-7 transition-transform duration-200 ${
                      filled ? 'scale-100 text-rose-500' : 'scale-90 text-slate-300 dark:text-slate-700'
                    }`}
                    aria-hidden="true"
                  >
                    <path
                      d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                      fill={filled ? 'currentColor' : 'none'}
                      stroke="currentColor"
                      strokeWidth="2"
                    />
                  </svg>
                );
              })}
              <span className="sr-only">Lives remaining: {hearts}</span>
            </div>
          ) : (
            <div className="flex flex-col">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Practice
              </span>
              <span className="font-mono-num text-lg font-bold text-slate-900 dark:text-slate-100">
                {hits} Drilled
              </span>
            </div>
          )}
        </div>

        {/* Center: Score & Streak Readout */}
        <div className="flex items-center gap-5 text-center">
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Score
            </span>
            <span
              data-testid="hud-score"
              className="font-mono-num text-2xl sm:text-3xl font-extrabold leading-none text-slate-900 dark:text-slate-50"
            >
              {score.toLocaleString()}
            </span>
          </div>
          <div className="h-7 w-px bg-slate-200 dark:bg-slate-800" aria-hidden="true" />
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Streak
            </span>
            <div className="flex items-baseline gap-1.5">
              <span
                data-testid="hud-streak"
                className="font-mono-num text-2xl sm:text-3xl font-extrabold leading-none text-emerald-600 dark:text-emerald-400"
              >
                {streak}
              </span>
              {multiplier > 1 && (
                <span className="font-mono-num text-xs font-bold text-amber-600 dark:text-amber-400">
                  {multiplier}x
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Compact Utility Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleDarkMode();
            }}
            aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            className="hidden sm:inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause game"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Center Playfield — Giant Hijaiyah Card & Metronome Ring */}
      <main className="mx-auto my-auto flex w-full max-w-2xl flex-col items-center justify-center py-4">
        <div className="relative flex items-center justify-center">
          {/* Metronome Beat Pulse Ring */}
          <div
            key={`pulse-${beatPulseKey}`}
            aria-hidden="true"
            className="pointer-events-none absolute -inset-4 rounded-[2.5rem] border-2 border-emerald-500/35 animate-beat-ripple"
          />

          <div
            key={`card-${cardSequence}`}
            data-testid="active-card"
            className={`relative flex w-[300px] sm:w-[360px] flex-col items-center justify-center rounded-3xl border-2 px-6 pt-5 pb-7 sm:pt-6 sm:pb-8 shadow-sm transition-colors duration-150 animate-card-enter ${cardFeedbackClasses}`}
          >
            {/* Fixed-height Prompt Cue: tells reader exactly when mic is ready */}
            <div className="mb-2 flex h-8 items-center justify-center">
              {feedbackState === 'hit' ? (
                <span
                  data-testid="speak-cue"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1 text-xs font-bold text-white"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tepat!</span>
                </span>
              ) : feedbackState === 'miss' ? (
                <span
                  data-testid="speak-cue"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1 text-xs font-bold text-white"
                >
                  <span>Masa tamat</span>
                </span>
              ) : paused ? (
                <span
                  data-testid="speak-cue"
                  className="inline-flex items-center rounded-xl bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  Dijeda
                </span>
              ) : micStatus === 'listening' && voiceActive ? (
                <span
                  data-testid="speak-cue"
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-1 text-xs font-bold text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-300"
                >
                  <span className="h-2 w-2 rounded-full bg-amber-500 animate-ping" aria-hidden="true" />
                  <span>Mendengar suara...</span>
                </span>
              ) : micStatus === 'listening' && micReady ? (
                <span
                  data-testid="speak-cue"
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-1 text-xs font-bold text-emerald-800 dark:border-emerald-700/70 dark:bg-emerald-950/60 dark:text-emerald-300"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                  <span>Sila Sebut</span>
                </span>
              ) : waitingForMic ? (
                <span
                  data-testid="speak-cue"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  <span>Menyediakan mikrofon...</span>
                </span>
              ) : (
                <span
                  data-testid="speak-cue"
                  className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300"
                >
                  Guna butang Tap Hit
                </span>
              )}
            </div>

            {/* Endless Countdown Timer Ring around Letter */}
            <div className="relative flex h-60 w-60 sm:h-68 sm:w-68 items-center justify-center">
              {mode === 'endless' && beatDurationMs > 0 && (
                <svg
                  viewBox="0 0 288 288"
                  className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
                  aria-hidden="true"
                >
                  <circle
                    cx="144"
                    cy="144"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="8"
                    className="text-slate-200/80 dark:text-slate-800"
                  />
                  <circle
                    ref={progressCircleRef}
                    cx="144"
                    cy="144"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={0}
                  />
                </svg>
              )}

              {(mode === 'practice' || (mode === 'endless' && beatDurationMs === 0)) && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-3 rounded-full border-2 border-dashed border-emerald-500/30 dark:border-emerald-400/25"
                />
              )}

              {/* Crystal-clear 6rem-8rem Arabic Glyph */}
              <span
                dir="rtl"
                lang="ar"
                data-testid="card-arabic"
                className="font-arabic text-[5.75rem] sm:text-[6.75rem] leading-[1.35] pt-2 text-slate-900 dark:text-white select-none"
              >
                {card.arabic}
              </span>
            </div>

            {/* Transliteration / Harakat Info */}
            <div className="mt-4 flex flex-col items-center gap-1 text-center">
              {showTransliteration ? (
                <span
                  data-testid="card-transliteration"
                  className="font-mono-num text-2xl sm:text-3xl font-bold tracking-wider text-emerald-700 dark:text-emerald-400"
                >
                  {card.transliteration}
                </span>
              ) : (
                <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                  Pronounce aloud
                </span>
              )}

              <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>{card.letterName}</span>
                <span aria-hidden="true">·</span>
                <span>{HARAKAT_LABELS[card.harakat].label}</span>
                {mode === 'endless' && (
                  <>
                    <span aria-hidden="true">·</span>
                    {beatDurationMs > 0 ? (
                      <span ref={timerTextRef} data-testid="hud-timer" className="font-mono-num">
                        {(beatDurationMs / 1000).toFixed(1)}s
                      </span>
                    ) : (
                      <span data-testid="hud-timer" className="font-semibold text-emerald-600 dark:text-emerald-400">
                        No Timer
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Thumb-Zone Controls & Live Mic Telemetry */}
      <footer className="mx-auto flex w-full max-w-2xl flex-col items-center gap-3 pb-1">
        {/* Live Microphone Status Bar */}
        <div
          aria-live="polite"
          className="flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-2 min-w-0">
            {micStatus === 'listening' ? (
              <Mic
                className={`h-4 w-4 shrink-0 transition-transform ${
                  voiceActive
                    ? 'scale-110 text-emerald-500 animate-pulse'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
                aria-hidden="true"
              />
            ) : (
              <MicOff className="h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
            )}
            <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
              {micStatus === 'listening' && voiceActive && 'Mendengar suara...'}
              {micStatus === 'listening' && !voiceActive && micReady && 'Sila sebut bunyi huruf di atas'}
              {micStatus === 'listening' && !voiceActive && !micReady && 'Menyediakan mikrofon...'}
              {micStatus === 'starting' && 'Menyediakan mikrofon...'}
              {micStatus === 'denied' && 'Mic Blocked — Tap Hit below or allow mic'}
              {micStatus === 'unsupported' && 'Speech API unavailable — Tap Hit below'}
              {micStatus === 'error' && (micDetail || 'Reconnecting mic...')}
              {micStatus === 'idle' && 'Microphone paused'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {lastHeard && (
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                  feedbackState === 'hit'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <span>Heard:</span>
                <span dir="rtl" lang="ar" className="font-arabic text-base font-bold leading-none">
                  {lastHeard}
                </span>
              </span>
            )}
            {(micStatus === 'denied' || micStatus === 'error') && (
              <button
                type="button"
                onClick={onRetryMic}
                className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
              >
                Retry Mic
              </button>
            )}
          </div>
        </div>

        {/* Ergonomic Action Buttons */}
        <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:justify-center">
          <button
            type="button"
            data-testid="manual-hit-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onManualHit();
            }}
            className="col-span-2 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] sm:order-2 sm:flex-none whitespace-nowrap"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{mode === 'endless' ? 'Tap Hit (No Mic)' : 'Next / Got It'}</span>
          </button>

          {mode === 'practice' && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onListenHint();
              }}
              className="col-span-2 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-2.5 text-sm font-bold text-amber-900 transition hover:bg-amber-100 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-900/50 sm:order-1 sm:flex-none whitespace-nowrap"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              <span>Listen Hint</span>
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onSkipCard();
            }}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 sm:order-3 whitespace-nowrap"
          >
            <FastForward className="h-4 w-4" aria-hidden="true" />
            <span>Skip</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleTransliteration();
            }}
            className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 sm:order-4 whitespace-nowrap"
          >
            {showTransliteration ? 'Hide Rumi' : 'Show Rumi'}
          </button>
        </div>
      </footer>
    </div>
  );
};
