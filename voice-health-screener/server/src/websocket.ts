import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import { generateAgentReply, generateGreeting, generateReport } from "./services/ai.js";
import { createSession, deleteSession } from "./sessionStore.js";
import type { Turn } from "./types.js";

type EventPayload = { event: string; text?: string; language?: "en" | "hi" };

function send(ws: WebSocket, event: string, data: unknown = {}) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ event, data }));
}

export function setupWebSocket(server: Server) {
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (ws) => {
    const sessionId = randomUUID();
    let session = createSession(sessionId);
    let processing = false;

    send(ws, "STATUS", { status: "connected", sessionId });

    ws.on("message", async (raw) => {
      try {
        const payload = JSON.parse(raw.toString()) as EventPayload;

        if (payload.event === "START_CALL") {
          session = createSession(sessionId);
          send(ws, "CALL_STARTED", { sessionId });
          send(ws, "STATUS", { status: "thinking" });
          const greeting = await generateGreeting(payload.language ?? "en");
          session.turns.push({ role: "assistant", content: greeting, timestamp: new Date().toISOString() });
          send(ws, "AGENT_TEXT", { text: greeting });
          send(ws, "STATUS", { status: "idle" });
          return;
        }

        if (payload.event === "USER_TEXT") {
          if (processing) return;
          processing = true;
          const text = payload.text?.trim() ?? "";
          if (!text) {
            send(ws, "ERROR", { message: "I couldn't hear a useful response. Please try again." });
            processing = false;
            return;
          }

          send(ws, "STATUS", { status: "transcribing" });
          await new Promise((resolve) => setTimeout(resolve, 180));
          const userTurn: Turn = { role: "user", content: text, timestamp: new Date().toISOString() };
          session.turns.push(userTurn);
          send(ws, "USER_TRANSCRIPT", { text, timestamp: userTurn.timestamp });

          send(ws, "STATUS", { status: "thinking" });
          await new Promise((resolve) => setTimeout(resolve, 220));
          const reply = await generateAgentReply(session.turns);
          const assistantTurn: Turn = { role: "assistant", content: reply, timestamp: new Date().toISOString() };
          session.turns.push(assistantTurn);
          send(ws, "AGENT_TEXT", { text: reply, timestamp: assistantTurn.timestamp });
          send(ws, "STATUS", { status: "speaking" });
          send(ws, "STATUS", { status: "idle" });
          processing = false;
          return;
        }

        if (payload.event === "END_CALL") {
          send(ws, "STATUS", { status: "generating-report" });
          const report = await generateReport(session.turns);
          session.status = "ended";
          send(ws, "FINAL_REPORT", { report, turns: session.turns });
          send(ws, "CALL_ENDED", {});
          return;
        }

        send(ws, "ERROR", { message: `Unknown event: ${payload.event}` });
      } catch (error) {
        console.error("WebSocket error:", error);
        processing = false;
        send(ws, "ERROR", { message: "Something went wrong while processing that turn. You can try again." });
        send(ws, "STATUS", { status: "idle" });
      }
    });

    ws.on("close", () => deleteSession(sessionId));
  });

  return wss;
}
