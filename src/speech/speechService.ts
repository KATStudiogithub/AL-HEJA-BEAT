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

export class ArabicSpeechController {
  private recognition: SpeechRecognitionLike | null = null;
  private shouldListen = false;
  private lang: SpeechLang = 'ar-SA';
  private restartTimer: number | null = null;
  private startingTimer: number | null = null;
  private consumedPrefixByIndex = new Map<number, string>();
  private latestTranscriptByIndex = new Map<number, string>();
  private cooldownUntil = 0;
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
    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.onerror = null;
        this.recognition.onresult = null;
        this.recognition.stop();
      } catch {
        // Ignore stop errors if already ended
      }
      this.recognition = null;
    }
    this.callbacks.onStatusChange('idle');
  }

  /**
   * Records what has already been consumed in the continuous stream so a single
   * utterance never double-triggers the next card, while allowing new words
   * appended to the same result slot to still be recognized immediately.
   */
  public markCardConsumed() {
    for (const [idx, text] of this.latestTranscriptByIndex.entries()) {
      this.consumedPrefixByIndex.set(idx, text);
    }
    this.cooldownUntil = performance.now() + 220;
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
  }

  private createAndStartInstance(Ctor: SpeechRecognitionConstructor) {
    if (!this.shouldListen) return;

    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.abort();
      } catch {
        // ignore
      }
    }

    const rec = new Ctor();
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    this.consumedPrefixByIndex.clear();
    this.latestTranscriptByIndex.clear();

    rec.onstart = () => {
      if (!this.shouldListen) return;
      if (this.startingTimer !== null) {
        window.clearTimeout(this.startingTimer);
        this.startingTimer = null;
      }
      this.callbacks.onStatusChange('listening');
    };

    this.startingTimer = window.setTimeout(() => {
      if (this.shouldListen) {
        this.callbacks.onStatusChange(
          'error',
          'Waiting for mic permission or use Tap Hit'
        );
      }
    }, 2500);

    rec.onresult = (event: SpeechRecognitionEventLike) => {
      if (!this.shouldListen) return;

      const now = performance.now();
      const alternatives: string[] = [];
      let isFinal = false;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) isFinal = true;

        const primaryText = res[0]?.transcript?.trim() ?? '';
        if (primaryText) {
          this.latestTranscriptByIndex.set(i, primaryText);
        }

        if (now < this.cooldownUntil) {
          continue;
        }

        const consumed = this.consumedPrefixByIndex.get(i) ?? '';
        for (let a = 0; a < res.length; a++) {
          let text = res[a]?.transcript?.trim();
          if (!text) continue;

          if (consumed && text.startsWith(consumed)) {
            text = text.slice(consumed.length).trim();
          } else if (consumed && text === consumed) {
            continue;
          }

          if (text) {
            alternatives.push(text);
          }
        }
      }

      if (alternatives.length > 0) {
        this.callbacks.onTranscript(alternatives, isFinal);
      }
    };

    rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
      if (!this.shouldListen) return;
      const err = event.error;

      if (err === 'not-allowed' || err === 'service-not-allowed') {
        this.shouldListen = false;
        this.callbacks.onStatusChange(
          'denied',
          'Microphone permission blocked. Allow mic access in browser settings or use Tap to Hit.'
        );
        return;
      }

      if (err === 'audio-capture') {
        this.shouldListen = false;
        this.callbacks.onStatusChange(
          'denied',
          'No microphone hardware detected. Connect a mic or use Tap to Hit.'
        );
        return;
      }

      if (err === 'language-not-supported' && this.lang === 'ar-SA') {
        this.lang = 'ms-MY';
        this.clearTimers();
        this.restartTimer = window.setTimeout(() => {
          if (this.shouldListen) {
            this.createAndStartInstance(Ctor);
          }
        }, 150);
        return;
      }

      if (err !== 'no-speech' && err !== 'aborted') {
        this.callbacks.onStatusChange('error', `Mic notice: ${err}. Reconnecting...`);
      }
    };

    rec.onend = () => {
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
