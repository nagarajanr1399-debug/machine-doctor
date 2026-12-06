import React, { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Database,
  FileUp,
  Loader2,
  Play,
  Search,
  Sparkles,
  XCircle,
} from "lucide-react";

interface RagHit {
  doc_id: string;
  page: number;
  score: number;
  text: string;
  source: string;
}

interface SelfTestCheck {
  name: string;
  pass: boolean;
  detail: string;
}

interface SelfTestResult {
  ok: boolean;
  checks: SelfTestCheck[];
}

interface KnowledgeStats {
  totalChunks: number;
  manualChunks: number;
  debriefChunks: number;
  uploadedChunks?: number;
  manualCount: number;
  debriefCount: number;
  uploadedCount?: number;
}

interface KnowledgeDocItem {
  doc_id: string;
  title: string;
  source: "manual" | "debrief" | "uploaded";
  pageCount: number;
  chunkCount: number;
  machine_ids: string[];
}

function highlightQueryTerms(text: string, query: string): React.ReactNode {
  const tokens = Array.from(
    new Set(
      query
        .trim()
        .split(/\s+/)
        .map((t) => t.replace(/[^a-zA-Z0-9\u0B80-\u0BFF-]/g, ""))
        .filter((t) => t.length >= 2)
    )
  );
  if (tokens.length === 0) return text;
  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(regex);
  return parts.map((part, i) =>
    regex.test(part) ? (
      <mark
        key={i}
        className="px-1 rounded bg-[#22D3EE]/25 text-[#22D3EE] font-semibold"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

const MACHINE_FILTERS = ["ALL", "VMC-2", "VMC-3", "IM-1"] as const;

export const ManualsAndTests: React.FC = () => {
  const [query, setQuery] = useState("spindle overload alarm 2001");
  const [machineId, setMachineId] = useState<string>("VMC-2");
  const [searchStatus, setSearchStatus] = useState<string | null>(null);
  const [searchLatency, setSearchLatency] = useState<number | null>(null);
  const [hits, setHits] = useState<RagHit[]>([]);
  const [searching, setSearching] = useState(false);

  const [embedModel, setEmbedModel] = useState("gemini-embedding-2");
  const [stats, setStats] = useState<KnowledgeStats | null>(null);
  const [docs, setDocs] = useState<KnowledgeDocItem[]>([]);
  const [requiresAdminCode, setRequiresAdminCode] = useState(false);
  const [adminCode, setAdminCode] = useState<string>(() => {
    try {
      return sessionStorage.getItem("md_admin_code") || "";
    } catch {
      return "";
    }
  });
  const [showAdminPrompt, setShowAdminPrompt] = useState(false);
  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);
  const [uploadingManual, setUploadingManual] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const manualUploadInputRef = useRef<HTMLInputElement | null>(null);

  const [selfTest, setSelfTest] = useState<SelfTestResult | null>(null);
  const [revealedCount, setRevealedCount] = useState(0);
  const [testing, setTesting] = useState(false);

  const saveAdminCode = (code: string) => {
    setAdminCode(code);
    try {
      if (code) sessionStorage.setItem("md_admin_code", code);
      else sessionStorage.removeItem("md_admin_code");
    } catch {
      // ignore
    }
  };

  const loadKnowledgeList = () => {
    void fetch("/api/manuals/list")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        if (data.embedModel) setEmbedModel(data.embedModel);
        if (data.knowledgeStats) setStats(data.knowledgeStats);
        if (Array.isArray(data.docs)) setDocs(data.docs);
      })
      .catch(() => undefined);
  };

  useEffect(() => {
    loadKnowledgeList();
    void fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((h) => {
        if (h?.requiresAdminCode) {
          setRequiresAdminCode(true);
        }
      })
      .catch(() => undefined);
  }, []);

  const handleManualUpload = async (file: File, codeOverride?: string) => {
    if (file.size > 15 * 1024 * 1024) {
      setUploadNotice({ ok: false, text: "File exceeds 15 MB maximum limit." });
      return;
    }
    const effectiveCode = (codeOverride ?? adminCode).trim();
    if (requiresAdminCode && !effectiveCode) {
      setPendingUploadFile(file);
      setShowAdminPrompt(true);
      return;
    }
    setUploadingManual(true);
    setUploadNotice(null);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || "");
          const idx = res.indexOf(",");
          resolve(idx >= 0 ? res.slice(idx + 1) : res);
        };
        reader.onerror = () => reject(new Error("Could not read file."));
        reader.readAsDataURL(file);
      });

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (effectiveCode) {
        headers["x-admin-code"] = effectiveCode;
      }

      const res = await fetch("/api/manuals/upload", {
        method: "POST",
        headers,
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          dataBase64,
        }),
      });
      const data = await res.json();
      if (res.status === 401) {
        setRequiresAdminCode(true);
        setPendingUploadFile(file);
        setShowAdminPrompt(true);
        throw new Error(data.error || "Admin code required to upload manuals.");
      }
      if (!res.ok) {
        throw new Error(data.error || "Failed to index manual");
      }
      setShowAdminPrompt(false);
      setPendingUploadFile(null);
      if (data.knowledgeStats) setStats(data.knowledgeStats);
      if (Array.isArray(data.docs)) setDocs(data.docs);
      setUploadNotice({
        ok: true,
        text: `Indexed ${data.doc_id} (${data.pagesIndexed} pages, ${data.chunksAdded} chunks) — searchable now.`,
      });
    } catch (err) {
      setUploadNotice({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to upload manual.",
      });
    } finally {
      setUploadingManual(false);
    }
  };

  const runSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      const params = new URLSearchParams({ q: query.trim() });
      if (machineId !== "ALL") params.set("machine_id", machineId);
      const res = await fetch(`/api/manuals/search?${params.toString()}`);
      const data = await res.json();
      setSearchStatus(data.status);
      setSearchLatency(data.searchLatencyMs);
      setHits(data.hits ?? []);
      if (data.knowledgeStats) setStats(data.knowledgeStats);
      if (data.embedModel) setEmbedModel(data.embedModel);
    } finally {
      setSearching(false);
    }
  };

  const runSelfTest = async () => {
    setTesting(true);
    setRevealedCount(0);
    setSelfTest(null);
    try {
      const res = await fetch("/api/selftest");
      const data = (await res.json()) as SelfTestResult;
      setSelfTest(data);
      // Animate checks resolving sequentially
      for (let i = 1; i <= data.checks.length; i++) {
        window.setTimeout(() => {
          setRevealedCount(i);
          if (i === data.checks.length) setTesting(false);
        }, i * 160);
      }
      if (data.checks.length === 0) setTesting(false);
    } catch {
      setTesting(false);
    }
  };

  const passedCount = selfTest ? selfTest.checks.filter((c) => c.pass).length : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-[#22D3EE]">
            <BookOpen className="w-3.5 h-3.5" />
            <span>RAG GROUNDING & GUARD VERIFICATION</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight mt-0.5">Knowledge Lab</h1>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Manual Search & Result Cards */}
        <div className="lg:col-span-7 hud-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold">Manual & Debrief Semantic Search</h2>
            {searchStatus && (
              <span className="text-xs font-mono text-[var(--hud-text-muted)]">
                {searchStatus} · {searchLatency} ms · {hits.length} hits
              </span>
            )}
          </div>

          {/* Machine Filter Chips */}
          <div className="flex flex-wrap gap-2">
            {MACHINE_FILTERS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMachineId(m)}
                className={`hud-btn min-h-[40px] px-3.5 py-1.5 rounded-full border text-xs font-mono transition-colors ${
                  machineId === m
                    ? "border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE] font-bold"
                    : "border-[var(--hud-border)] bg-[var(--hud-chip-bg)] text-[var(--hud-text-muted)]"
                }`}
              >
                {m === "ALL" ? "ALL Machines" : m}
              </button>
            ))}
          </div>

          {/* Glowing Search Bar */}
          <form onSubmit={(e) => void runSearch(e)} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#22D3EE] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search alarm, symptom, or Tanglish/Tamil phrase…"
                className="w-full min-h-[48px] pl-10 pr-4 py-2 text-[15px] rounded-xl border border-[var(--hud-border-strong)] bg-[var(--hud-input-bg)] focus:border-[#22D3EE] focus:shadow-[0_0_20px_rgba(34,211,238,0.22)] transition-shadow"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="hud-btn min-h-[48px] px-5 py-2 rounded-xl bg-[#22D3EE] hover:bg-cyan-300 text-[#07090D] text-sm font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              <span>{searching ? "Searching…" : "Search"}</span>
            </button>
          </form>

          {searching ? (
            <div className="space-y-3">
              <div className="h-24 rounded-xl hud-skeleton" />
              <div className="h-24 rounded-xl hud-skeleton" />
            </div>
          ) : searchStatus === "no_match" ? (
            <div className="rounded-2xl border border-[#F59E0B]/60 bg-[#F59E0B]/12 p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
              <div className="space-y-1 text-sm">
                <div className="font-bold text-[#F59E0B]">No grounded match above threshold</div>
                <p className="text-[var(--hud-text-secondary)]">
                  The agent will refuse to guess (&quot;Idhu manual la illa. Naan guess panna maatten.&quot;)
                  and offer supervisor escalation.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {hits.map((h, i) => (
                <motion.div
                  key={`${h.doc_id}-${h.page}-${i}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-2xl border border-[var(--hud-border)] bg-[var(--hud-surface-subtle)] p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm">
                        {h.doc_id} · page {h.page}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${
                          h.source === "debrief"
                            ? "bg-[#A78BFA]/20 text-[#A78BFA]"
                            : h.source === "uploaded"
                            ? "bg-[#2DD4BF]/20 text-[#2DD4BF]"
                            : "bg-[#22D3EE]/15 text-[#22D3EE]"
                        }`}
                      >
                        {h.source === "debrief"
                          ? "Technician note"
                          : h.source === "uploaded"
                          ? "User-uploaded"
                          : "Manual"}
                      </span>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[var(--hud-text-muted)]">
                      score {h.score.toFixed(2)}
                    </span>
                  </div>

                  {/* 0-1 Score Bar */}
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#A78BFA] to-[#22D3EE]"
                      style={{ width: `${Math.min(100, Math.round(h.score * 100))}%` }}
                    />
                  </div>

                  <p className="text-sm whitespace-pre-line leading-relaxed text-[var(--hud-text-secondary)]">
                    {highlightQueryTerms(h.text, query)}
                  </p>
                </motion.div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Self-Test Runner + Knowledge Base Stats Card */}
        <div className="lg:col-span-5 space-y-5">
          {/* Knowledge Base Metadata Card */}
          <div className="hud-panel holo-edge p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-[#A78BFA]" />
                <h2 className="text-base font-bold">Knowledge Base</h2>
              </div>
              <span className="px-2.5 py-0.5 rounded-full border border-[#22C55E]/50 bg-[#22C55E]/15 text-[#22C55E] text-[11px] font-mono font-semibold">
                all synthetic
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl border border-[var(--hud-border)] bg-[var(--hud-surface-subtle)] p-2.5">
                <div className="text-xl font-mono font-bold tabular-nums text-[#22D3EE]">
                  {stats?.totalChunks ?? "—"}
                </div>
                <div className="text-[11px] font-mono text-[var(--hud-text-muted)]">Chunks</div>
              </div>
              <div className="rounded-xl border border-[var(--hud-border)] bg-[var(--hud-surface-subtle)] p-2.5">
                <div className="text-xl font-mono font-bold tabular-nums">
                  {stats?.manualCount ?? "—"}
                </div>
                <div className="text-[11px] font-mono text-[var(--hud-text-muted)]">Manuals</div>
              </div>
              <div className="rounded-xl border border-[var(--hud-border)] bg-[var(--hud-surface-subtle)] p-2.5">
                <div className="text-xl font-mono font-bold tabular-nums text-[#A78BFA]">
                  {stats?.debriefChunks ?? "—"}
                </div>
                <div className="text-[11px] font-mono text-[var(--hud-text-muted)]">Debriefs</div>
              </div>
            </div>

            <div className="text-xs font-mono text-[var(--hud-text-muted)] flex items-center justify-between pt-1">
              <span>Embedding model</span>
              <span className="text-[#22D3EE]">{embedModel}</span>
            </div>

            {/* Add Manual Upload Control (C2) */}
            <div className="pt-3 border-t border-[var(--hud-border)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold">Indexed Manuals ({docs.length})</div>
                  <div className="text-[11px] text-[var(--hud-text-muted)]">
                    PDF, MD, or TXT (max 30 pages / 15 MB)
                  </div>
                </div>
                <button
                  type="button"
                  disabled={uploadingManual}
                  onClick={() => {
                    if (requiresAdminCode && !adminCode.trim()) {
                      setShowAdminPrompt(true);
                      return;
                    }
                    manualUploadInputRef.current?.click();
                  }}
                  className="hud-btn min-h-[38px] px-3 py-1.5 rounded-xl bg-[#22D3EE] hover:bg-cyan-300 text-[#07090D] text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                >
                  {uploadingManual ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileUp className="w-3.5 h-3.5" />
                  )}
                  <span>{uploadingManual ? "Indexing…" : "Add manual"}</span>
                </button>
                <input
                  ref={manualUploadInputRef}
                  type="file"
                  accept="application/pdf,.pdf,.md,.txt,text/plain,text/markdown"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void handleManualUpload(file);
                  }}
                />
              </div>

              {showAdminPrompt && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = adminCode.trim();
                    saveAdminCode(clean);
                    setShowAdminPrompt(false);
                    if (pendingUploadFile && clean) {
                      const fileToUpload = pendingUploadFile;
                      setPendingUploadFile(null);
                      void handleManualUpload(fileToUpload, clean);
                    } else if (clean) {
                      manualUploadInputRef.current?.click();
                    }
                  }}
                  className="rounded-xl border border-[#F59E0B]/55 bg-[#F59E0B]/10 p-2.5 flex items-center gap-2"
                >
                  <input
                    type="password"
                    value={adminCode}
                    onChange={(e) => saveAdminCode(e.target.value)}
                    placeholder="Admin code (x-admin-code)…"
                    className="flex-1 min-h-[36px] px-2.5 py-1 rounded-lg border border-[var(--hud-border-strong)] bg-[var(--hud-input-bg)] text-xs font-mono"
                  />
                  <button
                    type="submit"
                    className="hud-btn min-h-[36px] px-3 py-1 rounded-lg bg-[#F59E0B] text-[#07090D] text-xs font-bold shrink-0"
                  >
                    Unlock
                  </button>
                </form>
              )}

              {uploadNotice && (
                <div
                  className={`rounded-xl border px-3 py-2 text-xs ${
                    uploadNotice.ok
                      ? "border-[#22C55E]/55 bg-[#22C55E]/12 text-[#22C55E]"
                      : "border-[#EF4444]/55 bg-[#EF4444]/12 text-[#EF4444]"
                  }`}
                >
                  {uploadNotice.text}
                </div>
              )}

              {docs.length > 0 && (
                <div className="space-y-1.5 max-h-48 overflow-y-auto thin-scrollbar pr-1">
                  {docs.map((d) => (
                    <div
                      key={d.doc_id}
                      className="rounded-xl border border-[var(--hud-border)] bg-[var(--hud-surface-subtle)] px-3 py-2 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-bold truncate">{d.doc_id}</div>
                        <div className="text-[11px] text-[var(--hud-text-muted)] truncate">
                          {d.title} · {d.pageCount} p.
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono shrink-0 ${
                          d.source === "uploaded"
                            ? "bg-[#2DD4BF]/18 text-[#2DD4BF] border border-[#2DD4BF]/40"
                            : "bg-white/10 text-[var(--hud-text-muted)]"
                        }`}
                      >
                        {d.source === "uploaded" ? "User-uploaded" : "Synthetic seed"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Sequenced Self-Test Panel */}
          <div className="hud-panel p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#F59E0B]" />
                <h2 className="text-base font-bold">Automated Self-Test</h2>
              </div>

              <button
                type="button"
                onClick={() => void runSelfTest()}
                disabled={testing}
                className="hud-btn min-h-[44px] px-4 py-2 rounded-xl bg-[#F59E0B] hover:bg-amber-400 text-[#07090D] text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                <span>{testing ? "Running…" : "Run self-test"}</span>
              </button>
            </div>

            <p className="text-xs text-[var(--hud-text-muted)] leading-relaxed">
              Verifies CMMS seeds, RAG grounding, off-manual refusal, LOTO split intents,
              machine-switch relock, and single-yes verbal read-back confirmation.
            </p>

            {selfTest && (
              <div className="space-y-2.5 pt-2 border-t border-[var(--hud-border)]">
                {selfTest.checks.map((c, idx) => {
                  const revealed = idx < revealedCount;
                  return (
                    <div
                      key={c.name}
                      className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 transition-all ${
                        !revealed
                          ? "border-[var(--hud-border)] bg-[var(--hud-surface-subtle)] opacity-70"
                          : c.pass
                          ? "border-[#22C55E]/50 bg-[#22C55E]/10"
                          : "border-[#EF4444]/60 bg-[#EF4444]/10"
                      }`}
                    >
                      {!revealed ? (
                        <Loader2 className="w-4 h-4 text-[#22D3EE] animate-spin shrink-0 mt-0.5" />
                      ) : c.pass ? (
                        <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold">{c.name}</div>
                        <div className="font-mono text-[11px] text-[var(--hud-text-muted)] mt-0.5 break-words">
                          {revealed ? c.detail : "Checking…"}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {!testing && (
                  <div
                    className={`rounded-xl border px-4 py-3 flex items-center justify-between font-mono text-sm font-bold ${
                      selfTest.ok
                        ? "border-[#22C55E]/60 bg-[#22C55E]/15 text-[#22C55E]"
                        : "border-[#EF4444]/60 bg-[#EF4444]/15 text-[#EF4444]"
                    }`}
                  >
                    <span>Final Score</span>
                    <span>
                      {passedCount}/{selfTest.checks.length} passed
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
