import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Play,
  RotateCcw,
  Share2,
  Trophy,
} from 'lucide-react';
import {
  type RoomDoc,
  WORD_LENGTH,
} from '../types/game';
import {
  getKeyboardStates,
  getSortedLeaderboard,
  isBoardClosed,
  validateGuessOnBoard,
} from '../game/engine';
import { normalizeSpanishWord, VALID_LETTER_REGEX } from '../game/dictionary';
import { BoardCard } from './BoardCard';
import { Keyboard } from './Keyboard';
import { PlayerBar } from './PlayerBar';

interface GameViewProps {
  room: RoomDoc;
  currentUid: string;
  isHost: boolean;
  onLeave: () => void;
  onStartGame: () => Promise<void>;
  onResetGame: () => Promise<void>;
  onSubmitGuess: (boardIndex: number, word: string) => Promise<{ points: number; isSolved: boolean }>;
  onTimeout: (roundNumber: number) => Promise<void>;
}

export function GameView({
  room,
  currentUid,
  isHost,
  onLeave,
  onStartGame,
  onResetGame,
  onSubmitGuess,
  onTimeout,
}: GameViewProps) {
  const [selectedBoard, setSelectedBoard] = useState(0);
  const [draft, setDraft] = useState('');
  const [shakeBoard, setShakeBoard] = useState<number | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'error' | 'success' } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const timeoutTriggeredRound = useRef<number>(-1);
  const toastTimer = useRef<number | null>(null);

  const isMyTurn = room.status === 'playing' && room.currentTurnUid === currentUid;
  const activeBoard = room.boards[selectedBoard] || room.boards[0];
  const leaderboard = useMemo(() => getSortedLeaderboard(room), [room]);

  const showToast = useCallback(
    (text: string, tone: 'info' | 'error' | 'success' = 'info', duration = 2600) => {
      setToast({ text, tone });
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), duration);
    },
    []
  );

  // Auto-select first open board if currently selected board becomes closed
  useEffect(() => {
    if (room.status !== 'playing') return;
    if (activeBoard && isBoardClosed(activeBoard)) {
      const nextOpen = room.boards.findIndex((b) => !isBoardClosed(b));
      if (nextOpen !== -1) {
        setSelectedBoard(nextOpen);
      }
    }
  }, [room.boards, room.status, activeBoard]);

  // Clear draft when turn changes
  useEffect(() => {
    setDraft('');
  }, [room.currentTurnUid, room.roundNumber]);

  // Announce latest room events
  useEffect(() => {
    const ev = room.lastEvent;
    if (!ev) return;
    if (ev.type === 'solve') {
      showToast(
        `🎉 ${ev.playerName} resolvió el Tablero ${(ev.boardIndex ?? 0) + 1} (+${ev.points} pts)`,
        'success',
        3400
      );
    } else if (ev.type === 'timeout') {
      showToast(`⏱️ Se agotó el tiempo de ${ev.playerName}`, 'info', 2600);
    } else if (ev.type === 'exhaust') {
      showToast(`Se agotaron los intentos en el Tablero ${(ev.boardIndex ?? 0) + 1}`, 'error', 3000);
    }
  }, [room.lastEvent?.at]); // eslint-disable-line react-hooks/exhaustive-deps

  // Countdown tick for turn timer
  useEffect(() => {
    if (room.status !== 'playing') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [room.status]);

  const elapsedSec = room.status === 'playing' ? (nowMs - room.turnStartedAt) / 1000 : 0;
  const secondsLeft = Math.max(0, Math.ceil(room.turnDurationSec - elapsedSec));

  // Only the host (or the active player if host is away) attempts timeout transition
  useEffect(() => {
    if (room.status !== 'playing') return;
    if (secondsLeft > 0) return;
    if (timeoutTriggeredRound.current === room.roundNumber) return;
    const canAdvance = isHost || currentUid === room.currentTurnUid;
    const graceExpired = elapsedSec >= room.turnDurationSec + 2.5;
    if (canAdvance || graceExpired) {
      timeoutTriggeredRound.current = room.roundNumber;
      onTimeout(room.roundNumber).catch(() => {});
    }
  }, [
    secondsLeft,
    elapsedSec,
    room.status,
    room.roundNumber,
    room.turnDurationSec,
    room.currentTurnUid,
    isHost,
    currentUid,
    onTimeout,
  ]);

  const triggerShake = useCallback((boardIdx: number) => {
    setShakeBoard(boardIdx);
    window.setTimeout(() => setShakeBoard(null), 450);
  }, []);

  const handleKeyPress = useCallback(
    (rawKey: string) => {
      if (!isMyTurn || submitting || isBoardClosed(activeBoard)) return;
      const key = normalizeSpanishWord(rawKey);
      if (!VALID_LETTER_REGEX.test(key)) return;
      setDraft((prev) => (prev.length < WORD_LENGTH ? prev + key : prev));
    },
    [isMyTurn, submitting, activeBoard]
  );

  const handleBackspace = useCallback(() => {
    if (!isMyTurn || submitting) return;
    setDraft((prev) => prev.slice(0, -1));
  }, [isMyTurn, submitting]);

  const handleEnter = useCallback(async () => {
    if (!isMyTurn || submitting) return;
    const validation = validateGuessOnBoard(activeBoard, draft);
    if (!validation.ok) {
      triggerShake(selectedBoard);
      showToast(validation.reason, 'error', 2200);
      return;
    }

    setSubmitting(true);
    try {
      const res = await onSubmitGuess(selectedBoard, validation.word);
      setDraft('');
      if (res.isSolved) {
        showToast(`¡Palabra descubierta! +${res.points} pts`, 'success', 3000);
      } else if (res.points > 0) {
        showToast(`+${res.points} pts`, 'success', 2000);
      }
    } catch (err) {
      triggerShake(selectedBoard);
      showToast(err instanceof Error ? err.message : 'No se pudo enviar el intento.', 'error');
    } finally {
      setSubmitting(false);
    }
  }, [
    isMyTurn,
    submitting,
    activeBoard,
    draft,
    selectedBoard,
    triggerShake,
    showToast,
    onSubmitGuess,
  ]);

  // Physical keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (room.status !== 'playing' || !isMyTurn) return;

      if (e.key === 'Enter') {
        e.preventDefault();
        void handleEnter();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Tab' || e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const dir = e.key === 'ArrowLeft' ? -1 : 1;
        setSelectedBoard((prev) => {
          for (let step = 1; step <= room.boards.length; step++) {
            const candidate = (prev + dir * step + room.boards.length) % room.boards.length;
            if (!isBoardClosed(room.boards[candidate])) return candidate;
          }
          return prev;
        });
      } else if (/^[a-zA-ZñÑáéíóúÁÉÍÓÚüÜ]$/.test(e.key)) {
        e.preventDefault();
        handleKeyPress(e.key);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [room.status, room.boards, isMyTurn, handleEnter, handleBackspace, handleKeyPress]);

  const inviteUrl = `${window.location.origin}${window.location.pathname}?sala=${room.code}`;

  const copyCode = async () => {
    await navigator.clipboard.writeText(room.code);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const copyInviteLink = async () => {
    await navigator.clipboard.writeText(inviteUrl);
    setCopiedLink(true);
    showToast('Enlace de invitación copiado', 'success', 2000);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const keyboardStates = useMemo(
    () => (activeBoard ? getKeyboardStates(activeBoard) : {}),
    [activeBoard]
  );

  const solvedCount = room.boards.filter((b) => Boolean(b.solvedByUid)).length;

  const isPlaying = room.status === 'playing';

  return (
    <div
      className={[
        'bg-[#0b0f17] text-slate-100',
        isPlaying ? 'h-[100dvh] overflow-hidden' : 'min-h-screen',
      ].join(' ')}
    >
      <div
        className={[
          'mx-auto flex flex-col',
          isPlaying
            ? 'h-full max-w-6xl gap-1.5 px-2 py-1.5 sm:gap-3 sm:px-4 sm:py-3'
            : 'max-w-6xl gap-3 px-3 py-3 sm:px-5 sm:py-4',
        ].join(' ')}
      >
        {/* Top bar */}
        <header
          className={[
            'flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-slate-800/80 bg-slate-900/75',
            isPlaying ? 'px-2 py-1.5 sm:px-3 sm:py-2' : 'flex-wrap px-3 py-2.5',
          ].join(' ')}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onLeave}
              className="rounded-xl border border-slate-700/80 bg-slate-800/70 p-1.5 sm:p-2 text-slate-300 transition hover:bg-slate-700 hover:text-white"
              title="Salir al inicio"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate font-display text-xs sm:text-base font-bold text-white">
                  {room.name}
                </h1>
                <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                  {solvedCount}/4
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] text-slate-400">
                <button
                  type="button"
                  onClick={copyCode}
                  className="inline-flex items-center gap-1 font-display font-bold tracking-widest text-emerald-300 hover:text-emerald-200"
                >
                  {room.code}
                  {copiedCode ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={copyInviteLink}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-800/70 px-2.5 py-1.5 text-[11px] sm:text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-700"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Share2 className="h-3.5 w-3.5" />}
              <span className="hidden xs:inline sm:inline">Invitar</span>
            </button>

            {isHost && room.status === 'waiting' && (
              <button
                type="button"
                onClick={onStartGame}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 font-display text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Iniciar
              </button>
            )}

            {isHost && room.status === 'finished' && (
              <button
                type="button"
                onClick={onResetGame}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 font-display text-xs font-bold text-slate-950 transition hover:bg-amber-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Nueva ronda
              </button>
            )}
          </div>
        </header>

        {/* Player Bar & Timer */}
        <div className="shrink-0">
          <PlayerBar room={room} currentUid={currentUid} secondsLeft={secondsLeft} />
        </div>

        {/* Waiting Room Banner */}
        {room.status === 'waiting' && (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-800/90 bg-slate-900/60 px-6 py-10 text-center">
            <div className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
              <Crown className="h-6 w-6" />
            </div>
            <h2 className="font-display text-xl font-bold text-white">
              Esperando jugadores...
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-slate-400">
              Comparte el código{' '}
              <strong className="font-display tracking-widest text-emerald-300">{room.code}</strong>{' '}
              o pulsa <strong>Invitar</strong> para copiar el enlace directo.
            </p>
            {isHost ? (
              <button
                type="button"
                onClick={onStartGame}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 font-display text-sm font-bold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.99]"
              >
                <Play className="h-4 w-4 fill-current" />
                Iniciar partida ({Object.keys(room.players).length}{' '}
                {Object.keys(room.players).length === 1 ? 'jugador' : 'jugadores'})
              </button>
            ) : (
              <p className="mt-4 text-xs text-slate-500">
                El anfitrión iniciará la partida en breve.
              </p>
            )}
          </div>
        )}

        {/* Finished Match Podium */}
        {room.status === 'finished' && (
          <div className="rounded-3xl border border-amber-500/35 bg-gradient-to-br from-amber-950/30 via-slate-900/90 to-emerald-950/25 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
                  <Trophy className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                    Partida finalizada
                  </p>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                    {leaderboard[0]
                      ? `¡Ganó ${leaderboard[0].name} con ${leaderboard[0].score} pts!`
                      : '¡Fin de la partida!'}
                  </h2>
                </div>
              </div>
              {isHost && (
                <button
                  type="button"
                  onClick={onResetGame}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 font-display text-xs sm:text-sm font-bold text-slate-950 transition hover:bg-amber-300"
                >
                  <RotateCcw className="h-4 w-4" />
                  Jugar otra ronda
                </button>
              )}
            </div>
          </div>
        )}

        {/* Floating Toast */}
        {toast && (
          <div className="pointer-events-none fixed left-1/2 top-16 z-50 -translate-x-1/2">
            <div
              className={[
                'animate-toast-in rounded-xl border px-3.5 py-1.5 text-xs sm:text-sm font-semibold shadow-2xl backdrop-blur-md whitespace-nowrap',
                toast.tone === 'success'
                  ? 'border-emerald-400/50 bg-emerald-950/90 text-emerald-200'
                  : toast.tone === 'error'
                    ? 'border-rose-400/50 bg-rose-950/90 text-rose-200'
                    : 'border-slate-600/80 bg-slate-900/95 text-slate-100',
              ].join(' ')}
            >
              {toast.text}
            </div>
          </div>
        )}

        {/* 4 Wordle Grids — ALWAYS 2x2 visible simultaneously on mobile, 4-up on desktop */}
        {room.status !== 'waiting' && (
          <>
            <div
              className={[
                'mx-auto grid w-full grid-cols-2 gap-1.5 sm:gap-3 lg:grid-cols-4',
                isPlaying
                  ? 'min-h-0 flex-1 max-w-[420px] grid-rows-2 lg:max-w-none lg:flex-none lg:my-auto lg:grid-rows-1'
                  : 'max-w-lg lg:max-w-none',
              ].join(' ')}
            >
              {room.boards.map((board) => (
                <BoardCard
                  key={board.index}
                  board={board}
                  isSelected={selectedBoard === board.index}
                  isMyTurn={isMyTurn}
                  currentDraft={draft}
                  shakeRow={shakeBoard === board.index}
                  players={room.players}
                  playerOrder={room.playerOrder}
                  gameFinished={room.status === 'finished'}
                  onSelect={() => {
                    setSelectedBoard(board.index);
                    setDraft('');
                  }}
                />
              ))}
            </div>

            {/* Keyboard */}
            {isPlaying && (
              <div className="shrink-0 pt-0.5 pb-1 sm:pt-1">
                <Keyboard
                  letterStates={keyboardStates}
                  disabled={!isMyTurn || submitting || isBoardClosed(activeBoard)}
                  draftLength={draft.length}
                  onKeyPress={handleKeyPress}
                  onEnter={() => void handleEnter()}
                  onBackspace={handleBackspace}
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
