import Dexie from "dexie";

export const db = new Dexie("roadbook");

db.version(2).stores({
  sessions: "++id, startTime, active, paused",
  takeos:   "++id, sessionId, createdAt",
});
