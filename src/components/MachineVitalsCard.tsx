import React from "react";
import { motion } from "motion/react";
import { Activity, HeartPulse } from "lucide-react";

export type TriageLevel = "CRITICAL" | "SERIOUS" | "STABLE" | "RECOVERED";

export interface VitalItem {
  label: string;
  value: string;
  unit?: string;
  state: "normal" | "warning" | "critical" | "unknown";
  normalRange?: string;
}

export interface MachineVitalsCardProps {
  machineId: string;
  machineName: string;
  bay: string;
  triage: TriageLevel;
  alarmLabel: string | null;
  sourceLabel: string;
  vitals: VitalItem[];
}

const TRIAGE_STYLES: Record<
  TriageLevel,
  { badge: string; dot: string; pulse: boolean }
> = {
  CRITICAL: {
    badge: "bg-[#EF4444]/18 border-[#EF4444]/65 text-[var(--triage-critical)]",
    dot: "bg-[#EF4444]",
    pulse: true,
  },
  SERIOUS: {
    badge: "bg-[#F59E0B]/18 border-[#F59E0B]/65 text-[var(--triage-serious)]",
    dot: "bg-[#F59E0B]",
    pulse: false,
  },
  STABLE: {
    badge: "bg-[#22D3EE]/16 border-[#22D3EE]/55 text-[var(--triage-stable)]",
    dot: "bg-[#22D3EE]",
    pulse: false,
  },
  RECOVERED: {
    badge: "bg-[#22C55E]/18 border-[#22C55E]/65 text-[var(--triage-recovered)]",
    dot: "bg-[#22C55E]",
    pulse: true,
  },
};

function MiniEcgTrace({ state }: { state: VitalItem["state"] }) {
  const color =
    state === "critical"
      ? "var(--triage-critical)"
      : state === "warning"
      ? "var(--triage-serious)"
      : state === "normal"
      ? "var(--vital-teal)"
      : "var(--hud-text-muted)";

  if (state === "unknown") {
    return (
      <svg viewBox="0 0 72 20" className="w-16 h-5 opacity-40 shrink-0" aria-hidden="true">
        <line
          x1="2"
          y1="10"
          x2="70"
          y2="10"
          stroke={color}
          strokeWidth="1.4"
          strokeDasharray="3 3"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 72 20" className="w-16 h-5 shrink-0 overflow-hidden" aria-hidden="true">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={state === "critical" ? "mini-ecg-alert" : "mini-ecg-pulse"}
        points={
          state === "critical"
            ? "2,10 14,10 19,2 24,18 29,3 34,17 39,10 52,10 57,3 62,17 67,10 70,10"
            : state === "warning"
            ? "2,11 16,11 22,4 28,16 34,8 40,11 54,11 60,5 66,14 70,11"
            : "2,11 18,11 23,6 28,15 33,4 38,14 43,11 58,11 63,7 67,11 70,11"
        }
      />
    </svg>
  );
}

export const MachineVitalsCard: React.FC<MachineVitalsCardProps> = ({
  machineId,
  machineName,
  bay,
  triage,
  alarmLabel,
  sourceLabel,
  vitals,
}) => {
  const triageStyle = TRIAGE_STYLES[triage];

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 24 }}
      aria-label="Machine Vitals Monitor"
      className="area-vitals hud-panel holo-glass holo-edge p-4 sm:p-5 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-widest text-[var(--vital-teal)]">
            <HeartPulse className="w-3.5 h-3.5 shrink-0" />
            <span>Machine Vitals · {machineId}</span>
          </div>
          <h2 className="text-sm sm:text-base font-bold leading-snug truncate mt-0.5">
            {machineName}
          </h2>
          <div className="text-[11px] font-mono text-[var(--hud-text-muted)] flex items-center gap-2 flex-wrap">
            <span>{bay}</span>
            <span>·</span>
            <span>{sourceLabel}</span>
            {alarmLabel && (
              <>
                <span>·</span>
                <span className="text-[var(--triage-serious)] font-semibold">{alarmLabel}</span>
              </>
            )}
          </div>
        </div>

        {/* Triage Badge */}
        <span
          className={`px-2.5 py-1 rounded-full border text-[11px] font-mono font-bold inline-flex items-center gap-1.5 shrink-0 ${triageStyle.badge} ${
            triage === "RECOVERED" ? "triage-recovered-pulse" : ""
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${triageStyle.dot} ${
              triageStyle.pulse ? "animate-pulse" : ""
            }`}
          />
          <span>{triage}</span>
        </span>
      </div>

      {/* 4 Vitals Tiles */}
      <div className="grid grid-cols-2 gap-2.5">
        {vitals.map((v) => {
          const valColor =
            v.state === "critical"
              ? "text-[var(--triage-critical)]"
              : v.state === "warning"
              ? "text-[var(--triage-serious)]"
              : v.state === "normal"
              ? "text-[var(--vital-teal)]"
              : "text-[var(--hud-text-muted)]";

          return (
            <div
              key={v.label}
              className="rounded-xl border border-[var(--hud-border)] bg-[var(--hud-surface-subtle)] px-3 py-2.5 flex flex-col justify-between gap-1"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--hud-text-muted)] truncate">
                  {v.label}
                </span>
                <MiniEcgTrace state={v.state} />
              </div>

              <div className="flex items-baseline justify-between gap-1.5">
                <span className={`text-base sm:text-lg font-mono font-bold tabular-nums ${valColor}`}>
                  {v.value}
                  {v.unit && v.value !== "—" ? (
                    <span className="text-xs font-normal ml-0.5">{v.unit}</span>
                  ) : null}
                </span>
                {v.normalRange && (
                  <span className="text-[10px] font-mono text-[var(--hud-text-muted)] truncate">
                    {v.normalRange}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[10px] font-mono text-[var(--hud-text-muted)] pt-0.5">
        <span className="inline-flex items-center gap-1">
          <Activity className="w-3 h-3 text-[var(--vital-teal)]" />
          <span>Values reflect HMI / vision / doc telemetry only (&quot;—&quot; when unknown)</span>
        </span>
      </div>
    </motion.section>
  );
};
