import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  CheckCircle2,
  Eraser,
  Eye,
  Hand,
  Lightbulb,
  Paintbrush,
  RotateCcw,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {PaintByNumbersResult} from '../utils/paintByNumbers';
import {renderColoringDrawing} from '../utils/worksheetRenderer';
import {TopColorLegend} from './TopColorLegend';
import {WorkspaceMode} from './Header';

type SheetPreviewType = 'numbered' | 'solution' | 'original';
type InteractiveRule = 'guided' | 'free';
type InteractiveTool = 'brush' | 'eraser' | 'pan';

interface WorksheetStageProps {
  result: PaintByNumbersResult | null;
  originalSrc: string | null;
  isProcessing: boolean;
  workspaceMode: WorkspaceMode;
  onChangeWorkspaceMode: (mode: WorkspaceMode) => void;
  onTriggerUpload: () => void;
}

export function WorksheetStage({
  result,
  originalSrc,
  isProcessing,
  workspaceMode,
  onChangeWorkspaceMode,
  onTriggerUpload,
}: WorksheetStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  // Worksheet preview sub-mode
  const [previewType, setPreviewType] = useState<SheetPreviewType>('numbered');

  // Interactive coloring state
  const [interactiveRule, setInteractiveRule] = useState<InteractiveRule>('guided');
  const [tool, setTool] = useState<InteractiveTool>('brush');
  const [activeColorNumber, setActiveColorNumber] = useState<number>(1);
  const [filledRegions, setFilledRegions] = useState<Map<number, number>>(new Map());
  const [history, setHistory] = useState<Array<Map<number, number>>>([]);
  const [hintActive, setHintActive] = useState(false);
  const [hoveredRegionId, setHoveredRegionId] = useState<number | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  // Zoom & Pan for detailed regions on desktop & mobile
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({x: 0, y: 0});
  const isPointerDownRef = useRef(false);
  const lastPanPosRef = useRef<{x: number; y: number} | null>(null);

  // Reset interactive progress when a new image / color count / detail level is generated
  useEffect(() => {
    setFilledRegions(new Map());
    setHistory([]);
    setActiveColorNumber(1);
    setHintActive(false);
    setFeedbackNotice(null);
    setZoom(1);
    setPan({x: 0, y: 0});
    setTool('brush');
  }, [result]);

  // Clear temporary feedback notice after 2.6 seconds
  useEffect(() => {
    if (!feedbackNotice) return;
    const timer = window.setTimeout(() => setFeedbackNotice(null), 2600);
    return () => window.clearTimeout(timer);
  }, [feedbackNotice]);

  // Compute completion stats
  const {completedCount, totalRegions, progressPct, completedColorNumbers} = useMemo(() => {
    if (!result) {
      return {
        completedCount: 0,
        totalRegions: 0,
        progressPct: 0,
        completedColorNumbers: new Set<number>(),
      };
    }

    const total = result.regions.length;
    const filled = filledRegions.size;
    const pct = total > 0 ? Math.round((filled / total) * 100) : 0;

    // Check which color numbers have all their target regions filled
    const remainingByColor = new Map<number, number>();
    for (const reg of result.regions) {
      if (!filledRegions.has(reg.id)) {
        remainingByColor.set(reg.colorNumber, (remainingByColor.get(reg.colorNumber) || 0) + 1);
      }
    }
    const doneSet = new Set<number>();
    for (const c of result.palette) {
      if (!remainingByColor.has(c.number)) {
        doneSet.add(c.number);
      }
    }

    return {
      completedCount: filled,
      totalRegions: total,
      progressPct: pct,
      completedColorNumbers: doneSet,
    };
  }, [result, filledRegions]);

  // Render drawing canvas whenever result, mode, fills, hint, or hover changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !result) return;

    if (workspaceMode === 'worksheet') {
      if (previewType === 'original') return;
      renderColoringDrawing(canvas, result, {
        scale: 2,
        showAllColors: previewType === 'solution',
      });
    } else {
      renderColoringDrawing(canvas, result, {
        scale: 2,
        filledRegions,
        highlightColorNumber: hintActive ? activeColorNumber : null,
        hoveredRegionId: tool !== 'pan' ? hoveredRegionId : null,
      });
    }
  }, [
    result,
    workspaceMode,
    previewType,
    filledRegions,
    hintActive,
    activeColorNumber,
    hoveredRegionId,
    tool,
  ]);

  const getRegionAtPointer = (clientX: number, clientY: number): number | null => {
    const canvas = canvasRef.current;
    if (!canvas || !result) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;

    const normX = (clientX - rect.left) / rect.width;
    const normY = (clientY - rect.top) / rect.height;
    if (normX < 0 || normX >= 1 || normY < 0 || normY >= 1) return null;

    const px = Math.min(result.width - 1, Math.max(0, Math.floor(normX * result.width)));
    const py = Math.min(result.height - 1, Math.max(0, Math.floor(normY * result.height)));
    return result.regionMap[py * result.width + px];
  };

  const applyPaintAtRegion = (regionId: number, isInitialTap: boolean) => {
    if (!result) return;
    const region = result.regions[regionId];
    if (!region) return;

    if (tool === 'eraser') {
      if (!filledRegions.has(regionId)) return;
      setHistory((prev) => [...prev.slice(-24), new Map(filledRegions)]);
      setFilledRegions((prev) => {
        const next = new Map(prev);
        next.delete(regionId);
        return next;
      });
      return;
    }

    if (interactiveRule === 'guided' && region.colorNumber !== activeColorNumber) {
      if (isInitialTap) {
        const targetColor = result.palette.find((c) => c.number === region.colorNumber);
        setFeedbackNotice(
          `אזור זה מסומן במספר ${region.colorNumber}${targetColor ? ` (${targetColor.name})` : ''}`
        );
      }
      return;
    }

    if (filledRegions.get(regionId) === activeColorNumber) return;

    setHistory((prev) => [...prev.slice(-24), new Map(filledRegions)]);
    setFilledRegions((prev) => {
      const next = new Map(prev);
      next.set(regionId, activeColorNumber);
      return next;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (workspaceMode !== 'interactive' || !result) return;
    isPointerDownRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);

    if (tool === 'pan') {
      lastPanPosRef.current = {x: e.clientX, y: e.clientY};
      return;
    }

    const regionId = getRegionAtPointer(e.clientX, e.clientY);
    if (regionId !== null) {
      applyPaintAtRegion(regionId, true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (workspaceMode !== 'interactive' || !result) return;

    if (tool === 'pan' && isPointerDownRef.current && lastPanPosRef.current) {
      const dx = e.clientX - lastPanPosRef.current.x;
      const dy = e.clientY - lastPanPosRef.current.y;
      lastPanPosRef.current = {x: e.clientX, y: e.clientY};
      setPan((prev) => ({x: prev.x + dx, y: prev.y + dy}));
      return;
    }

    const regionId = getRegionAtPointer(e.clientX, e.clientY);
    setHoveredRegionId(regionId);

    if (isPointerDownRef.current && regionId !== null && tool !== 'pan') {
      applyPaintAtRegion(regionId, false);
    }
  };

  const handlePointerUp = () => {
    isPointerDownRef.current = false;
    lastPanPosRef.current = null;
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setFilledRegions(previous);
  };

  const handleResetCanvas = () => {
    if (filledRegions.size === 0) return;
    setHistory((prev) => [...prev.slice(-24), new Map(filledRegions)]);
    setFilledRegions(new Map());
    setFeedbackNotice('הציור אופס לצביעה מחדש');
  };

  const handleZoom = (delta: number) => {
    setZoom((prev) => {
      const next = Math.max(1, Math.min(3, Number((prev + delta).toFixed(2))));
      if (next === 1) {
        setPan({x: 0, y: 0});
        if (tool === 'pan') setTool('brush');
      }
      return next;
    });
  };

  if (!result && !isProcessing) {
    return (
      <div className="flex-1 bg-white border border-slate-200 rounded-2xl p-8 flex flex-col items-center justify-center text-center min-h-[460px]">
        <h2 className="font-display text-xl font-bold text-slate-900 mb-2">
          בחרו תמונה כדי ליצור דף צביעה
        </h2>
        <p className="text-sm text-slate-600 max-w-md mb-6">
          העלו תמונה מהמחשב או מהטלפון, או בחרו אחד מציורי הדוגמה מימין. האפליקציה תחלק את התמונה לאזורי צבע ממוספרים עם מקרא עליון.
        </p>
        <button
          type="button"
          onClick={onTriggerUpload}
          className="px-5 py-2.5 min-h-[44px] rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-display text-sm font-semibold cursor-pointer"
        >
          בחירת תמונה
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 min-w-0 space-y-4">
      {/* Stage Top Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        {/* Main Mode Switch: Worksheet vs Interactive */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => onChangeWorkspaceMode('worksheet')}
            className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
              workspaceMode === 'worksheet'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            דף צביעה ומקרא
          </button>
          <button
            type="button"
            onClick={() => onChangeWorkspaceMode('interactive')}
            className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
              workspaceMode === 'interactive'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            צביעה אינטראקטיבית
          </button>
        </div>

        {/* Sub-controls depending on mode */}
        {workspaceMode === 'worksheet' ? (
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setPreviewType('numbered')}
              className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                previewType === 'numbered'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              דף ממוספר
            </button>
            <button
              type="button"
              onClick={() => setPreviewType('solution')}
              className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                previewType === 'solution'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              פתרון צבעוני
            </button>
            <button
              type="button"
              onClick={() => setPreviewType('original')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                previewType === 'original'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>תמונת מקור</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {/* Guided vs Free Rule */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setInteractiveRule('guided')}
                className={`px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                  interactiveRule === 'guided'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                לפי מספר
              </button>
              <button
                type="button"
                onClick={() => {
                  setInteractiveRule('free');
                  setHintActive(false);
                }}
                className={`px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                  interactiveRule === 'free'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                חופשי
              </button>
            </div>

            {/* Interactive Tool Actions */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                title="מכחול"
                aria-label="מכחול צביעה"
                onClick={() => setTool('brush')}
                className={`min-h-[40px] min-w-[40px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  tool === 'brush'
                    ? 'bg-sky-50 border-sky-600 text-sky-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Paintbrush className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">צבע</span>
              </button>

              <button
                type="button"
                title="מחק אזור"
                aria-label="מחק אזור"
                onClick={() => setTool('eraser')}
                className={`min-h-[40px] min-w-[40px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  tool === 'eraser'
                    ? 'bg-sky-50 border-sky-600 text-sky-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Eraser className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">מחק</span>
              </button>

              {zoom > 1 && (
                <button
                  type="button"
                  title="הזזת תצוגה"
                  aria-label="הזזת תצוגה"
                  onClick={() => setTool('pan')}
                  className={`min-h-[40px] min-w-[40px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    tool === 'pan'
                      ? 'bg-sky-50 border-sky-600 text-sky-800'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Hand className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden sm:inline">הזזה</span>
                </button>
              )}

              <button
                type="button"
                title="רמז — הדגש אזורים של הצבע הנבחר"
                aria-label="רמז"
                onClick={() => setHintActive((v) => !v)}
                className={`min-h-[40px] min-w-[40px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  hintActive
                    ? 'bg-amber-50 border-amber-500 text-amber-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Lightbulb className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">רמז</span>
              </button>

              <button
                type="button"
                title="בטל פעולה אחרונה"
                aria-label="בטל"
                onClick={handleUndo}
                disabled={history.length === 0}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer transition-colors"
              >
                <Undo2 className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                title="אפס צביעה"
                aria-label="אפס צביעה"
                onClick={handleResetCanvas}
                disabled={filledRegions.size === 0}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Printable / Interactive Worksheet Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        {/* Progress bar & inline feedback when in interactive mode */}
        {workspaceMode === 'interactive' && result && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="flex items-center gap-2 text-slate-700 tabular-nums">
                {progressPct === 100 ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>כל הכבוד! סיימתם לצבוע את כל הציור</span>
                  </span>
                ) : (
                  <span>
                    נצבעו <strong className="font-semibold text-slate-900">{completedCount}</strong> מתוך{' '}
                    <strong className="font-semibold text-slate-900">{totalRegions}</strong> אזורים ({progressPct}%)
                  </span>
                )}
              </div>

              {/* Zoom controls */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="הקטן תצוגה"
                  onClick={() => handleZoom(-0.5)}
                  disabled={zoom <= 1}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ZoomOut className="w-4 h-4" aria-hidden="true" />
                </button>
                <span className="text-xs font-medium text-slate-600 w-11 text-center tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  aria-label="הגדל תצוגה"
                  onClick={() => handleZoom(0.5)}
                  disabled={zoom >= 3}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  progressPct === 100 ? 'bg-emerald-600' : 'bg-sky-600'
                }`}
                style={{width: `${progressPct}%`}}
              />
            </div>

            {feedbackNotice && (
              <div
                role="status"
                className="text-xs sm:text-sm font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg px-3 py-2"
              >
                {feedbackNotice}
              </div>
            )}
          </div>
        )}

        {/* TOP LEGEND AT THE TOP OF THE WORKSHEET */}
        {result && (workspaceMode === 'interactive' || previewType !== 'original') && (
          <TopColorLegend
            palette={result.palette}
            interactive={workspaceMode === 'interactive'}
            activeColorNumber={activeColorNumber}
            onSelectColor={(num) => {
              setActiveColorNumber(num);
              if (tool === 'eraser' || tool === 'pan') {
                setTool('brush');
              }
            }}
            completedColorNumbers={workspaceMode === 'interactive' ? completedColorNumbers : undefined}
          />
        )}

        {/* Drawing / Image Viewport */}
        <div
          ref={viewportRef}
          className="relative w-full bg-white border border-slate-300 rounded-xl overflow-hidden flex items-center justify-center"
        >
          {isProcessing ? (
            <div className="py-24 px-6 text-center space-y-2">
              <div className="w-8 h-8 border-3 border-sky-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="font-display text-sm font-semibold text-slate-800">
                מנתח אזורי צבע וממקם מספרים...
              </p>
              <p className="text-xs text-slate-500">
                הפעולה מתבצעת בדפדפן ונמשכת שניות ספורות
              </p>
            </div>
          ) : workspaceMode === 'worksheet' && previewType === 'original' && originalSrc ? (
            <img
              src={originalSrc}
              alt="התמונה המקורית"
              referrerPolicy="no-referrer"
              className="w-full max-h-[68vh] object-contain block"
            />
          ) : (
            <div
              className="w-full flex items-center justify-center overflow-hidden"
              style={{
                cursor:
                  workspaceMode === 'interactive'
                    ? tool === 'pan'
                      ? 'grab'
                      : tool === 'eraser'
                        ? 'cell'
                        : 'crosshair'
                    : 'default',
              }}
            >
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onPointerLeave={() => {
                  setHoveredRegionId(null);
                  handlePointerUp();
                }}
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                  transformOrigin: 'center center',
                  touchAction: workspaceMode === 'interactive' ? 'none' : 'auto',
                }}
                className="w-full h-auto max-h-[68vh] object-contain block transition-transform duration-100 select-none"
              />
            </div>
          )}
        </div>

        {/* Metadata line (Zero-Pill Rule: clean unboxed text with separators) */}
        {result && !isProcessing && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1">
            <div className="flex items-center gap-2 tabular-nums">
              <span>{result.palette.length} צבעים</span>
              <span aria-hidden="true">·</span>
              <span>{result.regions.length} אזורים</span>
              <span aria-hidden="true">·</span>
              <span>
                {result.width}×{result.height} פיקסלים
              </span>
            </div>
            <span>
              {workspaceMode === 'interactive'
                ? 'לחצו או גררו על אזור לצביעה'
                : 'המקרא מופיע בראש הדף גם בקובץ ה-PDF'}
            </span>
          </div>
        )}
      </div>

      {/* Mobile Thumb-Zone Color Palette Bar (only shown in Interactive Mode on smaller screens) */}
      {workspaceMode === 'interactive' && result && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 py-2">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {result.palette.map((color) => {
              const isSelected = tool !== 'eraser' && activeColorNumber === color.number;
              const isDone = completedColorNumbers.has(color.number);
              return (
                <button
                  key={color.number}
                  type="button"
                  onClick={() => {
                    setActiveColorNumber(color.number);
                    if (tool === 'eraser' || tool === 'pan') setTool('brush');
                  }}
                  aria-label={`צבע ${color.number}: ${color.name}`}
                  className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl border-2 font-display text-sm font-bold tabular-nums flex items-center justify-center shrink-0 transition-transform cursor-pointer ${
                    isSelected
                      ? 'border-sky-600 scale-105 ring-2 ring-sky-600/30'
                      : isDone
                        ? 'border-slate-300 opacity-50'
                        : 'border-slate-700/60'
                  }`}
                  style={{
                    backgroundColor: color.hex,
                    color: color.textColor,
                  }}
                >
                  {color.number}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
