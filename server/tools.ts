import { Behavior, FunctionDeclaration, Type } from "@google/genai";
import { SessionGuard } from "./guard.ts";
import { metricsBus } from "./metrics.ts";
import { SessionStage } from "./prompts.ts";
import { ragEngine } from "./rag.ts";
import { store, ToolActionEvent } from "./store.ts";

export const TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "search_machine_manuals",
    description:
      "Searches factory maintenance manuals, safety SOPs, and saved technician debrief notes. Always call this before answering technical, brand, price, or troubleshooting questions. Translate the technician's words into a short English query.",
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "Short English search query (translate the technician's words into English) describing the alarm, symptom, or component.",
        },
        machine_id: {
          type: Type.STRING,
          description: "Machine ID if known (e.g., VMC-2, VMC-3, IM-1, or ALL).",
        },
        alarm_code: {
          type: Type.STRING,
          description: "Alarm code if visible or reported (e.g., 2001, 3010).",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "check_spare_parts_inventory",
    description:
      "Checks spare parts stock count, bin location, and approved alternatives for a part name or part number.",
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        part_query: {
          type: Type.STRING,
          description: "Part name or part number in English (e.g., fan motor, SP-FAN-24V, bearing, SP-BRG-7014).",
        },
        machine_id: {
          type: Type.STRING,
          description: "Optional machine ID filter (e.g., VMC-2, VMC-3, IM-1).",
        },
      },
      required: ["part_query"],
    },
  },
  {
    name: "create_maintenance_work_order",
    description:
      "Creates a maintenance work order in the plant CMMS. Write all arguments in English. FIRST call with user_confirmed=false to get the official read-back, speak it aloud in the technician's language, and ask for yes. Only after the technician says yes, call again with the SAME arguments and user_confirmed=true.",
    behavior: Behavior.BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        machine_id: {
          type: Type.STRING,
          description: "Machine ID (e.g., VMC-2, VMC-3, IM-1).",
        },
        fault_summary: {
          type: Type.STRING,
          description: "Concise English summary of alarm code and fault symptom (start with 'escalated:' for manual-miss notifications).",
        },
        parts_needed: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "List of spare part numbers or English names used or needed.",
        },
        priority: {
          type: Type.STRING,
          enum: ["low", "medium", "high", "emergency_stop"],
          description: "Work order priority level.",
        },
        user_confirmed: {
          type: Type.BOOLEAN,
          description: "Set false first to obtain the official read-back; set true ONLY after technician confirms yes.",
        },
      },
      required: ["machine_id", "fault_summary", "priority", "user_confirmed"],
    },
  },
  {
    name: "ingest_technician_debrief",
    description:
      "Saves a senior technician's spoken repair debrief into the searchable plant knowledge base. Write all arguments in English. FIRST call with user_confirmed=false to get the official read-back, speak it aloud in the technician's language, and ask for yes. Only after yes, call again with the SAME arguments and user_confirmed=true.",
    behavior: Behavior.BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        machine_id: {
          type: Type.STRING,
          description: "Machine ID (e.g., VMC-2, VMC-3, IM-1).",
        },
        alarm_code: {
          type: Type.STRING,
          description: "Alarm code related to the debrief (e.g., 2001).",
        },
        root_cause: {
          type: Type.STRING,
          description: "Root cause in English identified by the senior technician.",
        },
        fix_steps: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Numbered repair steps performed.",
        },
        parts_used: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Parts used during the repair.",
        },
        tip: {
          type: Type.STRING,
          description: "Practical tip for the next technician.",
        },
        user_confirmed: {
          type: Type.BOOLEAN,
          description: "Set false first for read-back; set true ONLY after technician says yes.",
        },
      },
      required: ["machine_id", "alarm_code", "root_cause", "fix_steps", "tip", "user_confirmed"],
    },
  },
];

export interface ToolExecutionCallbacks {
  onCitation?: (citations: Array<{ doc_id: string; page: number; source: string; score: number }>) => void;
  onStageHint?: (nextStage: SessionStage, ctx?: { machineId?: string; alarmCode?: string }) => void;
  onEscalateOverlay?: (info: { machineId: string; query: string }) => void;
  onManualMatch?: () => void;
  onToolEvent?: (evt: ToolActionEvent) => void;
  onWorkOrderCreated?: (wo: {
    wo_id: string;
    machine_id: string;
    fault_summary: string;
    parts_needed: string[];
    priority: string;
  }) => void;
  onNeedsConfirmation?: (info: { tool: string; readback: string; args: Record<string, unknown> }) => void;
  onDebriefSaved?: (debriefId: string) => void;
}

export async function executeToolCall(
  sessionId: string,
  guard: SessionGuard,
  name: string,
  args: Record<string, unknown>,
  callbacks?: ToolExecutionCallbacks
): Promise<Record<string, unknown>> {
  const start = Date.now();
  let status: ToolActionEvent["status"] = "ok";
  let summary = "";
  let responsePayload: Record<string, unknown> = {};

  try {
    if (name === "search_machine_manuals") {
      const query = String(args.query || "");
      const machineId = args.machine_id ? String(args.machine_id) : undefined;
      const alarmCode = args.alarm_code ? String(args.alarm_code) : undefined;

      const res = await ragEngine.search(query, machineId, alarmCode, 3);
      if (res.status === "no_match" || res.hits.length === 0) {
        status = "no_match";
        summary = `No manual match for "${query.slice(0, 48)}"`;
        const esc = store.recordEscalation({
          session_id: sessionId,
          machine_id: machineId || "UNKNOWN",
          reason: "No manual match above confidence threshold",
          query,
        });
        metricsBus.emitEscalation(esc);
        callbacks?.onEscalateOverlay?.({ machineId: machineId || "UNKNOWN", query });
        responsePayload = {
          status: "no_match",
          message:
            "No matching information found in the factory manuals. Do NOT guess. Say in the user's language: 'Idhu manual la illa. Naan guess panna maatten. Supervisor-ku sollattuma?'",
        };
      } else {
        // NOTE: Do NOT call guard.markLotoSpoken() here; lotoSpoken is set only when agent speaks LOTO steps!
        callbacks?.onManualMatch?.();
        const citations = res.hits.map((h) => ({
          doc_id: h.doc_id,
          page: h.page,
          source: h.source,
          score: h.score,
        }));
        callbacks?.onCitation?.(citations);
        summary = `${res.hits[0].doc_id} p.${res.hits[0].page} (${res.hits.length} hits)`;
        responsePayload = {
          status: "ok",
          chunks: res.hits.map((h) => ({
            citation: `${h.doc_id}, page ${h.page}`,
            source: h.source === "debrief" ? "technician note" : "manual",
            score: h.score,
            content: h.text,
          })),
        };
      }
    } else if (name === "check_spare_parts_inventory") {
      const partQuery = String(args.part_query || "");
      const machineId = args.machine_id ? String(args.machine_id) : undefined;
      const matches = store.findParts(partQuery, machineId);

      if (matches.length === 0) {
        status = "no_match";
        summary = `Part not found: ${partQuery}`;
        responsePayload = {
          status: "not_found",
          message: `No spare part matching "${partQuery}" found in inventory.`,
        };
      } else {
        const primary = matches[0];
        summary = `${primary.part_no}: stock ${primary.stock}, bin ${primary.bin}`;
        responsePayload = {
          status: "ok",
          parts: matches.slice(0, 3).map((p) => ({
            part_no: p.part_no,
            name: p.name,
            stock: p.stock,
            bin: p.bin,
            machines: p.machines,
            alternative: p.alternative,
            out_of_stock: p.stock === 0,
          })),
        };
      }
    } else if (name === "create_maintenance_work_order") {
      const check = guard.validateWriteTool("create_maintenance_work_order", args);
      if (!check.allowed) {
        status = check.reason === "NEEDS_CONFIRMATION" ? "needs_confirmation" : "refused";
        summary =
          check.reason === "LOTO_REQUIRED"
            ? "Blocked: LOTO not confirmed"
            : check.reason === "REFUSED_UNCONFIRMED"
            ? "Refused: no spoken yes"
            : "Awaiting spoken read-back confirmation";
        if (check.reason === "NEEDS_CONFIRMATION" && check.readback) {
          callbacks?.onNeedsConfirmation?.({
            tool: name,
            readback: check.readback,
            args,
          });
        }
        responsePayload = {
          status: check.reason.toLowerCase(),
          readback: check.readback,
          message: check.message,
        };
      } else {
        const machineId = String(args.machine_id || "VMC-2");
        const faultSummary = String(args.fault_summary || "Reported fault");
        const partsNeeded = Array.isArray(args.parts_needed)
          ? args.parts_needed.map(String)
          : [];
        const priority = (args.priority as "low" | "medium" | "high" | "emergency_stop") || "medium";

        const wo = store.createWorkOrder({
          machine_id: machineId,
          fault_summary: faultSummary,
          parts_needed: partsNeeded,
          priority,
          loto_confirmed: guard.lotoConfirmed,
        });
        summary =
          check.confirmedVia === "verbal_readback"
            ? `Created ${wo.wo_id} (${wo.machine_id}, ${wo.priority}) [confirmed_via: verbal_readback]`
            : `Created ${wo.wo_id} (${wo.machine_id}, ${wo.priority})`;
        metricsBus.emitWorkOrder(wo);
        callbacks?.onWorkOrderCreated?.(wo);
        callbacks?.onStageHint?.("DEBRIEF", { machineId: wo.machine_id });
        responsePayload = {
          status: "created",
          confirmed_via: check.confirmedVia,
          wo_id: wo.wo_id,
          machine_id: wo.machine_id,
          priority: wo.priority,
          message: `Work order ${wo.wo_id} created and supervisor dashboard updated.`,
        };
      }
    } else if (name === "ingest_technician_debrief") {
      const check = guard.validateWriteTool("ingest_technician_debrief", args);
      if (!check.allowed) {
        status = check.reason === "NEEDS_CONFIRMATION" ? "needs_confirmation" : "refused";
        summary =
          check.reason === "REFUSED_UNCONFIRMED"
            ? "Refused debrief: no spoken yes"
            : "Awaiting debrief read-back confirmation";
        if (check.reason === "NEEDS_CONFIRMATION" && check.readback) {
          callbacks?.onNeedsConfirmation?.({
            tool: name,
            readback: check.readback,
            args,
          });
        }
        responsePayload = {
          status: check.reason.toLowerCase(),
          readback: check.readback,
          message: check.message,
        };
      } else {
        const machineId = String(args.machine_id || "VMC-2").toUpperCase();
        const alarmCode = String(args.alarm_code || "");
        const rootCause = String(args.root_cause || "");
        const fixSteps = Array.isArray(args.fix_steps) ? args.fix_steps.map(String) : [];
        const partsUsed = Array.isArray(args.parts_used) ? args.parts_used.map(String) : [];
        const tip = String(args.tip || "");

        const debrief = store.saveDebrief({
          machine_id: machineId,
          alarm_code: alarmCode,
          root_cause: rootCause,
          fix_steps: fixSteps,
          parts_used: partsUsed,
          tip,
          technician: "Senior Technician",
        });

        const formattedText = [
          `Alarms: ${alarmCode}`,
          `Technician Note (${debrief.debrief_id}) — Machine ${machineId}, Alarm ${alarmCode}`,
          `Root cause: ${rootCause}`,
          `Fix steps: ${fixSteps.map((s, idx) => `${idx + 1}. ${s}`).join(" ")}`,
          `Parts used: ${partsUsed.join(", ") || "None"}`,
          `Tip: ${tip}`,
        ].join("\n");

        await ragEngine.addDebriefChunk({
          debrief_id: debrief.debrief_id,
          machine_id: machineId,
          alarm_code: alarmCode,
          text: formattedText,
        });

        summary = `Saved debrief ${debrief.debrief_id} (${machineId}, alarm ${alarmCode})`;
        metricsBus.emitDebrief(debrief);
        callbacks?.onDebriefSaved?.(debrief.debrief_id);
        responsePayload = {
          status: "saved",
          confirmed_via: check.confirmedVia,
          debrief_id: debrief.debrief_id,
          message: `Debrief ${debrief.debrief_id} saved as a searchable technician note for future queries.`,
        };
      }
    } else {
      status = "error";
      summary = `Unknown tool: ${name}`;
      responsePayload = { status: "error", message: `Unknown tool ${name}` };
    }
  } catch (err) {
    status = "error";
    summary = err instanceof Error ? err.message : "Tool execution failed";
    responsePayload = { status: "error", message: summary };
  }

  const latencyMs = Date.now() - start;
  const evt = store.addEvent({
    session_id: sessionId,
    tool: name,
    args,
    status,
    summary,
    latency_ms: latencyMs,
  });
  metricsBus.emitToolEvent(evt);
  callbacks?.onToolEvent?.(evt);

  return responsePayload;
}
