import validWordsData from '../data/validWords.json';
import answerWordsData from '../data/answerWords.json';
import { BOARD_COUNT, WORD_LENGTH } from '../types/game';

/** O(1) lookup set of 5,936 normalized 5-letter Spanish words */
export const VALID_WORDS: ReadonlySet<string> = new Set(validWordsData);

/** Curated everyday Spanish 5-letter answer words */
export const ANSWER_WORDS: readonly string[] = answerWordsData;

/** Normalizes input: strips accents/diacritics while preserving Ñ, uppercases */
export function normalizeSpanishWord(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/ñ/g, '\u0000')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0000/g, 'ñ')
    .toUpperCase();
}

export function isValidSpanishWord(word: string): boolean {
  const normalized = normalizeSpanishWord(word);
  return normalized.length === WORD_LENGTH && VALID_WORDS.has(normalized);
}

/** Picks N distinct random secret words from the curated everyday Spanish pool */
export function pickSecretWords(count: number = BOARD_COUNT): string[] {
  const pool = [...ANSWER_WORDS];
  const selected: string[] = [];
  while (selected.length < count && pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    const [word] = pool.splice(idx, 1);
    selected.push(word);
  }
  return selected;
}

export const KEYBOARD_ROWS: readonly (readonly string[])[] = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ñ'],
  ['BACK', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'ENTER'],
];

export const VALID_LETTER_REGEX = /^[A-ZÑ]$/;
