import { describe, expect, it } from "vitest";
import {
  checkLanguageDrift,
  detectAutoLanguage,
  getLanguageReminder,
  getReplyLanguageInstruction,
} from "../server/prompts.ts";

describe("Language consistency & drift monitoring", () => {
  it("builds a concise [LANGUAGE LOCK] reminder for every language mode", () => {
    expect(getLanguageReminder("ta")).toContain("Tamil (Tamil script)");
    expect(getLanguageReminder("ta-en")).toContain("Tamil in English letters");
    expect(getLanguageReminder("hi")).toContain("Hindi (Devanagari script)");
    expect(getLanguageReminder("hi-en")).toContain("Hindi in English letters");
    expect(getLanguageReminder("te")).toContain("Telugu (Telugu script)");
    expect(getLanguageReminder("en")).toContain("concise shop-floor English");

    const autoUnset = getLanguageReminder("auto", null);
    expect(autoUnset).toContain("[LANGUAGE LOCK]");
    expect(autoUnset).toContain("current: Tanglish");

    const autoHindi = getLanguageReminder("auto", "hi-en");
    expect(autoHindi).toContain("current: Hinglish");

    const toolInst = getReplyLanguageInstruction("ta-en");
    expect(toolInst.reply_language).toBe("Tamil in English letters");
    expect(toolInst.instruction).toContain("do not switch to English");
  });

  it("detects Unicode scripts, Latin Tanglish, Latin Hinglish, and remembers lastDetectedAutoLang across short English words", () => {
    expect(detectAutoLanguage("VMC-2 இல் அலாரம் 2001 வருகிறது", null)).toBe("ta");
    expect(detectAutoLanguage("VMC-2 में अलार्म 2001 आ रहा है", null)).toBe("hi");
    expect(detectAutoLanguage("VMC-2 la alarm 2001 varudhu, fan motor stock irukka?", null)).toBe("ta-en");
    expect(detectAutoLanguage("VMC-2 mein alarm 2001 aa raha hai, kya karein?", null)).toBe("hi-en");
    expect(detectAutoLanguage("What is the cooling fan part number on VMC-2?", null)).toBe("en");

    // Remembers lastDetectedAutoLang on single English words or brief technical fragments
    expect(detectAutoLanguage("Alarm 2001", "ta-en")).toBe("ta-en");
    expect(detectAutoLanguage("yes", "hi-en")).toBe("hi-en");
    expect(detectAutoLanguage("Fan motor stock?", "ta")).toBe("ta");
    expect(detectAutoLanguage("VMC-2", "te")).toBe("te");
  });

  it("detects language drift when output violates the locked script or code-mixed language", () => {
    // Tamil script expected
    expect(
      checkLanguageDrift(
        "ta",
        "VMC-2 இல் Alarm 2001 cooling fan பழுதால் வந்துள்ளது. Manual ACME-VMC-850, page 12 பார்க்கவும்."
      ).drifted
    ).toBe(false);
    const taDrift = checkLanguageDrift(
      "ta",
      "Alarm 2001 indicates spindle cooling fan stall. Please press E-stop first."
    );
    expect(taDrift.drifted).toBe(true);
    expect(taDrift.expected).toBe("ta");
    expect(taDrift.detected).toBe("en");

    // Hindi Devanagari expected
    expect(
      checkLanguageDrift(
        "hi",
        "VMC-2 में Alarm 2001 कूलिंग फैन रुकने के कारण है। पहले ई-स्टॉप दबाएँ।"
      ).drifted
    ).toBe(false);
    expect(
      checkLanguageDrift("hi", "Spindle overload tripped. Press E-stop and turn isolator OFF.").drifted
    ).toBe(true);

    // Tanglish expected
    expect(
      checkLanguageDrift(
        "ta-en",
        "VMC-2 la Alarm 2001 cooling fan stall aagiduchu. Manual ACME-VMC-850, page 12 paarunga."
      ).drifted
    ).toBe(false);
    expect(
      checkLanguageDrift(
        "ta-en",
        "The spindle cooling fan has stalled. Check Manual ACME-VMC-850, page 12."
      ).drifted
    ).toBe(true);

    // Hinglish expected
    expect(
      checkLanguageDrift(
        "hi-en",
        "VMC-2 mein Alarm 2001 cooling fan rukne ki wajah se hai. Pehle LOTO karo."
      ).drifted
    ).toBe(false);
    expect(
      checkLanguageDrift(
        "hi-en",
        "Please perform lockout tagout procedures before inspecting the cooling fan."
      ).drifted
    ).toBe(true);

    // English expected
    expect(
      checkLanguageDrift(
        "en",
        "Alarm 2001 indicates a cooling fan stall. See Manual ACME-VMC-850, page 12."
      ).drifted
    ).toBe(false);
    expect(
      checkLanguageDrift("en", "VMC-2 இல் முதலில் எமர்ஜென்சி ஸ்டாப் அழுத்தவும்.").drifted
    ).toBe(true);
  });
});
