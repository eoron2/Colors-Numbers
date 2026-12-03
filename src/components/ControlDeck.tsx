import React from 'react';
import {Download, FileImage, Minus, Plus, Upload} from 'lucide-react';
import {SAMPLE_IMAGES, SampleImageItem} from '../data/sampleImages';
import {DetailLevel} from '../utils/paintByNumbers';

interface ControlDeckProps {
  colorCount: number;
  onChangeColorCount: (value: number) => void;
  detailLevel: DetailLevel;
  onChangeDetailLevel: (level: DetailLevel) => void;
  onFileSelected: (file: File) => void;
  onSelectSample: (sample: SampleImageItem) => void;
  activeImageId: string | null;
  includeSolutionInPdf: boolean;
  onToggleIncludeSolution: (value: boolean) => void;
  onDownloadPdf: () => void;
  onDownloadPng: () => void;
  hasResult: boolean;
  isProcessing: boolean;
  isExporting: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
}

const DETAIL_OPTIONS: Array<{value: DetailLevel; label: string; hint: string}> = [
  {value: 'simple', label: 'פשוט', hint: 'אזורים גדולים לגילאי 3–6'},
  {value: 'balanced', label: 'מאוזן', hint: 'מתאים לרוב הילדים'},
  {value: 'detailed', label: 'מפורט', hint: 'קווים עדינים ומדויקים'},
];

export function ControlDeck({
  colorCount,
  onChangeColorCount,
  detailLevel,
  onChangeDetailLevel,
  onFileSelected,
  onSelectSample,
  activeImageId,
  includeSolutionInPdf,
  onToggleIncludeSolution,
  onDownloadPdf,
  onDownloadPng,
  hasResult,
  isProcessing,
  isExporting,
  fileInputRef,
}: ControlDeckProps) {
  const [isDragging, setIsDragging] = React.useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      onFileSelected(file);
    }
  };

  return (
    <aside className="w-full lg:w-[340px] shrink-0 space-y-5">
      {/* 1. Upload & Sample Gallery */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
        <h2 className="font-display text-base font-semibold text-slate-900 mb-3">
          1. בחירת תמונה
        </h2>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onFileSelected(file);
            }
            e.target.value = '';
          }}
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-xl p-4 text-center transition-colors ${
            isDragging
              ? 'border-sky-600 bg-sky-50'
              : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
          }`}
        >
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full flex flex-col items-center justify-center gap-2 py-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 rounded-lg"
          >
            <span className="w-11 h-11 rounded-xl bg-sky-600 text-white flex items-center justify-center">
              <Upload className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="font-display text-sm font-semibold text-slate-900">
              העלו תמונה מהמחשב או מהטלפון
            </span>
            <span className="text-xs text-slate-500">
              גררו לכאן קובץ או לחצו לבחירה מגלריה / מצלמה
            </span>
          </button>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-100">
          <p className="text-xs font-medium text-slate-500 mb-2.5">
            או נסו ציור לדוגמה:
          </p>
          <div className="grid grid-cols-3 gap-2">
            {SAMPLE_IMAGES.map((sample) => {
              const isActive = activeImageId === sample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => onSelectSample(sample)}
                  className={`group text-right rounded-lg overflow-hidden border transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                    isActive
                      ? 'border-sky-600 ring-2 ring-sky-600/30'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                    <img
                      src={sample.src}
                      alt={sample.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  </div>
                  <div className="px-1.5 py-1.5 bg-white">
                    <span className="block text-[11px] font-medium text-slate-700 truncate">
                      {sample.title}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Color Count & Detail Settings */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="font-display text-base font-semibold text-slate-900">
            2. מספר צבעים ופירוט
          </h2>
          <span className="font-display text-sm font-bold text-sky-700 tabular-nums">
            {colorCount} צבעים
          </span>
        </div>

        {/* Stepper + Range Slider (4 to 12) */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            aria-label="הפחת מספר צבעים"
            onClick={() => onChangeColorCount(Math.max(4, colorCount - 1))}
            disabled={colorCount <= 4 || isProcessing}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer transition-colors"
          >
            <Minus className="w-4 h-4" aria-hidden="true" />
          </button>

          <div className="flex-1">
            <label htmlFor="color-count-slider" className="sr-only">
              מספר צבעים בין 4 ל-12
            </label>
            <input
              id="color-count-slider"
              type="range"
              min={4}
              max={12}
              step={1}
              value={colorCount}
              onChange={(e) => onChangeColorCount(Number(e.target.value))}
              className="w-full accent-sky-600 cursor-pointer h-2"
            />
            <div className="flex justify-between text-[11px] text-slate-400 tabular-nums mt-1 px-0.5">
              <span>4</span>
              <span>6</span>
              <span>8</span>
              <span>10</span>
              <span>12</span>
            </div>
          </div>

          <button
            type="button"
            aria-label="הוסף מספר צבעים"
            onClick={() => onChangeColorCount(Math.min(12, colorCount + 1))}
            disabled={colorCount >= 12 || isProcessing}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Detail Level Segmented Control */}
        <div className="mt-5 pt-4 border-t border-slate-100">
          <p className="text-xs font-medium text-slate-600 mb-2">
            גודל אזורי הצביעה:
          </p>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
            {DETAIL_OPTIONS.map((opt) => {
              const active = detailLevel === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeDetailLevel(opt.value)}
                  className={`py-2 px-2 min-h-[40px] rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-500 mt-2">
            {DETAIL_OPTIONS.find((o) => o.value === detailLevel)?.hint}
          </p>
        </div>
      </div>

      {/* 3. PDF & PNG Export */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
        <h2 className="font-display text-base font-semibold text-slate-900 mb-3">
          3. הורדה והדפסה
        </h2>

        <label className="flex items-center gap-2.5 min-h-[40px] text-sm text-slate-700 cursor-pointer mb-3 select-none">
          <input
            type="checkbox"
            checked={includeSolutionInPdf}
            onChange={(e) => onToggleIncludeSolution(e.target.checked)}
            className="w-4 h-4 rounded accent-sky-600 cursor-pointer"
          />
          <span>צרף עמוד פתרון צבעוני (עמוד 2 ב-PDF)</span>
        </label>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onDownloadPdf}
            disabled={!hasResult || isProcessing || isExporting}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 active:scale-[0.99] disabled:opacity-50 text-white font-display text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isExporting ? 'מכין קובץ PDF...' : 'הורד דף צביעה (PDF)'}</span>
          </button>

          <button
            type="button"
            onClick={onDownloadPng}
            disabled={!hasResult || isProcessing || isExporting}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.99] disabled:opacity-50 text-slate-700 text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <FileImage className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>שמור כתמונה (PNG)</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
