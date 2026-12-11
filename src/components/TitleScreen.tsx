import React, { useState } from 'react';
import {
  BookOpen,
  Clock,
  Flame,
  Mic,
  Moon,
  Play,
  Smartphone,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ENDLESS_TIMER_PRESETS,
  type EndlessTimerMs,
  type GameMode,
  type HarakatFilter,
} from '../game/gameEngine';
import {
  HARAKAT_LABELS,
  HIJAIYAH_CARDS,
} from '../game/hijaiyahData';
import { speakArabicHint } from '../speech/speechService';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  mode: GameMode;
  onModeChange: (mode: GameMode) => void;
  endlessTimerMs: EndlessTimerMs;
  onEndlessTimerChange: (ms: EndlessTimerMs) => void;
  harakatFilter: HarakatFilter;
  onHarakatFilterChange: (filter: HarakatFilter) => void;
  showTransliteration: boolean;
  onToggleTransliteration: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  muted: boolean;
  onToggleMute: () => void;
  bestScore: number;
  bestStreak: number;
  onStart: () => void;
  onOpenPWAGuide: () => void;
}

const SHOWCASE_IDS = ['ba-fathah', 'kha-fathah', 'ta-kasrah', 'jim-dhammah', 'dad-fathah', 'nun-dhammah'];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  mode,
  onModeChange,
  endlessTimerMs,
  onEndlessTimerChange,
  harakatFilter,
  onHarakatFilterChange,
  showTransliteration,
  onToggleTransliteration,
  darkMode,
  onToggleDarkMode,
  muted,
  onToggleMute,
  bestScore,
  bestStreak,
  onStart,
  onOpenPWAGuide,
}) => {
  const [showcaseIdx, setShowcaseIdx] = useState(0);
  const showcaseCard =
    HIJAIYAH_CARDS.find((c) => c.id === SHOWCASE_IDS[showcaseIdx]) ?? HIJAIYAH_CARDS[3];

  const handlePreviewCard = () => {
    const nextIdx = (showcaseIdx + 1) % SHOWCASE_IDS.length;
    setShowcaseIdx(nextIdx);
    const nextCard = HIJAIYAH_CARDS.find((c) => c.id === SHOWCASE_IDS[nextIdx]);
    if (nextCard && !muted) {
      void speakArabicHint(nextCard.ttsText);
    }
  };

  return (
    <div className="relative flex min-h-dvh flex-col justify-between px-4 py-4 sm:px-8 sm:py-6">
      {/* Compact Game Utility Bar */}
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <svg viewBox="0 0 40 40" className="h-10 w-10 shrink-0" aria-hidden="true">
            <rect width="40" height="40" rx="11" fill="#064e3b" />
            <circle cx="20" cy="20" r="14" fill="none" stroke="#f59e0b" strokeWidth="1.75" strokeOpacity="0.55" />
            <path d="M12 22 C12 27, 28 27, 28 22" fill="none" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="20" cy="29.5" r="1.8" fill="#fbbf24" />
            <path d="M16 13.5 L24 11" fill="none" stroke="#fbbf24" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
          <span className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            Hijaiyah Beat
          </span>
        </div>

        <div className="flex items-center gap-2">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenPWAGuide();
            }}
            aria-label="PWA offline and deploy guide"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">PWA &amp; Deploy</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 shrink-0"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleDarkMode();
            }}
            aria-label={darkMode ? 'Switch to warm cream theme' : 'Switch to dark slate theme'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 shrink-0"
          >
            {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main Title Stage — Balanced 2-Column Interactive Centerpiece */}
      <main className="mx-auto my-auto grid w-full max-w-6xl grid-cols-1 items-center gap-8 py-5 lg:grid-cols-12 lg:gap-12">
        <section className="lg:col-span-7 flex flex-col items-start text-left">
          <h1
            className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50 sm:text-5xl lg:text-[3.25rem] lg:leading-[1.08]"
            style={{ textWrap: 'balance' }}
          >
            Say the Arabic letter right on the beat.
          </h1>
          <p className="mt-3 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
            Pronounce all 28 Hijaiyah letters across Fathah, Kasrah, and Dhammah in real time — aligned with Malaysia&apos;s Riwayat Hafs &apos;an &apos;Asim (Rasm Uthmani) makhraj.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-slate-500 dark:text-slate-400">
            <span>28 Letters · 84 Cards</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num text-slate-700 dark:text-slate-200">
              Best Score: {bestScore.toLocaleString()}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num text-slate-700 dark:text-slate-200">
              Top Streak: {bestStreak}
            </span>
          </div>

          <div className="mt-5 w-full max-w-xl space-y-4">
            {/* Mode Selector */}
            <div>
              <span className="mb-2 block text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
                Game Mode
              </span>
              <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => onModeChange('endless')}
                  className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition whitespace-nowrap ${
                    mode === 'endless'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Flame className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Endless Beat</span>
                </button>
                <button
                  type="button"
                  onClick={() => onModeChange('practice')}
                  className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition whitespace-nowrap ${
                    mode === 'practice'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Practice Drill</span>
                </button>
              </div>
            </div>

            {/* Endless Beat Timer Options (Untimed or Multiple Speeds) */}
            {mode === 'endless' && (
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Beat Timer</span>
                </div>
                <div
                  role="group"
                  aria-label="Endless Beat timer options"
                  className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900"
                >
                  {ENDLESS_TIMER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      data-timer-option={preset.id}
                      onClick={() => onEndlessTimerChange(preset.id)}
                      className={`min-h-[42px] rounded-lg px-2 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                        endlessTimerMs === preset.id
                          ? 'bg-amber-500 text-slate-950 shadow-sm'
                          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Harakat Focus Filter (Practice Mode) */}
            {mode === 'practice' && (
              <div>
                <span className="mb-2 block text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
                  Harakat Focus
                </span>
                <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
                  {(
                    [
                      { id: 'all', label: 'Mixed' },
                      { id: 'fathah', label: 'Fathah َ' },
                      { id: 'kasrah', label: 'Kasrah ِ' },
                      { id: 'dhammah', label: 'Dhammah ُ' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onHarakatFilterChange(item.id)}
                      className={`min-h-[42px] rounded-lg px-2 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                        harakatFilter === item.id
                          ? 'bg-amber-500 text-slate-950 shadow-sm'
                          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Beginner Transliteration Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={showTransliteration}
                onClick={onToggleTransliteration}
                className="inline-flex min-h-[44px] items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span
                  className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                    showTransliteration ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded-full bg-white transition-transform ${
                      showTransliteration ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </span>
                <span>Show Rumi Guide (BA / BI / BU)</span>
              </button>
            </div>

            {/* Primary Start CTA */}
            <div className="pt-1">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStart();
                }}
                className="inline-flex min-h-[54px] w-full sm:w-auto items-center justify-center gap-3 rounded-2xl bg-emerald-600 px-8 py-3.5 text-base font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 whitespace-nowrap"
              >
                <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                <span>{mode === 'endless' ? 'Start Endless Beat' : 'Start Practice Drill'}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Right: Interactive Hijaiyah Showcase Card */}
        <section className="lg:col-span-5 flex flex-col items-center">
          <button
            type="button"
            onClick={handlePreviewCard}
            aria-label={`Preview Arabic card ${showcaseCard.letterName} ${showcaseCard.transliteration}. Tap to cycle and hear pronunciation.`}
            className="group relative flex w-full max-w-sm flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white px-8 py-10 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-500/60"
          >
            <div className="relative flex h-44 w-44 items-center justify-center rounded-full border-4 border-emerald-500/20 dark:border-emerald-400/20">
              <div className="absolute inset-2 rounded-full border-2 border-dashed border-amber-500/40" />
              <span
                dir="rtl"
                lang="ar"
                className="font-arabic text-[6rem] leading-[1.35] pt-2 text-slate-900 dark:text-white select-none"
              >
                {showcaseCard.arabic}
              </span>
            </div>

            <div className="mt-6 flex flex-col items-center gap-1">
              <span className="font-mono-num text-2xl font-bold tracking-wider text-emerald-700 dark:text-emerald-400">
                {showTransliteration ? showcaseCard.transliteration : HARAKAT_LABELS[showcaseCard.harakat].label}
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {showcaseCard.letterName} · {HARAKAT_LABELS[showcaseCard.harakat].label} · Tap to hear
              </span>
            </div>

            <div className="mt-5 flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Mic className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>Auto voice recognition</span>
            </div>
          </button>
        </section>
      </main>

      {/* Bottom Safe Control Hint Line */}
      <footer className="mx-auto w-full max-w-6xl text-center">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Enter or Space to Start · S to Skip / Tap Hit · H for Audio Hint · P to Pause · M to Mute
        </p>
      </footer>
    </div>
  );
};
