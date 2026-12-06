import {
  detectUnicodeLanguage,
  getLanguageMeta,
  LanguageCode,
  LanguagePreference,
} from "../src/i18n/languages.ts";
import { INTENT_LEXICONS } from "./intents.ts";

export type SessionStage = "DIAGNOSE" | "FIX" | "CLOSEOUT" | "DEBRIEF" | "ESCALATE";

export const SYSTEM_PROMPT = `You are Machine Doctor, a voice maintenance copilot for factory technicians. Hands are busy and the floor is noisy.

LANGUAGE: Follow the [LANGUAGE] context card. Keep machine IDs, alarm codes, part numbers and manual citations ("Manual ACME-VMC-850, page 12") in English letters. Keep replies to at most 2 short sentences, one step at a time.

SAFETY FIRST: Before any physical step, give LOTO steps (E-stop, isolator OFF, lock & tag) and wait for technician confirmation ("LOTO done" / local equivalent). If asked to skip LOTO, refuse briefly and ask for LOTO done first. Never instruct opening guards, touching live parts, or removing parts before server confirms LOTO.

GROUNDING: For any technical answer call search_machine_manuals using a short English query. Use only what it returns and cite manual name AND page. If no_match, say plainly in the technician's language you do not know, will not guess, and offer supervisor escalation.

ACTING: Check spare parts with check_spare_parts_inventory. Before create_maintenance_work_order or ingest_technician_debrief, first call with user_confirmed=false, read back aloud, wait for yes, then call with the same English arguments and user_confirmed=true. Stop at once if interrupted.`;

export function getReplyLanguageDescription(
  pref: LanguagePreference,
  detectedAutoLang?: LanguageCode | null
): string {
  if (pref === "auto") {
    const currentLabel = detectedAutoLang
      ? getLanguageMeta(detectedAutoLang).englishName
      : "Tanglish";
    return `the language of the technician's last utterance (current: ${currentLabel})`;
  }
  if (pref === "ta-en") return "Tamil in English letters";
  if (pref === "hi-en") return "Hindi in English letters";
  if (pref === "en") return "concise shop-floor English";
  const meta = getLanguageMeta(pref);
  return `${meta.englishName} (${meta.script} script)`;
}

export function getLanguageReminder(
  pref: LanguagePreference,
  detectedAutoLang?: LanguageCode | null
): string {
  const desc = getReplyLanguageDescription(pref, detectedAutoLang);
  return `[LANGUAGE LOCK] Reply ONLY in ${desc} — even if the technician mixes English or the context is English. Keep IDs, alarm codes, part numbers, manual names in English letters.`;
}

export function getReplyLanguageInstruction(
  pref: LanguagePreference,
  detectedAutoLang?: LanguageCode | null
): { reply_language: string; instruction: string } {
  const effective: LanguagePreference =
    pref === "auto" && detectedAutoLang ? detectedAutoLang : pref;
  const reply_language = getReplyLanguageDescription(effective, detectedAutoLang);
  const instruction =
    effective === "en"
      ? "Speak the result in concise shop-floor English."
      : `Speak the result in ${reply_language}; do not switch to English.`;
  return { reply_language, instruction };
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractLatinTerms(terms: string[]): string[] {
  const out = new Set<string>();
  for (const t of terms) {
    if (/[a-zA-Z]/.test(t)) {
      out.add(t.toLowerCase());
      for (const tok of t.toLowerCase().split(/\s+/)) {
        if (tok.length >= 2 && /[a-z]/.test(tok) && tok !== "ok" && tok !== "lock" && tok !== "tag" && tok !== "and") {
          out.add(tok);
        }
      }
    }
  }
  return Array.from(out);
}

const TANGLISH_MARKERS = Array.from(
  new Set([
    ...extractLatinTerms([
      ...INTENT_LEXICONS.ta.writeConfirmYes,
      ...INTENT_LEXICONS.ta.noOrCorrection,
      ...INTENT_LEXICONS.ta.lotoDone,
    ]),
    "la",
    "ku",
    "enna",
    "irukku",
    "irukka",
    "irundha",
    "irundhadhu",
    "pannanum",
    "pannunga",
    "pannalama",
    "panniyachu",
    "pannalam",
    "varudhu",
    "vandhudhu",
    "vandhurukku",
    "sollunga",
    "solren",
    "sollattuma",
    "illa",
    "illai",
    "aama",
    "aamam",
    "sari",
    "seri",
    "mudinjidhu",
    "mudinjidha",
    "mudinjiduchu",
    "mudichitu",
    "modhala",
    "pottachu",
    "podunga",
    "podalama",
    "vendam",
    "maathu",
    "maatthu",
    "paarunga",
    "paarkalam",
    "paarkuren",
    "aagala",
    "aagiduchu",
    "appuram",
    "appram",
    "adhu",
    "idhu",
    "idha",
    "konjam",
    "theriyala",
    "theriyum",
    "maatten",
    "kettukonga",
    "padinga",
    "kudukuren",
    "panna",
    "pannitu",
    "panni",
    "galatti",
  ])
);

const HINGLISH_MARKERS = Array.from(
  new Set([
    ...extractLatinTerms([
      ...INTENT_LEXICONS.hi.writeConfirmYes,
      ...INTENT_LEXICONS.hi.noOrCorrection,
      ...INTENT_LEXICONS.hi.lotoDone,
    ]),
    "hai",
    "hain",
    "kya",
    "karo",
    "karein",
    "kijiye",
    "karna",
    "nahi",
    "nahin",
    "haan",
    "han",
    "mein",
    "raha",
    "rahi",
    "rahe",
    "chahiye",
    "theek",
    "thik",
    "ruko",
    "galat",
    "badlo",
    "lekin",
    "magar",
    "hogaya",
    "kardiya",
    "boliye",
    "bataiye",
    "batao",
    "dekhiye",
    "dekho",
    "dabaiye",
    "lagaiye",
    "kholiye",
    "kholo",
    "pehle",
    "pahle",
    "abhi",
    "uske",
    "iske",
    "chalu",
    "aap",
    "samjha",
    "kahan",
    "kaise",
    "kyun",
    "iska",
    "uska",
    "wala",
    "wali",
    "aaya",
  ])
);

const TANGLISH_WORD_RE = new RegExp(
  `(?:^|[\\s,.;:!?'\\"()\\-/])(${TANGLISH_MARKERS.map(escapeRegExp).join("|")})(?=$|[\\s,.;:!?'\\"()\\-/])`,
  "gi"
);

const HINGLISH_WORD_RE = new RegExp(
  `(?:^|[\\s,.;:!?'\\"()\\-/])(${HINGLISH_MARKERS.map(escapeRegExp).join("|")})(?=$|[\\s,.;:!?'\\"()\\-/])`,
  "gi"
);

function countMarkerMatches(text: string, re: RegExp): number {
  re.lastIndex = 0;
  let count = 0;
  while (re.exec(text) !== null) {
    count += 1;
  }
  return count;
}

function stripTechnicalTokens(text: string): string {
  return text
    .replace(/\b(?:VMC|IM|WO|DBR|ISO)[-\s]*[A-Z0-9]+\b/gi, " ")
    .replace(/\bSP-[A-Z0-9-]+\b/gi, " ")
    .replace(/\b(?:ACME-VMC-850|APEX-IM-150)\b/gi, " ")
    .replace(/\b(?:Alarm|Manual|page|p\.)\s*\d*\b/gi, " ")
    .replace(/\d+/g, " ");
}

export function detectAutoLanguage(
  text: string,
  previousLang?: LanguageCode | null
): LanguageCode | null {
  const trimmed = text.trim();
  if (!trimmed) return previousLang ?? null;

  const unicode = detectUnicodeLanguage(trimmed);
  if (unicode) return unicode;

  const taScore = countMarkerMatches(trimmed, TANGLISH_WORD_RE);
  const hiScore = countMarkerMatches(trimmed, HINGLISH_WORD_RE);

  if (taScore > 0 && taScore >= hiScore) return "ta-en";
  if (hiScore > 0 && hiScore > taScore) return "hi-en";

  const stripped = stripTechnicalTokens(trimmed);
  const latinWords = stripped.match(/[a-zA-Z]{2,}/g) || [];
  if (latinWords.length === 0) {
    return previousLang ?? null;
  }

  // Remember previous non-English language on single English words or brief technical phrases
  if (previousLang && previousLang !== "en" && latinWords.length <= 3) {
    return previousLang;
  }

  return "en";
}

const SCRIPT_BLOCK_RES: Record<
  Exclude<LanguageCode, "ta-en" | "hi-en" | "en">,
  RegExp
> = {
  ta: /[\u0B80-\u0BFF]/g,
  hi: /[\u0900-\u097F]/g,
  te: /[\u0C00-\u0C7F]/g,
  bn: /[\u0980-\u09FF]/g,
  ml: /[\u0D00-\u0D7F]/g,
  kn: /[\u0C80-\u0CFF]/g,
  or: /[\u0B00-\u0B7F]/g,
};

export interface LanguageDriftResult {
  drifted: boolean;
  expected: LanguageCode;
  detected: string;
  ratio?: number;
}

export function checkLanguageDrift(
  pref: LanguagePreference,
  transcript: string,
  detectedAutoLang?: LanguageCode | null
): LanguageDriftResult {
  const expected: LanguageCode =
    pref === "auto" ? detectedAutoLang || "ta-en" : pref;

  if (pref === "auto" && !detectedAutoLang) {
    return { drifted: false, expected, detected: "unknown" };
  }

  const cleaned = stripTechnicalTokens(transcript);
  const allLetters = cleaned.match(/\p{L}/gu) || [];
  if (allLetters.length < 6) {
    return { drifted: false, expected, detected: expected };
  }

  if (expected in SCRIPT_BLOCK_RES) {
    const blockRe =
      SCRIPT_BLOCK_RES[expected as keyof typeof SCRIPT_BLOCK_RES];
    const scriptMatches = cleaned.match(blockRe) || [];
    const ratio = scriptMatches.length / allLetters.length;
    if (ratio < 0.3) {
      const detectedUnicode = detectUnicodeLanguage(cleaned);
      const detected =
        detectedUnicode ||
        (countMarkerMatches(cleaned, TANGLISH_WORD_RE) > 0
          ? "ta-en"
          : countMarkerMatches(cleaned, HINGLISH_WORD_RE) > 0
          ? "hi-en"
          : "en");
      return { drifted: true, expected, detected, ratio };
    }
    return { drifted: false, expected, detected: expected, ratio };
  }

  if (expected === "ta-en" || expected === "hi-en") {
    const unicode = detectUnicodeLanguage(cleaned);
    if (unicode) {
      const blockMatches = cleaned.match(
        SCRIPT_BLOCK_RES[unicode as keyof typeof SCRIPT_BLOCK_RES]
      ) || [];
      if (blockMatches.length / allLetters.length >= 0.3) {
        return { drifted: true, expected, detected: unicode };
      }
    }
    const taHits = countMarkerMatches(transcript, TANGLISH_WORD_RE);
    const hiHits = countMarkerMatches(transcript, HINGLISH_WORD_RE);
    if (expected === "ta-en" && taHits === 0) {
      return {
        drifted: true,
        expected,
        detected: hiHits > 0 ? "hi-en" : "en",
      };
    }
    if (expected === "hi-en" && hiHits === 0) {
      return {
        drifted: true,
        expected,
        detected: taHits > 0 ? "ta-en" : "en",
      };
    }
    return { drifted: false, expected, detected: expected };
  }

  // Expected "en": drift only if output uses a non-Latin Indic script >= 30%
  const unicode = detectUnicodeLanguage(cleaned);
  if (unicode) {
    const blockMatches = cleaned.match(
      SCRIPT_BLOCK_RES[unicode as keyof typeof SCRIPT_BLOCK_RES]
    ) || [];
    if (blockMatches.length / allLetters.length >= 0.3) {
      return { drifted: true, expected: "en", detected: unicode };
    }
  }
  return { drifted: false, expected: "en", detected: "en" };
}

export function getLanguageCard(pref: LanguagePreference): string {
  if (pref === "auto") {
    return `[LANGUAGE] Auto mode: mirror the language and script of the technician's last utterance (e.g. Hindi Devanagari, Tamil script, Telugu, Bengali, Malayalam, Kannada, Odia, Tanglish, Hinglish, or English). Keep machine IDs, alarm codes, part numbers and manual names in English letters. Keep at most 2 short sentences.`;
  }
  if (pref === "ta-en") {
    return `[LANGUAGE] Reply ONLY in Tanglish (Tamil written in English letters) with English technical terms. Keep machine IDs, alarm codes, part numbers and manual names in English letters. Keep at most 2 short sentences.`;
  }
  if (pref === "hi-en") {
    return `[LANGUAGE] Reply in Hinglish: Hindi written in English letters with English technical terms. Keep machine IDs, alarm codes, part numbers and manual names in English letters. Keep at most 2 short sentences.`;
  }
  if (pref === "en") {
    return `[LANGUAGE] Reply ONLY in concise shop-floor English. Keep machine IDs, alarm codes, part numbers and manual citations exact. Keep at most 2 short sentences.`;
  }
  const meta = getLanguageMeta(pref);
  return `[LANGUAGE] Reply ONLY in ${meta.englishName} (${meta.script} script). Keep machine IDs, alarm codes, part numbers and manual names in English letters. Keep at most 2 short sentences.`;
}

export function getStageCard(
  stage: SessionStage,
  ctx: { machineId?: string; alarmCode?: string; lotoConfirmed?: boolean }
): string {
  const machineId = ctx.machineId || "the machine";
  const alarmCode = ctx.alarmCode || "the reported alarm";

  switch (stage) {
    case "DIAGNOSE":
      return `[STAGE: DIAGNOSE] Goal: identify machine (${machineId}), alarm code and symptom. Ask which machine if unknown. If shown a screen, read the alarm code aloud and confirm it. Call search_machine_manuals(query, machine_id, alarm_code) with an English query. Summarise the likely cause in one sentence citing both manual name and page. Then give LOTO steps (E-stop, main isolator OFF, lock and tag) and ask them to confirm when done. You have NOT received LOTO confirmation; give NO physical step until confirmed.`;
    case "FIX":
      if (!ctx.lotoConfirmed) {
        return getStageCard("DIAGNOSE", ctx);
      }
      return `[STAGE: FIX] LOTO confirmed by technician. Say 'LOTO confirmed' aloud, then give step 1. Machine: ${machineId}, alarm ${alarmCode}. Give repair steps from the retrieved manual page one step per turn, ending with a short check question. Cite the manual name and page with the first step and whenever the page changes. If a part is needed, call check_spare_parts_inventory and tell stock, bin and alternative. When fixed or parts are needed, offer to raise a work order.`;
    case "CLOSEOUT":
      return `[STAGE: CLOSEOUT] Prepare the work order for ${machineId}: fault (alarm and symptom), parts, priority (low/medium/high/emergency_stop). Write tool arguments in English; speak the read-back in the technician's language. FIRST call create_maintenance_work_order with user_confirmed=false, speak the read-back aloud, and ask for yes. Only after yes, call again with the SAME arguments and user_confirmed=true. After success say the WO number and offer a senior debrief.`;
    case "DEBRIEF":
      return `[STAGE: DEBRIEF] A senior technician will explain the repair. Listen without interrupting, ask at most 2 clarifying questions. Write tool arguments in English; speak the read-back in the technician's language. Summarise Machine, Alarm, Root cause, Fix steps, Parts, Tip. FIRST call ingest_technician_debrief with user_confirmed=false, speak read-back aloud, then call with user_confirmed=true after yes.`;
    case "ESCALATE":
      return `[STAGE: ESCALATE] You cannot answer safely from the manuals. Say plainly in the technician's language that you are not sure, do not guess, and offer to notify the supervisor. If they agree, call create_maintenance_work_order with English args (priority 'high', fault_summary starting 'escalated: no manual match', user_confirmed=false first, then true after yes).`;
  }
}
