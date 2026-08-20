import type { Session } from "./types.js";

const sessions = new Map<string, Session>();

export function createSession(id: string): Session {
  const session: Session = {
    id,
    startedAt: new Date().toISOString(),
    turns: [],
    status: "active"
  };
  sessions.set(id, session);
  return session;
}

export function getSession(id: string) {
  return sessions.get(id);
}

export function deleteSession(id: string) {
  sessions.delete(id);
}
