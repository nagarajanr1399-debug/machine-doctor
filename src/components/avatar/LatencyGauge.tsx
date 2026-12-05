import React, { useMemo } from "react";
import { motion, useReducedMotion } from "motion/react";
import { AudioLines, Factory, MicOff, Volume2, VolumeX } from "lucide-react";

interface Props {
  lastLatencyMs: number | null;
  samplesMs: number[];
  pulseKey: number;
  rnnoiseOn: boolean;
  rnnoiseReady: boolean | null;
  noiseOn: boolean;
  rnnoiseTitle: string;
  factoryNoiseLabel: string;
  onToggleRnnoise: () => void;
  onToggleNoise: () => void;
}

function computeClientP50(samples: number[]): number | null {
  if (samples.length === 0) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) * 0.5)] ?? null;
}

export const LatencyGauge: React.FC<Props> = ({
  lastLatencyMs,
  samplesMs,
  pulseKey,
  rnnoiseOn,
  rnnoiseReady,
  noiseOn,
  rnnoiseTitle,
  factoryNoiseLabel,
  onToggleRnnoise,
  onToggleNoise,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const sessionP50Ms = useMemo(() => computeClientP50(samplesMs), [samplesMs]);

  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const progress =
    lastLatencyMs === null
      ? 0
      : Math.max(0.06, Math.min(1, lastLatencyMs / 2000));
  const strokeDashoffset = circumference * (1 - progress);

  const gaugeColor =
    lastLatencyMs === null
      ? "#22D3EE"
      : lastLatencyMs < 1000
      ? "#22C55E"
      : lastLatencyMs <= 1500
      ? "#F59E0B"
      : "#EF4444";

  const formattedLast =
    lastLatencyMs !== null ? `${(lastLatencyMs / 1000).toFixed(2)} s` : "—";
  const formattedP50 =
    sessionP50Ms !== null ? `${(sessionP50Ms / 1000).toFixed(2)} s` : "—";

  return (
    <div className="flex flex-col items-center justify-center gap-2.5 select-none">
      {/* Circular SVG Reply-Latency Gauge */}
      <div className="relative w-32 h-32 flex items-center justify-center">
        {/* Brief glow pulse whenever a new latency sample arrives */}
        {pulseKey > 0 && !prefersReducedMotion && (
          <motion.div
            key={pulseKey}
            initial={{ opacity: 0.78, scale: 0.88 }}
            animate={{ opacity: 0, scale: 1.24 }}
            transition={{ duration: 0.65, ease: "easeOut" }}
            className="absolute inset-0 rounded-full pointer-events-none"
            style={{
              boxShadow: `0 0 26px ${gaugeColor}`,
              border: `2px solid ${gaugeColor}`,
            }}
            aria-hidden="true"
          />
        )}

        <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="var(--hud-border)"
            strokeWidth="8"
          />
          <motion.circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke={gaugeColor}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={false}
            animate={{ strokeDashoffset }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 180, damping: 22 }
            }
            style={{
              filter:
                lastLatencyMs !== null ? `drop-shadow(0 0 6px ${gaugeColor}66)` : undefined,
            }}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
          <span
            className="text-lg font-mono font-bold tabular-nums leading-none"
            style={{ color: lastLatencyMs !== null ? gaugeColor : "var(--hud-text)" }}
          >
            {formattedLast}
          </span>
        </div>
      </div>

      {/* Session client-computed p50 */}
      <div className="text-xs font-mono tabular-nums text-[var(--hud-text-muted)]">
        p50 {formattedP50}
      </div>

      {/* Icon-only chips for RNNoise ON/OFF and Factory noise ON/OFF */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleRnnoise}
          aria-pressed={rnnoiseOn}
          aria-label={`RNNoise ${rnnoiseReady === false ? "N/A" : rnnoiseOn ? "ON" : "OFF"}`}
          title={rnnoiseTitle}
          className={`hud-btn min-h-[56px] min-w-[56px] rounded-2xl border flex items-center justify-center transition-colors ${
            rnnoiseOn && rnnoiseReady !== false
              ? "border-[#22C55E]/70 bg-[#22C55E]/15 text-[#22C55E]"
              : "border-[var(--hud-border-strong)] bg-[var(--hud-chip-bg)] text-[var(--hud-text-muted)]"
          }`}
        >
          {rnnoiseOn && rnnoiseReady !== false ? (
            <AudioLines className="w-5 h-5" />
          ) : (
            <MicOff className="w-5 h-5" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleNoise}
          aria-pressed={noiseOn}
          aria-label={`${factoryNoiseLabel} ${noiseOn ? "ON" : "OFF"}`}
          title={`${factoryNoiseLabel} ${noiseOn ? "ON" : "OFF"}`}
          className={`hud-btn min-h-[56px] min-w-[56px] rounded-2xl border flex items-center justify-center gap-1 px-2.5 transition-colors ${
            noiseOn
              ? "border-[#F59E0B]/80 bg-[#F59E0B]/18 text-[#F59E0B]"
              : "border-[var(--hud-border-strong)] bg-[var(--hud-chip-bg)] text-[var(--hud-text-muted)]"
          }`}
        >
          <Factory className="w-4 h-4 shrink-0" />
          {noiseOn ? (
            <Volume2 className="w-4 h-4 shrink-0" />
          ) : (
            <VolumeX className="w-4 h-4 shrink-0" />
          )}
        </button>
      </div>
    </div>
  );
};
