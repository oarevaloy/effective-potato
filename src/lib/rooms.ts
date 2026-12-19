import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  where,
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
    try {
      const existing = await getDoc(ref);
      if (existing.exists()) continue;
      const roomDoc = createNewRoomDoc({
        code,
        name: params.name.trim().slice(0, 40) || `Sala ${code}`,
        hostUid: params.hostUid,
        hostName: sanitizeName(params.hostName),
        turnDurationSec: params.turnDurationSec ?? TURN_SECONDS,
      });
      await setDoc(ref, roomDoc);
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
      const room = snap.data() as RoomDoc;
      const cleanName = sanitizeName(params.displayName);

      if (room.players[params.uid]) {
        if (room.status !== 'waiting') {
          return room;
        }
        const updatedPlayer: PlayerInfo = {
          ...room.players[params.uid],
          name: cleanName,
        };
        const updated: RoomDoc = {
          ...room,
          players: { ...room.players, [params.uid]: updatedPlayer },
          updatedAt: Date.now(),
        };
        tx.update(ref, {
          players: updated.players,
          updatedAt: updated.updatedAt,
        });
        return updated;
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

      const nextPlayers = { ...room.players, [params.uid]: newPlayer };
      const nextOrder = room.playerOrder.includes(params.uid)
        ? room.playerOrder
        : [...room.playerOrder, params.uid];

      const updated: RoomDoc = {
        ...room,
        players: nextPlayers,
        playerOrder: nextOrder,
        updatedAt: Date.now(),
      };

      tx.update(ref, {
        players: nextPlayers,
        playerOrder: nextOrder,
        updatedAt: updated.updatedAt,
      });
      return updated;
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
      const room = snap.data() as RoomDoc;
      if (room.status !== 'waiting') return;
      const order = room.playerOrder.length > 0 ? room.playerOrder : Object.keys(room.players);
      if (order.length < 1) throw new Error('No hay jugadores en la sala.');
      const now = Date.now();
      const shuffled = [...order].sort(() => Math.random() - 0.5);
      const firstUid = shuffled[0];
      tx.update(ref, {
        status: 'playing',
        playerOrder: shuffled,
        currentTurnIndex: 0,
        currentTurnUid: firstUid,
        turnStartedAt: now,
        consecutiveTimeouts: 0,
        roundNumber: 1,
        lastEvent: {
          type: 'start',
          playerName: room.players[firstUid]?.name || 'Host',
          at: now,
        },
        updatedAt: now,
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
      const room = snap.data() as RoomDoc;
      const now = Date.now();
      const resetPlayers: Record<string, PlayerInfo> = {};
      for (const [uid, p] of Object.entries(room.players)) {
        resetPlayers[uid] = { ...p, score: 0, wordsSolved: 0, turnsPlayed: 0 };
      }
      tx.update(ref, {
        status: 'waiting',
        players: resetPlayers,
        boards: createInitialBoards(),
        currentTurnIndex: 0,
        currentTurnUid: null,
        turnStartedAt: now,
        consecutiveTimeouts: 0,
        roundNumber: 0,
        lastEvent: null,
        updatedAt: now,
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
      const room = snap.data() as RoomDoc;
      const { nextRoom, breakdown } = applyGuessToRoom(
        room,
        params.playerUid,
        params.boardIndex,
        params.word,
        Date.now()
      );
      tx.update(ref, {
        boards: nextRoom.boards,
        players: nextRoom.players,
        status: nextRoom.status,
        currentTurnIndex: nextRoom.currentTurnIndex,
        currentTurnUid: nextRoom.currentTurnUid,
        turnStartedAt: nextRoom.turnStartedAt,
        consecutiveTimeouts: nextRoom.consecutiveTimeouts,
        roundNumber: nextRoom.roundNumber,
        lastEvent: nextRoom.lastEvent,
        updatedAt: nextRoom.updatedAt,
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
      const room = snap.data() as RoomDoc;
      if (room.status !== 'playing') return;
      if (room.roundNumber !== expectedRound) return;
      const elapsedSec = (Date.now() - room.turnStartedAt) / 1000;
      if (elapsedSec < room.turnDurationSec) return;

      const nextRoom = applyTimeoutToRoom(room, Date.now());
      tx.update(ref, {
        status: nextRoom.status,
        currentTurnIndex: nextRoom.currentTurnIndex,
        currentTurnUid: nextRoom.currentTurnUid,
        turnStartedAt: nextRoom.turnStartedAt,
        consecutiveTimeouts: nextRoom.consecutiveTimeouts,
        roundNumber: nextRoom.roundNumber,
        lastEvent: nextRoom.lastEvent,
        updatedAt: nextRoom.updatedAt,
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
      onData(snap.data() as RoomDoc);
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
        .map((d) => d.data() as RoomDoc)
        .sort((a, b) => b.createdAt - a.createdAt);
      onData(list);
    },
    (err) => {
      console.error('Error listando salas del host:', err);
      onData([]);
    }
  );
}
