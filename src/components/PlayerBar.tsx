import { Clock, Crown } from 'lucide-react';
import { getSortedLeaderboard } from '../game/engine';
import type { PlayerInfo, RoomDoc } from '../types/game';

interface PlayerBarProps {
  room: RoomDoc;
  currentUid: string | null;
  secondsLeft: number;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function PlayerBar({ room, currentUid, secondsLeft }: PlayerBarProps) {
  const orderedPlayers = room.playerOrder
    .map((uid) => room.players[uid])
    .filter((p): p is PlayerInfo => Boolean(p));
  const leaderboard = getSortedLeaderboard(room);
  const isUrgent = room.status === 'playing' && secondsLeft <= 8;

  // Classic 2-player Plato-style head-to-head top strip during gameplay
  if (room.status === 'playing' && orderedPlayers.length === 2) {
    const [p1, p2] = orderedPlayers;
    const p1Turn = room.currentTurnUid === p1.uid;
    const p2Turn = room.currentTurnUid === p2.uid;

    return (
      <div className="mx-auto grid w-full max-w-xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-1 py-0.5">
        {/* Left player */}
        <div className="flex items-center justify-end gap-2 min-w-0">
          <span
            className="font-display text-lg sm:text-2xl font-bold tabular-nums leading-none"
            style={{ color: p1.color }}
          >
            {p1.score}
          </span>
          <div className="flex flex-col items-center min-w-0">
            <div
              className={[
                'flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-full font-display text-xs sm:text-sm font-bold text-slate-950 transition-all',
                p1Turn ? 'ring-2 ring-sky-400 ring-offset-2 ring-offset-[#0b0f17]' : 'opacity-85',
              ].join(' ')}
              style={{ backgroundColor: p1.color }}
            >
              {p1.name.slice(0, 1).toUpperCase()}
            </div>
            <span
              className={[
                'mt-0.5 max-w-[84px] truncate rounded-full px-1.5 py-[1px] text-[10px] font-semibold leading-tight',
                p1Turn
                  ? 'bg-sky-500 text-white'
                  : 'text-slate-300',
              ].join(' ')}
            >
              {p1Turn && p1.uid === currentUid ? 'Tu turno' : p1.name}
            </span>
          </div>
        </div>

        {/* Center clock */}
        <div className="flex flex-col items-center justify-center px-1">
          <div
            className={[
              'flex items-center gap-1 font-display text-sm sm:text-base font-bold tabular-nums',
              isUrgent ? 'text-rose-400 animate-pulse' : 'text-white',
            ].join(' ')}
          >
            <Clock className="h-3.5 w-3.5 text-slate-300" />
            <span>{formatTimer(secondsLeft)}</span>
          </div>
        </div>

        {/* Right player */}
        <div className="flex items-center justify-start gap-2 min-w-0">
          <div className="flex flex-col items-center min-w-0">
            <div
              className={[
                'flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-full font-display text-xs sm:text-sm font-bold text-slate-950 transition-all',
                p2Turn ? 'ring-2 ring-sky-400 ring-offset-2 ring-offset-[#0b0f17]' : 'opacity-85',
              ].join(' ')}
              style={{ backgroundColor: p2.color }}
            >
              {p2.name.slice(0, 1).toUpperCase()}
            </div>
            <span
              className={[
                'mt-0.5 max-w-[84px] truncate rounded-full px-1.5 py-[1px] text-[10px] font-semibold leading-tight',
                p2Turn
                  ? 'bg-sky-500 text-white'
                  : 'text-slate-300',
              ].join(' ')}
            >
              {p2Turn && p2.uid === currentUid ? 'Tu turno' : p2.name}
            </span>
          </div>
          <span
            className="font-display text-lg sm:text-2xl font-bold tabular-nums leading-none"
            style={{ color: p2.color }}
          >
            {p2.score}
          </span>
        </div>
      </div>
    );
  }

  // Multi-player (1 or 3-8 players) or waiting/finished compact horizontal strip
  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
      {room.status === 'playing' && (
        <div
          className={[
            'flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-1.5 font-display text-xs sm:text-sm font-bold tabular-nums',
            isUrgent
              ? 'border-rose-500/60 bg-rose-950/50 text-rose-300 animate-pulse'
              : 'border-slate-700/80 bg-slate-900/90 text-white',
          ].join(' ')}
        >
          <Clock className="h-3.5 w-3.5 text-emerald-400" />
          <span>{formatTimer(secondsLeft)}</span>
        </div>
      )}

      {leaderboard.map((player, idx) => {
        const isTurn = room.status === 'playing' && room.currentTurnUid === player.uid;
        const isMe = player.uid === currentUid;
        return (
          <div
            key={player.uid}
            className={[
              'flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1 transition-all',
              isTurn
                ? 'border-sky-400/80 bg-sky-950/40 ring-1 ring-sky-400/40'
                : 'border-slate-800/80 bg-slate-900/60',
            ].join(' ')}
          >
            <span
              className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-slate-950"
              style={{ backgroundColor: player.color }}
            >
              {player.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="flex items-center gap-1.5 leading-tight">
              <span className="max-w-[78px] truncate text-[11px] font-semibold text-slate-100">
                {isTurn && isMe ? 'Tu turno' : player.name}
              </span>
              {player.isHost && <Crown className="h-3 w-3 text-amber-400 shrink-0" />}
              <span
                className="font-display text-xs font-bold tabular-nums"
                style={{ color: player.color }}
              >
                {player.score}
                {idx === 0 && room.status === 'finished' ? ' 🥇' : ''}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
