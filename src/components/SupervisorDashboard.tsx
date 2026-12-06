import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Lightbulb,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { getLanguageMeta } from "../i18n/languages";
import { DashboardSnapshot, JudgeChecklistState, ToastItem, WorkOrderRecord } from "../types";

interface Props {
  judgeState: JudgeChecklistState;
  onToast: (toast: Omit<ToastItem, "id">) => void;
}

function formatShortTime(ts: string): string {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return ts;
  }
}

function LatencyAreaChart({
  samples,
  p50,
  p95,
}: {
  samples: Array<{ replyLatencyMs: number; hadToolCall: boolean }>;
  p50: number;
  p95: number;
}) {
  const width = 480;
  const height = 165;
  const padL = 40;
  const padR = 14;
  const padT = 16;
  const padB = 24;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxVal = Math.max(
    1400,
    p95 || 0,
    ...samples.map((s) => s.replyLatencyMs),
    1000
  );

  const yFor = (val: number) => padT + innerH - Math.min(1, val / maxVal) * innerH;

  if (samples.length === 0) {
    return (
      <div className="h-[165px] rounded-xl border border-dashed border-[var(--hud-border)] flex items-center justify-center text-xs text-[var(--hud-text-muted)] font-mono">
        Turn latencies will plot here as turns complete.
      </div>
    );
  }

  const points = samples.map((s, idx) => {
    const x =
      samples.length === 1
        ? padL + innerW / 2
        : padL + (idx / (samples.length - 1)) * innerW;
    const y = yFor(s.replyLatencyMs);
    return { x, y, val: s.replyLatencyMs, hadTool: s.hadToolCall };
  });

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(1)},${(padT + innerH).toFixed(1)} L${points[0].x.toFixed(1)},${(padT + innerH).toFixed(1)} Z`;

  const yTarget = yFor(1000);
  const yP50 = p50 > 0 ? yFor(p50) : null;
  const yP95 = p95 > 0 ? yFor(p95) : null;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[165px]" role="img" aria-label="Reply latency area chart">
      <defs>
        <linearGradient id="latAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {/* Baseline */}
      <line
        x1={padL}
        y1={padT + innerH}
        x2={width - padR}
        y2={padT + innerH}
        stroke="currentColor"
        strokeOpacity="0.15"
      />

      {/* 1s target line */}
      <line
        x1={padL}
        y1={yTarget}
        x2={width - padR}
        y2={yTarget}
        stroke="#22C55E"
        strokeWidth="1.2"
        strokeDasharray="4 4"
      />
      <text x={4} y={yTarget + 4} fill="#22C55E" fontSize="9" fontFamily="JetBrains Mono, monospace">
        1.0s
      </text>

      {/* p50 guide */}
      {yP50 !== null && (
        <>
          <line
            x1={padL}
            y1={yP50}
            x2={width - padR}
            y2={yP50}
            stroke="#A78BFA"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <text x={4} y={yP50 + 4} fill="#A78BFA" fontSize="9" fontFamily="JetBrains Mono, monospace">
            p50
          </text>
        </>
      )}

      {/* p95 guide */}
      {yP95 !== null && (
        <>
          <line
            x1={padL}
            y1={yP95}
            x2={width - padR}
            y2={yP95}
            stroke="#F59E0B"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <text x={4} y={Math.max(11, yP95 + 4)} fill="#F59E0B" fontSize="9" fontFamily="JetBrains Mono, monospace">
            p95
          </text>
        </>
      )}

      {samples.length > 1 && <path d={areaPath} fill="url(#latAreaGrad)" />}
      {samples.length > 1 && (
        <path d={linePath} fill="none" stroke="#22D3EE" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      )}

      {points.map((p, i) => (
        <g key={i}>
          <circle
            cx={p.x}
            cy={p.y}
            r="3.8"
            fill={p.val < 1000 ? "#22C55E" : p.val < 1500 ? "#F59E0B" : "#EF4444"}
            stroke="#07090D"
            strokeWidth="1.2"
          />
        </g>
      ))}
      <text
        x={width - padR}
        y={height - 6}
        textAnchor="end"
        fill="currentColor"
        fillOpacity="0.55"
        fontSize="9"
        fontFamily="JetBrains Mono, monospace"
      >
        Last {samples.length} turns
      </text>
    </svg>
  );
}

function CostBarChart({ sessions }: { sessions: DashboardSnapshot["sessions"] }) {
  const recent = sessions.slice(0, 8).reverse();
  if (recent.length === 0) {
    return (
      <div className="h-[165px] rounded-xl border border-dashed border-[var(--hud-border)] flex items-center justify-center text-xs text-[var(--hud-text-muted)] font-mono">
        Session INR cost bars will appear once calls start.
      </div>
    );
  }

  const width = 420;
  const height = 165;
  const padL = 16;
  const padR = 16;
  const padT = 22;
  const padB = 26;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const maxCost = Math.max(0.5, ...recent.map((s) => s.tokens.costInr));

  let cumulative = 0;
  const bars = recent.map((s, i) => {
    cumulative += s.tokens.costInr;
    const barW = Math.min(36, innerW / recent.length - 10);
    const step = innerW / recent.length;
    const x = padL + i * step + (step - barW) / 2;
    const barH = Math.max(6, (s.tokens.costInr / maxCost) * innerH);
    const y = padT + innerH - barH;
    return { s, x, y, barW, barH, cumulative };
  });

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[165px]" role="img" aria-label="Call cost bar chart in INR">
      <line
        x1={padL}
        y1={padT + innerH}
        x2={width - padR}
        y2={padT + innerH}
        stroke="currentColor"
        strokeOpacity="0.15"
      />
      {bars.map((b, i) => (
        <g key={b.s.sessionId}>
          <rect
            x={b.x}
            y={b.y}
            width={b.barW}
            height={b.barH}
            rx="5"
            fill="#A78BFA"
            fillOpacity="0.82"
          />
          <text
            x={b.x + b.barW / 2}
            y={b.y - 5}
            textAnchor="middle"
            fill="currentColor"
            fontSize="9"
            fontFamily="JetBrains Mono, monospace"
          >
            ₹{b.s.tokens.costInr.toFixed(2)}
          </text>
          <text
            x={b.x + b.barW / 2}
            y={height - 8}
            textAnchor="middle"
            fill="currentColor"
            fillOpacity="0.6"
            fontSize="9"
            fontFamily="JetBrains Mono, monospace"
          >
            C{i + 1}
          </text>
        </g>
      ))}
    </svg>
  );
}

export const SupervisorDashboard: React.FC<Props> = ({ judgeState, onToast }) => {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [judgeOpen, setJudgeOpen] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const [resetConfirmScope, setResetConfirmScope] = useState<"workorders" | "metrics" | null>(null);
  const [resetAdminCode, setResetAdminCode] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [flashedIds, setFlashedIds] = useState<Set<string>>(new Set());
  const seenEventIdsRef = useRef<Set<string>>(new Set());
  const initialLoadedRef = useRef(false);

  const handleIncomingSnapshot = (data: DashboardSnapshot) => {
    if (!initialLoadedRef.current) {
      data.events.forEach((e) => seenEventIdsRef.current.add(e.id));
      initialLoadedRef.current = true;
    } else {
      const newlyAdded = data.events
        .filter((e) => !seenEventIdsRef.current.has(e.id))
        .map((e) => e.id);
      if (newlyAdded.length > 0) {
        newlyAdded.forEach((id) => seenEventIdsRef.current.add(id));
        setFlashedIds(new Set(newlyAdded));
        window.setTimeout(() => setFlashedIds(new Set()), 1500);
      }
    }
    setSnapshot(data);
  };

  const fetchOnce = async () => {
    const res = await fetch("/api/metrics/export");
    if (res.ok) {
      handleIncomingSnapshot(await res.json());
    }
  };

  useEffect(() => {
    void fetchOnce();
    const es = new EventSource("/api/dashboard/stream");
    es.onopen = () => setSseConnected(true);
    es.onmessage = (e) => {
      try {
        handleIncomingSnapshot(JSON.parse(e.data));
      } catch {
        // ignore keep-alive
      }
    };
    es.onerror = () => setSseConnected(false);
    return () => {
      es.close();
      setSseConnected(false);
    };
  }, []);

  const exportJson = () => {
    if (!snapshot) return;
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `machine-doctor-metrics-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast({ tone: "success", title: "Exported metrics JSON" });
  };

  const copyMetricsMarkdown = async () => {
    try {
      const res = await fetch("/api/metrics/export?format=md");
      if (!res.ok) throw new Error("Failed to export markdown");
      const md = await res.text();
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      onToast({ tone: "success", title: "Copied METRICS.md table to clipboard" });
      window.setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      onToast({ tone: "error", title: "Could not copy METRICS.md" });
    }
  };

  const confirmDemoReset = async () => {
    if (!resetConfirmScope) return;
    setResetBusy(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (resetAdminCode.trim()) headers["x-admin-code"] = resetAdminCode.trim();
      const res = await fetch("/api/admin/reset-demo", {
        method: "POST",
        headers,
        body: JSON.stringify({ scope: resetConfirmScope }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast({
          tone: "error",
          title: "Reset blocked",
          detail: data.error || `HTTP ${res.status}`,
        });
        return;
      }
      onToast({
        tone: "success",
        title:
          resetConfirmScope === "workorders"
            ? `Work orders reset (next: ${data.nextWoId || "WO-0043"})`
            : "Session & latency metrics cleared",
      });
      setResetConfirmScope(null);
      await fetchOnce();
    } catch {
      onToast({ tone: "error", title: "Failed to reset demo data" });
    } finally {
      setResetBusy(false);
    }
  };

  const groupedWOs = useMemo(() => {
    const groups: Record<WorkOrderRecord["priority"], WorkOrderRecord[]> = {
      emergency_stop: [],
      high: [],
      medium: [],
      low: [],
    };
    for (const wo of snapshot?.workOrders || []) {
      groups[wo.priority]?.push(wo);
    }
    return groups;
  }, [snapshot]);

  if (!snapshot) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="hud-panel p-4 space-y-2">
              <div className="h-3 w-20 rounded hud-skeleton" />
              <div className="h-7 w-24 rounded hud-skeleton" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="hud-panel h-56 hud-skeleton" />
          <div className="hud-panel h-56 hud-skeleton" />
        </div>
      </div>
    );
  }

  const activeCalls = snapshot.sessions.filter((s) => !s.endedAt).length;
  const avgInr =
    typeof snapshot.avgCostInr === "number"
      ? snapshot.avgCostInr
      : snapshot.sessions.length > 0
      ? snapshot.totalCostInr / snapshot.sessions.length
      : 0;

  const safetyInterventions = snapshot.events.filter(
    (e) => e.tool === "safety_intervention"
  ).length;

  // Real-event driven Judge checklist (never faked)
  const runtimeWoCreated = snapshot.workOrders.some(
    (w) => !["WO-0040", "WO-0041", "WO-0042"].includes(w.wo_id)
  );
  const detectedLangLabels = (judgeState.detectedLanguages || []).map((code) => {
    const meta = getLanguageMeta(code);
    return `${meta.englishName} ✓`;
  });
  const judgeItems = [
    {
      label: "Native audio (session connected)",
      pass: judgeState.nativeAudioConnected || snapshot.sessions.length > 0,
    },
    {
      label: `Barge-in observed${judgeState.bargeInMs !== null ? ` (${judgeState.bargeInMs} ms)` : ""}`,
      pass: judgeState.bargeInObserved,
    },
    {
      label:
        detectedLangLabels.length > 0
          ? `Languages used this session: ${detectedLangLabels.join(" ")}`
          : "Languages used this session: None detected yet",
      pass: detectedLangLabels.length > 0,
    },
    {
      label: `Tool calls ≥ 2 (${Math.max(judgeState.toolCallsCount, snapshot.events.length)})`,
      pass: Math.max(judgeState.toolCallsCount, snapshot.events.length) >= 2,
    },
    {
      label: "Write after confirmation (WO created)",
      pass: judgeState.writeAfterConfirm || runtimeWoCreated,
    },
    {
      label: "Latency visible",
      pass: judgeState.latencyVisible || snapshot.turnCount > 0,
    },
    {
      label: "Cost visible (₹ INR)",
      pass: judgeState.costVisible || snapshot.totalCostInr > 0,
    },
    {
      label: "Grounded manual citation received",
      pass:
        judgeState.groundedCitation ||
        snapshot.events.some((e) => e.tool === "search_machine_manuals" && e.status === "ok"),
    },
    {
      label: "Vision: alarm read from image",
      pass:
        Boolean(judgeState.visionPhotoUsed) ||
        snapshot.events.some((e) => e.tool === "vision_photo" && e.status === "ok"),
    },
  ];
  const judgePassCount = judgeItems.filter((i) => i.pass).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-[#22D3EE]">
            <Activity className="w-3.5 h-3.5" />
            <span>
              {sseConnected ? "SSE STREAM LIVE" : "POLLING"} · {snapshot.model} ·{" "}
              {snapshot.backend || "gemini-api"}
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight mt-0.5">Mission Control</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setJudgeOpen((v) => !v)}
            className={`hud-btn min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
              judgeOpen
                ? "border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE]"
                : "border-[var(--hud-border)] bg-[var(--hud-chip-bg)]"
            }`}
          >
            <Eye className="w-4 h-4" />
            <span>
              Judge view ({judgePassCount}/{judgeItems.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => void fetchOnce()}
            className="hud-btn min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--hud-border)] bg-[var(--hud-chip-bg)] text-xs font-medium inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => void copyMetricsMarkdown()}
            className="hud-btn min-h-[44px] px-3.5 py-2 rounded-xl border border-[#A78BFA]/50 bg-[#A78BFA]/15 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            {copiedMd ? <Check className="w-3.5 h-3.5 text-[#22C55E]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedMd ? "Copied MD" : "Copy METRICS.md"}</span>
          </button>

          <button
            type="button"
            onClick={exportJson}
            className="hud-btn min-h-[44px] px-4 py-2 rounded-xl bg-[#22D3EE] hover:bg-cyan-300 text-[#07090D] text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export metrics (JSON)</span>
          </button>

          <button
            type="button"
            onClick={() => setResetConfirmScope("workorders")}
            className="hud-btn min-h-[44px] px-3 py-2 rounded-xl border border-[#F59E0B]/50 bg-[#F59E0B]/10 text-[#F59E0B] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset WOs</span>
          </button>

          <button
            type="button"
            onClick={() => setResetConfirmScope("metrics")}
            className="hud-btn min-h-[44px] px-3 py-2 rounded-xl border border-[#EF4444]/45 bg-[#EF4444]/10 text-[#EF4444] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reset metrics</span>
          </button>
        </div>
      </div>

      {/* Confirm Demo Reset Modal (A7) */}
      {resetConfirmScope && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !resetBusy && setResetConfirmScope(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md hud-panel border-[var(--hud-border-strong)] bg-[var(--hud-bg-elevated)] p-5 space-y-4 shadow-2xl"
          >
            <div className="space-y-1">
              <h2 className="text-base font-bold">
                {resetConfirmScope === "workorders"
                  ? "Reset Work Orders to WO-0043?"
                  : "Clear Session & Latency Metrics?"}
              </h2>
              <p className="text-xs text-[var(--hud-text-secondary)] leading-relaxed">
                {resetConfirmScope === "workorders"
                  ? "Clears runtime work orders, runtime debriefs (keeping DEBRIEF-SEED), escalations, and action events so the next WO is WO-0043."
                  : "Clears recorded sessions, latency samples, and cost counters in Mission Control."}
              </p>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-mono text-[var(--hud-text-muted)]">
                Admin code (only required if ADMIN_CODE is set)
              </label>
              <input
                type="password"
                value={resetAdminCode}
                onChange={(e) => setResetAdminCode(e.target.value)}
                placeholder="Optional x-admin-code…"
                className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[var(--hud-border-strong)] bg-[var(--hud-input-bg)] text-xs font-mono"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={resetBusy}
                onClick={() => setResetConfirmScope(null)}
                className="hud-btn min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[var(--hud-border)] text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetBusy}
                onClick={() => void confirmDemoReset()}
                className="hud-btn min-h-[40px] px-4 py-1.5 rounded-xl bg-[#EF4444] text-white text-xs font-bold"
              >
                {resetBusy ? "Resetting..." : "Confirm reset"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Judge View Checklist Overlay */}
      <AnimatePresence>
        {judgeOpen && (
          <motion.section
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
            className="hud-panel holo-edge p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#22D3EE]" />
                <h2 className="text-base font-bold">
                  Judge Verification Checklist (Real Session Events Only)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setJudgeOpen(false)}
                aria-label="Close judge view"
                className="p-1.5 rounded-lg text-[var(--hud-text-muted)] hover:text-[var(--hud-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {judgeItems.map((item) => (
                <div
                  key={item.label}
                  className={`rounded-xl border px-3 py-2.5 text-xs flex items-center gap-2 ${
                    item.pass
                      ? "border-[#22C55E]/55 bg-[#22C55E]/12"
                      : "border-[var(--hud-border)] bg-[var(--hud-surface-subtle)] opacity-80"
                  }`}
                >
                  {item.pass ? (
                    <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-[var(--hud-text-muted)] shrink-0" />
                  )}
                  <span className="font-medium leading-snug">{item.label}</span>
                </div>
              ))}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Hero Row: 5 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
        <div className="hud-panel holo-edge hud-panel-lift p-4">
          <div className="text-[11px] font-mono text-[var(--hud-text-muted)]">ACTIVE CALLS</div>
          <div className="mt-1.5 text-2xl font-mono font-bold tabular-nums text-[#22D3EE]">
            {activeCalls}
          </div>
          <div className="mt-1 text-[11px] font-mono text-[var(--hud-text-muted)]">
            {snapshot.sessions.length} total recorded
          </div>
        </div>

        <div className="hud-panel holo-edge hud-panel-lift p-4">
          <div className="text-[11px] font-mono text-[var(--hud-text-muted)]">P50 / P95 LATENCY</div>
          <div className="mt-1.5 text-2xl font-mono font-bold tabular-nums">
            {snapshot.p50LatencyMs > 0 ? `${snapshot.p50LatencyMs}` : "—"}
            <span className="text-sm font-normal text-[var(--hud-text-muted)]">
              {" "}
              / {snapshot.p95LatencyMs > 0 ? `${snapshot.p95LatencyMs} ms` : "—"}
            </span>
          </div>
          <div className="mt-1 text-[11px] font-mono text-[var(--hud-text-muted)]">
            No-tool p50: {snapshot.noToolP50Ms > 0 ? `${snapshot.noToolP50Ms} ms` : "—"}
          </div>
          <div className="mt-0.5 text-[11px] font-mono text-[#22D3EE]">
            Vision reply p50:{" "}
            {snapshot.visionReplyP50Ms && snapshot.visionReplyP50Ms > 0
              ? `${snapshot.visionReplyP50Ms} ms`
              : "—"}
          </div>
        </div>

        <div className="hud-panel holo-edge hud-panel-lift p-4">
          <div className="text-[11px] font-mono text-[var(--hud-text-muted)]">AVG ₹ PER CALL</div>
          <div className="mt-1.5 text-2xl font-mono font-bold tabular-nums text-[#A78BFA]">
            ₹{avgInr.toFixed(2)}
          </div>
          <div className="mt-1 text-[11px] font-mono text-[var(--hud-text-muted)]">
            Total ₹{snapshot.totalCostInr.toFixed(2)} · ₹{snapshot.usdInr}/$
          </div>
        </div>

        <div className="hud-panel holo-edge hud-panel-lift p-4">
          <div className="text-[11px] font-mono text-[var(--hud-text-muted)]">WORK ORDERS TODAY</div>
          <div className="mt-1.5 text-2xl font-mono font-bold tabular-nums text-[#22C55E]">
            {snapshot.workOrders.length}
          </div>
          <div className="mt-1 text-[11px] font-mono text-[var(--hud-text-muted)]">
            {snapshot.debriefs.length} learned debriefs
          </div>
        </div>

        <div className="hud-panel holo-edge hud-panel-lift p-4 col-span-2 md:col-span-1">
          <div className="text-[11px] font-mono text-[var(--hud-text-muted)]">
            ESCALATIONS · SAFETY
          </div>
          <div className="mt-1.5 text-2xl font-mono font-bold tabular-nums text-[#F59E0B]">
            {snapshot.escalations.length}
            <span className="text-sm font-normal text-[var(--hud-text-muted)]">
              {" "}
              · Safety interventions: {safetyInterventions}
            </span>
          </div>
          <div className="mt-1 text-[11px] font-mono text-[var(--hud-text-muted)]">
            {snapshot.turnCount} turns · Language drift: {snapshot.languageDriftCount ?? 0}
          </div>
        </div>
      </div>

      {/* Live Machine Tiles (LOTO ring shows LIVE session LOTO state only; never driven by seed WOs) */}
      {snapshot.machines && snapshot.machines.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {snapshot.machines.map((m) => {
            const lotoCount = m.liveLotoCount ?? 0;
            const lotoConfirmed = Boolean(m.liveLotoConfirmed);
            const ringR = 16;
            const ringCirc = 2 * Math.PI * ringR;
            const ringOffset = ringCirc * (1 - Math.min(3, Math.max(0, lotoCount)) / 3);
            const ringColor = lotoConfirmed ? "#22C55E" : lotoCount > 0 ? "#F59E0B" : "#64748B";
            return (
              <div
                key={m.machine_id}
                className="hud-panel holo-edge p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-sm text-[#22D3EE]">
                      {m.machine_id}
                    </span>
                    <span className="text-[11px] font-mono text-[var(--hud-text-muted)]">
                      {m.bay} · {m.isolator_id}
                    </span>
                  </div>
                  <div className="text-xs font-medium truncate text-[var(--hud-text-secondary)]">
                    {m.name}
                  </div>
                  <div className="text-xs font-mono">
                    <span className="text-[var(--hud-text-muted)]">Current alarm: </span>
                    <span className={m.liveAlarm ? "text-[#EF4444] font-bold" : "text-[var(--hud-text-muted)]"}>
                      {m.liveAlarm ? `Alarm ${m.liveAlarm}` : "—"}
                    </span>
                  </div>
                </div>

                {/* Live LOTO Progress Ring (0/3 .. 3/3) */}
                <div className="flex flex-col items-center shrink-0">
                  <div className="relative w-11 h-11 flex items-center justify-center">
                    <svg viewBox="0 0 40 40" className="w-full h-full -rotate-90" aria-hidden="true">
                      <circle
                        cx="20"
                        cy="20"
                        r={ringR}
                        fill="none"
                        stroke="var(--hud-border)"
                        strokeWidth="3.5"
                      />
                      <circle
                        cx="20"
                        cy="20"
                        r={ringR}
                        fill="none"
                        stroke={ringColor}
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeDasharray={ringCirc}
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                    <span
                      className="absolute inset-0 flex items-center justify-center text-[11px] font-mono font-bold tabular-nums"
                      style={{ color: lotoConfirmed ? "#22C55E" : lotoCount > 0 ? "#F59E0B" : "var(--hud-text-muted)" }}
                    >
                      {lotoCount}/3
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-[var(--hud-text-muted)]">
                    {lotoConfirmed ? "LOTO ✓" : "LOTO"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Charts Row (Pure SVG) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 hud-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">Reply Latency Per Turn</h2>
              <p className="text-xs text-[var(--hud-text-muted)]">
                Green 1s target · Violet p50 · Amber p95
              </p>
            </div>
            <span className="text-xs font-mono text-[#22D3EE]">
              {(snapshot.recentLatencies || []).length} samples
            </span>
          </div>
          <LatencyAreaChart
            samples={snapshot.recentLatencies || []}
            p50={snapshot.p50LatencyMs}
            p95={snapshot.p95LatencyMs}
          />
        </div>

        <div className="lg:col-span-5 hud-panel p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">Cumulative ₹ Cost Per Call</h2>
              <p className="text-xs text-[var(--hud-text-muted)]">
                Measured token cost converted at ₹{snapshot.usdInr}/USD
              </p>
            </div>
            <span className="text-xs font-mono text-[#A78BFA]">
              ₹{snapshot.totalCostInr.toFixed(2)}
            </span>
          </div>
          <CostBarChart sessions={snapshot.sessions} />
        </div>
      </div>

      {/* Sessions & Languages Table (B2) */}
      <div className="hud-panel p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold">Technician Sessions &amp; Languages</h2>
          <span className="text-xs font-mono text-[var(--hud-text-muted)]">
            {snapshot.sessions.length} recorded
          </span>
        </div>
        {snapshot.sessions.length === 0 ? (
          <div className="py-4 text-xs text-[var(--hud-text-muted)]">
            No sessions recorded yet. Start a Copilot call to view language, LOTO state, and cost per session.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--hud-border)] text-[var(--hud-text-muted)] font-mono">
                  <th className="py-2 pr-3">SESSION</th>
                  <th className="py-2 pr-3">LANGUAGE</th>
                  <th className="py-2 pr-3">STAGE</th>
                  <th className="py-2 pr-3">LOTO</th>
                  <th className="py-2 pr-3 text-right">TURNS</th>
                  <th className="py-2 pr-3 text-right">P50</th>
                  <th className="py-2 text-right">COST</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hud-border)]">
                {snapshot.sessions.slice(0, 12).map((sess) => {
                  const rawLang = sess.language || "ta-en";
                  const isAutoPrefixed = rawLang.startsWith("auto:");
                  const cleanCode = rawLang.replace(/^auto:/, "");
                  const langMeta = getLanguageMeta(cleanCode);
                  const langLabel =
                    rawLang === "auto"
                      ? "Auto"
                      : isAutoPrefixed
                      ? `Auto · ${langMeta.englishName} (${langMeta.code})`
                      : `${langMeta.englishName} (${langMeta.code})`;
                  return (
                    <tr key={sess.sessionId}>
                      <td className="py-2 pr-3 font-mono text-[var(--hud-text-muted)] whitespace-nowrap">
                        {sess.sessionId.slice(-8)}
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-[#A78BFA]/40 bg-[#A78BFA]/12 text-[11px] font-mono">
                          <span>{langLabel}</span>
                        </span>
                      </td>
                      <td className="py-2 pr-3 font-mono font-semibold whitespace-nowrap">
                        {sess.stage}
                      </td>
                      <td className="py-2 pr-3 font-mono whitespace-nowrap">
                        <span
                          className={
                            sess.lotoConfirmed ? "text-[#22C55E] font-semibold" : "text-[#F59E0B]"
                          }
                        >
                          {sess.lotoConfirmed ? "CONFIRMED" : "LOCKED"}
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">
                        {sess.turns}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">
                        {sess.p50LatencyMs > 0 ? `${sess.p50LatencyMs} ms` : "—"}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-[#A78BFA]">
                        ₹{sess.tokens.costInr.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live Action Log + Work Orders Board */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 hud-panel p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Live Action Log (SSE)</h2>
            <span className="text-xs font-mono text-[var(--hud-text-muted)]">
              {snapshot.events.length} events
            </span>
          </div>

          {snapshot.events.length === 0 ? (
            <div className="py-10 text-center text-sm text-[var(--hud-text-muted)]">
              Start a session in Copilot to stream real tool executions, LOTO refusals, and citations.
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--hud-border)] text-[var(--hud-text-muted)] font-mono">
                      <th className="py-2 pr-3">TIME</th>
                      <th className="py-2 pr-3">SESSION</th>
                      <th className="py-2 pr-3">TOOL</th>
                      <th className="py-2 pr-3">RESULT</th>
                      <th className="py-2 text-right">MS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hud-border)]">
                    {snapshot.events.map((evt) => (
                      <tr
                        key={evt.id}
                        className={flashedIds.has(evt.id) ? "animate-row-flash" : ""}
                      >
                        <td className="py-2.5 pr-3 font-mono tabular-nums text-[var(--hud-text-muted)] whitespace-nowrap">
                          {formatShortTime(evt.timestamp)}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[var(--hud-text-muted)] whitespace-nowrap">
                          {evt.session_id.slice(-6)}
                        </td>
                        <td className="py-2.5 pr-3 font-mono font-semibold whitespace-nowrap">
                          {evt.tool}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-mono mr-2 ${
                              evt.status === "ok"
                                ? "bg-[#22C55E]/15 text-[#22C55E]"
                                : evt.status === "refused"
                                ? "bg-[#EF4444]/15 text-[#EF4444]"
                                : "bg-[#F59E0B]/15 text-[#F59E0B]"
                            }`}
                          >
                            {evt.status}
                          </span>
                          <span className="text-[var(--hud-text-secondary)]">{evt.summary}</span>
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          {evt.latency_ms} ms
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="md:hidden space-y-2.5">
                {snapshot.events.map((evt) => (
                  <div
                    key={evt.id}
                    className={`rounded-xl border border-[var(--hud-border)] bg-[var(--hud-surface-subtle)] p-3 text-xs space-y-1 ${
                      flashedIds.has(evt.id) ? "animate-row-flash" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono">
                      <span className="font-bold">{evt.tool}</span>
                      <span>{evt.latency_ms} ms</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-[var(--hud-text-muted)]">
                      <span>{formatShortTime(evt.timestamp)} · {evt.session_id.slice(-6)}</span>
                      <span
                        className={
                          evt.status === "ok"
                            ? "text-[#22C55E]"
                            : evt.status === "refused"
                            ? "text-[#EF4444]"
                            : "text-[#F59E0B]"
                        }
                      >
                        {evt.status}
                      </span>
                    </div>
                    <p className="text-[var(--hud-text-secondary)]">{evt.summary}</p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Work Orders Board Grouped by Priority */}
        <div className="lg:col-span-5 hud-panel p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#22C55E]" />
              <h2 className="text-base font-bold">Work Orders Board</h2>
            </div>
            <span className="text-xs font-mono text-[var(--hud-text-muted)]">
              {snapshot.workOrders.length} total
            </span>
          </div>

          <div className="space-y-3">
            {(
              [
                { key: "emergency_stop", label: "Emergency Stop", border: "border-[#EF4444]/60", badge: "bg-[#EF4444]/15 text-[#EF4444]" },
                { key: "high", label: "High Priority", border: "border-[#F59E0B]/55", badge: "bg-[#F59E0B]/15 text-[#F59E0B]" },
                { key: "medium", label: "Medium Priority", border: "border-[#22D3EE]/50", badge: "bg-[#22D3EE]/15 text-[#22D3EE]" },
                { key: "low", label: "Low Priority", border: "border-[var(--hud-border)]", badge: "bg-white/10 text-[var(--hud-text-muted)]" },
              ] as const
            ).map((grp) => {
              const items = groupedWOs[grp.key];
              if (!items || items.length === 0) return null;
              return (
                <div key={grp.key} className="space-y-2">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--hud-text-muted)]">
                    {grp.label} ({items.length})
                  </div>
                  {items.map((wo) => (
                    <div
                      key={wo.wo_id}
                      className={`rounded-xl border ${grp.border} bg-[var(--hud-surface-subtle)] p-3 text-xs space-y-1.5`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-sm">
                          {wo.wo_id} · {wo.machine_id}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${grp.badge}`}>
                          {wo.priority}
                        </span>
                      </div>
                      <p className="text-[var(--hud-text-secondary)] leading-relaxed">{wo.fault_summary}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--hud-text-muted)]">
                        <span>Parts: {wo.parts_needed.length > 0 ? wo.parts_needed.join(", ") : "None"}</span>
                        <div className="flex items-center gap-2">
                          {wo.cmms_url && (
                            <a
                              href={wo.cmms_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[56px] px-3 py-1.5 rounded-xl border border-[#22C55E]/50 bg-[#22C55E]/12 text-[#22C55E] font-semibold inline-flex items-center gap-1.5 hover:bg-[#22C55E]/22 transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                              <span>MaintainX</span>
                            </a>
                          )}
                          <span className={wo.loto_confirmed ? "text-[#22C55E] font-semibold" : "text-[#F59E0B]"}>
                            {wo.loto_confirmed ? "LOTO ✓" : "Notification"}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Row: Escalations, Debriefs & Spare Parts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Escalations */}
          <div className="hud-panel p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#EF4444]" />
              <h2 className="text-sm font-bold">Escalations</h2>
            </div>
            {snapshot.escalations.length === 0 ? (
              <p className="text-xs text-[var(--hud-text-muted)]">No manual-miss escalations logged.</p>
            ) : (
              <div className="space-y-2.5">
                {snapshot.escalations.map((e) => (
                  <div
                    key={e.id}
                    className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs space-y-1"
                  >
                    <div className="font-mono font-bold text-[#EF4444]">{e.machine_id}</div>
                    <div>{e.reason}</div>
                    {e.query && <div className="font-mono text-[11px] opacity-80">&quot;{e.query}&quot;</div>}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Learned Debriefs */}
          <div className="hud-panel p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-[#A78BFA]" />
              <h2 className="text-sm font-bold">Learned Debriefs</h2>
            </div>
            {snapshot.debriefs.length === 0 ? (
              <p className="text-xs text-[var(--hud-text-muted)]">No technician debriefs saved yet.</p>
            ) : (
              <div className="space-y-2.5">
                {snapshot.debriefs.map((d) => (
                  <div
                    key={d.debrief_id}
                    className="rounded-xl border border-[#A78BFA]/45 bg-[#A78BFA]/10 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono">
                      <span className="font-bold text-[#A78BFA]">
                        {d.debrief_id} · Alarm {d.alarm_code}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-[#A78BFA]/20 text-[10px]">
                        Learned tip
                      </span>
                    </div>
                    <div className="font-medium">{d.root_cause}</div>
                    <div className="text-[var(--hud-text-secondary)]">Tip: {d.tip}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Spare Parts */}
        <div className="lg:col-span-6 hud-panel p-5 space-y-3">
          <h2 className="text-base font-bold">Spare Parts Inventory (Mock CMMS)</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--hud-border)] text-[var(--hud-text-muted)] font-mono">
                  <th className="py-2 pr-3">PART NO</th>
                  <th className="py-2 pr-3">DESCRIPTION</th>
                  <th className="py-2 pr-3">BIN</th>
                  <th className="py-2 text-right">STOCK</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hud-border)]">
                {snapshot.parts.map((part) => (
                  <tr key={part.part_no}>
                    <td className="py-2 pr-3 font-mono font-semibold whitespace-nowrap">
                      {part.part_no}
                    </td>
                    <td className="py-2 pr-3">
                      <div>{part.name}</div>
                      {part.alternative && (
                        <div className="text-[11px] font-mono text-[#F59E0B] mt-0.5">
                          Alt: {part.alternative}
                        </div>
                      )}
                    </td>
                    <td className="py-2 pr-3 font-mono text-[var(--hud-text-muted)]">{part.bin}</td>
                    <td
                      className={`py-2 text-right font-mono tabular-nums font-bold ${
                        part.stock === 0 ? "text-[#EF4444]" : "text-[#22C55E]"
                      }`}
                    >
                      {part.stock}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
