import {PaletteColor} from '../utils/paintByNumbers';

interface TopColorLegendProps {
  palette: PaletteColor[];
  interactive?: boolean;
  activeColorNumber?: number | null;
  onSelectColor?: (colorNumber: number) => void;
  completedColorNumbers?: Set<number>;
}

export function TopColorLegend({
  palette,
  interactive = false,
  activeColorNumber = null,
  onSelectColor,
  completedColorNumbers,
}: TopColorLegendProps) {
  return (
    <section
      aria-label="מקרא צבעים לפי מספר"
      className="bg-slate-50 border border-slate-200 rounded-xl p-3 sm:p-4"
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <h3 className="font-display text-sm font-semibold text-slate-800">
          מקרא צבעים לפי מספר
        </h3>
        <span className="text-xs text-slate-500 tabular-nums">
          {palette.length} צבעים
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
        {palette.map((color) => {
          const isSelected = interactive && activeColorNumber === color.number;
          const isDone = completedColorNumbers?.has(color.number) ?? false;

          if (interactive && onSelectColor) {
            return (
              <button
                key={color.number}
                type="button"
                onClick={() => onSelectColor(color.number)}
                className={`flex items-center gap-2.5 px-2.5 py-2 min-h-[44px] rounded-lg border text-right transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                  isSelected
                    ? 'bg-sky-50 border-sky-600 ring-1 ring-sky-600'
                    : isDone
                      ? 'bg-slate-100/70 border-slate-200 opacity-70 hover:opacity-100'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <span
                  className="w-8 h-8 rounded-md border border-slate-700/70 flex items-center justify-center font-display text-sm font-bold tabular-nums shrink-0"
                  style={{
                    backgroundColor: color.hex,
                    color: color.textColor,
                  }}
                >
                  {color.number}
                </span>
                <span className="text-xs sm:text-sm font-medium text-slate-800 truncate">
                  {color.name}
                </span>
              </button>
            );
          }

          return (
            <div
              key={color.number}
              className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-white border border-slate-200"
            >
              <span
                className="w-8 h-8 rounded-md border border-slate-700/70 flex items-center justify-center font-display text-sm font-bold tabular-nums shrink-0"
                style={{
                  backgroundColor: color.hex,
                  color: color.textColor,
                }}
              >
                {color.number}
              </span>
              <span className="text-xs sm:text-sm font-medium text-slate-800 truncate">
                {color.name}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
