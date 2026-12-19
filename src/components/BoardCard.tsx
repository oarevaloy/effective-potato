import { CheckCircle2, XCircle } from 'lucide-react';
import {
  type BoardState,
  type LetterState,
  MAX_TRIES,
  type PlayerInfo,
  WORD_LENGTH,
} from '../types/game';
import { isBoardClosed } from '../game/engine';

interface BoardCardProps {
  board: BoardState;
  isSelected: boolean;
  isMyTurn: boolean;
  currentDraft: string;
  shakeRow: boolean;
  players: Record<string, PlayerInfo>;
  playerOrder: string[];
  onSelect: () => void;
  gameFinished: boolean;
}

const CLUE_CLASSES: Record<LetterState, string> = {
  correct: 'bg-emerald-600 border-emerald-500 text-white',
  present: 'bg-amber-500 border-amber-400 text-slate-950',
  absent: 'bg-slate-700/80 border-slate-600/70 text-slate-200',
};

export function BoardCard({
  board,
  isSelected,
  isMyTurn,
  currentDraft,
  shakeRow,
  players,
  playerOrder,
  onSelect,
  gameFinished,
}: BoardCardProps) {
  const closed = isBoardClosed(board);
  const solved = Boolean(board.solvedByUid);
  const activeRowIndex = board.guesses.length;
  const triesLeft = Math.max(0, MAX_TRIES - board.guesses.length);

  // Per-player points earned specifically on this board
  const boardPointsByUid: Record<string, number> = {};
  for (const g of board.guesses) {
    boardPointsByUid[g.byUid] = (boardPointsByUid[g.byUid] || 0) + g.points;
  }

  const orderedPlayers = playerOrder
    .map((uid) => players[uid])
    .filter((p): p is PlayerInfo => Boolean(p));
  const isTwoPlayer = orderedPlayers.length === 2;
  const leftPlayer = orderedPlayers[0];
  const rightPlayer = orderedPlayers[1];

  const isDimmed = isMyTurn && !isSelected && !closed;

  const statusLabel = solved
    ? board.solvedByName || 'Resuelta'
    : closed
      ? 'Cerrada'
      : triesLeft === 1
        ? '1 intento'
        : `${triesLeft} intentos`;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={[
        'group relative flex min-h-0 flex-col rounded-2xl border p-1.5 sm:p-2.5 text-left transition-all duration-150 focus:outline-none',
        isSelected && !closed
          ? 'border-white/90 bg-[#18202c] ring-1 ring-white/30 shadow-lg shadow-black/40'
          : solved
            ? 'border-emerald-500/45 bg-emerald-950/20'
            : closed
              ? 'border-rose-500/35 bg-rose-950/15'
              : 'border-slate-700/70 bg-[#141b26] hover:border-slate-500/80',
        isDimmed ? 'opacity-65 hover:opacity-90' : 'opacity-100',
      ].join(' ')}
    >
      {/* Compact Plato-style board header */}
      <div className="mb-1 sm:mb-1.5 flex items-center justify-between gap-1 px-0.5 leading-none">
        {isTwoPlayer && leftPlayer ? (
          <span
            className="font-display text-[11px] sm:text-xs font-bold tabular-nums"
            style={{ color: leftPlayer.color }}
            title={`${leftPlayer.name} en este tablero`}
          >
            {boardPointsByUid[leftPlayer.uid] || 0}
          </span>
        ) : (
          <span
            className={[
              'inline-flex h-4 w-4 items-center justify-center rounded text-[10px] font-bold',
              solved
                ? 'bg-emerald-500/20 text-emerald-300'
                : closed
                  ? 'bg-rose-500/20 text-rose-300'
                  : isSelected
                    ? 'bg-white text-slate-950'
                    : 'bg-slate-800 text-slate-300',
            ].join(' ')}
          >
            {board.index + 1}
          </span>
        )}

        <div className="flex items-center gap-1 min-w-0">
          {solved && <CheckCircle2 className="h-3 w-3 text-emerald-400 shrink-0" />}
          {closed && !solved && <XCircle className="h-3 w-3 text-rose-400 shrink-0" />}
          <span className="truncate text-[10px] sm:text-[11px] font-semibold text-slate-300">
            {statusLabel}
          </span>
        </div>

        {isTwoPlayer && rightPlayer ? (
          <span
            className="font-display text-[11px] sm:text-xs font-bold tabular-nums"
            style={{ color: rightPlayer.color }}
            title={`${rightPlayer.name} en este tablero`}
          >
            {boardPointsByUid[rightPlayer.uid] || 0}
          </span>
        ) : (
          <span className="font-display text-[10px] sm:text-xs font-bold tabular-nums text-emerald-300">
            {Object.values(boardPointsByUid).reduce((a, b) => a + b, 0)}
          </span>
        )}
      </div>

      {/* 6x5 grid — scales smoothly to fit all 4 boards simultaneously on mobile */}
      <div className="flex min-h-0 flex-1 flex-col justify-between gap-[3px] sm:gap-1.5">
        {Array.from({ length: MAX_TRIES }).map((_, rowIdx) => {
          const guess = board.guesses[rowIdx];
          const isDraftRow = !closed && isSelected && isMyTurn && rowIdx === activeRowIndex;
          const rowShaking = isDraftRow && shakeRow;
          const guesser = guess ? players[guess.byUid] : undefined;

          return (
            <div
              key={rowIdx}
              className={[
                'relative flex min-h-0 flex-1 items-center gap-[3px] sm:gap-1',
                rowShaking ? 'animate-row-shake' : '',
              ].join(' ')}
            >
              {/* Slim left color bar indicating who played this row (like Plato Spelldown) */}
              <span
                className="h-3/4 w-[3px] shrink-0 rounded-full transition-opacity"
                style={{
                  backgroundColor: guess ? guesser?.color || '#94a3b8' : 'transparent',
                }}
                title={guess ? `${guess.byName}: +${guess.points} pts` : undefined}
              />

              {/* 5 letter tiles */}
              <div className="grid h-full flex-1 grid-cols-5 gap-[3px] sm:gap-1">
                {Array.from({ length: WORD_LENGTH }).map((__, colIdx) => {
                  const char = guess
                    ? guess.word[colIdx]
                    : isDraftRow
                      ? currentDraft[colIdx] || ''
                      : '';
                  const clue = guess ? guess.clues[colIdx] : null;
                  const delay = guess ? `${colIdx * 65}ms` : '0ms';

                  return (
                    <div
                      key={colIdx}
                      style={guess ? { animationDelay: delay } : undefined}
                      className={[
                        'flex h-full min-h-[24px] w-full items-center justify-center rounded-[5px] sm:rounded-lg border font-display text-[12px] sm:text-base font-bold uppercase leading-none transition-colors select-none lg:aspect-square',
                        clue
                          ? `${CLUE_CLASSES[clue]} animate-tile-flip`
                          : isDraftRow && char
                            ? 'border-white/80 bg-slate-800 text-white animate-tile-pop'
                            : isDraftRow
                              ? 'border-slate-500/90 bg-slate-900/70 text-slate-300'
                              : isSelected && !closed
                                ? 'border-slate-600/80 bg-[#101620] text-slate-500'
                                : 'border-slate-700/60 bg-[#101620]/80 text-slate-600',
                      ].join(' ')}
                    >
                      {char}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Reveal secret word when board is exhausted or match finished without solving */}
      {(closed && !solved) || (gameFinished && !solved) ? (
        <div className="mt-1 flex items-center justify-center rounded-md border border-rose-500/35 bg-rose-950/50 px-1.5 py-0.5">
          <span className="text-[10px] sm:text-[11px] text-rose-200">
            Era: <strong className="font-display tracking-widest text-white">{board.secret}</strong>
          </span>
        </div>
      ) : null}
    </button>
  );
}
