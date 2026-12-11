import { normalizeSpeechText } from '../game/phoneticMatcher';

export type MicStatus =
  | 'idle'
  | 'starting'
  | 'listening'
  | 'denied'
  | 'unsupported'
  | 'error';

export type SpeechLang = 'ar-SA' | 'ms-MY';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: ((ev: Event) => void) | null;
  onend: ((ev: Event) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onspeechstart: ((ev: Event) => void) | null;
  onspeechend: ((ev: Event) => void) | null;
  onsoundstart: ((ev: Event) => void) | null;
  onsoundend: ((ev: Event) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export interface SpeechCallbacks {
  onStatusChange: (status: MicStatus, detail?: string) => void;
  onTranscript: (alternatives: string[], isFinal: boolean) => void;
  onVoiceActivity?: (active: boolean) => void;
}

export interface SpeechResultSlotInput {
  isFinal: boolean;
  transcripts: Array<{ transcript: string; confidence: number }>;
}

function splitWords(text: string): string[] {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
}

function looksLikeSameWordRevision(prevWord: string, nextWord: string): boolean {
  const a = normalizeSpeechText(prevWord);
  const b = normalizeSpeechText(nextWord);
  if (!a || !b) return false;
  if (a === b) return true;
  // Same starting letter (e.g., "با" -> "باء" / "بأ" / "به") is a finalization tweak
  return a[0] === b[0];
}

/**
 * Pure, testable tracker for continuous SpeechRecognition result slots.
 * Prevents double-triggers on finalizations while preventing word-merges,
 * interim shrinks, or mobile in-place slot replacements from muting the mic.
 */
export class SpeechTranscriptTracker {
  private consumedCountByIndex = new Map<number, number>();
  private consumedWordsByIndex = new Map<number, string[]>();
  private consumedTimeByIndex = new Map<number, number>();
  private latestWordsByIndex = new Map<number, string[]>();
  private lastResultsLength = 0;
  private cooldownUntil = 0;

  public reset() {
    this.consumedCountByIndex.clear();
    this.consumedWordsByIndex.clear();
    this.consumedTimeByIndex.clear();
    this.latestWordsByIndex.clear();
    this.lastResultsLength = 0;
    this.cooldownUntil = 0;
  }

  public markConsumed(now: number, cooldownMs = 250) {
    for (const [idx, words] of this.latestWordsByIndex.entries()) {
      this.consumedCountByIndex.set(idx, words.length);
      this.consumedWordsByIndex.set(idx, words);
      this.consumedTimeByIndex.set(idx, now);
    }
    this.cooldownUntil = now + cooldownMs;
  }

  public extractFreshAlternatives(
    results: SpeechResultSlotInput[],
    resultIndex: number,
    now: number
  ): { alternatives: string[]; isFinal: boolean } {
    // If the browser cleared/restarted its results buffer, reset stale slot state
    if (results.length < this.lastResultsLength) {
      this.consumedCountByIndex.clear();
      this.consumedWordsByIndex.clear();
      this.consumedTimeByIndex.clear();
      this.latestWordsByIndex.clear();
    }
    this.lastResultsLength = results.length;

    const alternatives: string[] = [];
    let isFinal = false;

    for (let i = Math.max(0, resultIndex); i < results.length; i++) {
      const res = results[i];
      if (!res) continue;
      if (res.isFinal) isFinal = true;

      const primaryRaw = res.transcripts[0]?.transcript ?? '';
      const primaryWords = splitWords(primaryRaw);

      if (primaryWords.length > 0) {
        this.latestWordsByIndex.set(i, primaryWords);
      }

      if (now < this.cooldownUntil) {
        this.consumedCountByIndex.set(i, primaryWords.length);
        this.consumedWordsByIndex.set(i, primaryWords);
        this.consumedTimeByIndex.set(i, now);
        continue;
      }

      let consumedCount = this.consumedCountByIndex.get(i) ?? 0;
      const prevConsumedWords = this.consumedWordsByIndex.get(i) ?? [];
      const lastConsumedAt = this.consumedTimeByIndex.get(i) ?? 0;

      if (primaryWords.length < consumedCount) {
        // Interim shrunk (e.g., 2 words collapsed to 1): clamp down so next words aren't blocked
        consumedCount = primaryWords.length;
        this.consumedCountByIndex.set(i, consumedCount);
        this.consumedWordsByIndex.set(i, primaryWords);
      } else if (
        consumedCount >= 2 &&
        primaryWords.length === consumedCount &&
        prevConsumedWords.length === consumedCount &&
        primaryWords[0].length >= prevConsumedWords[0].length + prevConsumedWords[1].length &&
        primaryWords[primaryWords.length - 1] !== prevConsumedWords[prevConsumedWords.length - 1]
      ) {
        // Earlier two words merged into one token while a brand-new trailing word appeared
        consumedCount = primaryWords.length - 1;
        this.consumedCountByIndex.set(i, consumedCount);
      } else if (
        consumedCount === 1 &&
        primaryWords.length === 1 &&
        prevConsumedWords.length === 1 &&
        !res.isFinal &&
        now - lastConsumedAt >= 350 &&
        !looksLikeSameWordRevision(prevConsumedWords[0], primaryWords[0])
      ) {
        // Mobile browsers sometimes replace results[0] in-place with a brand-new interim word
        consumedCount = 0;
        this.consumedCountByIndex.set(i, 0);
      }

      if (primaryWords.length <= consumedCount) {
        continue;
      }

      const freshPrimary = primaryWords.slice(consumedCount).join(' ');
      if (freshPrimary) {
        alternatives.push(freshPrimary);
      }

      for (let a = 1; a < res.transcripts.length; a++) {
        const alt = res.transcripts[a];
        if (alt && (alt.confidence === 0 || alt.confidence >= 0.25)) {
          const altWords = splitWords(alt.transcript);
          if (altWords.length > consumedCount) {
            const freshAlt = altWords.slice(consumedCount).join(' ');
            if (freshAlt && !alternatives.includes(freshAlt)) {
              alternatives.push(freshAlt);
            }
          }
        }
      }
    }

    return { alternatives, isFinal };
  }
}

export class ArabicSpeechController {
  private recognition: SpeechRecognitionLike | null = null;
  private shouldListen = false;
  private lang: SpeechLang = 'ar-SA';
  private restartTimer: number | null = null;
  private startingTimer: number | null = null;
  private watchdogTimer: number | null = null;
  private lastStoppedAt = 0;
  private tracker = new SpeechTranscriptTracker();
  private callbacks: SpeechCallbacks;

  constructor(callbacks: SpeechCallbacks) {
    this.callbacks = callbacks;
  }

  public setLang(lang: SpeechLang) {
    if (this.lang === lang) return;
    this.lang = lang;
    if (this.shouldListen) {
      this.restart();
    }
  }

  public start(lang?: SpeechLang) {
    if (lang) {
      this.lang = lang;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      this.callbacks.onStatusChange(
        'unsupported',
        'Web Speech API is not supported in this browser. Use Chrome, Edge, or Tap to Hit.'
      );
      return;
    }

    // Avoid killing an already running session unnecessarily
    if (this.shouldListen && this.recognition) {
      return;
    }

    this.shouldListen = true;
    this.clearTimers();
    this.callbacks.onStatusChange('starting');
    this.callbacks.onVoiceActivity?.(false);

    const elapsedSinceStop = this.lastStoppedAt > 0 ? performance.now() - this.lastStoppedAt : 9999;
    if (elapsedSinceStop < 240) {
      this.restartTimer = window.setTimeout(() => {
        if (this.shouldListen) {
          this.createAndStartInstance(Ctor);
        }
      }, 240 - elapsedSinceStop);
    } else {
      this.createAndStartInstance(Ctor);
    }
  }

  public restart() {
    this.stop();
    this.start();
  }

  public stop() {
    this.shouldListen = false;
    this.clearTimers();
    this.teardownActiveRecognition();
    this.tracker.reset();
    this.callbacks.onVoiceActivity?.(false);
    this.callbacks.onStatusChange('idle');
  }

  /**
   * Marks the current spoken utterance as consumed for the active card so
   * finalizations of the same spoken syllable never double-trigger the next card.
   */
  public markCardConsumed() {
    this.tracker.markConsumed(performance.now(), 200);
  }

  private clearTimers() {
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.startingTimer !== null) {
      window.clearTimeout(this.startingTimer);
      this.startingTimer = null;
    }
    if (this.watchdogTimer !== null) {
      window.clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  private scheduleGentleWatchdog() {
    if (this.watchdogTimer !== null) {
      window.clearTimeout(this.watchdogTimer);
    }
    // Only intervene with a gentle stop() if Chrome goes completely silent for 30s without onend
    this.watchdogTimer = window.setTimeout(() => {
      if (!this.shouldListen || !this.recognition) return;
      try {
        this.recognition.stop();
      } catch {
        // If stop fails, let onend/restart handle it cleanly
      }
    }, 30000);
  }

  private teardownActiveRecognition() {
    const rec = this.recognition;
    if (!rec) return;
    this.recognition = null;
    this.lastStoppedAt = performance.now();
    try {
      rec.onstart = null;
      rec.onend = null;
      rec.onerror = null;
      rec.onresult = null;
      rec.onspeechstart = null;
      rec.onspeechend = null;
      rec.onsoundstart = null;
      rec.onsoundend = null;
      rec.stop();
    } catch {
      // Ignore stop errors if already ended
    }
  }

  private createAndStartInstance(Ctor: SpeechRecognitionConstructor) {
    if (!this.shouldListen) return;

    this.teardownActiveRecognition();
    this.tracker.reset();

    const rec = new Ctor();
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 3;

    rec.onstart = () => {
      if (!this.shouldListen || this.recognition !== rec) return;
      if (this.startingTimer !== null) {
        window.clearTimeout(this.startingTimer);
        this.startingTimer = null;
      }
      this.callbacks.onStatusChange('listening');
      this.scheduleGentleWatchdog();
    };

    // Never abort a pending mic startup while waiting for browser permission/stream;
    // only surface a helpful Retry notice if it still hasn't started after 4s.
    this.startingTimer = window.setTimeout(() => {
      if (this.shouldListen && this.recognition === rec) {
        this.callbacks.onStatusChange(
          'error',
          'Waiting for mic permission or tap Retry Mic'
        );
      }
    }, 4000);

    rec.onspeechstart = () => {
      if (!this.shouldListen || this.recognition !== rec) return;
      this.callbacks.onVoiceActivity?.(true);
      this.scheduleGentleWatchdog();
    };

    rec.onsoundstart = () => {
      if (!this.shouldListen || this.recognition !== rec) return;
      this.callbacks.onVoiceActivity?.(true);
      this.scheduleGentleWatchdog();
    };

    rec.onspeechend = () => {
      if (!this.shouldListen || this.recognition !== rec) return;
      this.callbacks.onVoiceActivity?.(false);
    };

    rec.onsoundend = () => {
      if (!this.shouldListen || this.recognition !== rec) return;
      this.callbacks.onVoiceActivity?.(false);
    };

    rec.onresult = (event: SpeechRecognitionEventLike) => {
      if (!this.shouldListen || this.recognition !== rec) return;
      this.scheduleGentleWatchdog();

      const slotInputs: SpeechResultSlotInput[] = [];
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        const transcripts: Array<{ transcript: string; confidence: number }> = [];
        for (let a = 0; a < Math.min(3, res.length); a++) {
          const item = res[a];
          if (item) {
            transcripts.push({
              transcript: item.transcript ?? '',
              confidence: typeof item.confidence === 'number' ? item.confidence : 0,
            });
          }
        }
        slotInputs.push({ isFinal: Boolean(res.isFinal), transcripts });
      }

      const { alternatives, isFinal } = this.tracker.extractFreshAlternatives(
        slotInputs,
        event.resultIndex,
        performance.now()
      );

      if (alternatives.length > 0) {
        this.callbacks.onTranscript(alternatives, isFinal);
      }
    };

    rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
      if (!this.shouldListen || this.recognition !== rec) return;
      const err = event.error;

      if (err === 'not-allowed' || err === 'service-not-allowed') {
        this.shouldListen = false;
        this.clearTimers();
        this.teardownActiveRecognition();
        this.callbacks.onVoiceActivity?.(false);
        this.callbacks.onStatusChange(
          'denied',
          'Microphone permission blocked. Allow mic access in browser settings or use Tap to Hit.'
        );
        return;
      }

      if (err === 'audio-capture') {
        this.shouldListen = false;
        this.clearTimers();
        this.teardownActiveRecognition();
        this.callbacks.onVoiceActivity?.(false);
        this.callbacks.onStatusChange(
          'denied',
          'No microphone hardware detected. Connect a mic or use Tap to Hit.'
        );
        return;
      }

      if (err === 'language-not-supported' && this.lang === 'ar-SA') {
        this.lang = 'ms-MY';
        return;
      }

      if (err !== 'no-speech' && err !== 'aborted') {
        this.callbacks.onStatusChange('error', `Mic notice: ${err}. Reconnecting...`);
      }
    };

    rec.onend = () => {
      if (this.recognition === rec) {
        this.recognition = null;
        this.lastStoppedAt = performance.now();
      }
      this.callbacks.onVoiceActivity?.(false);
      if (!this.shouldListen) return;

      this.clearTimers();
      this.restartTimer = window.setTimeout(() => {
        if (this.shouldListen) {
          this.createAndStartInstance(Ctor);
        }
      }, 240);
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      if (this.recognition === rec) {
        this.recognition = null;
        this.lastStoppedAt = performance.now();
      }
      this.clearTimers();
      this.restartTimer = window.setTimeout(() => {
        if (this.shouldListen) {
          this.createAndStartInstance(Ctor);
        }
      }, 320);
    }
  }
}

export function speakArabicHint(text: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve(false);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'ar-SA';
      utterance.rate = 0.82;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const arabicVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith('ar-sa')) ??
        voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
      if (arabicVoice) {
        utterance.voice = arabicVoice;
      }

      utterance.onend = () => resolve(true);
      utterance.onerror = () => resolve(false);
      window.speechSynthesis.speak(utterance);
    } catch {
      resolve(false);
    }
  });
}
