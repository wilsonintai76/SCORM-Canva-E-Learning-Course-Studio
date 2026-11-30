import React, { useState } from 'react';
import { HotspotNode, HotspotRegion } from '../../types/schema';
import { createHotspotRegion } from '../../scorm/hotspot';
import { HotspotRegionCanvas } from './hotspot/HotspotRegionCanvas';
import { CheckCircle2, MousePointerClick, Plus, Trash2 } from 'lucide-react';

interface Props {
  node: HotspotNode;
  onUpdate: (updates: Partial<HotspotNode>) => void;
  /** Region drags bypass undo history; the gesture commits once at the end. */
  onTransformRegion: (id: string, rect: { x: number; y: number; width: number; height: number }) => void;
  onCommitRegion: (id: string, rect: { x: number; y: number; width: number; height: number }) => void;
}

export const HotspotInspector: React.FC<Props> = ({
  node,
  onUpdate,
  onTransformRegion,
  onCommitRegion,
}) => {
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(
    node.regions?.[0]?.id ?? null
  );
  const regions = node.regions || [];
  const correctCount = regions.filter((region) => region.isCorrect).length;

  const updateRegions = (next: HotspotRegion[]) => onUpdate({ regions: next });

  const updateRegion = (id: string, updates: Partial<HotspotRegion>) =>
    updateRegions(regions.map((region) => (region.id === id ? { ...region, ...updates } : region)));

  const addRegion = () => {
    const region = createHotspotRegion(regions.length);
    updateRegions([...regions, region]);
    setSelectedRegionId(region.id);
  };

  const removeRegion = (id: string) => {
    const next = regions.filter((region) => region.id !== id);
    updateRegions(next);
    if (selectedRegionId === id) setSelectedRegionId(next[0]?.id ?? null);
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 px-2.5 py-2 text-[10px] leading-relaxed text-sky-200 flex items-start gap-1.5">
        <MousePointerClick className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>
          The learner clicks the picture in the player. Scored like a quiz: {correctCount} correct
          region{correctCount === 1 ? '' : 's'}, {regions.length} total.
        </span>
      </div>

      <label className="block">
        <span className="block text-slate-400 font-medium mb-1.5">Question</span>
        <textarea
          value={node.question}
          rows={2}
          placeholder="Click the screw thread pitch gauge."
          onChange={(e) => onUpdate({ question: e.target.value })}
          className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-slate-200 outline-none focus:border-sky-500 text-[11px] resize-none"
        />
      </label>

      <div>
        <label className="block text-slate-400 font-medium mb-1.5">Image URL</label>
        <input
          type="text"
          value={node.url}
          placeholder="https://... or media://..."
          onChange={(e) => onUpdate({ url: e.target.value })}
          className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-slate-200 outline-none focus:border-sky-500 font-mono text-[11px]"
        />
      </div>

      <div>
        <label className="block text-slate-400 font-medium mb-1.5">Alt text</label>
        <input
          type="text"
          value={node.alt}
          placeholder="Workbench with three gauges"
          onChange={(e) => onUpdate({ alt: e.target.value })}
          className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-slate-200 outline-none focus:border-sky-500 text-[11px]"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="block text-slate-400 font-medium mb-1.5">Answer type</span>
          <select
            value={node.quizType}
            onChange={(e) => onUpdate({ quizType: e.target.value as HotspotNode['quizType'] })}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-slate-200 outline-none focus:border-sky-500"
          >
            <option value="single">One region</option>
            <option value="multiple">All correct regions</option>
          </select>
        </label>
        <label className="block">
          <span className="block text-slate-400 font-medium mb-1.5">Points</span>
          <input
            type="number"
            min={1}
            value={node.points}
            onChange={(e) => onUpdate({ points: Number(e.target.value) || 0 })}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-slate-200 outline-none focus:border-sky-500"
          />
        </label>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-slate-400 font-medium">Regions (drag to move, corner to resize)</span>
          <button
            onClick={addRegion}
            className="text-[11px] font-medium text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Add
          </button>
        </div>

        <HotspotRegionCanvas
          url={node.url}
          alt={node.alt}
          regions={regions}
          selectedId={selectedRegionId}
          onSelect={setSelectedRegionId}
          onChange={(id, rect) => onTransformRegion(id, rect)}
          onCommit={(id, rect) => onCommitRegion(id, rect)}
        />

        {regions.length === 0 && (
          <p className="mt-1.5 text-[10px] text-amber-300">
            Add at least one region and mark the correct answer.
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        {regions.map((region, index) => (
          <div
            key={region.id}
            className={`rounded-lg border px-2 py-1.5 ${
              region.id === selectedRegionId
                ? 'border-sky-500/60 bg-slate-800/60'
                : 'border-slate-700/80 bg-slate-950/40'
            }`}
          >
            <div className="flex items-center gap-2">
              <button
                onClick={() => updateRegion(region.id, { isCorrect: !region.isCorrect })}
                title="Mark as a correct region"
                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                  region.isCorrect
                    ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                    : 'border-slate-600 text-transparent hover:border-emerald-500'
                }`}
              >
                <CheckCircle2 className="w-2.5 h-2.5" />
              </button>
              <input
                type="text"
                value={region.label || ''}
                onChange={(e) => updateRegion(region.id, { label: e.target.value })}
                onFocus={() => setSelectedRegionId(region.id)}
                placeholder={`Region ${index + 1} label`}
                className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-slate-200 outline-none focus:border-sky-500"
              />
              <button
                onClick={() => removeRegion(region.id)}
                title="Remove region"
                className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <input
              type="text"
              value={region.feedback || ''}
              onChange={(e) => updateRegion(region.id, { feedback: e.target.value })}
              placeholder="Feedback shown when this region is clicked"
              className="mt-1 w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-[10px] text-slate-300 outline-none focus:border-sky-500"
            />
          </div>
        ))}
      </div>
    </div>
  );
};
