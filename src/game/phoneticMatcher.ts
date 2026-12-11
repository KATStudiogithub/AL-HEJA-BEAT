import type { HarakatType, HijaiyahCard, RecognitionProfile } from './hijaiyahData';

const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const TATWEEL_AND_PUNCT_REGEX = /[\u0640.,!?;:'"()[\]{}\-_،؟؛]/g;

// Emphatic & heavy letters whose Fathah is often pronounced with an "O" color in Malay dialect (e.g., kho, ro, so, dho, tho, zho, gho, qo)
const TAFKHIM_FATHAH_LETTERS = new Set(['خ', 'ر', 'ص', 'ض', 'ط', 'ظ', 'غ', 'ق']);

export function stripArabicDiacritics(input: string): string {
  return input.replace(ARABIC_DIACRITICS_REGEX, '');
}

export function normalizeSpeechText(input: string): string {
  return stripArabicDiacritics(input)
    .replace(TATWEEL_AND_PUNCT_REGEX, ' ')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function detectExplicitHarakatConflict(
  token: string,
  card: HijaiyahCard,
  profile: RecognitionProfile
): boolean {
  const raw = token.trim();
  if (!raw) return false;

  // 1. If the ASR output itself includes explicit Arabic diacritics
  const hasFathah = raw.includes('\u064E');
  const hasKasrah = raw.includes('\u0650');
  const hasDhammah = raw.includes('\u064F');

  if (hasFathah || hasKasrah || hasDhammah) {
    if (card.harakat === 'fathah' && !hasFathah && (hasKasrah || hasDhammah)) return true;
    if (card.harakat === 'kasrah' && !hasKasrah && (hasFathah || hasDhammah)) return true;
    if (card.harakat === 'dhammah' && !hasDhammah && (hasFathah || hasKasrah)) return true;
  }

  // 2. If the normalized token is a clear elongated syllable for a DIFFERENT vowel
  const norm = normalizeSpeechText(raw);
  const baseNorm = normalizeSpeechText(card.baseLetter);

  if (baseNorm !== 'ا' && baseNorm !== 'ي' && baseNorm !== 'و') {
    if (card.harakat === 'fathah') {
      // In friendly (Malay/Kids) mode, rounded "O" Fathah on Tafkhim letters (خو/رو/صو/ضو/طو/ظو/غو/قو) is valid!
      if (profile === 'friendly' && TAFKHIM_FATHAH_LETTERS.has(baseNorm) && norm === `${baseNorm}و`) {
        return false;
      }
      if (norm === `${baseNorm}ي` || norm === `${baseNorm}و`) {
        return true;
      }
    }
    if (card.harakat === 'kasrah' && (norm === `${baseNorm}ا` || norm === `${baseNorm}و`)) {
      return true;
    }
    if (card.harakat === 'dhammah' && (norm === `${baseNorm}ا` || norm === `${baseNorm}ي`)) {
      return true;
    }
  }

  return false;
}

export interface MatchResult {
  matched: boolean;
  matchedToken: string | null;
  confidence: 'exact' | 'phonetic' | 'dialect' | 'none';
}

export function matchTranscriptToCard(
  transcript: string,
  card: HijaiyahCard,
  profile: RecognitionProfile = 'friendly'
): MatchResult {
  const cleanedRaw = transcript.trim();
  if (!cleanedRaw) {
    return { matched: false, matchedToken: null, confidence: 'none' };
  }

  // Split by whitespace and inspect recent tokens first (continuous recognition appends words)
  const rawTokens = cleanedRaw.split(/\s+/).filter(Boolean);
  const candidateTokens = [...rawTokens.slice(-5).reverse()];

  // Also test the full normalized string if short (1-2 tokens)
  if (rawTokens.length <= 2) {
    candidateTokens.unshift(cleanedRaw);
  }

  const exactCardArabic = card.arabic.trim();
  const normalizedMatches = new Set(card.acceptedMatches.map(normalizeSpeechText));
  normalizedMatches.add(normalizeSpeechText(card.arabic));
  normalizedMatches.add(card.transliteration.toLowerCase());

  const friendlySet =
    profile === 'friendly'
      ? new Set(card.friendlyMatches.map(normalizeSpeechText))
      : new Set<string>();

  for (const token of candidateTokens) {
    if (token === exactCardArabic || card.acceptedMatches.includes(token)) {
      return { matched: true, matchedToken: token, confidence: 'exact' };
    }

    if (detectExplicitHarakatConflict(token, card, profile)) {
      continue;
    }

    const normToken = normalizeSpeechText(token);
    if (!normToken) continue;

    if (normalizedMatches.has(normToken)) {
      return { matched: true, matchedToken: token, confidence: 'phonetic' };
    }

    if (profile === 'friendly' && friendlySet.has(normToken)) {
      return { matched: true, matchedToken: token, confidence: 'dialect' };
    }

    // Check if the spoken token is an elongated syllable matching the letter + vowel
    const baseNorm = normalizeSpeechText(card.baseLetter);
    if (baseNorm !== 'ا') {
      const longVowelSuffix: Record<HarakatType, string[]> = {
        fathah:
          profile === 'friendly' && TAFKHIM_FATHAH_LETTERS.has(baseNorm)
            ? ['ا', 'ه', 'و']
            : ['ا', 'ه'],
        kasrah: ['ي'],
        dhammah: ['و'],
      };
      const suffixes = longVowelSuffix[card.harakat];
      for (const sfx of suffixes) {
        if (normToken === `${baseNorm}${sfx}`) {
          return { matched: true, matchedToken: token, confidence: 'phonetic' };
        }
      }
    }

    // Friendly mode: if ASR transcribed a short 2-3 char Arabic word starting with the target syllable (e.g., "با.." or "في..")
    // or starting with the target base letter when ASR dropped short vowel
    if (profile === 'friendly' && normToken.length >= 2 && normToken.length <= 4) {
      const firstChar = normToken[0];
      if (firstChar === baseNorm) {
        const secondChar = normToken[1];
        const isOppositeLongVowel =
          (card.harakat === 'fathah' &&
            (secondChar === 'ي' || (secondChar === 'و' && !TAFKHIM_FATHAH_LETTERS.has(baseNorm)))) ||
          (card.harakat === 'kasrah' && (secondChar === 'ا' || secondChar === 'و')) ||
          (card.harakat === 'dhammah' && (secondChar === 'ا' || secondChar === 'ي'));

        if (!isOppositeLongVowel) {
          return { matched: true, matchedToken: token, confidence: 'dialect' };
        }
      }
    }
  }

  return { matched: false, matchedToken: null, confidence: 'none' };
}
