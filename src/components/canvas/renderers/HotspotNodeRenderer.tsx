import React from 'react';
import { HotspotNode } from '../../../types/schema';
import { MousePointerClick } from 'lucide-react';

interface Props {
  node: HotspotNode;
  isSelected: boolean;
}

/**
 * Editor view: the picture plus its regions drawn as overlays so the author can see the targets.
 * No click handling here — the learner's interaction only exists in the player.
 */
export const HotspotNodeRenderer: React.FC<Props> = ({ node, isSelected }) => {
  const accent = node.themeColor || '#2563eb';

  return (
    <div className="w-full h-full relative overflow-hidden rounded-lg bg-slate-100 select-none">
      {node.url ? (
        <img
          src={node.url}
          alt={node.alt || 'Hotspot image'}
          className="w-full h-full object-fill pointer-events-none"
          draggable={false}
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-xs gap-1">
          <MousePointerClick className="w-6 h-6" />
          Add an image URL in the inspector
        </div>
      )}

      {isSelected &&
        (node.regions || []).map((region, index) => (
          <div
            key={region.id}
            className="absolute border-2 border-dashed flex items-start justify-start"
            style={{
              left: `${region.x * 100}%`,
              top: `${region.y * 100}%`,
              width: `${region.width * 100}%`,
              height: `${region.height * 100}%`,
              borderColor: region.isCorrect ? '#10b981' : accent,
              backgroundColor: region.isCorrect ? 'rgba(16,185,129,0.18)' : 'rgba(37,99,235,0.14)',
            }}
          >
            <span
              className="text-[9px] font-bold px-1 rounded-br"
              style={{
                backgroundColor: region.isCorrect ? '#10b981' : accent,
                color: '#ffffff',
              }}
            >
              {index + 1}
              {region.isCorrect ? ' ✓' : ''}
            </span>
          </div>
        ))}

      <div className="absolute top-1.5 left-1.5 flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-950/80 text-[9px] font-semibold text-white">
        <MousePointerClick className="w-3 h-3" />
        HOTSPOT · {(node.regions || []).length} region{(node.regions || []).length === 1 ? '' : 's'}
      </div>

      {node.question && (
        <div className="absolute bottom-0 inset-x-0 bg-slate-950/75 text-[10px] text-white px-2 py-1 truncate">
          {node.question}
        </div>
      )}
    </div>
  );
};
