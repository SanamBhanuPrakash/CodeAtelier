# DSA Content Quality & Compile-Time Authoring Strategy

**Urgency:** **P0 Pedagogy & Legal Compliance (Gate 2)** — Fixes 4 critical failures discovered in the v0.6 44-problem catalog before scaling to `160+` interview problems.

---

## 1. Immediate Critical Fixes on Existing 44 Problems

| Defect Measured (`curr_e3fd411e` & `meta_a7bba688`) | Root Impact | Non-Negotiable Remediation |
|---|---|---|
| **1. `43/43` Function Problems Pre-Solved (`0` stubs!)** | Opening any coding problem displays a complete passing solution (`22/43` exact `best` code, `21/43` working code including a 3-line list-comprehension shortcut inside `trie-autocomplete-prefix`). Zero learner coding practice happens unless the learner manually erases the file! | Introduce an explicit split in canonical schema: **`starterStub`** (clean function signature + typed parameters + docstring + `pass  # Write your implementation` / `throw new Error("TODO")`) vs **`wheatSolution`** (`brute` / `better` / `best` hidden behind Deliberate Solution Gate). Same across all 6 languages (`py/js/ts/cpp/java/go`). |
| **2. `43/44` Drift in `curated-catalog.ts`** | Core #1–#3 display `hiddenTestCount: 2` (actual `3`); Extended 13 display `2` (actual `1`); Advanced 27 display `chaffCount: 1` (actual `2` — rendering `"1 Chaffs"` badge on `/problems`); `21` complexity strings drift; `problems/page.tsx:7` metadata still says `"16 curated Python problems"`. | **Eliminate hand-maintained `curated-catalog.ts`.** Auto-generate `catalog.json` strictly during compile-time content build directly from validated source problems (`0%` drift guarantee). |
| **3. Near-Verbatim LeetCode Phrasing (`#1`, `#242`, `#3`)** | `curated-seed.ts:15-16, 268-269, 397-398` replicate LeetCode statements nearly verbatim while quoting `Ref #1/#242/#3`, violating `docs/plan/08:5-6`. | Rewrite `#1`, `#242`, and `#3` completely in CodeAtelier's original crisp technical engineering voice (`docs/plan/08`); add an **automated CI 5-gram / cosine similarity checker** blocking any new statement exceeding overlap bounds. |
| **4. `kth-largest-heap` Probe Self-Rejection + Edge Gaps** | `extended-patterns-seed.ts:756` imports `heapq`, yet `tracer.py:974` rejects `ast.Import`; `trie-autocomplete-prefix` fails duplicate inputs; `kth-largest-heap` / `koko-eating-bananas` fail empty guards; `invert-binary-tree` silently drops unbalanced deep tree levels. | Whitelist `import heapq`/`collections` in `tracer.py` AST guard, fix edge tests on Trie/Heap/Tree problems, replace dict-based list/tree mocks with genuine `ListNode`/`TreeNode`/`TrieNode` classes. |
| **5. `local-db.ts:70-88` Returning-User Lock-In** | IndexedDB inserts missing problem IDs only — never updating existing IDs (`two-sum-index-lookup` stays pre-solved forever for existing users!). | Version content hashes cleanly (`contentHash` + `schemaVersion`); auto-refresh read-only problem definitions (`statement`, `tests`, `chaffs`, `solutions`, `starterStub`) while preserving user drafts! |

---

## 2. Canonical Problem Anatomy (100% Enforced at Build Time)

Every DSA problem authored under `/content/dsa/<slug>/` MUST pass schema validation before merging:

1. **Multi-Language Stubs & Verified Tiers (`brute` -> `better` -> `best`):**
   - Today only `7/44` problems include `brute` and **`0/44` include `better`**!
   - Every problem ships **`brute`**, **`better` (where intermediate improvement exists — e.g., prefix/suffix arrays before two-pointer space optimization, or memoized top-down DFS before 2D DP -> 1D rolling row)**, and **`best`**, complete with side-by-side `file-diff` breakdowns and empirically verified runtime scaling curves.
2. **Real Line-Mapped Subgoals (`40/44` broken today):**
   - Replace single whole-file wrapper subgoals (`extended-patterns-seed:62-70`) with `3–5` meaningful algorithmic milestone subgoals (`Setup Hash Map -> Compute Complement -> Guard Duplicate Index -> Return Pair`), each synced cleanly to `Visual` beats and editor highlights.
3. **Hardened Test Matrix & Probe-and-Catch:**
   - Minimum **`3` visible examples**, **`>= 4` hidden edge tests** (empty, single, duplicates, negatives, skewed/unbalanced shapes, max scale), **`>= 2` Day-3 unseen transfer tests**, and **`2–3` named Chaff Robots** mapped explicitly to `violatedRuleId`.
   - Build pipeline compiles and asserts: **`starterStub` FAILS tests**, **`wheatSolution` (`brute`, `better`, `best`) PASSES 100% of examples + hidden + Day-3 across ALL enabled languages**, and **every `chaffRobot` FAILS on at least one curated trap test**.
4. **Structured `followUps` & `relatedProblemIds` (`0/44` today):**
   - Every problem ends with `2–3` real interview extensions (e.g., for Two Sum: *"What if `nums` is sorted? What if input streams continuously? K-Sum generalization?"*) linked directly to the exact next problem slug (`two-sum-sorted-pointers`).
5. **Track Purity & Encoding Hygiene:**
   - Split `"2-D DP, Intervals & Bitwise"` cleanly into **Dynamic Programming**, **Intervals & Greedy**, and **Bit Manipulation**.
   - Move `top-k-frequent-elements` and `merge-k-sorted-streams-hard` correctly or supply real `heapq` implementations alongside bucket/D&C variants; move `sum-range-loop-basics` to **Prefix Sums**; strip mojibake (`â€”` -> `—`).

---

## 3. Scaling Roadmap (`44` -> `165+` Curated Interview Problems)

Prioritize missing Pillar II & III gaps cleanly in `Wave 4`:
- **Trees & BSTs (`+10`):** Validate BST, Kth Smallest in BST, LCA of Binary Tree/BST, Serialize/Deserialize Tree (`TreeNode`), Construct Tree from Preorder/Inorder, Diameter, Path Sum.
- **Graphs, Dijkstra & Union-Find (`+10`):** Clone Graph, Number of Connected Components (Union-Find DSU), Redundant Connection, Network Delay Time (Dijkstra), Cheapest Flights Within K Stops (Bellman-Ford), Min Cost Connect All Points (Prim/Kruskal), Course Schedule II (full ordering), Word Search II (Trie + Backtracking).
- **Heaps, Deques & Monotonic Queues (`+6`):** Find Median from Data Stream (Two Heaps), Task Scheduler, Sliding Window Maximum (`deque`), Design LRU Cache (Hash Map + Doubly Linked `ListNode`).
- **Sorting, Divide & Conquer & String Matching (`+8`):** Sort an Array (`MergeSort`/`Quicksort`), Kth Largest via Quickselect, Find the Duplicate Number (Floyd Cycle), Implement `strStr()` / KMP Prefix Function, Count Inversions.
- **2D DP, Bitmasks, Segment/Fenwick Trees (`+10`):** 0/1 Knapsack, Longest Common Subsequence, Longest Increasing Subsequence, Target Sum, Partition Equal Subset Sum, Range Sum Query Mutable (Fenwick BIT / Segment Tree), Counting Bits / Sum Without `+`.
