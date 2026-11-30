import React, { useEffect, useRef, useState } from 'react';
import { useCourseStore } from '../../store/courseStore';
import { generateStandalonePlayerHtml } from '../../packager/playerTemplate';
import { hydrateManifest } from '../../media/mediaStore';
import { globalMockLms } from '../../scorm/mockLms';
import { Loader2, RotateCcw, X } from 'lucide-react';

/**
 * Runs the exact HTML that ships in the SCORM package, so the preview cannot drift from the
 * real player. The LMS is the in-app mock, exposed as `window.API` for the iframe to discover,
 * which also feeds the SCORM debugger.
 */
export const ScormPreviewModal: React.FC = () => {
  const { isPreviewOpen, setIsPreviewOpen, course } = useCourseStore();
  const [html, setHtml] = useState('');
  const [isBuilding, setIsBuilding] = useState(false);
  const [runId, setRunId] = useState(0);
  const buildToken = useRef(0);

  useEffect(() => {
    if (!isPreviewOpen) {
      setHtml('');
      return;
    }

    const token = buildToken.current + 1;
    buildToken.current = token;
    setIsBuilding(true);

    void (async () => {
      const hydrated = await hydrateManifest(course);
      if (buildToken.current !== token) return;
      setHtml(generateStandalonePlayerHtml(hydrated));
      setIsBuilding(false);
    })();
  }, [isPreviewOpen, course, runId]);

  useEffect(() => {
    if (!isPreviewOpen) return;

    const host = window as unknown as { API?: unknown };
    const previous = host.API;
    globalMockLms.reset();
    globalMockLms.clearLogs();
    host.API = globalMockLms;

    return () => {
      if (host.API === globalMockLms) delete host.API;
      if (previous !== undefined) host.API = previous;
    };
  }, [isPreviewOpen, runId]);

  if (!isPreviewOpen) return null;

  const restart = () => setRunId((value) => value + 1);

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col animate-in fade-in duration-150">
      <div className="h-12 bg-slate-950 border-b border-slate-800 flex items-center justify-between px-4 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            SCORM Preview
          </span>
          <span className="text-[11px] text-slate-500 truncate">
            {course.title} · {course.pages.length} slide{course.pages.length === 1 ? '' : 's'} · runs the
            packaged player
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={restart}
            title="Restart the attempt"
            className="px-2.5 py-1 rounded-lg border border-slate-700 text-[11px] font-medium text-slate-300 hover:bg-slate-800 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Restart attempt
          </button>
          <button
            onClick={() => setIsPreviewOpen(false)}
            title="Close preview"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 relative overflow-hidden">
        {isBuilding && (
          <div className="absolute inset-0 flex items-center justify-center gap-2 text-[12px] text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin" /> Building the package view…
          </div>
        )}
        {html && (
          <iframe
            key={runId}
            title="SCORM course preview"
            srcDoc={html}
            className="w-full h-full border-0 bg-white"
            sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-modals"
          />
        )}
      </div>
    </div>
  );
};
