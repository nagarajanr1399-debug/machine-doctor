import { EventEmitter } from "events";
import fs from "fs";
import path from "path";
import { CONFIG, getBackendMode } from "./config.ts";
import { DebriefRecord, EscalationEvent, store, ToolActionEvent, WorkOrderRecord } from "./store.ts";

export type LatencySource = "client_vad" | "transcription" | "text" | "photo";

export interface TurnLatencySample {
  sessionId: string;
  timestamp: string;
  replyLatencyMs: number;
  hadToolCall: boolean;
  latency_source: LatencySource;
}

export interface TokenBreakdown {
  audioInTokens: number;
  audioOutTokens: number;
  textInTokens: number;
  textOutTokens: number;
  imageInTokens: number;
  totalTokens: number;
  costUsd: number;
  costInr: number;
}

export interface SessionSummary {
  sessionId: string;
  startedAt: string;
  endedAt?: string;
  stage: string;
  language: string;
  turns: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  tokens: TokenBreakdown;
  lotoConfirmed: boolean;
  refusals: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

class MetricsBus extends EventEmitter {
  private latencies: TurnLatencySample[] = [];
  private sessions = new Map<string, SessionSummary>();
  private runtimeFile = path.resolve(process.cwd(), "data/runtime/metrics.json");

  constructor() {
    super();
    this.loadFromDisk();
  }

  private loadFromDisk() {
    try {
      if (!fs.existsSync(this.runtimeFile)) return;
      const parsed = JSON.parse(fs.readFileSync(this.runtimeFile, "utf-8")) as {
        latencies?: TurnLatencySample[];
        sessions?: SessionSummary[];
      };
      if (Array.isArray(parsed.latencies)) {
        this.latencies = parsed.latencies;
      }
      if (Array.isArray(parsed.sessions)) {
        for (const s of parsed.sessions) {
          this.sessions.set(s.sessionId, s);
        }
      }
    } catch {
      // Ignore corrupt cache
    }
  }

  private persistToDisk() {
    try {
      const dir = path.dirname(this.runtimeFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(
        this.runtimeFile,
        JSON.stringify(
          {
            latencies: this.latencies.slice(0, 500),
            sessions: Array.from(this.sessions.values()).slice(-100),
          },
          null,
          2
        )
      );
    } catch {
      // Non-fatal
    }
  }

  startSession(sessionId: string, language: string): SessionSummary {
    const summary: SessionSummary = {
      sessionId,
      startedAt: new Date().toISOString(),
      stage: "DIAGNOSE",
      language,
      turns: 0,
      p50LatencyMs: 0,
      p95LatencyMs: 0,
      tokens: {
        audioInTokens: 0,
        audioOutTokens: 0,
        textInTokens: 0,
        textOutTokens: 0,
        imageInTokens: 0,
        totalTokens: 0,
        costUsd: 0,
        costInr: 0,
      },
      lotoConfirmed: false,
      refusals: 0,
    };
    this.sessions.set(sessionId, summary);
    this.persistToDisk();
    this.emit("snapshot", this.getSnapshot());
    return summary;
  }

  updateSessionStage(sessionId: string, stage: string, lotoConfirmed: boolean, refusals: number) {
    const s = this.sessions.get(sessionId);
    if (!s) return;
    s.stage = stage;
    s.lotoConfirmed = lotoConfirmed;
    s.refusals = refusals;
    this.persistToDisk();
    this.emit("snapshot", this.getSnapshot());
  }

  updateSessionLanguage(sessionId: string, language: string) {
    const s = this.sessions.get(sessionId);
    if (!s) return;
    s.language = language;
    this.persistToDisk();
    this.emit("snapshot", this.getSnapshot());
  }

  recordTurnLatency(
    sessionId: string,
    replyLatencyMs: number,
    hadToolCall: boolean,
    latencySource: LatencySource = "transcription"
  ) {
    const clamped = Math.max(25, Math.min(20000, Math.round(replyLatencyMs)));
    const sample: TurnLatencySample = {
      sessionId,
      timestamp: new Date().toISOString(),
      replyLatencyMs: clamped,
      hadToolCall,
      latency_source: latencySource,
    };
    this.latencies.unshift(sample);
    if (this.latencies.length > 500) this.latencies.length = 500;

    const s = this.sessions.get(sessionId);
    if (s && latencySource !== "photo") {
      s.turns += 1;
      const sessionSamples = this.latencies
        .filter((l) => l.sessionId === sessionId && l.latency_source !== "photo")
        .map((l) => l.replyLatencyMs)
        .sort((a, b) => a - b);
      s.p50LatencyMs = percentile(sessionSamples, 50);
      s.p95LatencyMs = percentile(sessionSamples, 95);
    }
    this.persistToDisk();
    this.emit("snapshot", this.getSnapshot());
    return sample;
  }

  recordUsageMetadata(
    sessionId: string,
    usage: {
      promptTokenCount?: number;
      responseTokenCount?: number;
      candidatesTokenCount?: number;
      totalTokenCount?: number;
      promptTokensDetails?: Array<{ modality?: string; tokenCount?: number }>;
      responseTokensDetails?: Array<{ modality?: string; tokenCount?: number }>;
    }
  ): TokenBreakdown | null {
    const s = this.sessions.get(sessionId);
    if (!s || !usage) return null;

    let audioIn = 0;
    let textIn = 0;
    let imageIn = 0;
    let audioOut = 0;
    let textOut = 0;

    if (Array.isArray(usage.promptTokensDetails) && usage.promptTokensDetails.length > 0) {
      for (const d of usage.promptTokensDetails) {
        const count = d.tokenCount ?? 0;
        const mod = (d.modality || "").toUpperCase();
        if (mod.includes("AUDIO")) audioIn += count;
        else if (mod.includes("IMAGE") || mod.includes("VIDEO")) imageIn += count;
        else textIn += count;
      }
    } else if (usage.promptTokenCount) {
      audioIn += usage.promptTokenCount;
    }

    const respDetails = usage.responseTokensDetails ?? [];
    if (Array.isArray(respDetails) && respDetails.length > 0) {
      for (const d of respDetails) {
        const count = d.tokenCount ?? 0;
        const mod = (d.modality || "").toUpperCase();
        if (mod.includes("AUDIO")) audioOut += count;
        else textOut += count;
      }
    } else {
      const respCount = usage.responseTokenCount ?? usage.candidatesTokenCount ?? 0;
      audioOut += respCount;
    }

    const nextAudioIn = Math.max(s.tokens.audioInTokens, audioIn);
    const nextAudioOut = Math.max(s.tokens.audioOutTokens, audioOut);
    const nextTextIn = Math.max(s.tokens.textInTokens, textIn);
    const nextTextOut = Math.max(s.tokens.textOutTokens, textOut);
    const nextImageIn = Math.max(s.tokens.imageInTokens, imageIn);

    const rates = CONFIG.ratesUsdPerMillion;
    const costUsd =
      (nextAudioIn / 1_000_000) * rates.audioIn +
      (nextAudioOut / 1_000_000) * rates.audioOut +
      (nextTextIn / 1_000_000) * rates.textIn +
      (nextTextOut / 1_000_000) * rates.textOut +
      (nextImageIn / 1_000_000) * rates.imageIn;

    s.tokens = {
      audioInTokens: nextAudioIn,
      audioOutTokens: nextAudioOut,
      textInTokens: nextTextIn,
      textOutTokens: nextTextOut,
      imageInTokens: nextImageIn,
      totalTokens: nextAudioIn + nextAudioOut + nextTextIn + nextTextOut + nextImageIn,
      costUsd: Number(costUsd.toFixed(6)),
      costInr: Number((costUsd * CONFIG.usdInr).toFixed(2)),
    };

    this.persistToDisk();
    this.emit("snapshot", this.getSnapshot());
    return s.tokens;
  }

  endSession(sessionId: string) {
    const s = this.sessions.get(sessionId);
    if (s && !s.endedAt) {
      s.endedAt = new Date().toISOString();
      this.persistToDisk();
      this.emit("snapshot", this.getSnapshot());
    }
  }

  emitToolEvent(evt: ToolActionEvent) {
    this.emit("tool_event", evt);
    this.emit("snapshot", this.getSnapshot());
  }

  emitWorkOrder(wo: WorkOrderRecord) {
    this.emit("work_order", wo);
    this.emit("snapshot", this.getSnapshot());
  }

  emitEscalation(esc: EscalationEvent) {
    this.emit("escalation", esc);
    this.emit("snapshot", this.getSnapshot());
  }

  emitDebrief(dbr: DebriefRecord) {
    this.emit("debrief", dbr);
    this.emit("snapshot", this.getSnapshot());
  }

  getSession(sessionId: string): SessionSummary | undefined {
    return this.sessions.get(sessionId);
  }

  resetMetrics() {
    this.latencies = [];
    this.sessions.clear();
    try {
      if (fs.existsSync(this.runtimeFile)) {
        fs.unlinkSync(this.runtimeFile);
      }
    } catch {
      // Non-fatal
    }
    this.persistToDisk();
    this.emit("snapshot", this.getSnapshot());
  }

  getSnapshot() {
    const voiceLatencies = this.latencies.filter((l) => l.latency_source !== "photo");
    const photoLatencies = this.latencies.filter((l) => l.latency_source === "photo");

    const allSamples = voiceLatencies.map((l) => l.replyLatencyMs).sort((a, b) => a - b);
    const noToolSamples = voiceLatencies
      .filter((l) => !l.hadToolCall)
      .map((l) => l.replyLatencyMs)
      .sort((a, b) => a - b);
    const photoSamples = photoLatencies.map((l) => l.replyLatencyMs).sort((a, b) => a - b);

    const sessionsList = Array.from(this.sessions.values()).reverse();
    const totalCostInr = sessionsList.reduce((sum, s) => sum + s.tokens.costInr, 0);
    const avgCostInr =
      sessionsList.length > 0 ? Number((totalCostInr / sessionsList.length).toFixed(2)) : 0;

    return {
      model: CONFIG.liveModel,
      embedModel: CONFIG.embedModel,
      backend: getBackendMode(),
      usdInr: CONFIG.usdInr,
      p50LatencyMs: percentile(allSamples, 50),
      p95LatencyMs: percentile(allSamples, 95),
      noToolP50Ms: percentile(noToolSamples, 50),
      visionReplyP50Ms: percentile(photoSamples, 50),
      visionTurnCount: photoSamples.length,
      turnCount: allSamples.length,
      totalCostInr: Number(totalCostInr.toFixed(2)),
      avgCostInr,
      sessions: sessionsList.slice(0, 20),
      events: store.listEvents(50),
      workOrders: store.listWorkOrders(),
      escalations: store.listEscalations(),
      debriefs: store.listDebriefs(),
      parts: store.listParts(),
      machines: store.listMachines(),
      recentLatencies: voiceLatencies.slice(0, 20),
    };
  }

  getMarkdownReport(): string {
    const snap = this.getSnapshot();
    const toolAgg = new Map<string, { count: number; totalMs: number }>();
    for (const evt of store.listEvents(200)) {
      const cur = toolAgg.get(evt.tool) ?? { count: 0, totalMs: 0 };
      cur.count += 1;
      cur.totalMs += evt.latency_ms;
      toolAgg.set(evt.tool, cur);
    }

    const lines = [
      `# Measured Metrics Export`,
      ``,
      `Generated: ${new Date().toISOString()}`,
      `Model: \`${snap.model}\` (${snap.backend}) · Embeddings: \`${snap.embedModel}\``,
      ``,
      `## Session & Turn Latency / Cost`,
      ``,
      `| Metric | Measured Value |`,
      `| --- | --- |`,
      `| Calls recorded | ${snap.sessions.length} |`,
      `| Turns recorded | ${snap.turnCount} |`,
      `| Reply latency p50 | ${snap.p50LatencyMs > 0 ? `${snap.p50LatencyMs} ms` : "TO MEASURE"} |`,
      `| Reply latency p95 | ${snap.p95LatencyMs > 0 ? `${snap.p95LatencyMs} ms` : "TO MEASURE"} |`,
      `| No-tool reply p50 | ${snap.noToolP50Ms > 0 ? `${snap.noToolP50Ms} ms` : "TO MEASURE"} |`,
      `| Avg cost per call | ${snap.sessions.length > 0 ? `₹${snap.avgCostInr.toFixed(2)}` : "TO MEASURE"} |`,
      `| Total cost | ₹${snap.totalCostInr.toFixed(2)} |`,
      ``,
      `## Tool Latency`,
      ``,
      `| Tool | Calls | Avg Latency (ms) |`,
      `| --- | --- | --- |`,
    ];

    if (toolAgg.size === 0) {
      lines.push(`| (none yet) | 0 | — |`);
    } else {
      for (const [tool, stats] of toolAgg.entries()) {
        lines.push(`| \`${tool}\` | ${stats.count} | ${Math.round(stats.totalMs / stats.count)} |`);
      }
    }

    return lines.join("\n");
  }
}

export const metricsBus = new MetricsBus();
