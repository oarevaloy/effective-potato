import { Delete } from 'lucide-react';
import { KEYBOARD_ROWS } from '../game/dictionary';
import type { LetterState } from '../types/game';

interface KeyboardProps {
  letterStates: Record<string, LetterState>;
  disabled: boolean;
  onKeyPress: (key: string) => void;
  onEnter: () => void;
  onBackspace: () => void;
  selectedBoardNumber: number;
}

const KEY_STYLES: Record<LetterState, string> = {
  correct: 'bg-emerald-500 text-white border-emerald-400 hover:bg-emerald-400',
  present: 'bg-amber-500 text-slate-950 border-amber-400 hover:bg-amber-400',
  absent: 'bg-slate-800/50 text-slate-500 border-slate-800 hover:bg-slate-700/60',
};

export function Keyboard({
  letterStates,
  disabled,
  onKeyPress,
  onEnter,
  onBackspace,
  selectedBoardNumber,
}: KeyboardProps) {
  return (
    <div className="mx-auto w-full max-w-2xl select-none">
      <div className="mb-1.5 flex items-center justify-center gap-2 text-[11px] text-slate-400">
        <span>
          Teclado vinculado al <strong className="text-slate-200">Tablero {selectedBoardNumber}</strong>
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        {KEYBOARD_ROWS.map((row, rowIdx) => (
          <div key={rowIdx} className="flex justify-center gap-1 sm:gap-1.5">
            {row.map((key) => {
              const isAction = key === 'ENTER' || key === 'BACK';
              const state = !isAction ? letterStates[key] : undefined;

              const handleClick = () => {
                if (disabled) return;
                if (key === 'ENTER') onEnter();
                else if (key === 'BACK') onBackspace();
                else onKeyPress(key);
              };

              return (
                <button
                  key={key}
                  type="button"
                  disabled={disabled}
                  onClick={handleClick}
                  className={[
                    'flex h-11 sm:h-12 items-center justify-center rounded-xl border font-display text-xs sm:text-sm font-bold transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-45',
                    isAction
                      ? 'flex-[1.55] px-2 bg-slate-700/90 border-slate-600 text-slate-100 hover:bg-slate-600'
                      : 'flex-1 max-w-[46px]',
                    state
                      ? KEY_STYLES[state]
                      : !isAction
                        ? 'bg-slate-800 border-slate-700/80 text-slate-100 hover:bg-slate-700'
                        : '',
                    key === 'ENTER' && !disabled
                      ? '!bg-emerald-600 !border-emerald-500 !text-white hover:!bg-emerald-500'
                      : '',
                  ].join(' ')}
                >
                  {key === 'BACK' ? (
                    <Delete className="h-4 w-4 sm:h-5 sm:w-5" />
                  ) : key === 'ENTER' ? (
                    'ENVIAR'
                  ) : (
                    key
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
