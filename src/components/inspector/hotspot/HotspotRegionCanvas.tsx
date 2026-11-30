import React, { useRef, useState } from 'react';
import { HotspotRegion } from '../../../types/schema';
import { clampHotspotRegion } from '../../../scorm/hotspot';

interface Props {
  url: string;
  alt: string;
  regions: HotspotRegion[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Called on every pointer move — must not record undo history. */
  onChange: (id: string, rect: { x: number; y: number; width: number; height: number }) => void;
  /** Called once per gesture with the final rect, so undo can restore the original position. */
  onCommit: (id: string, rect: { x: number; y: number; width: number; height: number }) => void;
}

type DragState = {
  id: string;
  mode: 'move' | 'resize';
  startX: number;
  startY: number;
  origin: { x: number; y: number; width: number; height: number };
};

/** Visual region editor: drag a box to move it, drag its corner to resize. */
export const HotspotRegionCanvas: React.FC<Props> = ({
  url,
  alt,
  regions,
  selectedId,
  onSelect,
  onChange,
  onCommit,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const latestRect = useRef<{ x: number; y: number; width: number; height: number } | null>(null);

  const startDrag = (
    event: React.PointerEvent,
    region: HotspotRegion,
    mode: 'move' | 'resize'
  ) => {
    event.preventDefault();
    event.stopPropagation();
    onSelect(region.id);
    latestRect.current = null;
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    setDrag({
      id: region.id,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      origin: { x: region.x, y: region.y, width: region.width, height: region.height },
    });
  };

  const handleMove = (event: React.PointerEvent) => {
    if (!drag) return;
    const box = containerRef.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return;
    const dx = (event.clientX - drag.startX) / box.width;
    const dy = (event.clientY - drag.startY) / box.height;

    const next =
      drag.mode === 'move'
        ? clampHotspotRegion({
            id: drag.id,
            x: Math.min(1 - drag.origin.width, Math.max(0, drag.origin.x + dx)),
            y: Math.min(1 - drag.origin.height, Math.max(0, drag.origin.y + dy)),
            width: drag.origin.width,
            height: drag.origin.height,
            isCorrect: true,
          })
        : clampHotspotRegion({
            id: drag.id,
            x: drag.origin.x,
            y: drag.origin.y,
            width: Math.min(1 - drag.origin.x, drag.origin.width + dx),
            height: Math.min(1 - drag.origin.y, drag.origin.height + dy),
            isCorrect: true,
          });

    onChange(drag.id, next);
    latestRect.current = next;
  };

  /**
   * One undo entry per gesture: snap back to where the drag started (without history), then
   * apply the final rect with history, so undo restores the original position.
   */
  const endDrag = () => {
    if (drag && latestRect.current) {
      onChange(drag.id, drag.origin);
      onCommit(drag.id, latestRect.current);
    }
    latestRect.current = null;
    setDrag(null);
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full rounded-lg overflow-hidden border border-slate-700 bg-slate-950 touch-none"
      onPointerMove={handleMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {url ? (
        <img
          src={url}
          alt={alt || 'Hotspot image'}
          className="w-full block pointer-events-none"
          draggable={false}
        />
      ) : (
        <div className="aspect-video flex items-center justify-center text-[11px] text-slate-500">
          Paste an image URL above to place regions
        </div>
      )}

      {url &&
        regions.map((region, index) => {
          const active = region.id === selectedId;
          return (
            <div
              key={region.id}
              onPointerDown={(e) => startDrag(e, region, 'move')}
              className={`absolute cursor-move border-2 ${
                active ? 'border-white' : region.isCorrect ? 'border-emerald-400' : 'border-sky-400'
              }`}
              style={{
                left: `${region.x * 100}%`,
                top: `${region.y * 100}%`,
                width: `${region.width * 100}%`,
                height: `${region.height * 100}%`,
                backgroundColor: region.isCorrect ? 'rgba(16,185,129,0.22)' : 'rgba(56,189,248,0.2)',
                boxShadow: active ? '0 0 0 2px rgba(255,255,255,0.35)' : undefined,
              }}
              title={region.label || `Region ${index + 1}`}
            >
              <span className="absolute -top-0.5 left-0 text-[9px] font-bold text-slate-950 bg-white/90 px-1">
                {index + 1}
              </span>
              <span
                onPointerDown={(e) => startDrag(e, region, 'resize')}
                className="absolute -bottom-1 -right-1 w-3 h-3 bg-white border border-slate-500 cursor-nwse-resize"
                title="Drag to resize"
              />
            </div>
          );
        })}
    </div>
  );
};
