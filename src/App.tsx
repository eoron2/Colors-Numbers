import {useEffect, useRef, useState} from 'react';
import {ControlDeck} from './components/ControlDeck';
import {Header, WorkspaceMode} from './components/Header';
import {WorksheetStage} from './components/WorksheetStage';
import {SAMPLE_IMAGES, SampleImageItem} from './data/sampleImages';
import {
  DetailLevel,
  generatePaintByNumbers,
  loadImageFromSrc,
  PaintByNumbersResult,
} from './utils/paintByNumbers';
import {exportWorksheetToPdf, exportWorksheetToPng} from './utils/worksheetRenderer';

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const [activeImageId, setActiveImageId] = useState<string | null>(SAMPLE_IMAGES[0].id);
  const [originalSrc, setOriginalSrc] = useState<string | null>(SAMPLE_IMAGES[0].src);
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [colorCount, setColorCount] = useState<number>(SAMPLE_IMAGES[0].recommendedColors);
  const [detailLevel, setDetailLevel] = useState<DetailLevel>('balanced');

  const [result, setResult] = useState<PaintByNumbersResult | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(true);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('worksheet');
  const [includeSolutionInPdf, setIncludeSolutionInPdf] = useState<boolean>(false);

  // Load image whenever originalSrc changes
  useEffect(() => {
    if (!originalSrc) return;
    let cancelled = false;
    setLoadedImage(null);
    setIsProcessing(true);
    setErrorMessage(null);

    loadImageFromSrc(originalSrc)
      .then((img) => {
        if (cancelled) return;
        setLoadedImage(img);
      })
      .catch((err) => {
        if (cancelled) return;
        setIsProcessing(false);
        setErrorMessage(
          err instanceof Error ? err.message : 'לא ניתן לטעון את התמונה'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [originalSrc]);

  // Process loaded image whenever image, colorCount, or detailLevel changes
  useEffect(() => {
    if (!loadedImage) return;
    setIsProcessing(true);
    setErrorMessage(null);

    const timer = window.setTimeout(() => {
      try {
        const generated = generatePaintByNumbers(loadedImage, colorCount, detailLevel);
        setResult(generated);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'אירעה שגיאה בעיבוד התמונה'
        );
      } finally {
        setIsProcessing(false);
      }
    }, 80);

    return () => window.clearTimeout(timer);
  }, [loadedImage, colorCount, detailLevel]);

  // Cleanup object URL on unmount
  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const handleFileSelected = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMessage('אנא בחרו קובץ תמונה תקין (JPG, PNG, WebP)');
      return;
    }

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }

    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setActiveImageId(null);
    setOriginalSrc(url);
  };

  const handleSelectSample = (sample: SampleImageItem) => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setActiveImageId(sample.id);
    setColorCount(sample.recommendedColors);
    setOriginalSrc(sample.src);
  };

  const handleDownloadPdf = async () => {
    if (!result || isExporting) return;
    setIsExporting(true);
    setErrorMessage(null);
    try {
      await exportWorksheetToPdf(result, {
        includeSolutionPage: includeSolutionInPdf,
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'שגיאה ביצירת קובץ ה-PDF'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadPng = async () => {
    if (!result || isExporting) return;
    setIsExporting(true);
    setErrorMessage(null);
    try {
      await exportWorksheetToPng(result);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'שגיאה בשמירת התמונה'
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <Header
        hasResult={Boolean(result)}
        workspaceMode={workspaceMode}
        onSelectMode={setWorkspaceMode}
        onTriggerUpload={() => fileInputRef.current?.click()}
        onDownloadPdf={handleDownloadPdf}
        isExporting={isExporting}
      />

      <main
        className={`flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5 sm:pt-7 ${
          workspaceMode === 'interactive' ? 'pb-24 lg:pb-10' : 'pb-10'
        }`}
      >
        {/* Clean Page Intro Header */}
        <div className="mb-5 sm:mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
              הפיכת תמונה לדף צביעה לפי מספרים
            </h1>
            <p className="text-sm sm:text-base text-slate-600 mt-1">
              בחרו תמונה, קבעו בין 4 ל-12 צבעים, הורידו PDF להדפסה או צבעו ישירות על המסך.
            </p>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-5 flex items-center justify-between gap-3 bg-red-50 border border-red-200 text-red-900 rounded-xl px-4 py-3 text-sm"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-xs font-semibold underline shrink-0 cursor-pointer"
            >
              סגור
            </button>
          </div>
        )}

        {/* Two-Zone Studio Layout */}
        <div className="flex flex-col lg:flex-row items-start gap-6">
          <ControlDeck
            colorCount={colorCount}
            onChangeColorCount={setColorCount}
            detailLevel={detailLevel}
            onChangeDetailLevel={setDetailLevel}
            onFileSelected={handleFileSelected}
            onSelectSample={handleSelectSample}
            activeImageId={activeImageId}
            includeSolutionInPdf={includeSolutionInPdf}
            onToggleIncludeSolution={setIncludeSolutionInPdf}
            onDownloadPdf={handleDownloadPdf}
            onDownloadPng={handleDownloadPng}
            hasResult={Boolean(result)}
            isProcessing={isProcessing}
            isExporting={isExporting}
            fileInputRef={fileInputRef}
          />

          <WorksheetStage
            result={result}
            originalSrc={originalSrc}
            isProcessing={isProcessing}
            workspaceMode={workspaceMode}
            onChangeWorkspaceMode={setWorkspaceMode}
            onTriggerUpload={() => fileInputRef.current?.click()}
          />
        </div>
      </main>
    </div>
  );
}
