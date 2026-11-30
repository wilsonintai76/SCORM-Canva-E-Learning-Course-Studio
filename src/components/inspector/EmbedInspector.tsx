import React from 'react';
import { EmbedNode } from '../../types/schema';
import { EMBED_SANDBOX_PRESETS, EmbedSandboxPreset, embedHostLabel, sanitizeEmbedUrl } from '../../scorm/embed';
import { AlertTriangle, ExternalLink, Frame } from 'lucide-react';

interface Props {
  node: EmbedNode;
  onUpdate: (updates: Partial<EmbedNode>) => void;
}

const PRESET_ORDER: EmbedSandboxPreset[] = ['default', 'interactive', 'strict'];

function presetForValue(value: string | undefined): EmbedSandboxPreset | 'custom' {
  const match = PRESET_ORDER.find((preset) => EMBED_SANDBOX_PRESETS[preset] === value);
  return match ?? 'custom';
}

export const EmbedInspector: React.FC<Props> = ({ node, onUpdate }) => {
  const safeUrl = sanitizeEmbedUrl(node.url);
  const preset = presetForValue(node.sandbox);

  return (
    <div className="space-y-4 text-xs">
      <div>
        <label className="block text-slate-400 font-medium mb-1.5">Activity URL</label>
        <input
          type="text"
          value={node.url}
          placeholder="https://your-app.example.com/activity"
          onChange={(e) => onUpdate({ url: e.target.value })}
          className={`w-full bg-slate-900 border rounded-lg p-2.5 text-slate-200 outline-none font-mono text-[11px] ${
            safeUrl || !node.url ? 'border-slate-700 focus:border-sky-500' : 'border-amber-500/70'
          }`}
        />
        {!safeUrl && node.url ? (
          <p className="mt-1 text-[10px] text-amber-300 flex items-start gap-1">
            <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
            Only absolute http(s) URLs can be embedded.
          </p>
        ) : (
          <p className="mt-1 text-[10px] text-slate-500">{embedHostLabel(node.url)}</p>
        )}
      </div>

      <div>
        <label className="block text-slate-400 font-medium mb-1.5">Accessible title</label>
        <input
          type="text"
          value={node.title}
          placeholder="Interactive simulator"
          onChange={(e) => onUpdate({ title: e.target.value })}
          className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-slate-200 outline-none focus:border-sky-500 text-[11px]"
        />
      </div>

      <div>
        <label className="block text-slate-400 font-medium mb-1.5">Permissions (iframe sandbox)</label>
        <select
          value={preset === 'custom' ? 'custom' : preset}
          onChange={(e) => {
            const next = e.target.value;
            if (next === 'custom') return;
            onUpdate({ sandbox: EMBED_SANDBOX_PRESETS[next as EmbedSandboxPreset] });
          }}
          className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-slate-200 outline-none focus:border-sky-500"
        >
          <option value="default">Standard — scripts, forms, popups</option>
          <option value="interactive">Full — also allows downloads and escaping the sandbox</option>
          <option value="strict">Strict — scripts only, no same-origin</option>
          <option value="custom">Custom (set by an earlier edit)</option>
        </select>
        <p className="mt-1 text-[10px] text-slate-500 font-mono wrap-break-word">{node.sandbox || 'no sandbox'}</p>
      </div>

      <label className="flex items-start gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={node.allowFullscreen}
          onChange={(e) => onUpdate({ allowFullscreen: e.target.checked })}
          className="mt-0.5 accent-sky-500 cursor-pointer"
        />
        <span className="text-[11px] text-slate-300">
          Allow fullscreen
          <span className="block text-[10px] text-slate-500">Needed by most simulators and video.</span>
        </span>
      </label>

      <button
        onClick={() => {
          if (safeUrl) window.open(safeUrl, '_blank', 'noopener,noreferrer');
        }}
        disabled={!safeUrl}
        className={`w-full px-2.5 py-2 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
          safeUrl
            ? 'border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20 hover:text-white cursor-pointer'
            : 'border-slate-700 text-slate-500 cursor-not-allowed'
        }`}
      >
        <ExternalLink className="w-3.5 h-3.5" /> Open {embedHostLabel(node.url)} in a new tab
      </button>

      <div className="rounded-lg border border-slate-700/80 bg-slate-950/50 px-2.5 py-2 text-[10px] leading-relaxed text-slate-400">
        <div className="flex items-center gap-1 text-slate-300 font-medium mb-1">
          <Frame className="w-3 h-3" /> Before you publish
        </div>
        The activity must allow framing (<code className="font-mono">X-Frame-Options</code> /{' '}
        <code className="font-mono">frame-ancestors</code>). Blocked embeds cannot be detected from
        here — verify in Preview, and keep the URL reachable by learners (the SCORM package will not
        bundle it).
        <span className="block mt-1 text-amber-300/80">
          Scripts + same-origin weakens the browser sandbox (Chrome logs a warning) — only embed
          sources you trust.
        </span>
      </div>
    </div>
  );
};
