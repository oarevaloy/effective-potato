export const HOST_EMAIL = 'osarlo22@gmail.com';
export const WORD_LENGTH = 5;
export const MAX_TRIES = 6;
export const BOARD_COUNT = 4;
export const TURN_SECONDS = 35;
export const MAX_PLAYERS = 8;
export const MAX_CONSECUTIVE_TIMEOUTS = 6;

export type LetterState = 'correct' | 'present' | 'absent';
export type RoomStatus = 'waiting' | 'playing' | 'finished';

export interface GuessEntry {
  word: string;
  clues: LetterState[];
  byUid: string;
  byName: string;
  points: number;
  at: number;
}

export interface BoardState {
  index: number;
  secret: string;
  guesses: GuessEntry[];
  solvedByUid: string | null;
  solvedByName: string | null;
  exhausted: boolean;
  /** Letters already discovered as green at exact positions (0..4) */
  revealedExact: Record<string, string>;
  /** Maximum count of each letter already revealed as present/correct */
  revealedCounts: Record<string, number>;
}

export interface PlayerInfo {
  uid: string;
  name: string;
  score: number;
  isHost: boolean;
  isAnonymous: boolean;
  color: string;
  joinedAt: number;
  wordsSolved: number;
  turnsPlayed: number;
}

export interface LastEvent {
  type: 'guess' | 'solve' | 'exhaust' | 'timeout' | 'start' | 'finish';
  playerName: string;
  boardIndex?: number;
  word?: string;
  points?: number;
  at: number;
}

export interface RoomDoc {
  code: string;
  name: string;
  hostUid: string;
  status: RoomStatus;
  players: Record<string, PlayerInfo>;
  playerOrder: string[];
  boards: BoardState[];
  currentTurnIndex: number;
  currentTurnUid: string | null;
  turnStartedAt: number;
  turnDurationSec: number;
  consecutiveTimeouts: number;
  roundNumber: number;
  lastEvent: LastEvent | null;
  createdAt: number;
  updatedAt: number;
}

export interface ScoreBreakdown {
  exactNew: number;
  exactKnown: number;
  presentNew: number;
  solveBonus: number;
  total: number;
  isSolved: boolean;
}
