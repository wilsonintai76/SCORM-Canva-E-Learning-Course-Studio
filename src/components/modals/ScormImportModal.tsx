import React, { useRef, useState } from 'react';
import { useCourseStore } from '../../store/courseStore';
import { readScormPackage, type ScormImportResult } from '../../services/scormImportService';
import { AlertTriangle, Check, FileArchive, Loader2, Upload, X } from 'lucide-react';

export const ScormImportModal: React.FC = () => {
  const { isScormImportOpen, closeScormImport, startNewCourse, course } = useCourseStore();
  const [isBusy, setIsBusy] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [result, setResult] = useState<ScormImportResult | null>(null);
  const [fileName, setFileName] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  if (!isScormImportOpen) return null;

  const reset = () => {
    setResult(null);
    setFileName('');
    setIsBusy(false);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setIsBusy(true);
    setResult(null);
    try {
      const parsed = await readScormPackage(file);
      setResult(parsed);
    } catch (error) {
      setResult({ ok: false, error: error instanceof Error ? error.message : String(error) });
    } finally {
      setIsBusy(false);
    }
  };

  const handleImport = () => {
    if (!result?.ok) return;
    startNewCourse(result.course, `Before SCORM import · ${course.title}`);
    reset();
    closeScormImport();
  };

  const close = () => {
    reset();
    closeScormImport();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="h-16 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between px-6 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-linear-to-tr from-amber-600 to-orange-500 flex items-center justify-center text-white shadow-md shadow-amber-500/20">
              <FileArchive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">Open a SCORM package</h3>
              <p className="text-[11px] text-slate-400">
                Reopen a package this app exported and keep editing it
              </p>
            </div>
          </div>
          <button
            onClick={close}
            title="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              void handleFile(e.dataTransfer.files?.[0]);
            }}
            onClick={() => inputRef.current?.click()}
            className={`rounded-xl border-2 border-dashed px-4 py-7 text-center cursor-pointer transition-colors ${
              isDragging
                ? 'border-amber-400 bg-amber-500/10'
                : 'border-slate-700 hover:border-slate-500 bg-slate-950/50'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".zip,application/zip"
              className="hidden"
              onChange={(e) => {
                void handleFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            {isBusy ? (
              <div className="flex items-center justify-center gap-2 text-[11px] text-slate-300">
                <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                Reading {fileName || 'package'}…
              </div>
            ) : (
              <>
                <Upload className="w-6 h-6 mx-auto text-amber-400 mb-1.5" />
                <p className="text-[11px] text-slate-300 font-medium">
                  Drop the .zip here, or click to choose a file
                </p>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  A package exported from this app — slides, images and narration come back editable
                </p>
              </>
            )}
          </div>

          {result && !result.ok && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{result.error}</span>
            </div>
          )}

          {result?.ok && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2">
              <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-200">
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                {result.course.title || 'Imported course'}
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  { label: 'Slides', value: result.stats.slides },
                  { label: 'Elements', value: result.stats.nodes },
                  { label: 'Media restored', value: result.stats.mediaRestored },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-lg bg-slate-900 border border-slate-800 py-1.5">
                    <div className="text-sm font-bold text-slate-100">{stat.value}</div>
                    <div className="text-[9px] uppercase tracking-wider text-slate-500">{stat.label}</div>
                  </div>
                ))}
              </div>
              {result.stats.narrationRestored > 0 && (
                <p className="text-[10px] text-slate-400">
                  Narration recovered for {result.stats.narrationRestored} slide
                  {result.stats.narrationRestored === 1 ? '' : 's'}.
                </p>
              )}
              {result.warnings.length > 0 && (
                <div className="space-y-0.5 max-h-24 overflow-y-auto">
                  {result.warnings.map((warning, index) => (
                    <p key={index} className="text-[10px] text-amber-300">
                      {warning}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          <p className="text-[10px] text-slate-500">
            Importing replaces the course you have open — “{course.title}” is saved to Version History first,
            so nothing is lost.
          </p>
        </div>

        <div className="h-16 bg-slate-950/80 border-t border-slate-800 flex items-center justify-between px-6 gap-3 shrink-0">
          <span className="text-[11px] text-slate-400">
            {result?.ok ? 'Ready to import' : 'Waiting for a package'}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={close}
              className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleImport}
              disabled={!result?.ok}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                result?.ok
                  ? 'bg-linear-to-r from-amber-600 to-orange-500 text-white hover:from-amber-500 hover:to-orange-400 cursor-pointer'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              <FileArchive className="w-3.5 h-3.5" /> Import package
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
