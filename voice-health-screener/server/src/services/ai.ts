import type { HealthReport, Turn } from "../types.js";

type IntakeState = {
  name?: string;
  complaint?: string;
  duration?: string;
  severity?: string;
  associatedSymptoms?: string;
};

const questions = {
  en: {
    greeting: "Hello, I’m CareFlow. I’ll ask a few short health-screening questions. What is your name?",
    name: "Thanks. What is the main health concern or symptom you would like to discuss?",
    complaintFollow: "Could you describe that symptom in a little more detail?",
    duration: "How long has that been going on?",
    severity: "On a scale from 1 to 10, how severe is it right now?",
    symptoms: "Are you experiencing any other symptoms along with that?",
    finish: "Thank you. I have enough information for this preliminary intake. You can end the call when you’re ready.",
    unclear: "I want to make sure I understand. Could you tell me a little more about that?",
  },
  hi: {
    greeting: "नमस्ते, मैं CareFlow हूँ। मैं आपकी शुरुआती स्वास्थ्य जानकारी लेने के लिए कुछ छोटे सवाल पूछूँगा। आपका नाम क्या है?",
    name: "धन्यवाद। आपकी मुख्य स्वास्थ्य समस्या या लक्षण क्या है?",
    complaintFollow: "क्या आप उस लक्षण के बारे में थोड़ा और बता सकते हैं?",
    duration: "यह समस्या आपको कब से है?",
    severity: "अभी इस समस्या की गंभीरता 1 से 10 के पैमाने पर कितनी है?",
    symptoms: "क्या इसके साथ आपको कोई और लक्षण भी हो रहे हैं?",
    finish: "धन्यवाद। शुरुआती जानकारी पर्याप्त है। जब आप तैयार हों तो कॉल समाप्त कर सकते हैं।",
    unclear: "मैं यह सुनिश्चित करना चाहता हूँ कि मैंने सही समझा। क्या आप इसके बारे में थोड़ा और बता सकते हैं?",
  }
} as const;

type Lang = keyof typeof questions;

function detectLanguage(text: string): Lang {
  return /[\u0900-\u097F]/.test(text) ? "hi" : "en";
}

function extractSeverity(text: string): string | undefined {
  const match = text.match(/\b(?:10|[1-9])\s*(?:\/|out of)\s*10\b|\b(?:10|[1-9])\b/i);
  if (!match) return undefined;
  const number = match[0].match(/\d+/)?.[0];
  return number ? `${number}/10` : undefined;
}

function extractName(text: string): string | undefined {
  const patterns = [
    /(?:my name is|i am|i'm|this is)\s+([A-Za-z][A-Za-z .'-]{1,40})/i,
    /(?:मेरा नाम|नाम)\s+([^,।.!?]{2,40})/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) return match[1].trim().replace(/[.!?]+$/, "");
  }
  return undefined;
}

function buildState(turns: Turn[]): IntakeState {
  const state: IntakeState = {};
  for (const turn of turns.filter((t) => t.role === "user")) {
    const text = turn.content.trim();
    state.name ||= extractName(text);
    state.severity ||= extractSeverity(text);
  }

  const userTexts = turns.filter((t) => t.role === "user").map((t) => t.content.trim());
  if (userTexts[0]) {
    const first = userTexts[0];
    if (!state.name) state.name = first.length < 60 ? first : undefined;
  }
  if (userTexts[1]) state.complaint = userTexts[1];
  if (userTexts[2]) state.duration = userTexts[2];
  if (userTexts[3] && !state.severity) state.severity = userTexts[3];
  if (userTexts[4]) state.associatedSymptoms = userTexts[4];
  return state;
}

function nextQuestion(turns: Turn[], lang: Lang): string {
  const q = questions[lang];
  const users = turns.filter((t) => t.role === "user");
  const state = buildState(turns);

  if (!state.name && users.length === 0) return q.greeting;
  if (!state.name && users.length === 1) return q.name;
  if (!state.complaint && users.length >= 1) return q.name;
  if (!state.duration && users.length >= 2) return q.duration;
  if (!state.severity && users.length >= 3) return q.severity;
  if (!state.associatedSymptoms && users.length >= 4) return q.symptoms;
  if (users.length >= 5) return q.finish;
  return q.unclear;
}

export async function generateGreeting(lang: Lang = "en"): Promise<string> {
  return questions[lang].greeting;
}

export async function transcribeAudio(_audio: Buffer): Promise<string> {
  return "";
}

export async function generateAgentReply(turns: Turn[]): Promise<string> {
  const latest = turns.filter((t) => t.role === "user").at(-1)?.content ?? "";
  const lang = detectLanguage(latest);
  return nextQuestion(turns, lang);
}

export async function synthesizeSpeech(_text: string): Promise<Buffer> {
  return Buffer.alloc(0);
}

function inferComplaint(text: string): string {
  const cleaned = text.trim();
  if (!cleaned) return "Not provided";
  const match = cleaned.match(/(?:i have|i'm having|suffering from|main concern is)\s+(.+)/i);
  return (match?.[1] ?? cleaned).replace(/[.!?]+$/, "");
}

function buildLocalReport(turns: Turn[]): HealthReport {
  const users = turns.filter((t) => t.role === "user");
  const state = buildState(turns);
  const complaint = state.complaint ? inferComplaint(state.complaint) : "Not provided";
  const complete = Boolean(state.name && state.complaint && state.duration && state.severity && state.associatedSymptoms);
  const symptoms = state.associatedSymptoms && !/^(none|no|nothing|no other|नहीं|कोई नहीं)/i.test(state.associatedSymptoms)
    ? [state.associatedSymptoms]
    : [];

  const redFlagTerms = /(chest pain|difficulty breathing|shortness of breath|faint|unconscious|severe bleeding|stroke|suicid|सीने में दर्द|सांस लेने में दिक्कत|बेहोश|खून|आत्महत्या)/i;
  const allUserText = users.map((u) => u.content).join(" ");
  const flaggedFollowUp = redFlagTerms.test(allUserText)
    ? ["A potentially urgent symptom was mentioned. Seek prompt medical evaluation, especially if symptoms are severe or worsening."]
    : complete
      ? ["Follow up with a qualified clinician if symptoms persist, worsen, or new concerning symptoms develop."]
      : ["Call ended before the full intake was completed."];

  const summary = users.length
    ? `${state.name ? `${state.name} reported` : "The user reported"} ${complaint !== "Not provided" ? complaint : "a health concern"}${state.duration ? ` for ${state.duration}` : ""}${state.severity ? ` with a reported severity of ${state.severity}` : ""}.` 
    : "Call ended before intake information could be collected.";

  return {
    status: complete ? "COMPLETE" : "INCOMPLETE",
    patientName: state.name ?? "Not provided",
    chiefComplaint: complaint,
    duration: state.duration ?? "Not provided",
    severity: state.severity ?? "Not provided",
    associatedSymptoms: symptoms,
    keyFindings: users.length ? users.map((u) => u.content).slice(0, 5) : [],
    flaggedFollowUp,
    summary,
    disclaimer: "Preliminary intake summary — not a medical diagnosis. Do not use this tool for emergencies."
  };
}

export async function generateReport(turns: Turn[]): Promise<HealthReport> {
  return buildLocalReport(turns);
}
