"use client";

import {
  ExportBackupSchema,
  LanguageKeySchema,
  SafeKeySchema,
  SafeSlugSchema,
  WorkbenchProblemSchema,
  type SchemaSupportedLanguage,
  type WorkbenchProblem,
} from "./schemas";

export const DB_NAME = "learn_coding_stage1_v1";
export const DB_VERSION = 2;
export const STORE_CATALOG_CACHE = "catalog_cache";
export const STORE_USER_DRAFTS = "user_drafts";
export const STORE_NOTES = "notes";
export const STORE_LEGACY_PROBLEMS = "problems";
export const IDB_LOCK_NAME = "codeatelier-idb-sync";
export const MAX_BACKUP_IMPORT_BYTES = 5 * 1024 * 1024;
export const MAX_USER_CODE_LENGTH = 50_000;

export type ImportBackupMode = "merge" | "replace";

export interface CatalogCacheRecord extends WorkbenchProblem {
  contentHash: string;
}

export interface UserDraftRecord {
  draftKey: string;
  problemId: string;
  lang: SchemaSupportedLanguage;
  userCode: string;
  baseContentHash: string;
  dirty: boolean;
  solutionRevealed: boolean;
  solvedUnaided: boolean;
  explainBackTier: "none" | "missing" | "partial" | "clear";
  explainBackText: string;
  gotItConfirmed: boolean;
  lastSolvedAtIso?: string | undefined;
  nextReviewAtIso?: string | undefined;
  reviewStepDays: number;
  clientSeqId: number;
  updatedAtIso: string;
}

export interface NoteRecord {
  problemId: string;
  text: string;
  updatedAtIso: string;
}

let resolvedDb: IDBDatabase | null = null;
let dbPromise: Promise<IDBDatabase> | null = null;
let testIndexedDbFactory: IDBFactory | null = null;
let testSeedProblems: WorkbenchProblem[] | null = null;
let fallbackLockTail: Promise<void> = Promise.resolve();

interface PendingDraftEntry {
  timer: ReturnType<typeof setTimeout>;
  task: () => Promise<void>;
}

const pendingDraftSaves = new Map<string, PendingDraftEntry>();
const inFlightDraftSaves = new Map<string, Promise<void>>();

export function makeDraftKey(problemId: string, lang: SchemaSupportedLanguage): string {
  return `${problemId}:${lang}`;
}

function resetDbConnectionState(): void {
  if (resolvedDb) {
    try {
      resolvedDb.close();
    } catch {
      // Ignore close errors during test/connection reset
    }
  }
  resolvedDb = null;
  dbPromise = null;
}

function clearPendingDraftTimers(): void {
  for (const entry of pendingDraftSaves.values()) {
    clearTimeout(entry.timer);
  }
  pendingDraftSaves.clear();
}

/** Override the IndexedDB factory cleanly in unit tests (pass `null` to restore `globalThis.indexedDB`). */
export function setIndexedDbFactoryForTest(factory: IDBFactory | null): void {
  clearPendingDraftTimers();
  resetDbConnectionState();
  testIndexedDbFactory = factory;
}

/** Override curated seed problems cleanly in unit tests (pass `null` to restore dynamic `./curated-seed`). */
export function setSeedProblemsForTest(problems: WorkbenchProblem[] | null): void {
  testSeedProblems = problems;
}

function getIndexedDbFactory(): IDBFactory {
  if (testIndexedDbFactory) return testIndexedDbFactory;
  if (typeof globalThis !== "undefined" && globalThis.indexedDB) {
    return globalThis.indexedDB;
  }
  throw new Error("IndexedDB is not available in this environment.");
}

async function getSeedProblems(): Promise<WorkbenchProblem[]> {
  if (testSeedProblems) return testSeedProblems;
  const { CURATED_SEED_PROBLEMS } = await import("./curated-seed");
  return CURATED_SEED_PROBLEMS;
}

function stableJsonForHash(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableJsonForHash(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJsonForHash(obj[k])}`).join(",")}}`;
}

/** Compute deterministic 64-bit FNV-1a catalog hash from immutable problem fields. */
export function computeProblemContentHash(problem: Partial<WorkbenchProblem>): string {
  const payload = stableJsonForHash({
    id: problem.id,
    title: problem.title,
    sourceRef: problem.sourceRef,
    patternId: problem.patternId,
    patternTag: problem.patternTag,
    difficulty: problem.difficulty,
    mode: problem.mode,
    entryFunction: problem.entryFunction,
    oracleMode: problem.oracleMode,
    oneLiner: problem.oneLiner,
    timeTarget: problem.timeTarget,
    spaceTarget: problem.spaceTarget,
    rawStatement: problem.rawStatement,
    statement: problem.statement,
    asked: problem.asked,
    starterCode: problem.starterCode,
    starterStub: problem.starterStub,
    starterStubs: problem.starterStubs,
    languageSolutions: problem.languageSolutions,
    examples: problem.examples,
    hiddenTests: problem.hiddenTests,
    unseenDay3Tests: problem.unseenDay3Tests,
    chaffs: problem.chaffs,
    solutions: problem.solutions,
    followUps: problem.followUps,
    relatedProblemIds: problem.relatedProblemIds,
  });

  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i += 1) {
    const code = payload.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const hex2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `fnv1a64:${hex1}${hex2}`;
}

export function resolveContentHash(problem: Partial<WorkbenchProblem>): string {
  if (typeof problem.contentHash === "string" && problem.contentHash.trim().length > 0) {
    return problem.contentHash.trim();
  }
  return computeProblemContentHash(problem);
}

function getEffectiveStarterCode(problem: Pick<WorkbenchProblem, "starterCode" | "starterStub">): string {
  return problem.starterStub ?? problem.starterCode;
}

function toCatalogCacheRecord(problem: WorkbenchProblem, contentHash: string): CatalogCacheRecord {
  const {
    lastSolvedAtIso: _ignoredLast,
    nextReviewAtIso: _ignoredNext,
    ...rest
  } = problem;
  void _ignoredLast;
  void _ignoredNext;

  return {
    ...rest,
    contentHash,
    userCode: getEffectiveStarterCode(problem),
    solutionRevealed: false,
    solvedUnaided: false,
    explainBackTier: "none",
    explainBackText: "",
    gotItConfirmed: false,
    reviewStepDays: 0,
  };
}

function buildUserDraftRecord(params: {
  problemId: string;
  lang: SchemaSupportedLanguage;
  userCode: string;
  baseContentHash: string;
  dirty: boolean;
  solutionRevealed?: boolean;
  solvedUnaided?: boolean;
  explainBackTier?: "none" | "missing" | "partial" | "clear";
  explainBackText?: string;
  gotItConfirmed?: boolean;
  lastSolvedAtIso?: string | undefined;
  nextReviewAtIso?: string | undefined;
  reviewStepDays?: number;
  clientSeqId?: number;
  updatedAtIso?: string;
}): UserDraftRecord {
  return {
    draftKey: makeDraftKey(params.problemId, params.lang),
    problemId: params.problemId,
    lang: params.lang,
    userCode: params.userCode,
    baseContentHash: params.baseContentHash,
    dirty: params.dirty,
    solutionRevealed: params.solutionRevealed ?? false,
    solvedUnaided: params.solvedUnaided ?? false,
    explainBackTier: params.explainBackTier ?? "none",
    explainBackText: params.explainBackText ?? "",
    gotItConfirmed: params.gotItConfirmed ?? false,
    ...(params.lastSolvedAtIso !== undefined ? { lastSolvedAtIso: params.lastSolvedAtIso } : {}),
    ...(params.nextReviewAtIso !== undefined ? { nextReviewAtIso: params.nextReviewAtIso } : {}),
    reviewStepDays: params.reviewStepDays ?? 0,
    clientSeqId: params.clientSeqId ?? 1,
    updatedAtIso: params.updatedAtIso ?? new Date().toISOString(),
  };
}

function mergeCatalogAndDraft(cat: CatalogCacheRecord, draft?: UserDraftRecord): WorkbenchProblem {
  if (!draft) {
    return { ...cat };
  }
  return {
    ...cat,
    userCode: draft.userCode,
    solutionRevealed: draft.solutionRevealed,
    solvedUnaided: draft.solvedUnaided,
    explainBackTier: draft.explainBackTier,
    explainBackText: draft.explainBackText,
    gotItConfirmed: draft.gotItConfirmed,
    reviewStepDays: draft.reviewStepDays,
    ...(draft.lastSolvedAtIso !== undefined ? { lastSolvedAtIso: draft.lastSolvedAtIso } : {}),
    ...(draft.nextReviewAtIso !== undefined ? { nextReviewAtIso: draft.nextReviewAtIso } : {}),
  };
}

/**
 * Serialize IndexedDB upgrade/write operations via Web Locks (`navigator.locks`) when available,
 * falling back to an in-process promise-chain mutex in Node/Vitest environments.
 */
export async function withIdbLock<T>(fn: () => Promise<T>): Promise<T> {
  if (
    typeof navigator !== "undefined" &&
    navigator.locks &&
    typeof navigator.locks.request === "function"
  ) {
    return navigator.locks.request(IDB_LOCK_NAME, () => fn());
  }

  const prev = fallbackLockTail;
  let release!: () => void;
  fallbackLockTail = new Promise<void>((resolve) => {
    release = resolve;
  });

  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

function runV1ToV2MigrationInUpgradeTx(
  db: IDBDatabase,
  tx: IDBTransaction,
  oldVersion: number
): void {
  if (!db.objectStoreNames.contains(STORE_CATALOG_CACHE)) {
    db.createObjectStore(STORE_CATALOG_CACHE, { keyPath: "id" });
  }
  if (!db.objectStoreNames.contains(STORE_USER_DRAFTS)) {
    const draftsStore = db.createObjectStore(STORE_USER_DRAFTS, { keyPath: "draftKey" });
    if (typeof draftsStore.createIndex === "function") {
      draftsStore.createIndex("by_problemId", "problemId", { unique: false });
      draftsStore.createIndex("by_lang", "lang", { unique: false });
    }
  }
  if (!db.objectStoreNames.contains(STORE_NOTES)) {
    db.createObjectStore(STORE_NOTES, { keyPath: "problemId" });
  }

  if (oldVersion <= 0 || oldVersion >= 2) {
    return;
  }

  const nowIso = new Date().toISOString();

  // Keep legacy "problems" store intact and readable while migrating v1 rows to catalog_cache + user_drafts
  if (db.objectStoreNames.contains(STORE_LEGACY_PROBLEMS)) {
    const legacyStore = tx.objectStore(STORE_LEGACY_PROBLEMS);
    const catalogStore = tx.objectStore(STORE_CATALOG_CACHE);
    const draftsStore = tx.objectStore(STORE_USER_DRAFTS);

    const legacyReq = legacyStore.getAll();
    legacyReq.onsuccess = () => {
      const rawRows = Array.isArray(legacyReq.result)
        ? (legacyReq.result as Array<Record<string, unknown>>)
        : [];
      for (const rawRow of rawRows) {
        if (!rawRow || typeof rawRow !== "object") continue;
        const legacyDirtyFlag = rawRow.dirty === true;
        const parsed = WorkbenchProblemSchema.safeParse(rawRow);
        if (!parsed.success) continue;

        const problem = parsed.data;
        const contentHash = resolveContentHash(problem);
        const effectiveStarter = getEffectiveStarterCode(problem);
        const wasEdited =
          problem.userCode !== problem.starterCode && problem.userCode !== effectiveStarter;
        const isDirty = legacyDirtyFlag || wasEdited;

        catalogStore.put(toCatalogCacheRecord(problem, `legacy-v1:${contentHash}`));
        draftsStore.put(
          buildUserDraftRecord({
            problemId: problem.id,
            lang: "python",
            userCode: problem.userCode,
            baseContentHash: `legacy-v1:${contentHash}`,
            dirty: isDirty,
            solutionRevealed: problem.solutionRevealed,
            solvedUnaided: problem.solvedUnaided,
            explainBackTier: problem.explainBackTier,
            explainBackText: problem.explainBackText,
            gotItConfirmed: problem.gotItConfirmed,
            lastSolvedAtIso: problem.lastSolvedAtIso,
            nextReviewAtIso: problem.nextReviewAtIso,
            reviewStepDays: problem.reviewStepDays,
            clientSeqId: 1,
            updatedAtIso:
              typeof rawRow.updatedAtIso === "string" && rawRow.updatedAtIso.length > 0
                ? rawRow.updatedAtIso
                : nowIso,
          })
        );
      }
    };
  }

  // Backfill updatedAtIso on legacy notes without dropping user notes
  if (db.objectStoreNames.contains(STORE_NOTES)) {
    const notesStore = tx.objectStore(STORE_NOTES);
    const notesReq = notesStore.getAll();
    notesReq.onsuccess = () => {
      const rawNotes = Array.isArray(notesReq.result)
        ? (notesReq.result as Array<{ problemId?: unknown; text?: unknown; updatedAtIso?: unknown }>)
        : [];
      for (const note of rawNotes) {
        if (typeof note?.problemId !== "string" || typeof note?.text !== "string") continue;
        if (typeof note.updatedAtIso !== "string" || note.updatedAtIso.length === 0) {
          notesStore.put({
            problemId: note.problemId,
            text: note.text,
            updatedAtIso: nowIso,
          } satisfies NoteRecord);
        }
      }
    };
  }
}

function openDbInternal(): Promise<IDBDatabase> {
  if (resolvedDb) return Promise.resolve(resolvedDb);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      req = getIndexedDbFactory().open(DB_NAME, DB_VERSION);
    } catch (err) {
      dbPromise = null;
      reject(err instanceof Error ? err : new Error(String(err)));
      return;
    }

    req.onupgradeneeded = (event) => {
      const db = req.result;
      const tx = req.transaction;
      if (!tx) return;
      runV1ToV2MigrationInUpgradeTx(db, tx, event.oldVersion);
    };

    req.onsuccess = () => {
      const db = req.result;
      resolvedDb = db;
      db.onversionchange = () => {
        db.close();
        resolvedDb = null;
        dbPromise = null;
      };
      db.onclose = () => {
        if (resolvedDb === db) {
          resolvedDb = null;
        }
        dbPromise = null;
      };
      resolve(db);
    };

    req.onerror = () => {
      resolvedDb = null;
      dbPromise = null;
      reject(req.error ?? new Error("Failed to open IndexedDB"));
    };
  });

  return dbPromise;
}

async function ensureDbReady(): Promise<IDBDatabase> {
  if (resolvedDb) return resolvedDb;
  return withIdbLock(() => openDbInternal());
}

function isCustomByopProblem(problem: Pick<WorkbenchProblem, "id" | "sourceRef">): boolean {
  return problem.sourceRef === "Custom BYOP" || problem.id.startsWith("byop-");
}

function loadSavedRowsRawInternal(db: IDBDatabase): Promise<WorkbenchProblem[]> {
  return new Promise<WorkbenchProblem[]>((resolve, reject) => {
    const tx = db.transaction([STORE_CATALOG_CACHE, STORE_USER_DRAFTS], "readonly");
    const catReq = tx.objectStore(STORE_CATALOG_CACHE).getAll();
    const draftReq = tx.objectStore(STORE_USER_DRAFTS).getAll();

    let catalogRows: CatalogCacheRecord[] | null = null;
    let draftRows: UserDraftRecord[] | null = null;

    const finalizeIfReady = () => {
      if (catalogRows === null || draftRows === null) return;
      const pyDraftByProblemId = new Map<string, UserDraftRecord>();
      for (const draft of draftRows) {
        if (draft.lang === "python") {
          pyDraftByProblemId.set(draft.problemId, draft);
        }
      }
      const merged = catalogRows.map((cat) =>
        mergeCatalogAndDraft(cat, pyDraftByProblemId.get(cat.id))
      );
      resolve(merged);
    };

    catReq.onsuccess = () => {
      catalogRows = (catReq.result as CatalogCacheRecord[]) ?? [];
      finalizeIfReady();
    };
    draftReq.onsuccess = () => {
      draftRows = (draftReq.result as UserDraftRecord[]) ?? [];
      finalizeIfReady();
    };
    catReq.onerror = () => reject(catReq.error ?? new Error("Failed reading catalog_cache"));
    draftReq.onerror = () => reject(draftReq.error ?? new Error("Failed reading user_drafts"));
    tx.onerror = () => reject(tx.error ?? new Error("Failed reading IndexedDB stores"));
  });
}

/** Load persisted problems directly from `catalog_cache` + `user_drafts` without importing `curated-seed`. */
export async function loadSavedRowsRaw(): Promise<WorkbenchProblem[]> {
  const db = await ensureDbReady();
  return loadSavedRowsRawInternal(db);
}

async function loadAllProblemsInternal(): Promise<WorkbenchProblem[]> {
  const seeds = await getSeedProblems();
  const db = await openDbInternal();

  return new Promise<WorkbenchProblem[]>((resolve, reject) => {
    const tx = db.transaction([STORE_CATALOG_CACHE, STORE_USER_DRAFTS], "readwrite");
    const catalogStore = tx.objectStore(STORE_CATALOG_CACHE);
    const draftsStore = tx.objectStore(STORE_USER_DRAFTS);

    const catReq = catalogStore.getAll();
    const draftReq = draftsStore.getAll();

    let catalogRows: CatalogCacheRecord[] | null = null;
    let draftRows: UserDraftRecord[] | null = null;
    let reconciled = false;
    let outputProblems: WorkbenchProblem[] = [];

    const reconcileIfReady = () => {
      if (reconciled || catalogRows === null || draftRows === null) return;
      reconciled = true;

      const nowIso = new Date().toISOString();
      const catalogById = new Map<string, CatalogCacheRecord>();
      for (const cat of catalogRows) {
        catalogById.set(cat.id, cat);
      }

      const draftByKey = new Map<string, UserDraftRecord>();
      for (const draft of draftRows) {
        draftByKey.set(draft.draftKey, draft);
      }

      const seedIds = new Set<string>();
      const orderedCurated: WorkbenchProblem[] = [];

      for (const rawSeed of seeds) {
        const seed = WorkbenchProblemSchema.parse(rawSeed);
        seedIds.add(seed.id);

        const seedHash = resolveContentHash(seed);
        const existingCat = catalogById.get(seed.id);
        const pyKey = makeDraftKey(seed.id, "python");
        const existingDraft = draftByKey.get(pyKey);
        const nextStarter = getEffectiveStarterCode(seed);
        const needsCatalogRefresh = !existingCat || existingCat.contentHash !== seedHash;

        let activeCat = existingCat;
        if (needsCatalogRefresh) {
          activeCat = toCatalogCacheRecord(seed, seedHash);
          catalogStore.put(activeCat);
          catalogById.set(seed.id, activeCat);

          if (!existingDraft) {
            const initialUserCode = seed.starterStub ?? seed.userCode;
            const initialDraft = buildUserDraftRecord({
              problemId: seed.id,
              lang: "python",
              userCode: initialUserCode,
              baseContentHash: seedHash,
              dirty: false,
              solutionRevealed: seed.solutionRevealed,
              solvedUnaided: seed.solvedUnaided,
              explainBackTier: seed.explainBackTier,
              explainBackText: seed.explainBackText,
              gotItConfirmed: seed.gotItConfirmed,
              lastSolvedAtIso: seed.lastSolvedAtIso,
              nextReviewAtIso: seed.nextReviewAtIso,
              reviewStepDays: seed.reviewStepDays,
              clientSeqId: 1,
              updatedAtIso: nowIso,
            });
            draftsStore.put(initialDraft);
            draftByKey.set(pyKey, initialDraft);
          } else if (!existingDraft.dirty) {
            const upgradedDraft = buildUserDraftRecord({
              problemId: seed.id,
              lang: "python",
              userCode: nextStarter,
              baseContentHash: seedHash,
              dirty: false,
              solutionRevealed: existingDraft.solutionRevealed,
              solvedUnaided: existingDraft.solvedUnaided,
              explainBackTier: existingDraft.explainBackTier,
              explainBackText: existingDraft.explainBackText,
              gotItConfirmed: existingDraft.gotItConfirmed,
              lastSolvedAtIso: existingDraft.lastSolvedAtIso,
              nextReviewAtIso: existingDraft.nextReviewAtIso,
              reviewStepDays: existingDraft.reviewStepDays,
              clientSeqId: existingDraft.clientSeqId + 1,
              updatedAtIso: nowIso,
            });
            draftsStore.put(upgradedDraft);
            draftByKey.set(pyKey, upgradedDraft);
          }
        } else if (!existingDraft) {
          const initialUserCode = seed.starterStub ?? seed.userCode;
          const initialDraft = buildUserDraftRecord({
            problemId: seed.id,
            lang: "python",
            userCode: initialUserCode,
            baseContentHash: seedHash,
            dirty: false,
            solutionRevealed: seed.solutionRevealed,
            solvedUnaided: seed.solvedUnaided,
            explainBackTier: seed.explainBackTier,
            explainBackText: seed.explainBackText,
            gotItConfirmed: seed.gotItConfirmed,
            lastSolvedAtIso: seed.lastSolvedAtIso,
            nextReviewAtIso: seed.nextReviewAtIso,
            reviewStepDays: seed.reviewStepDays,
            clientSeqId: 1,
            updatedAtIso: nowIso,
          });
          draftsStore.put(initialDraft);
          draftByKey.set(pyKey, initialDraft);
        }

        const resolvedCat = activeCat ?? toCatalogCacheRecord(seed, seedHash);
        orderedCurated.push(mergeCatalogAndDraft(resolvedCat, draftByKey.get(pyKey)));
      }

      // Preserve user-authored custom BYOP problems or legacy extra entries
      const extraProblems: WorkbenchProblem[] = [];
      for (const cat of catalogById.values()) {
        if (!seedIds.has(cat.id)) {
          extraProblems.push(mergeCatalogAndDraft(cat, draftByKey.get(makeDraftKey(cat.id, "python"))));
        }
      }

      outputProblems = [...orderedCurated, ...extraProblems];
    };

    catReq.onsuccess = () => {
      catalogRows = (catReq.result as CatalogCacheRecord[]) ?? [];
      reconcileIfReady();
    };
    draftReq.onsuccess = () => {
      draftRows = (draftReq.result as UserDraftRecord[]) ?? [];
      reconcileIfReady();
    };
    catReq.onerror = () => reject(catReq.error ?? new Error("Failed loading catalog_cache"));
    draftReq.onerror = () => reject(draftReq.error ?? new Error("Failed loading user_drafts"));
    tx.oncomplete = () => resolve(outputProblems);
    tx.onerror = () => reject(tx.error ?? new Error("Failed reconciling catalog and drafts"));
    tx.onabort = () => reject(tx.error ?? new Error("Catalog reconciliation transaction aborted"));
  });
}

/**
 * Load all problems merged with learner drafts, refreshing immutable `catalog_cache` metadata
 * on `contentHash` updates while preserving dirty learner edits and mastery progress.
 */
export async function loadAllProblems(): Promise<WorkbenchProblem[]> {
  return withIdbLock(() => loadAllProblemsInternal());
}

async function saveProblemInternal(problem: WorkbenchProblem): Promise<void> {
  const valid = WorkbenchProblemSchema.parse(problem);
  const db = await openDbInternal();
  const nowIso = new Date().toISOString();

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_CATALOG_CACHE, STORE_USER_DRAFTS], "readwrite");
    const catalogStore = tx.objectStore(STORE_CATALOG_CACHE);
    const draftsStore = tx.objectStore(STORE_USER_DRAFTS);

    const catReq = catalogStore.get(valid.id);
    const draftKey = makeDraftKey(valid.id, "python");
    const draftReq = draftsStore.get(draftKey);

    let existingCat: CatalogCacheRecord | undefined;
    let existingDraft: UserDraftRecord | undefined;
    let catLoaded = false;
    let draftLoaded = false;
    let written = false;

    const writeIfReady = () => {
      if (written || !catLoaded || !draftLoaded) return;
      written = true;

      let activeCatalog = existingCat;
      if (!activeCatalog || isCustomByopProblem(valid)) {
        activeCatalog = toCatalogCacheRecord(valid, resolveContentHash(valid));
        catalogStore.put(activeCatalog);
      }

      const effectiveStarter = getEffectiveStarterCode(activeCatalog);
      const isDirty =
        valid.userCode !== activeCatalog.starterCode && valid.userCode !== effectiveStarter;
      const baseContentHash =
        existingDraft && isDirty ? existingDraft.baseContentHash : activeCatalog.contentHash;

      const nextDraft = buildUserDraftRecord({
        problemId: valid.id,
        lang: "python",
        userCode: valid.userCode,
        baseContentHash,
        dirty: isDirty,
        solutionRevealed: valid.solutionRevealed,
        solvedUnaided: valid.solvedUnaided,
        explainBackTier: valid.explainBackTier,
        explainBackText: valid.explainBackText,
        gotItConfirmed: valid.gotItConfirmed,
        lastSolvedAtIso: valid.lastSolvedAtIso,
        nextReviewAtIso: valid.nextReviewAtIso,
        reviewStepDays: valid.reviewStepDays,
        clientSeqId: (existingDraft?.clientSeqId ?? 0) + 1,
        updatedAtIso: nowIso,
      });
      draftsStore.put(nextDraft);
    };

    catReq.onsuccess = () => {
      existingCat = catReq.result as CatalogCacheRecord | undefined;
      catLoaded = true;
      writeIfReady();
    };
    draftReq.onsuccess = () => {
      existingDraft = draftReq.result as UserDraftRecord | undefined;
      draftLoaded = true;
      writeIfReady();
    };
    catReq.onerror = () => reject(catReq.error ?? new Error("Failed reading catalog_cache"));
    draftReq.onerror = () => reject(draftReq.error ?? new Error("Failed reading user_drafts"));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed saving problem draft"));
    tx.onabort = () => reject(tx.error ?? new Error("Save problem transaction aborted"));
  });
}

export async function saveProblem(problem: WorkbenchProblem): Promise<void> {
  return withIdbLock(() => saveProblemInternal(problem));
}

export async function loadNote(problemId: string): Promise<string> {
  const safeId = SafeKeySchema.parse(problemId);
  const db = await ensureDbReady();
  return new Promise<string>((resolve, reject) => {
    const tx = db.transaction(STORE_NOTES, "readonly");
    const req = tx.objectStore(STORE_NOTES).get(safeId);
    req.onsuccess = () => {
      const rec = req.result as { problemId: string; text: string } | undefined;
      resolve(rec?.text ?? "");
    };
    req.onerror = () => reject(req.error ?? new Error("Failed loading note"));
  });
}

async function saveNoteInternal(problemId: string, text: string): Promise<void> {
  const safeId = SafeKeySchema.parse(problemId);
  if (typeof text !== "string") {
    throw new TypeError("Note text must be a string.");
  }
  const db = await openDbInternal();
  const record: NoteRecord = {
    problemId: safeId,
    text,
    updatedAtIso: new Date().toISOString(),
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NOTES, "readwrite");
    tx.objectStore(STORE_NOTES).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed saving note"));
    tx.onabort = () => reject(tx.error ?? new Error("Save note transaction aborted"));
  });
}

export async function saveNote(problemId: string, text: string): Promise<void> {
  return withIdbLock(() => saveNoteInternal(problemId, text));
}

/** Return a `"${problemId}:${lang}" -> userCode` map for all dirty drafts across Python and polyglot languages. */
export async function loadAllLanguageDrafts(): Promise<Record<string, string>> {
  const db = await ensureDbReady();
  return new Promise<Record<string, string>>((resolve, reject) => {
    const tx = db.transaction(STORE_USER_DRAFTS, "readonly");
    const req = tx.objectStore(STORE_USER_DRAFTS).getAll();
    req.onsuccess = () => {
      const drafts = (req.result as UserDraftRecord[]) ?? [];
      const out: Record<string, string> = {};
      for (const draft of drafts) {
        if (draft && draft.dirty && typeof draft.draftKey === "string") {
          out[draft.draftKey] = draft.userCode;
        }
      }
      resolve(out);
    };
    req.onerror = () => reject(req.error ?? new Error("Failed loading language drafts"));
  });
}

async function saveLanguageDraftInternal(
  problemId: string,
  lang: SchemaSupportedLanguage,
  userCode: string,
  dirty?: boolean
): Promise<void> {
  const safeId = SafeSlugSchema.parse(problemId);
  const validLang = LanguageKeySchema.parse(lang);
  if (typeof userCode !== "string") {
    throw new TypeError("userCode must be a string.");
  }
  if (userCode.length > MAX_USER_CODE_LENGTH) {
    throw new Error(`Draft code exceeds ${MAX_USER_CODE_LENGTH} character limit.`);
  }

  const db = await openDbInternal();
  const draftKey = makeDraftKey(safeId, validLang);
  const nowIso = new Date().toISOString();

  let fallbackPolyglotStarter: string | undefined;
  if (dirty === undefined && validLang !== "python") {
    // Load polyglot starter asynchronously only when dirty wasn't explicitly specified
    const { getStarterCodeForLanguage } = await import("./polyglot-adapters");
    // Read catalog first or resolve after reading catalog below? Wait: read catalog first outside write tx if needed!
    // To keep IDB transaction strictly synchronous, fetch catalog snapshot cleanly before write tx if needed.
    const cachedCat = await new Promise<CatalogCacheRecord | undefined>((resolve, reject) => {
      const roTx = db.transaction(STORE_CATALOG_CACHE, "readonly");
      const getReq = roTx.objectStore(STORE_CATALOG_CACHE).get(safeId);
      getReq.onsuccess = () => resolve(getReq.result as CatalogCacheRecord | undefined);
      getReq.onerror = () => reject(getReq.error ?? new Error("Failed reading catalog_cache"));
    });
    if (cachedCat) {
      fallbackPolyglotStarter =
        cachedCat.starterStubs?.[validLang] ?? getStarterCodeForLanguage(cachedCat, validLang);
    }
  }

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_CATALOG_CACHE, STORE_USER_DRAFTS], "readwrite");
    const catalogStore = tx.objectStore(STORE_CATALOG_CACHE);
    const draftsStore = tx.objectStore(STORE_USER_DRAFTS);

    const catReq = catalogStore.get(safeId);
    const draftReq = draftsStore.get(draftKey);

    let cachedCat: CatalogCacheRecord | undefined;
    let existingDraft: UserDraftRecord | undefined;
    let catLoaded = false;
    let draftLoaded = false;
    let written = false;

    const writeIfReady = () => {
      if (written || !catLoaded || !draftLoaded) return;
      written = true;

      let resolvedDirty: boolean;
      if (typeof dirty === "boolean") {
        resolvedDirty = dirty;
      } else if (validLang === "python" && cachedCat) {
        const pyStarter = getEffectiveStarterCode(cachedCat);
        resolvedDirty = userCode !== cachedCat.starterCode && userCode !== pyStarter;
      } else if (fallbackPolyglotStarter !== undefined) {
        resolvedDirty = userCode !== fallbackPolyglotStarter;
      } else {
        resolvedDirty = true;
      }

      const baseContentHash =
        existingDraft && resolvedDirty
          ? existingDraft.baseContentHash
          : cachedCat?.contentHash ?? existingDraft?.baseContentHash ?? "";

      const nextDraft = buildUserDraftRecord({
        problemId: safeId,
        lang: validLang,
        userCode,
        baseContentHash,
        dirty: resolvedDirty,
        solutionRevealed: existingDraft?.solutionRevealed ?? false,
        solvedUnaided: existingDraft?.solvedUnaided ?? false,
        explainBackTier: existingDraft?.explainBackTier ?? "none",
        explainBackText: existingDraft?.explainBackText ?? "",
        gotItConfirmed: existingDraft?.gotItConfirmed ?? false,
        lastSolvedAtIso: existingDraft?.lastSolvedAtIso,
        nextReviewAtIso: existingDraft?.nextReviewAtIso,
        reviewStepDays: existingDraft?.reviewStepDays ?? 0,
        clientSeqId: (existingDraft?.clientSeqId ?? 0) + 1,
        updatedAtIso: nowIso,
      });

      draftsStore.put(nextDraft);
    };

    catReq.onsuccess = () => {
      cachedCat = catReq.result as CatalogCacheRecord | undefined;
      catLoaded = true;
      writeIfReady();
    };
    draftReq.onsuccess = () => {
      existingDraft = draftReq.result as UserDraftRecord | undefined;
      draftLoaded = true;
      writeIfReady();
    };
    catReq.onerror = () => reject(catReq.error ?? new Error("Failed reading catalog_cache"));
    draftReq.onerror = () => reject(draftReq.error ?? new Error("Failed reading user_drafts"));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed saving language draft"));
    tx.onabort = () => reject(tx.error ?? new Error("Save language draft transaction aborted"));
  });
}

/** Persist a code draft for a specific `(problemId, lang)` pair while preserving mastery progress. */
export async function saveLanguageDraft(
  problemId: string,
  lang: SchemaSupportedLanguage,
  userCode: string,
  dirty?: boolean
): Promise<void> {
  return withIdbLock(() => saveLanguageDraftInternal(problemId, lang, userCode, dirty));
}

function runKeyDraftTask(key: string, task: () => Promise<void>): Promise<void> {
  const prev = inFlightDraftSaves.get(key) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(() => task());
  inFlightDraftSaves.set(key, next);
  const cleanup = next.finally(() => {
    if (inFlightDraftSaves.get(key) === next) {
      inFlightDraftSaves.delete(key);
    }
  });
  return cleanup;
}

/**
 * Schedule a debounced async save keyed strictly by `(slug, lang)` (or note key) so editing
 * or switching problems quickly never cancels another key's pending save.
 */
export function enqueueDraftSave(
  key: string,
  task: () => Promise<void>,
  delayMs: number = 350
): void {
  const existing = pendingDraftSaves.get(key);
  if (existing) {
    clearTimeout(existing.timer);
  }
  const waitMs = Number.isFinite(delayMs) ? Math.max(0, delayMs) : 350;
  const timer = setTimeout(() => {
    const current = pendingDraftSaves.get(key);
    if (!current || current.timer !== timer) return;
    pendingDraftSaves.delete(key);
    void runKeyDraftTask(key, current.task).catch(() => {
      // Background timer errors are non-fatal; explicit callers can await flushPendingDraftSaves()
    });
  }, waitMs);

  pendingDraftSaves.set(key, { timer, task });
}

/** Immediately execute all pending debounced saves and await any in-flight per-key tasks. */
export async function flushPendingDraftSaves(): Promise<void> {
  let firstError: unknown = undefined;
  let hasError = false;

  while (pendingDraftSaves.size > 0 || inFlightDraftSaves.size > 0) {
    const tasksToRun: Array<Promise<void>> = [];

    if (pendingDraftSaves.size > 0) {
      const snapshot = Array.from(pendingDraftSaves.entries());
      pendingDraftSaves.clear();
      for (const [key, entry] of snapshot) {
        clearTimeout(entry.timer);
        tasksToRun.push(runKeyDraftTask(key, entry.task));
      }
    }

    for (const active of inFlightDraftSaves.values()) {
      tasksToRun.push(active);
    }

    const settled = await Promise.allSettled(tasksToRun);
    if (!hasError) {
      const rejected = settled.find((res) => res.status === "rejected");
      if (rejected && rejected.status === "rejected") {
        hasError = true;
        firstError = rejected.reason;
      }
    }
  }

  if (hasError) {
    throw firstError instanceof Error ? firstError : new Error(String(firstError));
  }
}

async function exportFullBackupJsonInternal(): Promise<string> {
  const problems = await loadAllProblemsInternal();
  const db = await openDbInternal();
  const notesRows = await new Promise<Array<{ problemId: string; text: string }>>((resolve, reject) => {
    const tx = db.transaction(STORE_NOTES, "readonly");
    const req = tx.objectStore(STORE_NOTES).getAll();
    req.onsuccess = () => resolve((req.result as Array<{ problemId: string; text: string }>) ?? []);
    req.onerror = () => reject(req.error ?? new Error("Failed exporting notes"));
  });

  const notesByProblemId: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const nr of notesRows) {
    if (typeof nr.problemId === "string" && typeof nr.text === "string") {
      notesByProblemId[nr.problemId] = nr.text;
    }
  }

  const payload = ExportBackupSchema.parse({
    version: 1,
    exportedAtIso: new Date().toISOString(),
    problems,
    notesByProblemId,
  });
  return JSON.stringify(payload, null, 2);
}

export async function exportFullBackupJson(): Promise<string> {
  return withIdbLock(() => exportFullBackupJsonInternal());
}

async function importFullBackupJsonInternal(
  rawJson: string,
  mode: ImportBackupMode = "merge"
): Promise<number> {
  if (typeof rawJson !== "string") {
    throw new TypeError("Backup JSON payload must be a string.");
  }
  if (rawJson.length > MAX_BACKUP_IMPORT_BYTES) {
    throw new Error(
      `Backup JSON exceeds 5 MB limit (${rawJson.length} chars > ${MAX_BACKUP_IMPORT_BYTES} bytes).`
    );
  }
  const byteLen = new TextEncoder().encode(rawJson).byteLength;
  if (byteLen > MAX_BACKUP_IMPORT_BYTES) {
    throw new Error(
      `Backup JSON exceeds 5 MB limit (${byteLen} bytes > ${MAX_BACKUP_IMPORT_BYTES} bytes).`
    );
  }

  const parsed = ExportBackupSchema.parse(JSON.parse(rawJson));
  const validated = parsed.problems.map((p) => WorkbenchProblemSchema.parse(p));
  const db = await openDbInternal();
  const nowIso = new Date().toISOString();

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      [STORE_CATALOG_CACHE, STORE_USER_DRAFTS, STORE_NOTES],
      "readwrite"
    );
    const catalogStore = tx.objectStore(STORE_CATALOG_CACHE);
    const draftsStore = tx.objectStore(STORE_USER_DRAFTS);
    const notesStore = tx.objectStore(STORE_NOTES);

    const writeAll = (existingDraftSeqs: Map<string, number>) => {
      for (const p of validated) {
        const contentHash = resolveContentHash(p);
        const effectiveStarter = getEffectiveStarterCode(p);
        const isDirty = p.userCode !== p.starterCode && p.userCode !== effectiveStarter;
        const draftKey = makeDraftKey(p.id, "python");
        const prevSeq = existingDraftSeqs.get(draftKey) ?? 0;

        catalogStore.put(toCatalogCacheRecord(p, contentHash));
        draftsStore.put(
          buildUserDraftRecord({
            problemId: p.id,
            lang: "python",
            userCode: p.userCode,
            baseContentHash: contentHash,
            dirty: isDirty,
            solutionRevealed: p.solutionRevealed,
            solvedUnaided: p.solvedUnaided,
            explainBackTier: p.explainBackTier,
            explainBackText: p.explainBackText,
            gotItConfirmed: p.gotItConfirmed,
            lastSolvedAtIso: p.lastSolvedAtIso,
            nextReviewAtIso: p.nextReviewAtIso,
            reviewStepDays: p.reviewStepDays,
            clientSeqId: prevSeq + 1,
            updatedAtIso: nowIso,
          })
        );
      }

      for (const [problemId, text] of Object.entries(parsed.notesByProblemId)) {
        notesStore.put({
          problemId,
          text,
          updatedAtIso: nowIso,
        } satisfies NoteRecord);
      }
    };

    if (mode === "replace") {
      catalogStore.clear();
      draftsStore.clear();
      notesStore.clear();
      writeAll(new Map());
    } else {
      const existingReq = draftsStore.getAll();
      existingReq.onsuccess = () => {
        const seqs = new Map<string, number>();
        const existingDrafts = (existingReq.result as UserDraftRecord[]) ?? [];
        for (const d of existingDrafts) {
          if (typeof d.draftKey === "string") {
            seqs.set(d.draftKey, typeof d.clientSeqId === "number" ? d.clientSeqId : 0);
          }
        }
        writeAll(seqs);
      };
      existingReq.onerror = () => reject(existingReq.error ?? new Error("Failed reading user_drafts"));
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed importing backup JSON"));
    tx.onabort = () => reject(tx.error ?? new Error("Import backup transaction aborted"));
  });

  return validated.length;
}

/**
 * Validate and import a backup JSON payload (capped at <= 5 MB and <= 500 problems)
 * using either `"merge"` (default) or `"replace"` mode under the Web Locks IDB guard.
 */
export async function importFullBackupJson(
  rawJson: string,
  mode: ImportBackupMode = "merge"
): Promise<number> {
  return withIdbLock(() => importFullBackupJsonInternal(rawJson, mode));
}
