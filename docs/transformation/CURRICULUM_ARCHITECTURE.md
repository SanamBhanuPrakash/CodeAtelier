# Comprehensive CS Curriculum Architecture (Part 6 Master Map)

**Goal:** Transform CodeAtelier from 44 un-scaffolded DSA files into an integrated five-pillar Computer Science, Algorithms, Coding Interview, and System Design mastery curriculum verified by compile-time contracts and FSRS spaced repetition.

---

## 1. Five-Pillar Hierarchy & Baseline Gap Closure

| Pillar | Scope | Baseline at `eba17e2` | Target 2027 Curriculum |
|---|---|---|---|
| **I. Programming Foundations** (`/problems?pillar=foundations` -> `/learn/[slug]`) | 20 Core Units (Notional Machine -> Internals) | **0/45** planned lessons; partial coverage in `error_rules.py` & `16` glossary entries (`Pointers`, `OOP`, `Functional` missing) | **20 PRIMM-based interactive modules**, 60+ micro-drills (`Predict`, `Parsons`, `Bug Hunt`), `30` `progmiscon.org` diagnostic probes |
| **II. Data Structures** (`/problems?pillar=structures`) | All **20** Core & Advanced Structures | **5 Covered, 8 Partial, 7 Missing** (`Deques`, `BSTs`, `Union-Find`, `Segment Trees`, `Fenwick Trees`, `Monotonic Queues`, `Bitsets` = 0) | Every structure gets **dedicated structural visualizers**, internal memory layout lesson, class-based `ListNode`/`TreeNode` implementation, and `3–5` tiered problems |
| **III. Algorithms** (`/problems?pillar=algorithms`) | All **21** Classical & Interview Families | **6 Covered, 9 Partial, 6 Missing** (`Sorting`, `Difference Arrays`, `MST`, `String Matching`, `Math`, `Advanced DS` = 0) | Full progression with **Brute vs Better vs Best races**, invariant proofs, loop-invariant animations, and empirical `O(N)` scaling verification |
| **IV. Coding Interview Prep** (`/problems?pillar=interview` -> `/solve/[slug]`) | Structured FAANG+ Problem Bank | **44** problems (`43/43` pre-solved!), `43/44` catalog drift, `0/44` `better` tier, `0/44` `followUps` | **160+ curated problems** across 18 tracks, strict stubs, 3 solution tiers (`brute`/`better`/`best`), edge/performance stress tests, `followUps`, Day-3 unseen transfer checks |
| **V. System Design & Protocols** (`/problems?pillar=systems` -> `/system-design/[slug]`) | **28 Core Concepts + 10 Case Studies** | **0/28 concepts, 0/10 case studies** | Interactive **parameterized discrete-event simulator** (Isometric Flow + Packet Trace + QPS/Latency sliders) paired directly with Python data-structure coding labs |

---

## 2. Pillar I — Programming Foundations (20 Units `/learn/[unit]`)

1. **Computer Execution & Notional Machine:** Fetch/decode/execute, Lex -> AST -> Bytecode -> Frame Stack -> Heap -> Stdout (upgrading Hero diagram into Lesson 0).
2. **Variables & Name Binding:** Stack frames vs heap object identity (`id()`), aliasing traps (`b = a`), rebinding.
3. **Types & Truthiness:** `None`, `bool`, `int` arbitrary precision, `float` (`IEEE 754`, `-0.0`, `NaN`), `str`, `bytes`, type conversions.
4. **Operators & Precedence:** Arithmetic (`/`, `//`, `%`, `**`), logical short-circuiting (`and`/`or`/`not`), comparison chaining, bitwise (`&`, `|`, `^`, `~`, `<<`, `>>`), fixing `x == 1 or 2`.
5. **Conditionals & Control-Flow AST:** `if`/`elif`/`else`, guard clauses, live flowchart control-flow highlights.
6. **Loops & Iteration Protocols:** `for`/`range`/`enumerate`/`zip`, `while` invariants, `break`/`continue`/`else`, fixing `input-replay` loop tag mismatch.
7. **Functions & Call Stack Mechanics:** Parameters vs arguments, default mutable argument trap (`def f(x=[])`), `*args`/`**kwargs`, `return` vs `print`.
8. **Scope & LEGB Resolution:** Local, Enclosing (`nonlocal`), Global, Built-in lifetime frames.
9. **Mutability vs Immutability:** `list`/`dict`/`set` in-place mutation (`append` returning `None`, `[[0]*m]*n` row-alias bug) vs `tuple`/`str` copies.
10. **References, Shallow & Deep Copies:** Heap reference graphs, refcount increments (`refs: ×N`), reference cycles.
11. **Memory Pointers & Indirection (C/C++ & Mental Model):** Address-of `&`, dereference `*`, pointer arithmetic on contiguous buffers, NULL/dangling safety (`Stage` memory cells + C++ remote tier).
12. **Memory Layout & Garbage Collection:** Stack unwinding vs heap fragmentation, `tracemalloc` allocations, CPython refcounting vs generational GC vs Rust/C++ manual ownership contrast.
13. **Errors & Exception Handling:** Reading tracebacks calmly, `try`/`except`/`else`/`finally`/`raise`, Error-Lock visual AST diffs across Python & foreign syntax.
14. **Interactive Debugging Mastery:** Breakpoints, Step-Into / Step-Over / Step-Out, watch expressions, invariant assertions, mutant hunting (`Bug Hunt` mode).
15. **I/O, Streams & Structured Text:** `input()` deterministic buffer replay, `stdout`, f-string formatting, JSON/CSV serialization.
16. **Object-Oriented Programming (OOP):** `class`, `__init__`, `self`, `__slots__`, `__repr__`, encapsulation, composition vs inheritance, building real `ListNode` / `TreeNode` / `TrieNode` objects in `tracer.py`.
17. **Functional Programming & Closures:** Pure functions, `lambda`, `map`/`filter`/`reduce`, closures capturing cells, decorators, generators (`yield` lazy evaluation).
18. **Strings, Encodings & Internals:** ASCII vs UTF-8 code points, slicing costs `O(k)`, interning, concatenation `O(N^2)` vs `"".join()`.
19. **Modules, Namespaces & Complexity Measurement:** Imports (`heapq`, `collections`), benchmarking wall time vs operation growth (`ComplexityLattice`).
20. **Language Internals:** CPython AST trees, `co_names`/`co_consts` bytecode disassembly (`dis`), string/int interning, hash perturbation, GIL conceptual overview.

---

## 3. Pillar II — Data Structures (20 Modules)

Ordered along prerequisite DAG edges in `CurriculumGraph`:
1. **Arrays** (`Static & Dynamic Resizing`)
2. **Strings** (`Immutable Codepoints & Rolling Windows`)
3. **Stacks** (`LIFO`, RPN, MinStack)
4. **Queues** (`Circular Buffer`, `collections.deque`)
5. **Deques** (`Double-Ended Push/Pop`, `popleft`)
6. **Hash Tables** (`Open Addressing vs Chaining`, `dict` compact hashing)
7. **Sets** (`Uniqueness & O(1) Membership`)
8. **Linked Lists** (`ListNode` Singly, Doubly + Sentinel Nodes, Floyd Cycle, LRU Cache)
9. **Matrices & Grids** (`Row-Major Layout`, Spiral, Diagonal, Matrix Rotation)
10. **Monotonic Stacks** (`Next Greater/Smaller Element`, Histogram)
11. **Monotonic Queues** (`Sliding Window Maximum` in `O(N)`)
12. **Trees** (`TreeNode` N-ary & Binary Traversals, Diameter, LCA)
13. **Binary Search Trees (BSTs)** (`Validate`, `Insert/Delete`, `Kth Smallest`, Self-Balancing intuition AVL/Red-Black)
14. **Heaps / Priority Queues** (`Binary Heap Array <-> Tree Equivalence`, Sift-Up/Down, Two-Heaps Median)
15. **Tries (Prefix Trees)** (`TrieNode`, Bitwise XOR Tries, Word Search)
16. **Graphs** (`Adjacency List vs Matrix`, Directed/Undirected, Weighted)
17. **Union-Find (Disjoint Set)** (`Path Compression` & `Union by Rank`)
18. **Bitsets & Bitmasks** (`Packed Boolean Vectors`, State Compression DP)
19. **Fenwick Trees (Binary Indexed Trees)** (`LSB i & -i` Prefix Range Queries)
20. **Segment Trees** (`Recursive Divide/Merge`, Point Update, Lazy Propagation)

---

## 4. Pillar III — Algorithms (21 Families)

1. **Searching** (Linear, Sentinel, Rotated Sorted, Peak/Bitonic)
2. **Sorting** (Insertion, Merge Sort, Quicksort + Partition, Heap Sort, Counting & Radix Sort + Stability Matrix)
3. **Binary Search** (Lower/Upper Bound + Search on Answer Space)
4. **Two Pointers** (Opposite Ends, Fast/Slow Cycle, Partition)
5. **Sliding Window** (Fixed Size, Variable Shrink/Expand, Frequency Window)
6. **Prefix Sums** (1D/2D Range Query, Prefix-Sum + HashMap Subarrays)
7. **Difference Arrays** (`O(1)` Range Updates, Sweep-Line Calendar Booking)
8. **Hashing** (Complement Lookup, Frequency Map, Canonical Key Signature, Rolling Hash)
9. **Recursion** (Base/Inductive Step, Tail vs Head, Stack Frame Tree)
10. **Backtracking** (Pick/Skip, Permutations, Constraint Pruning, State Undo)
11. **Divide & Conquer** (Recurrence Tree, Master Theorem Visuals, Quickselect, Inversion Count)
12. **Greedy** (Exchange Arguments, Intervals, Huffman Coding, Jump Game)
13. **Dynamic Programming** (Top-Down Memo -> Bottom-Up 1D/2D Tabulation -> Space Optimization: Knapsack, LIS, LCS, Interval DP, Bitmask DP, Tree DP)
14. **Graph Traversal** (BFS Layering, DFS 3-Color Cycle Detection, Connected Components, Bipartite)
15. **Shortest Paths** (BFS Unweighted, 0-1 BFS, **Dijkstra + Min-Heap**, Bellman-Ford Negative Cycles, Floyd-Warshall)
16. **Minimum Spanning Tree (MST)** (Kruskal w/ Union-Find, Prim w/ Min-Heap, Cut Property)
17. **Topological Sort** (Kahn Indegree Queue + DFS Post-Order Reverse)
18. **String Matching** (**KMP Prefix Table `π`**, Rabin-Karp Rolling Hash, Z-Algorithm)
19. **Bit Manipulation** (XOR Cancellation, Brian Kernighan `n & (n-1)`, Gray Code, Addition without `+`)
20. **Computational Math** (Euclidean GCD/Extended GCD, Sieve of Eratosthenes, Binary Exponentiation `O(log k)`, Modular Inverse/nCr)
21. **Advanced DS Algorithms** (Tarjan SCC & Bridges, Sweep-Line Rectangles, Persistent Segment Tree intro, Trie + Aho-Corasick intro)

---

## 5. Prerequisite DAG, Adaptive Mastery & Diagnostic Probes

- **Compiled Graph Verification:** Every module defines `prerequisites: string[]`, `outcomes: string[]`, `misconceptionTags: string[]`, `estimatedMinutes: number`, and `bridgeProblemIds: string[]`.
- **Dual Mastery Tracking (`BKT + FSRS v5`):**
  - Replace the static `3-day` due date in `curated-catalog` (`ProblemsHubClient:141`) with `ts-fsrs` interval scheduling across: *(1) Probe-and-Catch pass rate*, *(2) Independent Solve without Solution peek*, *(3) Error-Autopsy self-repair*, and *(4) Unseen Transfer Test pass*.
- **Unified Curriculum Hub UI (`/problems?pillar=...`):** Rendered using the validated Concept 03 layout (`SPATIAL_IA_AND_PLACEMENT_SPEC.md`): fixed `240px` left Pillar Navigation + Prerequisite Trail (`Foundations -> Structures -> Algorithms -> Interview Bank -> System Design`) + searchable filterable table (`0` stacked pill clutter).
