export type Role = "user" | "assistant";

export type Turn = {
  role: Role;
  content: string;
  timestamp: string;
};

export type Session = {
  id: string;
  startedAt: string;
  turns: Turn[];
  status: "idle" | "processing" | "active" | "ended";
};

export type HealthReport = {
  status: "COMPLETE" | "INCOMPLETE";
  patientName: string;
  chiefComplaint: string;
  duration: string;
  severity: string;
  associatedSymptoms: string[];
  keyFindings: string[];
  flaggedFollowUp: string[];
  summary: string;
  disclaimer: string;
};
