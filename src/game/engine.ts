import {
  BOARD_COUNT,
  BoardState,
  GuessEntry,
  LetterState,
  MAX_CONSECUTIVE_TIMEOUTS,
  MAX_TRIES,
  PlayerInfo,
  RoomDoc,
  ScoreBreakdown,
  TURN_SECONDS,
  WORD_LENGTH,
} from '../types/game';
import { isValidSpanishWord, normalizeSpanishWord, pickSecretWords } from './dictionary';

/** Scoring constants matching Spelldown rules */
export const SCORE_RULES = {
  NEW_EXACT: 15,
  KNOWN_EXACT: 10,
  NEW_PRESENT: 5,
  SOLVE_BONUS: 20,
} as const;

export const PLAYER_COLORS = [
  '#10b981', // emerald
  '#38bdf8', // sky
  '#f59e0b', // amber
  '#a78bfa', // violet
  '#f472b6', // pink
  '#fb923c', // orange
  '#2dd4bf', // teal
  '#e879f9', // fuchsia
] as const;

export function pickPlayerColor(index: number): string {
  return PLAYER_COLORS[index % PLAYER_COLORS.length];
}

export function generateRoomCode(length = 6): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < length; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

export function createInitialBoards(secrets?: string[]): BoardState[] {
  const chosen = secrets && secrets.length === BOARD_COUNT ? secrets : pickSecretWords(BOARD_COUNT);
  return chosen.map((secret, index) => ({
    index,
    secret: normalizeSpanishWord(secret),
    guesses: [],
    solvedByUid: null,
    solvedByName: null,
    exhausted: false,
    revealedExact: {},
    revealedCounts: {},
  }));
}

/**
 * Standard two-pass Wordle clue evaluation (handles duplicate letters accurately).
 */
export function evaluateGuess(guessRaw: string, secretRaw: string): LetterState[] {
  const guess = normalizeSpanishWord(guessRaw);
  const secret = normalizeSpanishWord(secretRaw);
  const clues: LetterState[] = Array(WORD_LENGTH).fill('absent');
  const remaining: Record<string, number> = {};

  // Pass 1: exact matches (green)
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (guess[i] === secret[i]) {
      clues[i] = 'correct';
    } else {
      remaining[secret[i]] = (remaining[secret[i]] || 0) + 1;
    }
  }

  // Pass 2: present in wrong position (yellow)
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (clues[i] === 'correct') continue;
    const ch = guess[i];
    if ((remaining[ch] || 0) > 0) {
      clues[i] = 'present';
      remaining[ch] -= 1;
    }
  }

  return clues;
}

/**
 * Computes Spelldown first-to-reveal scoring for a guess on a board.
 * - New letter in right spot (not yet green at pos, and not yet discovered as yellow/count): +15
 * - Known letter locked into right spot (not yet green at pos, already discovered elsewhere): +10
 * - New letter in wrong spot (increases known count for that letter): +5
 * - Word solved: +20 bonus
 */
export function computeScoreAndDiscovery(
  board: BoardState,
  guess: string,
  clues: LetterState[]
): {
  breakdown: ScoreBreakdown;
  nextRevealedExact: Record<string, string>;
  nextRevealedCounts: Record<string, number>;
} {
  const nextExact: Record<string, string> = { ...board.revealedExact };
  const nextCounts: Record<string, number> = { ...board.revealedCounts };

  // Count how many times each letter was matched (correct or present) in THIS guess
  const matchedInGuess: Record<string, number> = {};
  const exactInGuess: Record<string, number> = {};

  let exactNew = 0;
  let exactKnown = 0;
  let presentNew = 0;

  // Determine how many "already known" copies of each letter are available to explain new greens
  const availableKnownCopies: Record<string, number> = { ...board.revealedCounts };

  // Subtract already-green exact positions from available known copies
  for (const pos of Object.keys(board.revealedExact)) {
    const ch = board.revealedExact[pos];
    if ((availableKnownCopies[ch] || 0) > 0) {
      availableKnownCopies[ch] -= 1;
    }
  }

  // Pass 1: score newly locked green positions
  for (let i = 0; i < WORD_LENGTH; i++) {
    const ch = guess[i];
    if (clues[i] === 'correct') {
      matchedInGuess[ch] = (matchedInGuess[ch] || 0) + 1;
      exactInGuess[ch] = (exactInGuess[ch] || 0) + 1;
      const posKey = String(i);
      if (!board.revealedExact[posKey]) {
        if ((availableKnownCopies[ch] || 0) > 0) {
          exactKnown += SCORE_RULES.KNOWN_EXACT;
          availableKnownCopies[ch] -= 1;
        } else {
          exactNew += SCORE_RULES.NEW_EXACT;
        }
        nextExact[posKey] = ch;
      }
    } else if (clues[i] === 'present') {
      matchedInGuess[ch] = (matchedInGuess[ch] || 0) + 1;
    }
  }

  // Pass 2: score newly discovered present letters beyond previously known count
  // and beyond newly discovered exactNew letters of the same character.
  for (const ch of Object.keys(matchedInGuess)) {
    const prevCount = board.revealedCounts[ch] || 0;
    const totalNow = matchedInGuess[ch];
    if (totalNow > prevCount) {
      const prevExactCount = Object.values(board.revealedExact).filter((l) => l === ch).length;
      const newlyLockedExact = Object.values(nextExact).filter((l) => l === ch).length - prevExactCount;
      const alreadyCountedNewExact = Math.max(0, newlyLockedExact - ((board.revealedCounts[ch] || 0) - prevExactCount));
      const additionalNewPresent = Math.max(0, totalNow - prevCount - Math.max(0, alreadyCountedNewExact));
      presentNew += additionalNewPresent * SCORE_RULES.NEW_PRESENT;
      nextCounts[ch] = totalNow;
    }
  }

  const isSolved = clues.every((c) => c === 'correct');
  const solveBonus = isSolved ? SCORE_RULES.SOLVE_BONUS : 0;

  return {
    breakdown: {
      exactNew,
      exactKnown,
      presentNew,
      solveBonus,
      total: exactNew + exactKnown + presentNew + solveBonus,
      isSolved,
    },
    nextRevealedExact: nextExact,
    nextRevealedCounts: nextCounts,
  };
}

export function isBoardClosed(board: BoardState): boolean {
  return Boolean(board.solvedByUid) || board.exhausted || board.guesses.length >= MAX_TRIES;
}

export function areAllBoardsClosed(boards: BoardState[]): boolean {
  return boards.every(isBoardClosed);
}

/** Keyboard coloring for a single selected board */
export function getKeyboardStates(board: BoardState): Record<string, LetterState> {
  const states: Record<string, LetterState> = {};
  const priority: Record<LetterState, number> = { absent: 1, present: 2, correct: 3 };
  for (const guess of board.guesses) {
    for (let i = 0; i < WORD_LENGTH; i++) {
      const ch = guess.word[i];
      const clue = guess.clues[i];
      if (!states[ch] || priority[clue] > priority[states[ch]]) {
        states[ch] = clue;
      }
    }
  }
  return states;
}

export function validateGuessOnBoard(
  board: BoardState,
  rawWord: string
): { ok: true; word: string } | { ok: false; reason: string } {
  const word = normalizeSpanishWord(rawWord);
  if (isBoardClosed(board)) {
    return { ok: false, reason: 'Este tablero ya está cerrado.' };
  }
  if (word.length !== WORD_LENGTH) {
    return { ok: false, reason: 'La palabra debe tener 5 letras.' };
  }
  if (!isValidSpanishWord(word)) {
    return { ok: false, reason: 'Esa palabra no está en el diccionario.' };
  }
  if (board.guesses.some((g) => g.word === word)) {
    return { ok: false, reason: 'Ya se intentó esa palabra en este tablero.' };
  }
  return { ok: true, word };
}

/**
 * Pure state transition for submitting a guess in a Firestore transaction.
 */
export function applyGuessToRoom(
  room: RoomDoc,
  playerUid: string,
  boardIndex: number,
  rawWord: string,
  now: number = Date.now()
): { nextRoom: RoomDoc; breakdown: ScoreBreakdown; clues: LetterState[] } {
  if (room.status !== 'playing') {
    throw new Error('La partida no está en curso.');
  }
  if (room.currentTurnUid !== playerUid) {
    throw new Error('No es tu turno.');
  }
  const board = room.boards[boardIndex];
  if (!board) {
    throw new Error('Tablero inválido.');
  }
  const validation = validateGuessOnBoard(board, rawWord);
  if (!validation.ok) {
    throw new Error(validation.reason);
  }
  const player = room.players[playerUid];
  if (!player) {
    throw new Error('No perteneces a esta sala.');
  }

  const word = validation.word;
  const clues = evaluateGuess(word, board.secret);
  const { breakdown, nextRevealedExact, nextRevealedCounts } = computeScoreAndDiscovery(
    board,
    word,
    clues
  );

  const entry: GuessEntry = {
    word,
    clues,
    byUid: playerUid,
    byName: player.name,
    points: breakdown.total,
    at: now,
  };

  const nextGuesses = [...board.guesses, entry];
  const nextExhausted = !breakdown.isSolved && nextGuesses.length >= MAX_TRIES;

  const updatedBoard: BoardState = {
    ...board,
    guesses: nextGuesses,
    solvedByUid: breakdown.isSolved ? playerUid : board.solvedByUid,
    solvedByName: breakdown.isSolved ? player.name : board.solvedByName,
    exhausted: nextExhausted,
    revealedExact: nextRevealedExact,
    revealedCounts: nextRevealedCounts,
  };

  const nextBoards = room.boards.map((b, i) => (i === boardIndex ? updatedBoard : b));
  const finished = areAllBoardsClosed(nextBoards);

  const nextOrder = room.playerOrder.length > 0 ? room.playerOrder : Object.keys(room.players);
  const nextTurnIndex = finished ? room.currentTurnIndex : (room.currentTurnIndex + 1) % nextOrder.length;
  const nextTurnUid = finished ? null : nextOrder[nextTurnIndex];

  const updatedPlayer: PlayerInfo = {
    ...player,
    score: player.score + breakdown.total,
    wordsSolved: player.wordsSolved + (breakdown.isSolved ? 1 : 0),
    turnsPlayed: player.turnsPlayed + 1,
  };

  const lastEvent = breakdown.isSolved
    ? { type: 'solve' as const, playerName: player.name, boardIndex, word, points: breakdown.total, at: now }
    : nextExhausted
      ? { type: 'exhaust' as const, playerName: player.name, boardIndex, word, points: breakdown.total, at: now }
      : { type: 'guess' as const, playerName: player.name, boardIndex, word, points: breakdown.total, at: now };

  const nextRoom: RoomDoc = {
    ...room,
    boards: nextBoards,
    players: { ...room.players, [playerUid]: updatedPlayer },
    status: finished ? 'finished' : 'playing',
    currentTurnIndex: nextTurnIndex,
    currentTurnUid: nextTurnUid,
    turnStartedAt: now,
    consecutiveTimeouts: 0,
    roundNumber: room.roundNumber + 1,
    lastEvent,
    updatedAt: now,
  };

  return { nextRoom, breakdown, clues };
}

/**
 * Pure state transition when the active turn timer expires.
 */
export function applyTimeoutToRoom(room: RoomDoc, now: number = Date.now()): RoomDoc {
  if (room.status !== 'playing') return room;
  const activeUid = room.currentTurnUid;
  const activeName = activeUid ? room.players[activeUid]?.name || 'Jugador' : 'Jugador';
  const nextTimeouts = room.consecutiveTimeouts + 1;
  const finished = nextTimeouts >= MAX_CONSECUTIVE_TIMEOUTS;

  const nextOrder = room.playerOrder.length > 0 ? room.playerOrder : Object.keys(room.players);
  const nextTurnIndex = finished ? room.currentTurnIndex : (room.currentTurnIndex + 1) % nextOrder.length;
  const nextTurnUid = finished ? null : nextOrder[nextTurnIndex];

  return {
    ...room,
    status: finished ? 'finished' : 'playing',
    currentTurnIndex: nextTurnIndex,
    currentTurnUid: nextTurnUid,
    turnStartedAt: now,
    consecutiveTimeouts: nextTimeouts,
    roundNumber: room.roundNumber + 1,
    lastEvent: {
      type: finished ? 'finish' : 'timeout',
      playerName: activeName,
      at: now,
    },
    updatedAt: now,
  };
}

export function getSortedLeaderboard(room: RoomDoc): PlayerInfo[] {
  return Object.values(room.players).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.wordsSolved !== a.wordsSolved) return b.wordsSolved - a.wordsSolved;
    return a.joinedAt - b.joinedAt;
  });
}

export function createNewRoomDoc(params: {
  code: string;
  name: string;
  hostUid: string;
  hostName: string;
  turnDurationSec?: number;
  now?: number;
}): RoomDoc {
  const now = params.now ?? Date.now();
  const hostPlayer: PlayerInfo = {
    uid: params.hostUid,
    name: params.hostName,
    score: 0,
    isHost: true,
    isAnonymous: false,
    color: pickPlayerColor(0),
    joinedAt: now,
    wordsSolved: 0,
    turnsPlayed: 0,
  };

  return {
    code: params.code,
    name: params.name.trim() || `Sala ${params.code}`,
    hostUid: params.hostUid,
    status: 'waiting',
    players: { [params.hostUid]: hostPlayer },
    playerOrder: [params.hostUid],
    boards: createInitialBoards(),
    currentTurnIndex: 0,
    currentTurnUid: null,
    turnStartedAt: now,
    turnDurationSec: params.turnDurationSec ?? TURN_SECONDS,
    consecutiveTimeouts: 0,
    roundNumber: 0,
    lastEvent: null,
    createdAt: now,
    updatedAt: now,
  };
}
