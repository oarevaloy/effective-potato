import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  applyGuessToRoom,
  applyTimeoutToRoom,
  createInitialBoards,
  createNewRoomDoc,
  generateRoomCode,
  pickPlayerColor,
} from '../game/engine';
import {
  MAX_PLAYERS,
  type PlayerInfo,
  type RoomDoc,
  TURN_SECONDS,
} from '../types/game';

const ROOMS_COLLECTION = 'rooms';

function sanitizeName(name: string): string {
  return name.trim().slice(0, 24) || 'Jugador';
}

function toMillis(value: unknown, fallback = Date.now()): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

function normalizeRoomDoc(raw: DocumentData): RoomDoc {
  const rawPlayers = (raw.players ?? {}) as Record<string, DocumentData>;
  const players: Record<string, PlayerInfo> = {};
  for (const [uid, p] of Object.entries(rawPlayers)) {
    players[uid] = {
      ...(p as unknown as PlayerInfo),
      joinedAt: toMillis(p.joinedAt),
    };
  }

  const rawEvent = raw.lastEvent as DocumentData | null;
  const lastEvent = rawEvent
    ? {
        ...(rawEvent as unknown as NonNullable<RoomDoc['lastEvent']>),
        at: toMillis(rawEvent.at),
      }
    : null;

  return {
    ...(raw as unknown as RoomDoc),
    players,
    lastEvent,
    turnStartedAt: toMillis(raw.turnStartedAt),
    createdAt: toMillis(raw.createdAt),
    updatedAt: toMillis(raw.updatedAt),
  };
}

export async function createRoom(params: {
  name: string;
  hostUid: string;
  hostName: string;
  turnDurationSec?: number;
}): Promise<RoomDoc> {
  // Retry briefly on rare room code collisions
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateRoomCode(6);
    const ref = doc(db, ROOMS_COLLECTION, code);
    let existingExists = false;
    try {
      const existing = await getDoc(ref);
      existingExists = existing.exists();
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `${ROOMS_COLLECTION}/${code}`);
    }
    if (existingExists) continue;

    const clampedTurnSec = Math.min(120, Math.max(20, Math.round(params.turnDurationSec ?? TURN_SECONDS)));
    const roomDoc = createNewRoomDoc({
      code,
      name: params.name.trim().slice(0, 40) || `Sala ${code}`,
      hostUid: params.hostUid,
      hostName: sanitizeName(params.hostName),
      turnDurationSec: clampedTurnSec,
    });

    const hostRaw = roomDoc.players[params.hostUid];
    const firestorePayload = {
      ...roomDoc,
      players: {
        [params.hostUid]: {
          ...hostRaw,
          joinedAt: serverTimestamp(),
        },
      },
      turnStartedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(ref, firestorePayload);
      return roomDoc;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `${ROOMS_COLLECTION}/${code}`);
    }
  }
  throw new Error('No se pudo generar un código de sala único. Intenta de nuevo.');
}

export async function joinRoom(params: {
  code: string;
  uid: string;
  displayName: string;
  isAnonymous: boolean;
  isHost: boolean;
}): Promise<RoomDoc> {
  const normalizedCode = params.code.trim().toUpperCase();
  const ref = doc(db, ROOMS_COLLECTION, normalizedCode);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error(`No existe ninguna sala con el código "${normalizedCode}".`);
      }
      const raw = snap.data();
      const rawPlayers = (raw.players ?? {}) as Record<string, DocumentData>;
      const room = normalizeRoomDoc(raw);
      const cleanName = sanitizeName(params.displayName);

      if (room.players[params.uid]) {
        if (room.status !== 'waiting') {
          return room;
        }
        const updatedPlayer: PlayerInfo = {
          ...room.players[params.uid],
          name: cleanName,
        };
        const nextRawPlayers = {
          ...rawPlayers,
          [params.uid]: {
            ...rawPlayers[params.uid],
            name: cleanName,
          },
        };
        tx.update(ref, {
          players: nextRawPlayers,
          updatedAt: serverTimestamp(),
        });
        return {
          ...room,
          players: { ...room.players, [params.uid]: updatedPlayer },
          updatedAt: Date.now(),
        };
      }

      if (room.status !== 'waiting') {
        throw new Error('La partida ya comenzó. Espera a la siguiente ronda.');
      }

      const currentCount = Object.keys(room.players).length;
      if (currentCount >= MAX_PLAYERS) {
        throw new Error(`La sala está llena (máximo ${MAX_PLAYERS} jugadores).`);
      }

      const newPlayer: PlayerInfo = {
        uid: params.uid,
        name: cleanName,
        score: 0,
        isHost: params.isHost && params.uid === room.hostUid,
        isAnonymous: params.isAnonymous,
        color: pickPlayerColor(currentCount),
        joinedAt: Date.now(),
        wordsSolved: 0,
        turnsPlayed: 0,
      };

      const nextRawPlayers = {
        ...rawPlayers,
        [params.uid]: {
          ...newPlayer,
          joinedAt: serverTimestamp(),
        },
      };
      const nextOrder = room.playerOrder.includes(params.uid)
        ? room.playerOrder
        : [...room.playerOrder, params.uid];

      tx.update(ref, {
        players: nextRawPlayers,
        playerOrder: nextOrder,
        updatedAt: serverTimestamp(),
      });
      return {
        ...room,
        players: { ...room.players, [params.uid]: newPlayer },
        playerOrder: nextOrder,
        updatedAt: Date.now(),
      };
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `${ROOMS_COLLECTION}/${normalizedCode}`);
  }
}

export async function startRoomGame(code: string): Promise<void> {
  const normalizedCode = code.trim().toUpperCase();
  const ref = doc(db, ROOMS_COLLECTION, normalizedCode);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('La sala no existe.');
      const room = normalizeRoomDoc(snap.data());
      if (room.status !== 'waiting') return;
      const order = room.playerOrder.length > 0 ? room.playerOrder : Object.keys(room.players);
      if (order.length < 1) throw new Error('No hay jugadores en la sala.');
      const shuffled = [...order];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      const firstUid = shuffled[0];
      tx.update(ref, {
        status: 'playing',
        playerOrder: shuffled,
        currentTurnIndex: 0,
        currentTurnUid: firstUid,
        turnStartedAt: serverTimestamp(),
        consecutiveTimeouts: 0,
        roundNumber: 1,
        lastEvent: {
          type: 'start',
          playerName: room.players[firstUid]?.name || 'Host',
          at: serverTimestamp(),
        },
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${ROOMS_COLLECTION}/${normalizedCode}`);
  }
}

export async function resetRoomGame(code: string): Promise<void> {
  const normalizedCode = code.trim().toUpperCase();
  const ref = doc(db, ROOMS_COLLECTION, normalizedCode);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('La sala no existe.');
      const rawPlayers = (snap.data().players ?? {}) as Record<string, DocumentData>;
      const resetPlayers: Record<string, DocumentData> = {};
      for (const [uid, p] of Object.entries(rawPlayers)) {
        resetPlayers[uid] = { ...p, score: 0, wordsSolved: 0, turnsPlayed: 0 };
      }
      tx.update(ref, {
        status: 'waiting',
        players: resetPlayers,
        boards: createInitialBoards(),
        currentTurnIndex: 0,
        currentTurnUid: null,
        turnStartedAt: serverTimestamp(),
        consecutiveTimeouts: 0,
        roundNumber: 0,
        lastEvent: null,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${ROOMS_COLLECTION}/${normalizedCode}`);
  }
}

export async function deleteRoom(code: string): Promise<void> {
  const normalizedCode = code.trim().toUpperCase();
  const ref = doc(db, ROOMS_COLLECTION, normalizedCode);
  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${ROOMS_COLLECTION}/${normalizedCode}`);
  }
}

export async function submitGuess(params: {
  code: string;
  playerUid: string;
  boardIndex: number;
  word: string;
}): Promise<{ points: number; isSolved: boolean }> {
  const normalizedCode = params.code.trim().toUpperCase();
  const ref = doc(db, ROOMS_COLLECTION, normalizedCode);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('La sala no existe.');
      const raw = snap.data();
      const rawPlayers = (raw.players ?? {}) as Record<string, DocumentData>;
      const room = normalizeRoomDoc(raw);
      const { nextRoom, breakdown } = applyGuessToRoom(
        room,
        params.playerUid,
        params.boardIndex,
        params.word,
        Date.now()
      );
      const updatedPlayer = nextRoom.players[params.playerUid];
      const nextRawPlayers = {
        ...rawPlayers,
        [params.playerUid]: {
          ...rawPlayers[params.playerUid],
          score: updatedPlayer.score,
          wordsSolved: updatedPlayer.wordsSolved,
          turnsPlayed: updatedPlayer.turnsPlayed,
        },
      };
      tx.update(ref, {
        boards: nextRoom.boards,
        players: nextRawPlayers,
        status: nextRoom.status,
        currentTurnIndex: nextRoom.currentTurnIndex,
        currentTurnUid: nextRoom.currentTurnUid,
        turnStartedAt: serverTimestamp(),
        consecutiveTimeouts: nextRoom.consecutiveTimeouts,
        roundNumber: nextRoom.roundNumber,
        lastEvent: nextRoom.lastEvent
          ? { ...nextRoom.lastEvent, at: serverTimestamp() }
          : null,
        updatedAt: serverTimestamp(),
      });
      return { points: breakdown.total, isSolved: breakdown.isSolved };
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `${ROOMS_COLLECTION}/${normalizedCode}`);
  }
}

export async function advanceTurnOnTimeout(code: string, expectedRound: number): Promise<void> {
  const normalizedCode = code.trim().toUpperCase();
  const ref = doc(db, ROOMS_COLLECTION, normalizedCode);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = normalizeRoomDoc(snap.data());
      if (room.status !== 'playing') return;
      if (room.roundNumber !== expectedRound) return;
      const elapsedSec = (Date.now() - room.turnStartedAt) / 1000;
      if (elapsedSec < room.turnDurationSec) return;

      const nextRoom = applyTimeoutToRoom(room, Date.now());
      tx.update(ref, {
        status: nextRoom.status,
        currentTurnIndex: nextRoom.currentTurnIndex,
        currentTurnUid: nextRoom.currentTurnUid,
        turnStartedAt: serverTimestamp(),
        consecutiveTimeouts: nextRoom.consecutiveTimeouts,
        roundNumber: nextRoom.roundNumber,
        lastEvent: nextRoom.lastEvent
          ? { ...nextRoom.lastEvent, at: serverTimestamp() }
          : null,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    // Non-fatal race condition if another client already advanced the turn
    console.warn('Timeout advance skipped:', err);
  }
}

export function subscribeToRoom(
  code: string,
  onData: (room: RoomDoc | null) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const normalizedCode = code.trim().toUpperCase();
  const ref = doc(db, ROOMS_COLLECTION, normalizedCode);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(normalizeRoomDoc(snap.data({ serverTimestamps: 'estimate' })));
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, `${ROOMS_COLLECTION}/${normalizedCode}`);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToHostRooms(
  hostUid: string,
  onData: (rooms: RoomDoc[]) => void
): Unsubscribe {
  const q = query(collection(db, ROOMS_COLLECTION), where('hostUid', '==', hostUid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeRoomDoc(d.data({ serverTimestamps: 'estimate' })))
        .sort((a, b) => b.createdAt - a.createdAt);
      onData(list);
    },
    (err) => {
      console.error('Error listando salas del host:', err);
      onData([]);
    }
  );
}
