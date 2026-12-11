import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { ConfettiBurst } from './components/ConfettiBurst';
import { GameOverModal, PWAGuideModal, PauseModal } from './components/GameModals';
import { PlayingHUD } from './components/PlayingHUD';
import { TitleScreen } from './components/TitleScreen';
import {
  INITIAL_HEARTS,
  type EndlessTimerMs,
  type GameMode,
  type GamePhase,
  type HarakatFilter,
  type RunSummary,
  calculateHitPoints,
  computeAccuracy,
  getBeatDurationMs,
  getComboMultiplier,
  getFilteredDeck,
  pickNextCard,
} from './game/gameEngine';
import { HIJAIYAH_CARDS, type HijaiyahCard } from './game/hijaiyahData';
import { matchTranscriptToCard } from './game/phoneticMatcher';
import { useOnlineStatus } from './pwa/useOnlineStatus';
import { ArabicSpeechController, type MicStatus, speakArabicHint } from './speech/speechService';

const STORAGE_BEST_SCORE = 'hijaiyah_beat_best_score';
const STORAGE_BEST_STREAK = 'hijaiyah_beat_best_streak';
const STORAGE_THEME = 'hijaiyah_beat_theme';

function readStoredNumber(key: string): number {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export default function App() {
  const isOnline = useOnlineStatus();

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STORAGE_THEME) === 'dark';
    } catch {
      return false;
    }
  });
  const [muted, setMuted] = useState(false);
  const [showTransliteration, setShowTransliteration] = useState(true);
  const [showPWAGuide, setShowPWAGuide] = useState(false);

  const [mode, setMode] = useState<GameMode>('endless');
  const [endlessTimerMs, setEndlessTimerMs] = useState<EndlessTimerMs>(3200);
  const [harakatFilter, setHarakatFilter] = useState<HarakatFilter>('all');
  const [phase, setPhase] = useState<GamePhase>('title');

  const [bestScore, setBestScore] = useState<number>(() => readStoredNumber(STORAGE_BEST_SCORE));
  const [bestStreak, setBestStreak] = useState<number>(() => readStoredNumber(STORAGE_BEST_STREAK));

  const [currentCard, setCurrentCard] = useState<HijaiyahCard>(HIJAIYAH_CARDS[3]);
  const [cardSequence, setCardSequence] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [runBestStreak, setRunBestStreak] = useState(0);
  const [hearts, setHearts] = useState(INITIAL_HEARTS);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [cardStartedAt, setCardStartedAt] = useState(() => performance.now());
  const [feedbackState, setFeedbackState] = useState<'idle' | 'hit' | 'miss'>('idle');
  const [beatPulseKey, setBeatPulseKey] = useState(0);
  const [confettiKey, setConfettiKey] = useState(0);
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);

  const [micStatus, setMicStatus] = useState<MicStatus>('idle');
  const [micDetail, setMicDetail] = useState('');
  const [micReady, setMicReady] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const [lastHeard, setLastHeard] = useState('');

  const deck = useMemo(
    () => getFilteredDeck(mode === 'practice' ? harakatFilter : 'all'),
    [mode, harakatFilter]
  );

  // Refs for synchronous access inside timers and SpeechRecognition callbacks
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const currentCardRef = useRef(currentCard);
  currentCardRef.current = currentCard;
  const deckRef = useRef(deck);
  deckRef.current = deck;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const streakRef = useRef(streak);
  streakRef.current = streak;
  const runBestStreakRef = useRef(runBestStreak);
  runBestStreakRef.current = runBestStreak;
  const heartsRef = useRef(hearts);
  heartsRef.current = hearts;
  const hitsRef = useRef(hits);
  hitsRef.current = hits;
  const missesRef = useRef(misses);
  missesRef.current = misses;
  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;
  const bestStreakRef = useRef(bestStreak);
  bestStreakRef.current = bestStreak;
  const cardTransitionLockRef = useRef(false);
  const remainingPauseMsRef = useRef<number | null>(null);
  const micPausedRemainingMsRef = useRef<number | null>(null);
  const cardStartedAtRef = useRef(cardStartedAt);
  cardStartedAtRef.current = cardStartedAt;
  const speechRef = useRef<ArabicSpeechController | null>(null);

  const beatDurationMs = useMemo(() => getBeatDurationMs(streak, endlessTimerMs), [streak, endlessTimerMs]);
  const multiplier = useMemo(() => getComboMultiplier(streak), [streak]);
  const waitingForMic = micStatus === 'starting' || (micStatus === 'listening' && !micReady);

  // Sync Tailwind .dark class
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem(STORAGE_THEME, darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Mirror game state to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  // Sync mute state
  useEffect(() => {
    soundEngine.setMuted(muted);
  }, [muted]);

  const finishGame = useCallback(() => {
    speechRef.current?.stop();
    soundEngine.playGameOverSting();

    const finalScore = scoreRef.current;
    const finalBestStreak = runBestStreakRef.current;
    const nextBestScore = Math.max(bestScoreRef.current, finalScore);
    const nextBestStreak = Math.max(bestStreakRef.current, finalBestStreak);

    setBestScore(nextBestScore);
    setBestStreak(nextBestStreak);

    try {
      window.localStorage.setItem(STORAGE_BEST_SCORE, String(nextBestScore));
      window.localStorage.setItem(STORAGE_BEST_STREAK, String(nextBestStreak));
    } catch {
      // ignore
    }

    setRunSummary({
      score: finalScore,
      bestScore: nextBestScore,
      streak: streakRef.current,
      bestStreak: finalBestStreak,
      hits: hitsRef.current,
      misses: missesRef.current,
      accuracy: computeAccuracy(hitsRef.current, missesRef.current),
      mode: modeRef.current,
    });
    setPhase('gameover');
  }, []);

  const dealNextCard = useCallback((prevId?: string) => {
    const next = pickNextCard(deckRef.current, prevId);
    const now = performance.now();
    micPausedRemainingMsRef.current = null;
    cardStartedAtRef.current = now;
    setCurrentCard(next);
    setCardSequence((s) => s + 1);
    setCardStartedAt(now);
    setFeedbackState('idle');
    setLastHeard('');
    setBeatPulseKey((k) => k + 1);
    soundEngine.playBeatTick(true);
    cardTransitionLockRef.current = false;
  }, []);

  const registerHit = useCallback(
    (heardLabel?: string) => {
      if (phaseRef.current !== 'playing' || cardTransitionLockRef.current) return;
      cardTransitionLockRef.current = true;
      speechRef.current?.markCardConsumed();

      const nextStreak = streakRef.current + 1;
      const { points, isMilestone } = calculateHitPoints(nextStreak);
      const nextScore = scoreRef.current + points;
      const nextBestRunStreak = Math.max(runBestStreakRef.current, nextStreak);

      setScore(nextScore);
      setStreak(nextStreak);
      setRunBestStreak(nextBestRunStreak);
      setHits((h) => h + 1);
      setFeedbackState('hit');

      if (heardLabel) {
        setLastHeard(heardLabel);
      }

      if (isMilestone) {
        soundEngine.playMilestoneFanfare();
        setConfettiKey((k) => k + 1);
      } else {
        soundEngine.playHitChime(nextStreak);
      }

      const prevId = currentCardRef.current.id;
      window.setTimeout(() => {
        if (phaseRef.current === 'playing') {
          dealNextCard(prevId);
        } else {
          cardTransitionLockRef.current = false;
        }
      }, 220);
    },
    [dealNextCard]
  );

  const registerMiss = useCallback(
    (countsAsLifeLoss: boolean) => {
      if (phaseRef.current !== 'playing' || cardTransitionLockRef.current) return;
      cardTransitionLockRef.current = true;

      soundEngine.playMissBuzz();
      setFeedbackState('miss');
      setStreak(0);
      setMisses((m) => m + 1);

      const nextHearts = countsAsLifeLoss ? Math.max(0, heartsRef.current - 1) : heartsRef.current;
      if (countsAsLifeLoss) {
        setHearts(nextHearts);
      }

      const prevId = currentCardRef.current.id;
      window.setTimeout(() => {
        if (phaseRef.current !== 'playing') {
          cardTransitionLockRef.current = false;
          return;
        }
        if (countsAsLifeLoss && nextHearts <= 0) {
          cardTransitionLockRef.current = false;
          finishGame();
        } else {
          dealNextCard(prevId);
        }
      }, 300);
    },
    [dealNextCard, finishGame]
  );

  const startGame = useCallback(() => {
    soundEngine.unlock();
    remainingPauseMsRef.current = null;
    micPausedRemainingMsRef.current = null;
    cardTransitionLockRef.current = false;

    const initialDeck = getFilteredDeck(modeRef.current === 'practice' ? harakatFilter : 'all');
    const firstCard = pickNextCard(initialDeck);
    const now = performance.now();
    cardStartedAtRef.current = now;

    setScore(0);
    setStreak(0);
    setRunBestStreak(0);
    setHearts(INITIAL_HEARTS);
    setHits(0);
    setMisses(0);
    setLastHeard('');
    setRunSummary(null);
    setCurrentCard(firstCard);
    setCardSequence((s) => s + 1);
    setCardStartedAt(now);
    setFeedbackState('idle');
    setBeatPulseKey((k) => k + 1);
    setPhase('playing');

    soundEngine.playBeatTick(true);
    speechRef.current?.start();
  }, [harakatFilter]);

  const pauseGame = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    if (beatDurationMs > 0) {
      const elapsed = performance.now() - cardStartedAt;
      remainingPauseMsRef.current = Math.max(400, beatDurationMs - elapsed);
    } else {
      remainingPauseMsRef.current = null;
    }
    speechRef.current?.stop();
    setPhase('paused');
  }, [beatDurationMs, cardStartedAt]);

  const resumeGame = useCallback(() => {
    if (phaseRef.current !== 'paused') return;
    soundEngine.unlock();
    cardTransitionLockRef.current = false;
    if (beatDurationMs > 0) {
      const remaining = remainingPauseMsRef.current ?? beatDurationMs;
      setCardStartedAt(performance.now() - (beatDurationMs - remaining));
    }
    remainingPauseMsRef.current = null;
    setPhase('playing');
    speechRef.current?.start();
  }, [beatDurationMs]);

  const quitToTitle = useCallback(() => {
    speechRef.current?.stop();
    cardTransitionLockRef.current = false;
    remainingPauseMsRef.current = null;
    setPhase('title');
  }, []);

  // Initialize SpeechRecognition controller once
  useEffect(() => {
    const controller = new ArabicSpeechController({
      onStatusChange: (status, detail) => {
        setMicStatus(status);
        setMicDetail(detail ?? '');
      },
      onReadyChange: (ready) => {
        setMicReady(ready);
      },
      onVoiceActivity: (active) => {
        setVoiceActive(active);
      },
      onTranscript: (alternatives) => {
        if (phaseRef.current !== 'playing' || cardTransitionLockRef.current) return;
        const arabicAlternatives = alternatives.filter((alt) => /[\u0600-\u06FF]/.test(alt));
        if (arabicAlternatives.length === 0) return;

        setLastHeard(arabicAlternatives[0]);

        const activeCard = currentCardRef.current;
        for (let idx = 0; idx < arabicAlternatives.length; idx++) {
          const alt = arabicAlternatives[idx];
          const result = matchTranscriptToCard(alt, activeCard, 'friendly');
          if (result.matched) {
            registerHit(result.matchedToken ?? alt);
            break;
          }
          // If the primary ASR transcript explicitly had a conflicting vowel (e.g. "بي" for "بَ"),
          // never allow a bare-consonant secondary guess ("ب") to pass it.
          if (idx === 0 && result.conflict) {
            break;
          }
        }
      },
    });
    speechRef.current = controller;

    return () => {
      controller.stop();
    };
  }, [registerHit]);

  // Pause Endless countdown while the microphone is initializing or reconnecting
  useEffect(() => {
    if (phase !== 'playing' || mode !== 'endless' || beatDurationMs <= 0) {
      micPausedRemainingMsRef.current = null;
      return;
    }

    if (waitingForMic) {
      if (micPausedRemainingMsRef.current === null) {
        const elapsed = performance.now() - cardStartedAtRef.current;
        micPausedRemainingMsRef.current = Math.max(350, beatDurationMs - elapsed);
      }
      return;
    }

    if (micPausedRemainingMsRef.current !== null) {
      const resumedRemaining = micPausedRemainingMsRef.current;
      micPausedRemainingMsRef.current = null;
      const adjustedStart = performance.now() - (beatDurationMs - resumedRemaining);
      cardStartedAtRef.current = adjustedStart;
      setCardStartedAt(adjustedStart);
    }
  }, [phase, mode, beatDurationMs, waitingForMic, cardSequence]);

  // Endless mode beat timeout & metronome mid-beat pulse (only when timer > 0 and mic is ready)
  useEffect(() => {
    if (phase !== 'playing' || mode !== 'endless' || beatDurationMs <= 0 || waitingForMic) return;

    const elapsed = performance.now() - cardStartedAt;
    const remaining = Math.max(0, beatDurationMs - elapsed);

    const midDelay = remaining > beatDurationMs * 0.5 ? remaining - beatDurationMs * 0.5 : -1;
    let midTimer: number | null = null;
    if (midDelay > 40) {
      midTimer = window.setTimeout(() => {
        if (phaseRef.current === 'playing') {
          setBeatPulseKey((k) => k + 1);
          soundEngine.playBeatTick(false);
        }
      }, midDelay);
    }

    const expireTimer = window.setTimeout(() => {
      if (phaseRef.current === 'playing') {
        registerMiss(true);
      }
    }, remaining);

    return () => {
      if (midTimer !== null) window.clearTimeout(midTimer);
      window.clearTimeout(expireTimer);
    };
  }, [phase, mode, cardSequence, beatDurationMs, cardStartedAt, waitingForMic, registerMiss]);

  // Support ?autostart=1 URL parameter for immediate gameplay entry
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      startGame();
    }
    // Run only once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showPWAGuide) {
        if (e.key === 'Escape') setShowPWAGuide(false);
        return;
      }

      if (e.key === 'm' || e.key === 'M') {
        setMuted((prev) => !prev);
        return;
      }

      if (phaseRef.current === 'title' || phaseRef.current === 'gameover') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startGame();
        }
        return;
      }

      if (phaseRef.current === 'playing') {
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
          e.preventDefault();
          pauseGame();
        } else if (e.key === ' ') {
          e.preventDefault();
          registerHit();
        } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowRight') {
          e.preventDefault();
          if (modeRef.current === 'endless') {
            dealNextCard(currentCardRef.current.id);
          } else {
            dealNextCard(currentCardRef.current.id);
          }
        } else if ((e.key === 'h' || e.key === 'H') && modeRef.current === 'practice') {
          e.preventDefault();
          void speakArabicHint(currentCardRef.current.ttsText);
        }
        return;
      }

      if (phaseRef.current === 'paused') {
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
          e.preventDefault();
          resumeGame();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showPWAGuide, startGame, pauseGame, resumeGame, registerHit, dealNextCard]);

  return (
    <div className="min-h-dvh bg-[#FAF7F2] text-slate-900 transition-colors duration-200 dark:bg-[#0B1120] dark:text-slate-100">
      <ConfettiBurst burstKey={confettiKey} />

      {phase === 'title' && (
        <TitleScreen
          mode={mode}
          onModeChange={setMode}
          endlessTimerMs={endlessTimerMs}
          onEndlessTimerChange={setEndlessTimerMs}
          harakatFilter={harakatFilter}
          onHarakatFilterChange={setHarakatFilter}
          showTransliteration={showTransliteration}
          onToggleTransliteration={() => setShowTransliteration((v) => !v)}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          bestScore={bestScore}
          bestStreak={bestStreak}
          onStart={startGame}
          onOpenPWAGuide={() => setShowPWAGuide(true)}
        />
      )}

      {(phase === 'playing' || phase === 'paused' || phase === 'gameover') && (
        <PlayingHUD
          mode={mode}
          card={currentCard}
          cardSequence={cardSequence}
          score={score}
          streak={streak}
          multiplier={multiplier}
          hearts={hearts}
          hits={hits}
          beatDurationMs={beatDurationMs}
          cardStartedAt={cardStartedAt}
          paused={phase !== 'playing'}
          showTransliteration={showTransliteration}
          onToggleTransliteration={() => setShowTransliteration((v) => !v)}
          micStatus={micStatus}
          micDetail={micDetail}
          micReady={micReady}
          waitingForMic={waitingForMic}
          voiceActive={voiceActive}
          lastHeard={lastHeard}
          feedbackState={feedbackState}
          beatPulseKey={beatPulseKey}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          onPause={pauseGame}
          onManualHit={() => registerHit()}
          onSkipCard={() => dealNextCard(currentCard.id)}
          onListenHint={() => void speakArabicHint(currentCard.ttsText)}
          onRetryMic={() => speechRef.current?.restart()}
        />
      )}

      {phase === 'paused' && (
        <PauseModal
          showTransliteration={showTransliteration}
          onToggleTransliteration={() => setShowTransliteration((v) => !v)}
          onResume={resumeGame}
          onRestart={startGame}
          onQuitToTitle={quitToTitle}
        />
      )}

      {phase === 'gameover' && runSummary && (
        <GameOverModal
          summary={runSummary}
          onPlayAgain={startGame}
          onQuitToTitle={quitToTitle}
        />
      )}

      {showPWAGuide && <PWAGuideModal onClose={() => setShowPWAGuide(false)} />}

      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-4 left-4 z-50 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-lg"
        >
          Offline Mode — Cached game assets active
        </div>
      )}
    </div>
  );
}
