import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CURATED_SEED_PROBLEMS } from "@/lib/curated-seed";
import {
  DB_NAME,
  DB_VERSION,
  MAX_BACKUP_IMPORT_BYTES,
  STORE_CATALOG_CACHE,
  STORE_LEGACY_PROBLEMS,
  STORE_NOTES,
  STORE_USER_DRAFTS,
  computeProblemContentHash,
  enqueueDraftSave,
  exportFullBackupJson,
  flushPendingDraftSaves,
  importFullBackupJson,
  loadAllLanguageDrafts,
  loadAllProblems,
  loadNote,
  loadSavedRowsRaw,
  makeDraftKey,
  saveLanguageDraft,
  saveNote,
  saveProblem,
  setIndexedDbFactoryForTest,
  setSeedProblemsForTest,
  withIdbLock,
} from "@/lib/local-db";
import type { WorkbenchProblem } from "@/lib/schemas";

class MemoryIdbRequest<T = unknown> {
  result!: T;
  error: DOMException | null = null;
  onsuccess: ((ev: Event) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;

  _succeed(value: T): void {
    this.result = value;
    this.onsuccess?.({} as Event);
  }
}

class MemoryObjectStore {
  constructor(
    private readonly name: string,
    private readonly keyPath: string,
    private readonly records: Map<string, Record<string, unknown>>,
    private readonly queueOp: (fn: () => void) => void
  ) {}

  createIndex(): IDBIndex {
    return {} as IDBIndex;
  }

  get(key: IDBValidKey | IDBKeyRange): IDBRequest {
    const req = new MemoryIdbRequest<unknown>();
    this.queueOp(() => {
      const k = String(key);
      const val = this.records.get(k);
      req._succeed(val ? structuredClone(val) : undefined);
    });
    return req as unknown as IDBRequest;
  }

  getAll(): IDBRequest {
    const req = new MemoryIdbRequest<unknown[]>();
    this.queueOp(() => {
      const all = Array.from(this.records.values()).map((v) => structuredClone(v));
      req._succeed(all);
    });
    return req as unknown as IDBRequest;
  }

  put(value: unknown): IDBRequest {
    const req = new MemoryIdbRequest<IDBValidKey>();
    this.queueOp(() => {
      const obj = structuredClone(value) as Record<string, unknown>;
      const key = String(obj[this.keyPath]);
      this.records.set(key, obj);
      req._succeed(key);
    });
    return req as unknown as IDBRequest;
  }

  clear(): IDBRequest {
    const req = new MemoryIdbRequest<undefined>();
    this.queueOp(() => {
      this.records.clear();
      req._succeed(undefined);
    });
    return req as unknown as IDBRequest;
  }
}

class MemoryTransaction {
  oncomplete: ((ev: Event) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onabort: ((ev: Event) => void) | null = null;
  error: DOMException | null = null;
  private ops: Array<() => void> = [];
  private scheduled = false;

  constructor(private readonly db: MemoryIdbDatabase) {}

  queueOp = (fn: () => void): void => {
    this.ops.push(fn);
    this.scheduleFlush();
  };

  scheduleFlush(): void {
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => {
      while (this.ops.length > 0) {
        const next = this.ops.shift()!;
        next();
      }
      this.scheduled = false;
      this.oncomplete?.({} as Event);
    });
  }

  objectStore(name: string): IDBObjectStore {
    const store = this.db._getStoreData(name);
    return new MemoryObjectStore(name, store.keyPath, store.records, this.queueOp) as unknown as IDBObjectStore;
  }
}

class MemoryIdbDatabase {
  onversionchange: ((ev: IDBVersionChangeEvent) => void) | null = null;
  onclose: ((ev: Event) => void) | null = null;
  private stores = new Map<string, { keyPath: string; records: Map<string, Record<string, unknown>> }>();

  get objectStoreNames(): DOMStringList {
    const names = Array.from(this.stores.keys());
    return {
      length: names.length,
      contains: (n: string) => this.stores.has(n),
      item: (i: number) => names[i] ?? null,
      [Symbol.iterator]: () => names[Symbol.iterator](),
    } as unknown as DOMStringList;
  }

  createObjectStore(name: string, options?: IDBObjectStoreParameters): IDBObjectStore {
    const keyPath = typeof options?.keyPath === "string" ? options.keyPath : "id";
    if (!this.stores.has(name)) {
      this.stores.set(name, { keyPath, records: new Map() });
    }
    return new MemoryObjectStore(
      name,
      keyPath,
      this.stores.get(name)!.records,
      () => {}
    ) as unknown as IDBObjectStore;
  }

  _getStoreData(name: string) {
    const s = this.stores.get(name);
    if (!s) throw new Error(`Missing IDB store: ${name}`);
    return s;
  }

  _seedRaw(storeName: string, key: string, value: Record<string, unknown>): void {
    const s = this._getStoreData(storeName);
    s.records.set(key, structuredClone(value));
  }

  _readRaw(storeName: string, key: string): Record<string, unknown> | undefined {
    const s = this._getStoreData(storeName);
    const val = s.records.get(key);
    return val ? structuredClone(val) : undefined;
  }

  transaction(storeNames: string | string[]): IDBTransaction {
    void storeNames;
    const tx = new MemoryTransaction(this);
    queueMicrotask(() => tx.scheduleFlush());
    return tx as unknown as IDBTransaction;
  }

  close(): void {
    this.onclose?.({} as Event);
  }
}

function createMemoryIdbFactory() {
  let version = 0;
  let db = new MemoryIdbDatabase();

  const factory = {
    open(name: string, requestedVersion = 1): IDBOpenDBRequest {
      void name;
      const req: {
        result: IDBDatabase;
        transaction: IDBTransaction | null;
        error: DOMException | null;
        onupgradeneeded: ((ev: IDBVersionChangeEvent) => void) | null;
        onsuccess: ((ev: Event) => void) | null;
        onerror: ((ev: Event) => void) | null;
      } = {
        result: db as unknown as IDBDatabase,
        transaction: null,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      };

      queueMicrotask(() => {
        const oldVersion = version;
        if (requestedVersion > oldVersion) {
          version = requestedVersion;
          const tx = new MemoryTransaction(db);
          req.transaction = tx as unknown as IDBTransaction;
          req.onupgradeneeded?.({
            oldVersion,
            newVersion: requestedVersion,
          } as IDBVersionChangeEvent);
          tx.oncomplete = () => {
            req.transaction = null;
            req.onsuccess?.({} as Event);
          };
          tx.scheduleFlush();
        } else {
          req.onsuccess?.({} as Event);
        }
      });

      return req as unknown as IDBOpenDBRequest;
    },
    _seedV1(rows: WorkbenchProblem[], legacyNotes: Array<{ problemId: string; text: string }> = []): void {
      version = 1;
      db = new MemoryIdbDatabase();
      db.createObjectStore(STORE_LEGACY_PROBLEMS, { keyPath: "id" });
      db.createObjectStore(STORE_NOTES, { keyPath: "problemId" });
      for (const r of rows) {
        db._seedRaw(STORE_LEGACY_PROBLEMS, r.id, r as unknown as Record<string, unknown>);
      }
      for (const n of legacyNotes) {
        db._seedRaw(STORE_NOTES, n.problemId, n as unknown as Record<string, unknown>);
      }
    },
    _inspectRaw(store: string, key: string) {
      return db._readRaw(store, key);
    },
    _getVersion() {
      return version;
    },
  };

  return factory;
}

describe("IndexedDB v2 Storage, Migration & Web Locks Isolation", () => {
  const sampleSeedV1 = structuredClone(CURATED_SEED_PROBLEMS[0]!);
  const secondSeed = structuredClone(CURATED_SEED_PROBLEMS[1]!);

  let memFactory: ReturnType<typeof createMemoryIdbFactory>;

  beforeEach(() => {
    memFactory = createMemoryIdbFactory();
    setIndexedDbFactoryForTest(memFactory as unknown as IDBFactory);
    setSeedProblemsForTest([sampleSeedV1, secondSeed]);
  });

  afterEach(async () => {
    await flushPendingDraftSaves().catch(() => {});
    setIndexedDbFactoryForTest(null);
    setSeedProblemsForTest(null);
    vi.restoreAllMocks();
  });

  it("migrates legacy v1 store to v2 (catalog_cache + user_drafts), upgrading untouched problems to new starterStub while preserving dirty edits & notes", async () => {
    // 1. Seed a returning learner's legacy v1 database:
    //    - Problem 1 untouched legacy pre-solved starterCode (userCode === starterCode)
    //    - Problem 2 customized dirty edit + solved progress
    const { contentHash: _c1, starterStub: _s1, ...legacyBase1 } = sampleSeedV1;
    const { contentHash: _c2, starterStub: _s2, ...legacyBase2 } = secondSeed;
    void _c1; void _s1; void _c2; void _s2;

    const legacyP1: WorkbenchProblem = {
      ...legacyBase1,
      starterCode: "def two_sum(nums, target):\n    return [0, 1]  # old pre-solved v1",
      userCode: "def two_sum(nums, target):\n    return [0, 1]  # old pre-solved v1",
    };
    const legacyP2: WorkbenchProblem = {
      ...legacyBase2,
      starterCode: "def is_anagram(s, t):\n    return True  # old pre-solved v1",
      userCode: "def is_anagram(s, t):\n    # MY CUSTOM DIRTY DRAFT\n    return sorted(s) == sorted(t)",
      solvedUnaided: true,
      explainBackTier: "clear",
      explainBackText: "Sort characters and compare equivalence cleanly.",
      reviewStepDays: 7,
    };

    memFactory._seedV1([legacyP1, legacyP2], [{ problemId: legacyP1.id, text: "Saved note!" }]);

    // 2. New release ships clean un-solved starterStubs + rewritten prose (recomputed contentHash)
    const { contentHash: _h1, ...restSeed1 } = sampleSeedV1;
    const { contentHash: _h2, ...restSeed2 } = secondSeed;
    void _h1; void _h2;

    const updatedSeed1: WorkbenchProblem = {
      ...restSeed1,
      rawStatement: "Rewritten Wave 2 clean-room statement for two sum indices.",
      starterStub: "def two_sum(nums: list[int], target: int) -> list[int]:\n    pass  # TODO\n",
      starterCode: "def two_sum(nums: list[int], target: int) -> list[int]:\n    pass  # TODO\n",
      userCode: "def two_sum(nums: list[int], target: int) -> list[int]:\n    pass  # TODO\n",
    };
    const updatedSeed2: WorkbenchProblem = {
      ...restSeed2,
      rawStatement: "Rewritten Wave 2 clean-room statement for anagram check.",
      starterStub: "def is_anagram(s: str, t: str) -> bool:\n    pass  # TODO\n",
      starterCode: "def is_anagram(s: str, t: str) -> bool:\n    pass  # TODO\n",
      userCode: "def is_anagram(s: str, t: str) -> bool:\n    pass  # TODO\n",
    };
    setSeedProblemsForTest([updatedSeed1, updatedSeed2]);

    const loaded = await loadAllProblems();
    expect(DB_NAME).toBe("learn_coding_stage1_v1");
    expect(DB_VERSION).toBe(2);
    expect(memFactory._getVersion()).toBe(2);
    expect(loaded).toHaveLength(2);

    const p1 = loaded.find((p) => p.id === updatedSeed1.id)!;
    const p2 = loaded.find((p) => p.id === updatedSeed2.id)!;

    // Untouched Problem 1 upgraded cleanly to new starterStub & rewritten statement!
    expect(p1.userCode).toBe(updatedSeed1.starterStub);
    expect(p1.rawStatement).toBe(updatedSeed1.rawStatement);

    // Dirty Problem 2 refreshed catalog statement yet PRESERVED learner's custom userCode & mastery!
    expect(p2.rawStatement).toBe(updatedSeed2.rawStatement);
    expect(p2.userCode).toContain("MY CUSTOM DIRTY DRAFT");
    expect(p2.solvedUnaided).toBe(true);
    expect(p2.explainBackTier).toBe("clear");
    expect(p2.reviewStepDays).toBe(7);

    // Note survived v1 -> v2 upgrade intact!
    expect(await loadNote(p1.id)).toBe("Saved note!");

    // Check internal store isolation cleanly
    const rawDraft2 = memFactory._inspectRaw(STORE_USER_DRAFTS, makeDraftKey(p2.id, "python"));
    expect(rawDraft2?.dirty).toBe(true);
    const rawCat1 = memFactory._inspectRaw(STORE_CATALOG_CACHE, p1.id);
    expect(rawCat1?.contentHash).toBe(computeProblemContentHash(updatedSeed1));
  });

  it("isolates per-language drafts across JS/TS/C++/Java/Go cleanly via user_drafts and preserves them on subsequent contentHash bumps", async () => {
    await loadAllProblems();
    await saveLanguageDraft(sampleSeedV1.id, "javascript", "function two_sum(nums, target) { return [0, 1]; }");
    await saveLanguageDraft(sampleSeedV1.id, "cpp", "// dirty cpp draft", true);

    const drafts = await loadAllLanguageDrafts();
    expect(drafts[`${sampleSeedV1.id}:javascript`]).toContain("return [0, 1]");
    expect(drafts[`${sampleSeedV1.id}:cpp`]).toBe("// dirty cpp draft");

    // Simulate future catalog update changing contentHash for sampleSeedV1
    const { contentHash: _oldHash, ...v3Base } = sampleSeedV1;
    void _oldHash;
    const v3Seed: WorkbenchProblem = {
      ...v3Base,
      rawStatement: "V3 updated statement",
    };
    setSeedProblemsForTest([v3Seed, secondSeed]);
    const refreshed = await loadAllProblems();
    expect(refreshed.find((p) => p.id === sampleSeedV1.id)?.rawStatement).toBe("V3 updated statement");

    // Multi-language drafts remained intact across catalog refresh!
    const draftsAfter = await loadAllLanguageDrafts();
    expect(draftsAfter[`${sampleSeedV1.id}:javascript`]).toContain("return [0, 1]");
    expect(draftsAfter[`${sampleSeedV1.id}:cpp`]).toBe("// dirty cpp draft");
  });

  it("uses navigator.locks when present, serializes per-key enqueueDraftSave flushes cleanly, and caps imports at <= 5 MB", async () => {
    const lockCalls: string[] = [];
    const origNavigator = globalThis.navigator;
    Object.defineProperty(globalThis, "navigator", {
      value: {
        locks: {
          request: async (name: string, cb: () => Promise<unknown>) => {
            lockCalls.push(name);
            return await cb();
          },
        },
      },
      configurable: true,
    });

    try {
      await withIdbLock(async () => {
        await saveProblem({ ...sampleSeedV1, userCode: "# custom edit" });
        await saveNote(sampleSeedV1.id, "Lock-protected note");
      });
      expect(lockCalls).toContain("codeatelier-idb-sync");

      // Enqueue two distinct problem/language keys in rapid succession — switching problems never drops either save
      enqueueDraftSave(makeDraftKey(sampleSeedV1.id, "typescript"), async () => {
        await saveLanguageDraft(sampleSeedV1.id, "typescript", "// ts draft", true);
      }, 250);
      enqueueDraftSave(makeDraftKey(secondSeed.id, "go"), async () => {
        await saveLanguageDraft(secondSeed.id, "go", "// go draft", true);
      }, 250);

      await flushPendingDraftSaves();
      const allDrafts = await loadAllLanguageDrafts();
      expect(allDrafts[`${sampleSeedV1.id}:typescript`]).toBe("// ts draft");
      expect(allDrafts[`${secondSeed.id}:go`]).toBe("// go draft");

      const exportedJson = await exportFullBackupJson();
      const importedCount = await importFullBackupJson(exportedJson, "replace");
      expect(importedCount).toBeGreaterThanOrEqual(2);
      const rawAfter = await loadSavedRowsRaw();
      expect(rawAfter.some((p) => p.id === sampleSeedV1.id && p.userCode === "# custom edit")).toBe(true);

      // Reject > 5 MB oversized backup imports cleanly
      const hugePayload = "x".repeat(MAX_BACKUP_IMPORT_BYTES + 10);
      await expect(importFullBackupJson(hugePayload)).rejects.toThrow(/5 MB limit/i);
    } finally {
      Object.defineProperty(globalThis, "navigator", {
        value: origNavigator,
        configurable: true,
      });
    }
  });
});
