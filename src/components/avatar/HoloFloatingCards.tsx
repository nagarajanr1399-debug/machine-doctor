import React from "react";
import { motion } from "motion/react";
import { ClipboardCheck, ExternalLink, Package, ShieldAlert, ShieldCheck } from "lucide-react";
import { ReadbackCardState, SparePartRecord, ToolActionEvent } from "../../types";

interface Props {
  activeMachine: string;
  lotoConfirmed: boolean;
  lotoConfirmedLabel: string;
  lotoLockedLabel: string;
  partsLabel: string;
  machineLabel: string;
  priorityLabel: string;
  readbackCard: ReadbackCardState | null;
  latestPartEvent: ToolActionEvent | null;
  matchedPart: SparePartRecord | null;
  latestWoEvent: ToolActionEvent | null;
}

export const HoloFloatingCards: React.FC<Props> = ({
  activeMachine,
  lotoConfirmed,
  lotoConfirmedLabel,
  lotoLockedLabel,
  partsLabel,
  machineLabel,
  priorityLabel,
  readbackCard,
  latestPartEvent,
  matchedPart,
  latestWoEvent,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
      {/* Floating Spare Parts Card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 24 }}
        className="holo-glass rounded-2xl border border-[var(--hud-border-strong)] p-3.5 space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#22D3EE] inline-flex items-center gap-1.5 font-semibold">
            <Package className="w-3.5 h-3.5 shrink-0" />
            <span>{partsLabel}</span>
          </span>
          {latestPartEvent && (
            <span className="text-[11px] font-mono tabular-nums text-[var(--hud-text-muted)]">
              {latestPartEvent.latency_ms} ms
            </span>
          )}
        </div>

        {latestPartEvent ? (
          <div className="space-y-1">
            <div className="text-xs font-mono font-bold text-[var(--hud-text)] truncate">
              {matchedPart ? `${matchedPart.part_no} · ${matchedPart.name}` : latestPartEvent.summary}
            </div>
            <div className="text-[11px] font-mono text-[var(--hud-text-secondary)] truncate">
              {latestPartEvent.summary}
            </div>
          </div>
        ) : matchedPart ? (
          <div className="space-y-1">
            <div className="text-xs font-mono font-bold text-[var(--hud-text)] truncate">
              {matchedPart.part_no} · {matchedPart.name}
            </div>
            <div className="text-[11px] font-mono text-[var(--hud-text-muted)] tabular-nums">
              {matchedPart.bin} · {matchedPart.stock}
            </div>
          </div>
        ) : (
          <div className="text-xs font-mono text-[var(--hud-text-muted)]">—</div>
        )}
      </motion.div>

      {/* Floating Work Order Card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 24, delay: 0.05 }}
        className="holo-glass rounded-2xl border border-[var(--hud-border-strong)] p-3.5 space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#2DD4BF] inline-flex items-center gap-1.5 font-semibold">
            <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
            <span>
              {readbackCard?.wo_id
                ? readbackCard.wo_id
                : `${machineLabel}: ${readbackCard?.machine_id || activeMachine}`}
            </span>
          </span>
          <span
            className={`text-[11px] font-mono inline-flex items-center gap-1 ${
              lotoConfirmed ? "text-[#22C55E]" : "text-[#F59E0B]"
            }`}
          >
            {lotoConfirmed ? (
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            )}
          </span>
        </div>

        {readbackCard ? (
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[var(--hud-text)] truncate">
              {readbackCard.fault_summary || readbackCard.readback}
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--hud-text-muted)]">
              <span className="truncate">
                {priorityLabel}: {readbackCard.priority || "medium"}
              </span>
              {readbackCard.cmms_url && (
                <a
                  href={readbackCard.cmms_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[56px] px-2.5 rounded-lg text-[#22C55E] hover:underline inline-flex items-center gap-1 shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>MaintainX</span>
                </a>
              )}
            </div>
          </div>
        ) : latestWoEvent ? (
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[var(--hud-text)] truncate">
              {latestWoEvent.summary}
            </div>
            <div className="text-[11px] font-mono text-[var(--hud-text-muted)] tabular-nums">
              {latestWoEvent.latency_ms} ms
            </div>
          </div>
        ) : (
          <div className="text-[11px] font-mono text-[var(--hud-text-muted)] truncate">
            {lotoConfirmed ? lotoConfirmedLabel : lotoLockedLabel}
          </div>
        )}
      </motion.div>
    </div>
  );
};
