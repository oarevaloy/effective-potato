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
  onSelect: () => void;
  gameFinished: boolean;
}

const CLUE_CLASSES: Record<LetterState, string> = {
  correct: 'bg-emerald-500 border-emerald-400 text-white shadow-[0_0_12px_rgba(16,185,129,0.28)]',
  present: 'bg-amber-500 border-amber-400 text-slate-950 shadow-[0_0_10px_rgba(245,158,11,0.22)]',
  absent: 'bg-slate-800/90 border-slate-700/80 text-slate-300',
};

export function BoardCard({
  board,
  isSelected,
  isMyTurn,
  currentDraft,
  shakeRow,
  players,
  onSelect,
  gameFinished,
}: BoardCardProps) {
  const closed = isBoardClosed(board);
  const solved = Boolean(board.solvedByUid);
  const activeRowIndex = board.guesses.length;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={[
        'group relative flex flex-col rounded-2xl border p-2.5 sm:p-3 text-left transition-all duration-200 focus:outline-none',
        isSelected && !closed
          ? 'border-emerald-400/80 bg-slate-900/90 ring-2 ring-emerald-400/35 shadow-lg shadow-emerald-950/50'
          : solved
            ? 'border-emerald-500/40 bg-emerald-950/20'
            : closed
              ? 'border-rose-500/35 bg-rose-950/15'
              : 'border-slate-800/90 bg-slate-900/60 hover:border-slate-600/80 hover:bg-slate-900/80',
        isSelected && isMyTurn && !closed ? 'scale-[1.01]' : '',
      ].join(' ')}
    >
      {/* Board header */}
      <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5">
          <span
            className={[
              'inline-flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-bold',
              solved
                ? 'bg-emerald-500/20 text-emerald-300'
                : closed
                  ? 'bg-rose-500/20 text-rose-300'
                  : isSelected
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300',
            ].join(' ')}
          >
            {board.index + 1}
          </span>
          <span className="text-[11px] font-medium text-slate-400">
            {solved
              ? `Resuelta · ${board.solvedByName}`
              : closed
                ? 'Sin intentos'
                : `${board.guesses.length}/${MAX_TRIES}`}
          </span>
        </div>

        {solved && <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />}
        {closed && !solved && <XCircle className="h-4 w-4 text-rose-400 shrink-0" />}
        {!closed && isSelected && isMyTurn && (
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
            Activo
          </span>
        )}
      </div>

      {/* 6x5 grid */}
      <div className="flex flex-col gap-1 sm:gap-1.5">
        {Array.from({ length: MAX_TRIES }).map((_, rowIdx) => {
          const guess = board.guesses[rowIdx];
          const isDraftRow = !closed && isSelected && isMyTurn && rowIdx === activeRowIndex;
          const rowShaking = isDraftRow && shakeRow;
          const guesser = guess ? players[guess.byUid] : undefined;

          return (
            <div
              key={rowIdx}
              className={[
                'relative flex items-center gap-1 sm:gap-1.5',
                rowShaking ? 'animate-row-shake' : '',
              ].join(' ')}
            >
              {/* Tiles */}
              <div className="grid flex-1 grid-cols-5 gap-1 sm:gap-1.5">
                {Array.from({ length: WORD_LENGTH }).map((__, colIdx) => {
                  const char = guess
                    ? guess.word[colIdx]
                    : isDraftRow
                      ? currentDraft[colIdx] || ''
                      : '';
                  const clue = guess ? guess.clues[colIdx] : null;
                  const delay = guess ? `${colIdx * 70}ms` : '0ms';

                  return (
                    <div
                      key={colIdx}
                      style={guess ? { animationDelay: delay } : undefined}
                      className={[
                        'flex aspect-square items-center justify-center rounded-lg border font-display text-base sm:text-lg font-bold uppercase transition-colors select-none',
                        clue
                          ? `${CLUE_CLASSES[clue]} animate-tile-flip`
                          : isDraftRow && char
                            ? 'border-emerald-400/70 bg-slate-800/90 text-white animate-tile-pop'
                            : isDraftRow
                              ? 'border-slate-600/80 bg-slate-950/60 text-slate-400'
                              : 'border-slate-800/80 bg-slate-950/40 text-slate-600',
                      ].join(' ')}
                    >
                      {char}
                    </div>
                  );
                })}
              </div>

              {/* Tiny player dot & score indicator per submitted row */}
              <div className="flex w-7 shrink-0 flex-col items-center justify-center">
                {guess ? (
                  <>
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: guesser?.color || '#94a3b8' }}
                      title={`${guess.byName}: +${guess.points} pts`}
                    />
                    <span
                      className={[
                        'text-[9px] font-semibold tabular-nums leading-tight mt-0.5',
                        guess.points > 0 ? 'text-emerald-300' : 'text-slate-500',
                      ].join(' ')}
                    >
                      {guess.points > 0 ? `+${guess.points}` : '0'}
                    </span>
                  </>
                ) : (
                  <span className="h-2 w-2" />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Reveal secret word when board is exhausted or match finished without solving */}
      {(closed && !solved) || (gameFinished && !solved) ? (
        <div className="mt-2 flex items-center justify-center rounded-lg border border-rose-500/30 bg-rose-950/40 px-2 py-1">
          <span className="text-[11px] text-rose-200">
            Era: <strong className="font-display tracking-widest text-white">{board.secret}</strong>
          </span>
        </div>
      ) : null}
    </button>
  );
}
