import {Download, Upload} from 'lucide-react';

export type WorkspaceMode = 'worksheet' | 'interactive';

interface HeaderProps {
  hasResult: boolean;
  workspaceMode: WorkspaceMode;
  onSelectMode: (mode: WorkspaceMode) => void;
  onTriggerUpload: () => void;
  onDownloadPdf: () => void;
  isExporting: boolean;
}

export function Header({
  hasResult,
  workspaceMode,
  onSelectMode,
  onTriggerUpload,
  onDownloadPdf,
  isExporting,
}: HeaderProps) {
  return (
    <header className="w-full bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({top: 0, behavior: 'smooth'});
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 rounded"
        >
          צבע במספר
        </a>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="ניווט ראשי"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          <button
            type="button"
            onClick={onTriggerUpload}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            העלאת תמונה
          </button>
          <button
            type="button"
            onClick={() => onSelectMode('worksheet')}
            className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              workspaceMode === 'worksheet' ? 'text-slate-900 underline' : ''
            }`}
          >
            דף צביעה ומקרא
          </button>
          <button
            type="button"
            onClick={() => onSelectMode('interactive')}
            className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              workspaceMode === 'interactive' ? 'text-slate-900 underline' : ''
            }`}
          >
            צביעה על המסך
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          {hasResult ? (
            <button
              type="button"
              onClick={onDownloadPdf}
              disabled={isExporting}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 active:scale-[0.98] disabled:opacity-60 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isExporting ? 'מייצא PDF...' : 'הורד PDF'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onTriggerUpload}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 active:scale-[0.98] rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            >
              <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>בחר תמונה</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
