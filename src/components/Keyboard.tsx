import { Delete } from 'lucide-react';
import { KEYBOARD_ROWS } from '../game/dictionary';
import { type LetterState, WORD_LENGTH } from '../types/game';

interface KeyboardProps {
  letterStates: Record<string, LetterState>;
  disabled: boolean;
  draftLength: number;
  onKeyPress: (key: string) => void;
  onEnter: () => void;
  onBackspace: () => void;
}

const KEY_STYLES: Record<LetterState, string> = {
  correct: 'bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-500',
  present: 'bg-amber-500 text-slate-950 border-amber-400 hover:bg-amber-400',
  absent: 'bg-slate-800/45 text-slate-500 border-slate-800/80 hover:bg-slate-700/60',
};

export function Keyboard({
  letterStates,
  disabled,
  draftLength,
  onKeyPress,
  onEnter,
  onBackspace,
}: KeyboardProps) {
  const canSubmit = !disabled && draftLength === WORD_LENGTH;

  return (
    <div className="mx-auto w-full max-w-xl select-none">
      <div className="flex flex-col gap-1 sm:gap-1.5">
        {KEYBOARD_ROWS.map((row, rowIdx) => (
          <div key={rowIdx} className="flex justify-center gap-[3px] sm:gap-1.5">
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
                    'flex h-10 sm:h-12 items-center justify-center rounded-lg sm:rounded-xl border font-display text-xs sm:text-sm font-bold transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-45',
                    isAction
                      ? 'flex-[1.45] px-1.5 bg-slate-700/90 border-slate-600 text-slate-100 hover:bg-slate-600'
                      : 'flex-1 max-w-[44px]',
                    state
                      ? KEY_STYLES[state]
                      : !isAction
                        ? 'bg-[#3b4554] border-slate-600/60 text-white hover:bg-slate-600'
                        : '',
                    key === 'ENTER' && canSubmit
                      ? '!bg-emerald-500 !border-emerald-400 !text-slate-950 hover:!bg-emerald-400'
                      : '',
                  ].join(' ')}
                >
                  {key === 'BACK' ? (
                    <Delete className="h-4 w-4 sm:h-5 sm:w-5" />
                  ) : key === 'ENTER' ? (
                    'OK'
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
