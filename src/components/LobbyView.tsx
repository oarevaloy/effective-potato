import { useState } from 'react';
import {
  ArrowRight,
  Crown,
  HelpCircle,
  LogOut,
  Plus,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { HOST_EMAIL, type RoomDoc, TURN_SECONDS } from '../types/game';
import { isHostUser } from '../lib/firebase';

interface LobbyViewProps {
  user: User | null;
  authLoading: boolean;
  initialRoomCode: string;
  hostRooms: RoomDoc[];
  busy: boolean;
  error: string | null;
  onJoinRoom: (code: string, playerName: string) => Promise<void>;
  onCreateRoom: (roomName: string, hostName: string, turnSec: number) => Promise<void>;
  onOpenHostRoom: (code: string) => void;
  onDeleteHostRoom: (code: string) => Promise<void>;
  onHostSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onClearError: () => void;
}

export function LobbyView({
  user,
  authLoading,
  initialRoomCode,
  hostRooms,
  busy,
  error,
  onJoinRoom,
  onCreateRoom,
  onOpenHostRoom,
  onDeleteHostRoom,
  onHostSignIn,
  onSignOut,
  onClearError,
}: LobbyViewProps) {
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [playerName, setPlayerName] = useState(user?.displayName?.split(' ')[0] || '');
  const [roomName, setRoomName] = useState('');
  const [turnSec, setTurnSec] = useState(TURN_SECONDS);
  const [showRules, setShowRules] = useState(false);

  const isHost = isHostUser(user);

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onClearError();
    if (!joinCode.trim()) return;
    await onJoinRoom(joinCode.trim().toUpperCase(), playerName.trim() || 'Invitado');
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onClearError();
    const defaultHostName = user?.displayName?.split(' ')[0] || 'Oscar';
    await onCreateRoom(
      roomName.trim() || 'Partida rápida',
      playerName.trim() || defaultHostName,
      turnSec
    );
    setRoomName('');
  };

  return (
    <div className="min-h-screen bg-[#0b0f17] text-slate-100">
      {/* Subtle radial background glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-emerald-500/10 blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-[300px] w-[420px] rounded-full bg-amber-500/5 blur-[110px]" />
      </div>

      <div className="relative mx-auto flex max-w-5xl flex-col px-4 py-8 sm:py-12">
        {/* Top bar */}
        <header className="mb-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 grid-cols-2 gap-1 rounded-xl border border-emerald-400/30 bg-slate-900 p-1.5 shadow-lg shadow-emerald-950/50">
              <div className="rounded-[4px] bg-emerald-500" />
              <div className="rounded-[4px] bg-amber-400" />
              <div className="rounded-[4px] bg-slate-700" />
              <div className="rounded-[4px] bg-emerald-400" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                Palabraduelo
              </h1>
              <p className="text-xs text-slate-400">
                4 palabras · por turnos · español
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRules(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
            >
              <HelpCircle className="h-4 w-4 text-emerald-400" />
              Cómo jugar
            </button>

            {!authLoading && user && !user.isAnonymous ? (
              <div className="flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/80 pl-3 pr-2 py-1.5">
                <div className="flex flex-col leading-tight">
                  <span className="flex items-center gap-1 text-xs font-semibold text-white">
                    {isHost && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                    {user.displayName || user.email}
                  </span>
                  <span className="text-[10px] text-slate-400">{user.email}</span>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  title="Cerrar sesión"
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={onHostSignIn}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20 disabled:opacity-50"
              >
                <Crown className="h-3.5 w-3.5" />
                Acceso anfitrión
              </button>
            )}
          </div>
        </header>

        {/* Hero headline */}
        <section className="mb-8 max-w-2xl">
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            Colaborativo y competitivo al mismo tiempo
          </div>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
            Descubran 4 palabras secretas antes que se acaben los intentos.
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-slate-400">
            Cada pista que revelas ayuda a todos, pero los puntos son para quien la descubre primero.
            Únete como invitado con el código de tu sala.
          </p>
        </section>

        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={onClearError}
              className="rounded-lg p-1 text-rose-300 hover:bg-rose-900/50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Main cards */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Join Room Card (Anonymous Guests & Anyone) */}
          <form
            onSubmit={handleJoinSubmit}
            className="flex flex-col justify-between rounded-3xl border border-slate-800/90 bg-slate-900/70 p-6 backdrop-blur-sm"
          >
            <div>
              <div className="mb-4 flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-white">Unirse a una sala</h3>
                  <p className="text-xs text-slate-400">Entra sin necesidad de crear cuenta</p>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="player-name" className="mb-1.5 block text-xs font-medium text-slate-300">
                    Tu apodo
                  </label>
                  <input
                    id="player-name"
                    type="text"
                    maxLength={24}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Ej: Valentina"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
                  />
                </div>

                <div>
                  <label htmlFor="room-code" className="mb-1.5 block text-xs font-medium text-slate-300">
                    Código de sala
                  </label>
                  <input
                    id="room-code"
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    placeholder="Ej: K4M9PZ"
                    required
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-4 py-2.5 font-display text-lg font-bold uppercase tracking-[0.25em] text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || joinCode.trim().length < 4}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 font-display text-sm font-bold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? 'Entrando...' : 'Entrar a la sala'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Create Room Card (Host Only: osarlo22@gmail.com) */}
          <div className="flex flex-col justify-between rounded-3xl border border-slate-800/90 bg-slate-900/70 p-6 backdrop-blur-sm">
            <div>
              <div className="mb-4 flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                  <Crown className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-white">Crear una sala</h3>
                  <p className="text-xs text-slate-400">
                    Exclusivo para <span className="text-amber-300">{HOST_EMAIL}</span>
                  </p>
                </div>
              </div>

              {isHost ? (
                <form id="create-room-form" onSubmit={handleCreateSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="room-name" className="mb-1.5 block text-xs font-medium text-slate-300">
                      Nombre de la sala
                    </label>
                    <input
                      id="room-name"
                      type="text"
                      maxLength={40}
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      placeholder="Ej: Noche de palabras"
                      className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/20"
                    />
                  </div>

                  <div>
                    <label htmlFor="turn-sec" className="mb-1.5 block text-xs font-medium text-slate-300">
                      Tiempo por turno: <strong className="text-white">{turnSec}s</strong>
                    </label>
                    <input
                      id="turn-sec"
                      type="range"
                      min={20}
                      max={60}
                      step={5}
                      value={turnSec}
                      onChange={(e) => setTurnSec(Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                    <div className="mt-0.5 flex justify-between text-[10px] text-slate-500">
                      <span>20s (Rápido)</span>
                      <span>35s (Clásico)</span>
                      <span>60s (Relajado)</span>
                    </div>
                  </div>
                </form>
              ) : (
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 text-sm text-slate-300">
                  <p>
                    Solo la cuenta anfitriona autorizada puede abrir nuevas salas. Si eres el
                    anfitrión, inicia sesión con Google para crear y gestionar partidas.
                  </p>
                  {user && !user.isAnonymous && (
                    <p className="mt-2 text-xs text-rose-300">
                      Sesión actual ({user.email}) no tiene permisos para crear salas.
                    </p>
                  )}
                </div>
              )}
            </div>

            {isHost ? (
              <button
                type="submit"
                form="create-room-form"
                disabled={busy}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 font-display text-sm font-bold text-slate-950 transition hover:bg-amber-300 active:scale-[0.99] disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {busy ? 'Creando sala...' : 'Crear nueva sala'}
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={onHostSignIn}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-400/10 px-5 py-3 font-display text-sm font-bold text-amber-200 transition hover:bg-amber-400/20 disabled:opacity-50"
              >
                Iniciar sesión con Google
              </button>
            )}
          </div>
        </div>

        {/* Host active rooms list */}
        {isHost && hostRooms.length > 0 && (
          <section className="mt-8 rounded-3xl border border-slate-800/90 bg-slate-900/60 p-5">
            <h3 className="mb-3 font-display text-sm font-bold uppercase tracking-wider text-slate-400">
              Tus salas creadas ({hostRooms.length})
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {hostRooms.map((r) => (
                <div
                  key={r.code}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-950/70 px-3.5 py-3"
                >
                  <button
                    type="button"
                    onClick={() => onOpenHostRoom(r.code)}
                    className="flex flex-1 flex-col text-left"
                  >
                    <span className="truncate text-sm font-semibold text-white hover:text-emerald-300">
                      {r.name}
                    </span>
                    <span className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                      <span className="font-display font-bold tracking-wider text-emerald-300">
                        {r.code}
                      </span>
                      <span>·</span>
                      <span>{Object.keys(r.players).length} jug.</span>
                      <span>·</span>
                      <span>
                        {r.status === 'waiting'
                          ? 'En espera'
                          : r.status === 'playing'
                            ? 'En juego'
                            : 'Finalizada'}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteHostRoom(r.code)}
                    title="Eliminar sala"
                    className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-950/60 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Rules Modal */}
      {showRules && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setShowRules(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-slate-700/80 bg-slate-900 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">Cómo se juega</h3>
              <button
                type="button"
                onClick={() => setShowRules(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li>• Hay <strong>4 palabras secretas</strong> de 5 letras en español.</li>
              <li>• Cada tablero tiene <strong>6 intentos compartidos</strong> entre todos los jugadores.</li>
              <li>• En tu turno, elige cualquier tablero abierto e intenta una palabra válida.</li>
              <li>• Se aceptan tildes opcionalmente (se normalizan) y la letra <strong>Ñ</strong> cuenta como letra propia.</li>
            </ul>
            <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs text-slate-300">
              <p className="mb-2 font-semibold text-white">Puntuación (solo al descubrir primero):</p>
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span>Letra nueva en su lugar <strong className="text-emerald-400">(verde)</strong></span>
                  <strong className="text-white">+15 pts</strong>
                </div>
                <div className="flex justify-between">
                  <span>Letra ya conocida en su lugar</span>
                  <strong className="text-white">+10 pts</strong>
                </div>
                <div className="flex justify-between">
                  <span>Letra nueva fuera de lugar <strong className="text-amber-400">(amarilla)</strong></span>
                  <strong className="text-white">+5 pts</strong>
                </div>
                <div className="flex justify-between">
                  <span>Resolver la palabra completa</span>
                  <strong className="text-emerald-300">+20 pts</strong>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowRules(false)}
              className="mt-5 w-full rounded-xl bg-emerald-500 py-2.5 font-display text-sm font-bold text-slate-950 hover:bg-emerald-400"
            >
              ¡Entendido!
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
