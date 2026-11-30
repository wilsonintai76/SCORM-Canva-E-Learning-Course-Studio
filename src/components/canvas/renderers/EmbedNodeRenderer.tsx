import React from 'react';
import { EmbedNode } from '../../../types/schema';
import { embedHostLabel, sanitizeEmbedUrl } from '../../../scorm/embed';
import { ExternalLink, Frame } from 'lucide-react';

interface Props {
  node: EmbedNode;
  isSelected: boolean;
}

/**
 * The real iframe only loads in the player: inside the editor it would swallow every pointer
 * event and break selection and dragging, so the canvas shows a labelled placeholder instead.
 */
export const EmbedNodeRenderer: React.FC<Props> = ({ node, isSelected }) => {
  const safeUrl = sanitizeEmbedUrl(node.url);

  return (
    <div
      className={`w-full h-full rounded-lg overflow-hidden flex flex-col justify-between p-3 border-2 border-dashed select-none ${
        safeUrl
          ? 'border-sky-500/60 bg-sky-500/5'
          : 'border-amber-500/70 bg-amber-500/10'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <div
          className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
            safeUrl ? 'bg-sky-500/20 text-sky-300' : 'bg-amber-500/20 text-amber-300'
          }`}
        >
          <Frame className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-100 truncate">
            {node.title || 'External activity'}
          </div>
          <div className="text-[10px] text-slate-400 truncate">{embedHostLabel(node.url)}</div>
        </div>
      </div>

      <div className="text-[10px] leading-relaxed text-slate-400">
        {safeUrl ? (
          <>
            Interactive embed — loads in the SCORM player and preview, not in the editor.
            <span className="block truncate text-sky-300/80">{safeUrl}</span>
          </>
        ) : (
          <span className="text-amber-200">
            Add an absolute <code className="font-mono">https://</code> URL in the inspector to enable
            this embed.
          </span>
        )}
      </div>

      <div className="flex items-center justify-between text-[10px]">
        <span
          className={`px-1.5 py-0.5 rounded font-semibold ${
            isSelected ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
          }`}
        >
          EMBED
        </span>
        <span className="flex items-center gap-1 text-slate-500">
          <ExternalLink className="w-3 h-3" /> external
        </span>
      </div>
    </div>
  );
};
