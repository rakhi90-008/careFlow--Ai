import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, AudioLines, CheckCircle2, CircleStop, FileText, Mic, MicOff, ShieldCheck, Sparkles, Languages } from "lucide-react";

type Status = "idle" | "connecting" | "listening" | "transcribing" | "thinking" | "speaking" | "generating-report" | "ended";
type Message = { role: "user" | "assistant"; text: string; timestamp: string };
type Lang = "en" | "hi";
type Report = { status: "COMPLETE" | "INCOMPLETE"; patientName: string; chiefComplaint: string; duration: string; severity: string; associatedSymptoms: string[]; keyFindings: string[]; flaggedFollowUp: string[]; summary: string; disclaimer: string };

const WS_URL = import.meta.env.VITE_WS_URL ?? "ws://localhost:8787/ws";
const SpeechRecognitionCtor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
function now() { return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }
function speak(text: string, lang: Lang, onStart?: () => void, onEnd?: () => void) {
  if (!("speechSynthesis" in window)) { onEnd?.(); return; }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang === "hi" ? "hi-IN" : "en-IN";
  utterance.rate = 0.98;
  utterance.onstart = () => onStart?.();
  utterance.onend = () => onEnd?.();
  window.speechSynthesis.speak(utterance);
}

export default function App() {
  const [callActive, setCallActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [messages, setMessages] = useState<Message[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [language, setLanguage] = useState<Lang>("en");
  const socketRef = useRef<WebSocket | null>(null);
  const recognitionRef = useRef<any>(null);
  const timerRef = useRef<number | null>(null);
  const languageRef = useRef(language);

  useEffect(() => { languageRef.current = language; }, [language]);
  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); window.speechSynthesis?.cancel(); socketRef.current?.close(); }, []);

  const statusLabel = useMemo(() => ({ idle: "Ready", connecting: "Connecting", listening: "Listening", transcribing: "Transcribing", thinking: "Thinking", speaking: "Speaking", "generating-report": "Preparing report", ended: "Call ended" }[status]), [status]);

  function connect() {
    setStatus("connecting"); setError("");
    if (!SpeechRecognitionCtor) { setError("Voice input needs Chrome or Edge. Please open this app in a Chromium browser."); setStatus("idle"); return; }
    const ws = new WebSocket(WS_URL); socketRef.current = ws;
    ws.onopen = () => ws.send(JSON.stringify({ event: "START_CALL", language }));
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.event === "CALL_STARTED") {
        setCallActive(true); setReport(null); setMessages([]); setSeconds(0); setStatus("idle");
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);
      }
      if (message.event === "STATUS") {
        const mapped: Record<string, Status> = { connected: "connecting", idle: "idle", thinking: "thinking", speaking: "speaking", transcribing: "transcribing", "generating-report": "generating-report" };
        if (mapped[message.data?.status]) setStatus(mapped[message.data.status]);
      }
      if (message.event === "AGENT_TEXT") {
        const text = message.data.text as string;
        setMessages((prev) => [...prev, { role: "assistant", text, timestamp: now() }]);
        speak(text, languageRef.current, () => setStatus("speaking"), () => setStatus("idle"));
      }
      if (message.event === "USER_TRANSCRIPT") setMessages((prev) => [...prev, { role: "user", text: message.data.text, timestamp: now() }]);
      if (message.event === "FINAL_REPORT") setReport(message.data.report);
      if (message.event === "CALL_ENDED") { setCallActive(false); setRecording(false); setStatus("ended"); if (timerRef.current) clearInterval(timerRef.current); window.speechSynthesis?.cancel(); }
      if (message.event === "ERROR") { setError(message.data.message); setStatus("idle"); }
    };
    ws.onerror = () => { setError("Unable to connect to the call server. Check that the backend is running."); setStatus("idle"); };
  }

  function startListening() {
    if (!callActive || recording) return;
    setError("");
    if (!SpeechRecognitionCtor) { setError("Chrome or Edge is required for voice input in the no-key version."); return; }
    const recognition = new SpeechRecognitionCtor();
    recognition.continuous = false; recognition.interimResults = false; recognition.lang = language === "hi" ? "hi-IN" : "en-IN"; recognition.maxAlternatives = 1;
    recognition.onstart = () => { setRecording(true); setStatus("listening"); };
    recognition.onresult = (event: any) => {
      const text = event.results?.[0]?.[0]?.transcript?.trim();
      setRecording(false);
      if (text) { setStatus("transcribing"); socketRef.current?.send(JSON.stringify({ event: "USER_TEXT", text, language })); }
      else setError("I couldn't hear a useful response. Please try again.");
    };
    recognition.onerror = (event: any) => { setRecording(false); setStatus("idle"); if (event.error !== "aborted") setError(`Voice input issue: ${event.error}. Please try again.`); };
    recognition.onend = () => setRecording(false);
    recognitionRef.current = recognition;
    recognition.start();
  }
  function stopListening() { recognitionRef.current?.stop(); setRecording(false); }
  function endCall() { recognitionRef.current?.stop(); window.speechSynthesis?.cancel(); socketRef.current?.send(JSON.stringify({ event: "END_CALL" })); setStatus("generating-report"); }
  function reset() { socketRef.current?.close(); setCallActive(false); setRecording(false); setStatus("idle"); setMessages([]); setReport(null); setError(""); setSeconds(0); }

  const minutes = String(Math.floor(seconds / 60)).padStart(2, "0"), secs = String(seconds % 60).padStart(2, "0");
  return <div className="app-shell">
    <header className="topbar"><div className="brand"><div className="brand-mark"><Activity size={20} /></div><div><strong>CareFlow</strong><span>Voice Health Intake</span></div></div><div className="secure-pill"><ShieldCheck size={15} /> No API key required</div></header>
    <main className="dashboard">
      <section className="hero"><div><div className="eyebrow"><Sparkles size={15} /> CONVERSATIONAL HEALTH SCREENING</div><h1>A calmer way to start<br /><em>the intake.</em></h1><p>Speak naturally. CareFlow listens in your browser, asks the next useful question, and turns the conversation into a clinician-friendly summary.</p></div><div className="hero-stats"><div><span>Voice</span><b>Browser-native</b></div><div><span>Language</span><b>{language === "en" ? "English" : "Hindi"}</b></div><div><span>Mode</span><b>Turn-based</b></div></div></section>
      <section className="workspace">
        <div className="call-card"><div className="call-head"><div><span className="label">LIVE INTAKE</span><h2>{callActive ? "I’m listening." : "Ready when you are."}</h2></div><div className={`status-dot ${status}`}><span />{statusLabel}</div></div>
          <div className="orb-wrap"><div className={`orb ${status} ${recording ? "recording" : ""}`}><div className="orb-core"><AudioLines size={38} /></div></div><div className="timer">{minutes}:{secs}</div><p>{recording ? "Release to send your answer" : callActive ? "Press and hold to speak" : "Start a private voice session"}</p></div>
          <div className="language-switch"><Languages size={16} /><button className={language === "en" ? "selected" : ""} onClick={() => !callActive && setLanguage("en")}>English</button><button className={language === "hi" ? "selected" : ""} onClick={() => !callActive && setLanguage("hi")}>हिन्दी</button></div>
          <div className="controls">{!callActive && status !== "generating-report" && status !== "ended" && <button className="primary-btn" onClick={connect}><Mic size={18} /> Start Call</button>}{callActive && <><button className={`speak-btn ${recording ? "active" : ""}`} onMouseDown={startListening} onMouseUp={stopListening} onMouseLeave={() => recording && stopListening()} onTouchStart={startListening} onTouchEnd={stopListening}>{recording ? <MicOff size={20} /> : <Mic size={20} />}{recording ? "Release to send" : "Hold to Speak"}</button><button className="end-btn" onClick={endCall}><CircleStop size={18} /> End Call</button></>}{status === "ended" && <button className="secondary-btn" onClick={reset}>New Call</button>}</div>
          {error && <div className="error-box">{error}</div>}<div className="call-note"><ShieldCheck size={16} /><span>This is a preliminary intake, not a diagnosis. Do not use it for emergencies.</span></div>
        </div>
        <div className="conversation-card"><div className="panel-title"><div><span className="label">CONVERSATION</span><h3>Live transcript</h3></div><span className="count">{messages.length} turns</span></div><div className="transcript">{messages.length === 0 ? <div className="empty-state"><div className="empty-icon"><Mic size={21} /></div><strong>Your conversation will appear here</strong><span>Start the call and answer naturally.</span></div> : messages.map((message, index) => <div className={`message ${message.role}`} key={`${message.timestamp}-${index}`}><div className="avatar">{message.role === "assistant" ? "C" : "Y"}</div><div className="bubble"><div className="bubble-meta">{message.role === "assistant" ? "CareFlow" : "You"} · {message.timestamp}</div><div>{message.text}</div></div></div>)}</div></div>
      </section>
      {report && <section className="report-card"><div className="report-head"><div><span className="label">POST-CALL SUMMARY</span><h2>Health intake report</h2></div><div className={`report-status ${report.status.toLowerCase()}`}><CheckCircle2 size={16} /> {report.status === "COMPLETE" ? "Intake complete" : "Partial intake"}</div></div><div className="summary-banner"><FileText size={20} /><div><strong>Clinical snapshot</strong><p>{report.summary}</p></div></div><div className="report-grid"><ReportField title="Patient name" value={report.patientName} /><ReportField title="Chief complaint" value={report.chiefComplaint} /><ReportField title="Onset & duration" value={report.duration} /><ReportField title="Severity" value={report.severity} /></div><div className="report-columns"><ReportList title="Associated symptoms" items={report.associatedSymptoms} /><ReportList title="Key findings" items={report.keyFindings} /><ReportList title="Follow-up / flags" items={report.flaggedFollowUp} /></div><div className="disclaimer"><ShieldCheck size={15} /> {report.disclaimer}</div></section>}
    </main><footer>CareFlow · Voice-first intake prototype · Runs locally without an API key</footer>
  </div>;
}
function ReportField({ title, value }: { title: string; value: string }) { return <div className="report-field"><span>{title}</span><strong>{value}</strong></div>; }
function ReportList({ title, items }: { title: string; items: string[] }) { return <div className="report-list"><h4>{title}</h4>{items.length ? items.map((item, i) => <div className="list-item" key={i}><span>•</span>{item}</div>) : <div className="muted">Not provided</div>}</div>; }
