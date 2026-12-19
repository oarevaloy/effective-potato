import { describe, expect, it } from 'vitest';
import {
  applyGuessToRoom,
  applyTimeoutToRoom,
  computeScoreAndDiscovery,
  createInitialBoards,
  createNewRoomDoc,
  evaluateGuess,
  getSortedLeaderboard,
  SCORE_RULES,
} from './engine';
import { isValidSpanishWord, normalizeSpanishWord } from './dictionary';

describe('dictionary & normalization', () => {
  it('strips accents while preserving Ñ', () => {
    expect(normalizeSpanishWord('árbol')).toBe('ARBOL');
    expect(normalizeSpanishWord('sueño')).toBe('SUEÑO');
    expect(normalizeSpanishWord('piñón')).toBe('PIÑON');
    expect(normalizeSpanishWord('pingü')).toBe('PINGU');
  });

  it('validates 5-letter Spanish words', () => {
    expect(isValidSpanishWord('perro')).toBe(true);
    expect(isValidSpanishWord('árbol')).toBe(true);
    expect(isValidSpanishWord('sueño')).toBe(true);
    expect(isValidSpanishWord('zzzzz')).toBe(false);
    expect(isValidSpanishWord('sol')).toBe(false);
  });
});

describe('evaluateGuess', () => {
  it('handles exact, present, and absent letters', () => {
    expect(evaluateGuess('LIBRO', 'LIBRO')).toEqual([
      'correct',
      'correct',
      'correct',
      'correct',
      'correct',
    ]);
    expect(evaluateGuess('PERRO', 'ARBOL')).toEqual([
      'absent',
      'absent',
      'present',
      'absent',
      'present',
    ]);
  });

  it('handles duplicate letters accurately', () => {
    // Secret has one 'R' at index 2; guess has 'R' at index 2 and 3 -> index 2 is correct, index 3 is absent
    expect(evaluateGuess('BARRO', 'PERAS')).toEqual([
      'absent',
      'present',
      'correct',
      'absent',
      'absent',
    ]);
    // Exact match takes priority over earlier present match
    expect(evaluateGuess('CARRO', 'MOROS')).toEqual([
      'absent',
      'absent',
      'correct',
      'absent',
      'present',
    ]);
  });
});

describe('computeScoreAndDiscovery', () => {
  it('awards +15 for new exact, +5 for new present, +20 solve bonus', () => {
    const [board] = createInitialBoards(['PERRO', 'LIBRO', 'CIELO', 'ARBOL']);
    const clues = evaluateGuess('PERRO', 'PERRO');
    const { breakdown } = computeScoreAndDiscovery(board, 'PERRO', clues);
    expect(breakdown.exactNew).toBe(5 * SCORE_RULES.NEW_EXACT);
    expect(breakdown.exactKnown).toBe(0);
    expect(breakdown.presentNew).toBe(0);
    expect(breakdown.solveBonus).toBe(SCORE_RULES.SOLVE_BONUS);
    expect(breakdown.total).toBe(95);
    expect(breakdown.isSolved).toBe(true);
  });

  it('awards +10 when locking an already-known yellow letter into green', () => {
    const [board] = createInitialBoards(['PLAYA', 'LIBRO', 'CIELO', 'ARBOL']);
    // Guess 1 discovers P in wrong spot (+5)
    const c1 = evaluateGuess('COPAS', 'PLAYA');
    const r1 = computeScoreAndDiscovery(board, 'COPAS', c1);
    expect(r1.breakdown.presentNew).toBe(10); // P and A discovered
    expect(r1.breakdown.total).toBe(10);

    const boardAfter1 = {
      ...board,
      revealedExact: r1.nextRevealedExact,
      revealedCounts: r1.nextRevealedCounts,
    };

    // Guess 2 locks P in exact position -> +10 (known exact), L/Y new exact
    const c2 = evaluateGuess('PLAYA', 'PLAYA');
    const r2 = computeScoreAndDiscovery(boardAfter1, 'PLAYA', c2);
    expect(r2.breakdown.exactKnown).toBe(20); // P and A locked from yellow -> green
    expect(r2.breakdown.exactNew).toBe(45); // L, Y, second A are new exact
    expect(r2.breakdown.solveBonus).toBe(20);
    expect(r2.breakdown.total).toBe(85);
  });

  it('never double-counts already revealed exact letters', () => {
    const [board] = createInitialBoards(['LIBRO', 'PERRO', 'CIELO', 'ARBOL']);
    const c1 = evaluateGuess('LIBRO', 'LIBRO');
    const r1 = computeScoreAndDiscovery(board, 'LIBRO', c1);
    const boardSolved = {
      ...board,
      revealedExact: r1.nextRevealedExact,
      revealedCounts: r1.nextRevealedCounts,
    };
    const r2 = computeScoreAndDiscovery(boardSolved, 'LIBRO', c1);
    expect(r2.breakdown.exactNew).toBe(0);
    expect(r2.breakdown.exactKnown).toBe(0);
    expect(r2.breakdown.presentNew).toBe(0);
  });
});

describe('room transitions', () => {
  it('advances turns round-robin and tracks scores', () => {
    const base = createNewRoomDoc({
      code: 'ABC123',
      name: 'Prueba',
      hostUid: 'host1',
      hostName: 'Oscar',
      now: 1000,
    });
    const room = {
      ...base,
      status: 'playing' as const,
      boards: createInitialBoards(['LIBRO', 'PERRO', 'CIELO', 'ARBOL']),
      players: {
        ...base.players,
        guest1: {
          uid: 'guest1',
          name: 'Ana',
          score: 0,
          isHost: false,
          isAnonymous: true,
          color: '#38bdf8',
          joinedAt: 1001,
          wordsSolved: 0,
          turnsPlayed: 0,
        },
      },
      playerOrder: ['host1', 'guest1'],
      currentTurnIndex: 0,
      currentTurnUid: 'host1',
    };

    const res1 = applyGuessToRoom(room, 'host1', 0, 'LIBRO', 2000);
    expect(res1.nextRoom.currentTurnUid).toBe('guest1');
    expect(res1.nextRoom.players['host1'].score).toBe(95);
    expect(res1.nextRoom.boards[0].solvedByUid).toBe('host1');

    const leaderboard = getSortedLeaderboard(res1.nextRoom);
    expect(leaderboard[0].uid).toBe('host1');
  });

  it('ends game after 6 consecutive timeouts', () => {
    const base = createNewRoomDoc({
      code: 'TIMEO1',
      name: 'Timeout test',
      hostUid: 'host1',
      hostName: 'Oscar',
    });
    let room: import('../types/game').RoomDoc = { ...base, status: 'playing', currentTurnUid: 'host1' };
    for (let i = 0; i < 6; i++) {
      room = applyTimeoutToRoom(room, 1000 + i * 1000);
    }
    expect(room.status).toBe('finished');
    expect(room.currentTurnUid).toBeNull();
  });
});
