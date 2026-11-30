import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useCourseStore } from '../../store/courseStore';
import { addMediaBlob } from '../../media/mediaStore';
import { buildPdfSlidePages, PdfSlideFit, PdfSlideImage } from '../../services/pdfSlideMapper';
import {
  DEFAULT_PDF_RENDER_WIDTH,
  MAX_PDF_IMPORT_PAGES,
  RenderedPdfPage,
  renderPdfPages,
} from '../../services/pdfImportService';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  Replace,
  X,
} from 'lucide-react';

interface PreviewPage extends RenderedPdfPage {
  url: string;
}

type Phase = 'idle' | 'rendering' | 'ready' | 'importing' | 'error';

const WIDTH_OPTIONS = [1440, 1920, 2560];

export const PdfImportModal: React.FC = () => {
  const {
    isPdfImportOpen,
    setIsPdfImportOpen,
    consumePendingPdfImportFile,
    importSlides,
    course,
  } = useCourseStore();

  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PreviewPage[]>([]);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [renderWidth, setRenderWidth] = useState(DEFAULT_PDF_RENDER_WIDTH);
  const [fit, setFit] = useState<PdfSlideFit>('fit');
  const [mode, setMode] = useState<'append' | 'replace'>('append');
  const [includeNotes, setIncludeNotes] = useState(true);
  const [truncated, setTruncated] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const renderToken = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const previewUrls = useRef<string[]>([]);

  const releasePreviews = useCallback(() => {
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrls.current = [];
  }, []);

  const reset = useCallback(() => {
    renderToken.current += 1;
    releasePreviews();
    setFile(null);
    setPages([]);
    setPhase('idle');
    setError(null);
    setProgress({ done: 0, total: 0 });
    setTruncated(false);
  }, [releasePreviews]);

  const renderFile = useCallback(
    async (pdfFile: File, width: number) => {
      const token = ++renderToken.current;
      releasePreviews();
      setPhase('rendering');
      setError(null);
      setPages([]);
      setProgress({ done: 0, total: 0 });

      try {
        const data = await pdfFile.arrayBuffer();
        const result = await renderPdfPages(data, {
          targetWidth: width,
          onProgress: (done, total) => {
            if (token === renderToken.current) setProgress({ done, total });
          },
        });
        if (token !== renderToken.current) return;

        const previews = result.pages.map((page) => {
          const url = URL.createObjectURL(page.blob);
          previewUrls.current.push(url);
          return { ...page, url };
        });
        setPages(previews);
        setTruncated(result.truncated);
        setPhase(previews.length > 0 ? 'ready' : 'error');
        if (previews.length === 0) setError('This PDF has no pages to import.');
      } catch (err) {
        if (token !== renderToken.current) return;
        console.error('Failed to render PDF:', err);
        setError(
          err instanceof Error && err.message
            ? `Could not read this PDF: ${err.message}`
            : 'Could not read this PDF. It may be encrypted or corrupted.'
        );
        setPhase('error');
      }
    },
    [releasePreviews]
  );

  // Pick up a file dropped on the canvas, or start clean.
  const openActions = useRef({ consumePendingPdfImportFile, renderFile, reset });
  openActions.current = { consumePendingPdfImportFile, renderFile, reset };

  useEffect(() => {
    if (!isPdfImportOpen) return;
    const actions = openActions.current;
    const pending = actions.consumePendingPdfImportFile();
    actions.reset();
    if (pending) {
      setFile(pending);
      void actions.renderFile(pending, DEFAULT_PDF_RENDER_WIDTH);
    }
  }, [isPdfImportOpen]);

  useEffect(() => {
    if (!isPdfImportOpen) releasePreviews();
  }, [isPdfImportOpen, releasePreviews]);

  const acceptFile = (candidate: File | null | undefined) => {
    if (!candidate) return;
    const isPdf = candidate.type === 'application/pdf' || /\.pdf$/i.test(candidate.name);
    if (!isPdf) {
      setError('Only PDF files can be imported. Export your deck or worksheet to PDF first.');
      setPhase('error');
      return;
    }
    setFile(candidate);
    setMode('append');
    void renderFile(candidate, renderWidth);
  };

  const handleWidthChange = (width: number) => {
    setRenderWidth(width);
    if (file && phase !== 'rendering' && phase !== 'importing') {
      void renderFile(file, width);
    }
  };

  const handleImport = async () => {
    if (pages.length === 0) return;
    setPhase('importing');
    setError(null);
    try {
      const images: PdfSlideImage[] = [];
      for (const page of pages) {
        const media = await addMediaBlob(page.blob);
        images.push({
          pageNumber: page.pageNumber,
          url: media.url,
          width: page.width,
          height: page.height,
          title: page.title,
          notes: includeNotes ? page.notes : undefined,
        });
      }
      const slides = buildPdfSlidePages(images, {
        canvasWidth: course.canvasWidth,
        canvasHeight: course.canvasHeight,
        fit,
      });
      importSlides(slides, mode);
      setIsPdfImportOpen(false);
    } catch (err) {
      console.error('Failed to import PDF slides:', err);
      setError('Import failed while saving the slide images.');
      setPhase('error');
    }
  };

  if (!isPdfImportOpen) return null;

  const isBusy = phase === 'rendering' || phase === 'importing';
  const textPageCount = pages.filter((page) => (page.notes || '').trim().length > 0).length;
  const notesPreview = pages
    .find((page) => (page.notes || '').trim().length > 0)
    ?.notes.slice(0, 320);
  const progressPercent =
    progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
  const replaceWarning = mode === 'replace' ? course.pages.length : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFile(false);
        acceptFile(e.dataTransfer.files?.[0]);
      }}
    >
      <div className="w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="h-16 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between px-6 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-linear-to-tr from-rose-600 to-orange-500 flex items-center justify-center text-white shadow-md shadow-rose-500/20">
              <FileUp className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">Import PDF as slides</h3>
              <p className="text-[11px] text-slate-400">
                Each PDF page becomes one slide image, bundled into the SCORM package
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsPdfImportOpen(false)}
            title="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              acceptFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={isBusy}
            className={`w-full rounded-xl border-2 border-dashed px-4 py-6 flex flex-col items-center gap-2 transition-colors cursor-pointer ${
              isDraggingFile
                ? 'border-rose-400 bg-rose-500/10'
                : 'border-slate-700 hover:border-rose-500/60 hover:bg-slate-800/40'
            } ${isBusy ? 'opacity-60 cursor-not-allowed' : ''}`}
          >
            <FileText className="w-7 h-7 text-rose-400" />
            <span className="text-xs font-semibold text-slate-200">
              {file ? file.name : 'Choose a PDF, or drag one here'}
            </span>
            <span className="text-[11px] text-slate-400">
              Text is flattened into an image per page — everything stays inside your course package
            </span>
          </button>

          {file && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-slate-400">
              <label className="flex items-center gap-2">
                <span className="font-medium text-slate-300">Image quality</span>
                <select
                  value={renderWidth}
                  disabled={isBusy}
                  onChange={(e) => handleWidthChange(Number(e.target.value))}
                  className="bg-slate-800 border border-slate-700 rounded-md px-2 py-1 text-[11px] text-slate-200 outline-none cursor-pointer"
                >
                  {WIDTH_OPTIONS.map((width) => (
                    <option key={width} value={width}>
                      {width}px
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-2">
                <span className="font-medium text-slate-300">Page fit</span>
                <select
                  value={fit}
                  onChange={(e) => setFit(e.target.value as PdfSlideFit)}
                  className="bg-slate-800 border border-slate-700 rounded-md px-2 py-1 text-[11px] text-slate-200 outline-none cursor-pointer"
                >
                  <option value="fit">Fit inside slide (letterbox)</option>
                  <option value="fill">Fill slide (crop edges)</option>
                </select>
              </label>

              <label className="flex items-center gap-2">
                <span className="font-medium text-slate-300">Destination</span>
                <select
                  value={mode}
                  disabled={isBusy}
                  onChange={(e) => setMode(e.target.value as 'append' | 'replace')}
                  className="bg-slate-800 border border-slate-700 rounded-md px-2 py-1 text-[11px] text-slate-200 outline-none cursor-pointer"
                >
                  <option value="append">Add after current slides</option>
                  <option value="replace">Replace all slides</option>
                </select>
              </label>
            </div>
          )}

          {pages.length > 0 && (
            <div className="rounded-lg border border-slate-700/80 bg-slate-950/50 px-3 py-2 space-y-1.5">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeNotes}
                  onChange={(e) => setIncludeNotes(e.target.checked)}
                  disabled={textPageCount === 0}
                  className="mt-0.5 accent-rose-500 cursor-pointer disabled:opacity-40"
                />
                <span className="text-[11px] text-slate-200">
                  Copy the page text into speaker notes
                  <span className="block text-[10px] text-slate-500">
                    {textPageCount === 0
                      ? 'This PDF has no text layer (scanned pages) — only the pictures can be imported.'
                      : `Text found on ${textPageCount} of ${pages.length} page${
                          pages.length === 1 ? '' : 's'
                        }. Keeps the picture, adds an editable script for the trainer.`}
                  </span>
                </span>
              </label>
              {includeNotes && textPageCount > 0 && notesPreview && (
                <pre className="wrap-break-word whitespace-pre-wrap max-h-24 overflow-y-auto border-t border-slate-800 pt-1.5 text-[10px] leading-relaxed text-slate-400 font-sans">
                  {notesPreview}
                </pre>
              )}
            </div>
          )}

          {phase === 'rendering' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span className="flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" />
                  Rendering pages… {progress.done}/{progress.total || '?'}
                </span>
                <span className="tabular-nums text-slate-400">{progressPercent}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-linear-to-r from-rose-500 to-orange-400 transition-all"
                  style={{ width: `${Math.max(4, progressPercent)}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {truncated && (
            <div className="flex items-start gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Only the first {MAX_PDF_IMPORT_PAGES} pages are imported. Split the PDF to import the rest.
              </span>
            </div>
          )}

          {pages.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-200">
                  {pages.length} slide{pages.length === 1 ? '' : 's'} ready
                </span>
                <span className="flex items-center gap-1 text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Rendered
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 max-h-64 overflow-y-auto p-0.5">
                {pages.map((page) => (
                  <div
                    key={page.pageNumber}
                    className="rounded-lg border border-slate-700/80 bg-slate-950/60 overflow-hidden"
                    title={`Page ${page.pageNumber}: ${page.title}`}
                  >
                    <img
                      src={page.url}
                      alt={page.title}
                      className="w-full aspect-video object-contain bg-white"
                    />
                    <div className="px-1.5 py-1 text-[10px] text-slate-400 truncate">
                      {page.pageNumber}. {page.title}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="h-16 bg-slate-950/80 border-t border-slate-800 flex items-center justify-between px-6 gap-3 shrink-0">
          <div className="text-[11px] text-slate-400 min-w-0">
            {replaceWarning > 0 ? (
              <span className="flex items-center gap-1.5 text-amber-300">
                <Replace className="w-3.5 h-3.5 shrink-0" />
                Replaces {replaceWarning} existing slide{replaceWarning === 1 ? '' : 's'} (undoable)
              </span>
            ) : (
              <span>
                Imported images are copied into the course media store and packaged for offline LMS play.
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setIsPdfImportOpen(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={() => void handleImport()}
              disabled={pages.length === 0 || isBusy}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                pages.length === 0 || isBusy
                  ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  : 'bg-linear-to-r from-rose-600 to-orange-500 text-white hover:from-rose-500 hover:to-orange-400 cursor-pointer'
              }`}
            >
              {phase === 'importing' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Importing…
                </>
              ) : (
                <>
                  <FileUp className="w-3.5 h-3.5" /> Import {pages.length || ''} slide
                  {pages.length === 1 ? '' : 's'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
