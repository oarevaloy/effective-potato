import { Crown, Timer } from 'lucide-react';
import { getSortedLeaderboard } from '../game/engine';
import type { RoomDoc } from '../types/game';

interface PlayerBarProps {
  room: RoomDoc;
  currentUid: string | null;
  secondsLeft: number;
}

export function PlayerBar({ room, currentUid, secondsLeft }: PlayerBarProps) {
  const leaderboard = getSortedLeaderboard(room);
  const progressPct = Math.max(0, Math.min(100, (secondsLeft / room.turnDurationSec) * 100));
  const isUrgent = room.status === 'playing' && secondsLeft <= 8;

  return (
    <div className="flex flex-col gap-2.5">
      {/* Turn timer bar */}
      {room.status === 'playing' && (
        <div className="rounded-xl border border-slate-800/80 bg-slate-900/70 px-3 py-2">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5">
              <Timer className={`h-3.5 w-3.5 ${isUrgent ? 'text-rose-400 animate-pulse' : 'text-emerald-400'}`} />
              <span className="text-slate-300">
                {room.currentTurnUid === currentUid ? (
                  <strong className="text-emerald-300">¡Es tu turno!</strong>
                ) : (
                  <>
                    Turno de{' '}
                    <strong className="text-white">
                      {room.currentTurnUid ? room.players[room.currentTurnUid]?.name : '...'}
                    </strong>
                  </>
                )}
              </span>
            </div>
            <span
              className={`font-display text-xs font-bold tabular-nums ${isUrgent ? 'text-rose-400' : 'text-slate-200'}`}
            >
              {secondsLeft}s
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isUrgent ? 'bg-rose-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Player cards */}
      <div className="flex flex-wrap items-center gap-2">
        {leaderboard.map((player, idx) => {
          const isTurn = room.status === 'playing' && room.currentTurnUid === player.uid;
          const isMe = player.uid === currentUid;
          return (
            <div
              key={player.uid}
              className={[
                'flex items-center gap-2 rounded-xl border px-3 py-1.5 transition-all',
                isTurn
                  ? 'border-emerald-400/80 bg-emerald-950/35 ring-1 ring-emerald-400/35'
                  : 'border-slate-800/80 bg-slate-900/60',
              ].join(' ')}
            >
              <span
                className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-slate-950"
                style={{ backgroundColor: player.color }}
              >
                {player.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="flex flex-col leading-tight">
                <div className="flex items-center gap-1">
                  <span className="max-w-[110px] truncate text-xs font-semibold text-slate-100">
                    {player.name}
                    {isMe && <span className="ml-1 text-[10px] font-normal text-slate-400">(tú)</span>}
                  </span>
                  {player.isHost && <Crown className="h-3 w-3 text-amber-400 shrink-0" />}
                </div>
                <span className="text-[11px] font-bold tabular-nums text-emerald-300">
                  {player.score} pts
                  {idx === 0 && room.status === 'finished' ? ' · 🥇' : ''}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
