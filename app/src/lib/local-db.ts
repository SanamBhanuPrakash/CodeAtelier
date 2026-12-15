"use client";

import { ExportBackupSchema, WorkbenchProblemSchema, type WorkbenchProblem } from "./schemas";

const DB_NAME = "learn_coding_stage1_v1";
const DB_VERSION = 1;
const STORE_PROBLEMS = "problems";
const STORE_NOTES = "notes";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROBLEMS)) {
        db.createObjectStore(STORE_PROBLEMS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_NOTES)) {
        db.createObjectStore(STORE_NOTES, { keyPath: "problemId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open IndexedDB"));
  });
}

export async function loadSavedRowsRaw(): Promise<WorkbenchProblem[]> {
  const db = await openDb();
  return new Promise<WorkbenchProblem[]>((resolve, reject) => {
    const tx = db.transaction(STORE_PROBLEMS, "readonly");
    const store = tx.objectStore(STORE_PROBLEMS);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as WorkbenchProblem[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

export async function loadAllProblems(): Promise<WorkbenchProblem[]> {
  const rows = await loadSavedRowsRaw();
  const { CURATED_SEED_PROBLEMS } = await import("./curated-seed");

  if (rows.length === 0) {
    // Seed initial Stage 1 starter problems once
    for (const p of CURATED_SEED_PROBLEMS) {
      await saveProblem(p);
    }
    return CURATED_SEED_PROBLEMS;
  }

  // Merge any newly added curated problems if missing by ID
  const existingIds = new Set(rows.map((r) => r.id));
  const merged = [...rows];
  for (const seed of CURATED_SEED_PROBLEMS) {
    if (!existingIds.has(seed.id)) {
      await saveProblem(seed);
      merged.push(seed);
    }
  }
  return merged;
}

export async function saveProblem(problem: WorkbenchProblem): Promise<void> {
  const valid = WorkbenchProblemSchema.parse(problem);
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PROBLEMS, "readwrite");
    tx.objectStore(STORE_PROBLEMS).put(valid);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadNote(problemId: string): Promise<string> {
  const db = await openDb();
  return new Promise<string>((resolve, reject) => {
    const tx = db.transaction(STORE_NOTES, "readonly");
    const req = tx.objectStore(STORE_NOTES).get(problemId);
    req.onsuccess = () => {
      const rec = req.result as { problemId: string; text: string } | undefined;
      resolve(rec?.text ?? "");
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveNote(problemId: string, text: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NOTES, "readwrite");
    tx.objectStore(STORE_NOTES).put({ problemId, text });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function exportFullBackupJson(): Promise<string> {
  const db = await openDb();
  const problems = await loadAllProblems();
  const notesRows = await new Promise<Array<{ problemId: string; text: string }>>((resolve, reject) => {
    const tx = db.transaction(STORE_NOTES, "readonly");
    const req = tx.objectStore(STORE_NOTES).getAll();
    req.onsuccess = () => resolve((req.result as Array<{ problemId: string; text: string }>) ?? []);
    req.onerror = () => reject(req.error);
  });
  const notesByProblemId: Record<string, string> = {};
  for (const nr of notesRows) {
    notesByProblemId[nr.problemId] = nr.text;
  }
  const payload = ExportBackupSchema.parse({
    version: 1,
    exportedAtIso: new Date().toISOString(),
    problems,
    notesByProblemId,
  });
  return JSON.stringify(payload, null, 2);
}

export async function importFullBackupJson(rawJson: string): Promise<number> {
  const parsed = ExportBackupSchema.parse(JSON.parse(rawJson));
  for (const p of parsed.problems) {
    await saveProblem(p);
  }
  for (const [pid, txt] of Object.entries(parsed.notesByProblemId)) {
    await saveNote(pid, txt);
  }
  return parsed.problems.length;
}
