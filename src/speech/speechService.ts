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
}

export interface SpeechResultSlotInput {
  isFinal: boolean;
  transcripts: Array<{ transcript: string; confidence: number }>;
}

function splitWords(text: string): string[] {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
}

/**
 * Pure, testable tracker for continuous SpeechRecognition result slots.
 * Prevents double-triggers on finalizations while preventing word-merges or
 * interim revisions from shrinking below consumedCount and muting the mic.
 */
export class SpeechTranscriptTracker {
  private consumedCountByIndex = new Map<number, number>();
  private consumedWordsByIndex = new Map<number, string[]>();
  private latestWordsByIndex = new Map<number, string[]>();
  private cooldownUntil = 0;

  public reset() {
    this.consumedCountByIndex.clear();
    this.consumedWordsByIndex.clear();
    this.latestWordsByIndex.clear();
    this.cooldownUntil = 0;
  }

  public markConsumed(now: number, cooldownMs = 280) {
    for (const [idx, words] of this.latestWordsByIndex.entries()) {
      this.consumedCountByIndex.set(idx, words.length);
      this.consumedWordsByIndex.set(idx, words);
    }
    this.cooldownUntil = now + cooldownMs;
  }

  public extractFreshAlternatives(
    results: SpeechResultSlotInput[],
    resultIndex: number,
    now: number
  ): { alternatives: string[]; isFinal: boolean } {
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
        continue;
      }

      let consumedCount = this.consumedCountByIndex.get(i) ?? 0;
      const prevConsumedWords = this.consumedWordsByIndex.get(i) ?? [];

      // If Chrome revised/merged earlier interim words so the total word count shrank,
      // clamp consumedCount down so future spoken words in this slot are never blocked.
      if (primaryWords.length < consumedCount) {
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
      }

      if (primaryWords.length <= consumedCount) {
        continue;
      }

      const freshPrimary = primaryWords.slice(consumedCount).join(' ');
      if (freshPrimary) {
        alternatives.push(freshPrimary);
      }

      const alt1 = res.transcripts[1];
      if (alt1 && (alt1.confidence === 0 || alt1.confidence >= 0.5)) {
        const altWords = splitWords(alt1.transcript);
        if (altWords.length > consumedCount) {
          const freshAlt = altWords.slice(consumedCount).join(' ');
          if (freshAlt && freshAlt !== freshPrimary) {
            alternatives.push(freshAlt);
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
  private tracker = new SpeechTranscriptTracker();
  private hitsSinceRecycle = 0;
  private callbacks: SpeechCallbacks;

  constructor(callbacks: SpeechCallbacks) {
    this.callbacks = callbacks;
  }

  public setLang(lang: SpeechLang) {
    if (this.lang === lang) return;
    this.lang = lang;
    if (this.shouldListen) {
      this.stop();
      this.start(lang);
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

    this.shouldListen = true;
    this.clearTimers();
    this.callbacks.onStatusChange('starting');
    this.createAndStartInstance(Ctor);
  }

  public stop() {
    this.shouldListen = false;
    this.clearTimers();
    this.teardownActiveRecognition(false);
    this.tracker.reset();
    this.hitsSinceRecycle = 0;
    this.callbacks.onStatusChange('idle');
  }

  /**
   * Marks the current spoken utterance as consumed for the active card and
   * periodically recycles long-running continuous sessions during the card
   * transition so Chrome's speech engine never stalls after many cards.
   */
  public markCardConsumed() {
    this.tracker.markConsumed(performance.now(), 280);
    this.hitsSinceRecycle += 1;

    if (this.shouldListen && this.hitsSinceRecycle >= 10) {
      this.hitsSinceRecycle = 0;
      this.recycleSession(60);
    }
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

  private scheduleWatchdog() {
    if (this.watchdogTimer !== null) {
      window.clearTimeout(this.watchdogTimer);
    }
    this.watchdogTimer = window.setTimeout(() => {
      if (!this.shouldListen) return;
      // Refresh continuous recognition silently if Chrome stopped emitting results
      this.recycleSession(120);
    }, 10000);
  }

  private teardownActiveRecognition(abortMode: boolean) {
    const rec = this.recognition;
    if (!rec) return;
    this.recognition = null;
    try {
      rec.onstart = null;
      rec.onend = null;
      rec.onerror = null;
      rec.onresult = null;
      if (abortMode) {
        rec.abort();
      } else {
        rec.stop();
      }
    } catch {
      // Ignore stop/abort errors if already ended
    }
  }

  private recycleSession(delayMs = 120) {
    if (!this.shouldListen) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    this.clearTimers();
    this.teardownActiveRecognition(true);
    this.restartTimer = window.setTimeout(() => {
      if (this.shouldListen) {
        this.createAndStartInstance(Ctor);
      }
    }, delayMs);
  }

  private createAndStartInstance(Ctor: SpeechRecognitionConstructor) {
    if (!this.shouldListen) return;

    this.teardownActiveRecognition(true);
    this.tracker.reset();

    const rec = new Ctor();
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 2;

    rec.onstart = () => {
      if (!this.shouldListen || this.recognition !== rec) return;
      if (this.startingTimer !== null) {
        window.clearTimeout(this.startingTimer);
        this.startingTimer = null;
      }
      this.callbacks.onStatusChange('listening');
      this.scheduleWatchdog();
    };

    this.startingTimer = window.setTimeout(() => {
      if (this.shouldListen && this.recognition === rec) {
        this.callbacks.onStatusChange('starting');
        this.recycleSession(250);
      }
    }, 3000);

    rec.onresult = (event: SpeechRecognitionEventLike) => {
      if (!this.shouldListen || this.recognition !== rec) return;
      this.scheduleWatchdog();

      const slotInputs: SpeechResultSlotInput[] = [];
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        const transcripts: Array<{ transcript: string; confidence: number }> = [];
        for (let a = 0; a < Math.min(2, res.length); a++) {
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
        this.teardownActiveRecognition(false);
        this.callbacks.onStatusChange(
          'denied',
          'Microphone permission blocked. Allow mic access in browser settings or use Tap to Hit.'
        );
        return;
      }

      if (err === 'audio-capture') {
        this.shouldListen = false;
        this.clearTimers();
        this.teardownActiveRecognition(false);
        this.callbacks.onStatusChange(
          'denied',
          'No microphone hardware detected. Connect a mic or use Tap to Hit.'
        );
        return;
      }

      if (err === 'language-not-supported' && this.lang === 'ar-SA') {
        this.lang = 'ms-MY';
        this.recycleSession(150);
        return;
      }

      if (err !== 'no-speech' && err !== 'aborted') {
        this.callbacks.onStatusChange('error', `Mic notice: ${err}. Reconnecting...`);
      }
    };

    rec.onend = () => {
      if (this.recognition === rec) {
        this.recognition = null;
      }
      if (!this.shouldListen) return;
      this.clearTimers();
      this.restartTimer = window.setTimeout(() => {
        if (this.shouldListen) {
          this.createAndStartInstance(Ctor);
        }
      }, 150);
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      if (this.recognition === rec) {
        this.recognition = null;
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
