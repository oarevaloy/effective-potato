import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  ensureAnonymousSignIn,
  ensureLocalhostOrigin,
  isHostUser,
  signInHostWithGoogle,
  signOutUser,
} from './lib/firebase';
import {
  advanceTurnOnTimeout,
  createRoom,
  deleteRoom,
  joinRoom,
  resetRoomGame,
  startRoomGame,
  subscribeToHostRooms,
  subscribeToRoom,
  submitGuess,
} from './lib/rooms';
import type { RoomDoc } from './types/game';
import { LobbyView } from './components/LobbyView';
import { GameView } from './components/GameView';

function getRoomCodeFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  return (params.get('sala') || '').trim().toUpperCase();
}

function setRoomCodeInUrl(code: string | null): void {
  const url = new URL(window.location.href);
  if (code) {
    url.searchParams.set('sala', code);
  } else {
    url.searchParams.delete('sala');
  }
  window.history.replaceState({}, '', url.toString());
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomDoc | null>(null);
  const [hostRooms, setHostRooms] = useState<RoomDoc[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initialRoomCode = getRoomCodeFromUrl();

  useEffect(() => {
    ensureLocalhostOrigin();
    const unsub = onAuthStateChanged(auth, (current) => {
      setUser(current);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  // Load host's created rooms when signed in as host
  useEffect(() => {
    if (!user || !isHostUser(user)) {
      setHostRooms([]);
      return;
    }
    const unsub = subscribeToHostRooms(user.uid, setHostRooms);
    return () => unsub();
  }, [user]);

  // Subscribe to active room document
  useEffect(() => {
    if (!activeRoomCode || !user) {
      setRoom(null);
      return;
    }
    const unsub = subscribeToRoom(
      activeRoomCode,
      (data) => {
        if (!data) {
          setError('La sala ya no existe o fue eliminada.');
          setActiveRoomCode(null);
          setRoomCodeInUrl(null);
          setRoom(null);
          return;
        }
        setRoom(data);
      },
      (err) => {
        setError(err.message);
      }
    );
    return () => unsub();
  }, [activeRoomCode, user]);

  const handleHostSignIn = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInHostWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        setError('Inicio de sesión cancelado.');
      } else if (msg.includes('unauthorized-domain')) {
        setError('Este dominio aún no está autorizado en la configuración de autenticación.');
      } else {
        setError(`No se pudo iniciar sesión: ${msg}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setActiveRoomCode(null);
    setRoomCodeInUrl(null);
    setRoom(null);
    await signOutUser();
  };

  const handleCreateRoom = async (roomName: string, hostName: string, turnSec: number) => {
    if (!user || !isHostUser(user)) {
      setError('Solo la cuenta anfitriona autorizada puede crear salas.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await createRoom({
        name: roomName,
        hostUid: user.uid,
        hostName,
        turnDurationSec: turnSec,
      });
      setActiveRoomCode(created.code);
      setRoomCodeInUrl(created.code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al crear la sala.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (code: string, playerName: string) => {
    setBusy(true);
    setError(null);
    try {
      const activeUser = user ?? (await ensureAnonymousSignIn());
      const joined = await joinRoom({
        code,
        uid: activeUser.uid,
        displayName: playerName,
        isAnonymous: activeUser.isAnonymous,
        isHost: isHostUser(activeUser),
      });
      setActiveRoomCode(joined.code);
      setRoomCodeInUrl(joined.code);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo entrar a la sala.';
      if (msg.includes('admin-restricted-operation')) {
        setError(
          'El acceso de invitados anónimos aún no está activado en Firebase Authentication.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleOpenHostRoom = (code: string) => {
    setError(null);
    setActiveRoomCode(code);
    setRoomCodeInUrl(code);
  };

  const handleDeleteHostRoom = async (code: string) => {
    setError(null);
    try {
      await deleteRoom(code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la sala.');
    }
  };

  const handleLeave = () => {
    setActiveRoomCode(null);
    setRoom(null);
    setRoomCodeInUrl(null);
  };

  if (room && user) {
    return (
      <GameView
        room={room}
        currentUid={user.uid}
        isHost={isHostUser(user) && user.uid === room.hostUid}
        onLeave={handleLeave}
        onStartGame={() => startRoomGame(room.code)}
        onResetGame={() => resetRoomGame(room.code)}
        onSubmitGuess={(boardIndex, word) =>
          submitGuess({ code: room.code, playerUid: user.uid, boardIndex, word })
        }
        onTimeout={(roundNumber) => advanceTurnOnTimeout(room.code, roundNumber)}
      />
    );
  }

  return (
    <LobbyView
      user={user}
      authLoading={authLoading}
      initialRoomCode={initialRoomCode}
      hostRooms={hostRooms}
      busy={busy}
      error={error}
      onJoinRoom={handleJoinRoom}
      onCreateRoom={handleCreateRoom}
      onOpenHostRoom={handleOpenHostRoom}
      onDeleteHostRoom={handleDeleteHostRoom}
      onHostSignIn={handleHostSignIn}
      onSignOut={handleSignOut}
      onClearError={() => setError(null)}
    />
  );
}
export default App;
