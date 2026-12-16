# Semantic Particle System Architecture Specification (Part 5)

**Problem Solved:** Today `InstancedSwarmStage.tsx` renders 640 purely decorative hash-orbited octahedrons disconnected from data (`viz_8b791a76` Audit §2), while `ParticleAlgoStage.tsx` strips Linked Lists into pointers, Heaps into stacks, skips `dp_intervals`, fakes `tree_bfs` polar rings, and destroys particle continuity on every step (`useEffect` reset jitter).

---

## 1. Core Architectural Principle: Semantic Conservation

A particle system in CodeAtelier earns its pixels **only if every visible particle group encodes actual execution state** (data elements, key comparisons, pointer forces, recursion states, or bucket hashes). Ambient noise/sparkles are capped at subtle low-contrast motion hints or omitted completely under reduced motion.

**Mandatory Engineering Rules:**
1. **Persistent Identity Across Trace Steps:** Particles map cleanly to variable/element identities (`elem:<id>` / `node:<id>`) and smoothly interpolate (`spring / Verlet`) to new targets when trace step `t` moves to `t+1` or `t-1` — **never wipe and re-spawn arrays on step changes (`ParticleAlgoStage:196` bug fixed)**.
2. **100% Deterministic Scrubbing:** Jumping directly to step `47` or scrubbing backward cleanly computes/restores deterministic positions without accumulating chaotic drift.
3. **Interactive Hover & Click Inspection:** Hovering any particle cluster reveals live bound data (`idx=2, val=11, complement=9-11=-2, refs=1`) via a single clean floating tooltip.
4. **Canvas2D + Three.js Instanced Parity + Reduced Motion:** Default clean 60fps 2D Canvas force/field simulation for zero WebGL overhead, plus an optional WebGL2 `InstancedMesh` shader engine inside the pooled 3D tab (`0` wasted GPU cycles when paused or hidden via `IntersectionObserver`, discrete crystal formations on `prefers-reduced-motion`).

---

## 2. Seven Domain-Specific Semantic Particle Simulators

Replace generic `"dp_intervals"`/`"tree_bfs"` fallbacks with **seven concrete algorithm-bound particle physics systems**:

| # | Algorithm Category | What Each Particle Represents | Forces, Attractions & Visual Transitions |
|---:|---|---|---|
| **1** | **Hash Tables & Frequency Maps** (`two-sum`, `valid-anagram`, `group-anagrams`) | Each array token/character is a solid tagged particle; each distinct hash key/bucket is a physical **magnetic well** computed by hashing the *actual key string/int* (never `idx % buckets.length`!). | As execution reads `nums[i]`, its particle glides from the array lane to check its **computed complement bucket (`target - val`)**. Matching complements collide in a glowing emerald orbital bond; misses deposit quietly into the hash well with live key counters. |
| **2** | **Two Pointers & Partition** (`two-sum-sorted`, `trapping-rain-water`, `container-most-water`, `quicksort` partition) | Data tokens act as height-weighted pillars/nodes; `L` (`#2563EB`) and `R` (`#D97706`) act as **mobile caliper emitters**. | Moving `L` or `R` shifts the caliper field; particles trapped between `L` & `R` accumulate kinetic cyan mist/water fill proportional to `min(left_max, right_max) - height[i]` (Rain Water) or repel left/right across a live pivot threshold forcefield (Partition). |
| **3** | **Sliding Window** (`longest-unique-window`, `min-window-substring-hard`) | Stream tokens move through a semi-permeable **translucent capture membrane (`[L .. R]`)**. | Expanding `R` sweeps new particles inside the membrane, increasing density heat & frequency-meter rings; duplicate/constraint violations turn colliding particles amber until shrinking `L` ejects elements smoothly out the left boundary. |
| **4** | **Sorting & Comparisons** (Bubble, Insertion, Merge, Quicksort, Heap Sort) | Each array value is a particle whose `y`-elevation/radius scales linearly with magnitude and whose trail captures swap arcs. | Every active comparison pulls two particles together into a comparator focus gate; swaps launch parabolic opposing velocity arcs; sorted subarrays crystallize onto clean grid rails in emerald (`verified sorted invariant`). |
| **5** | **Graphs: BFS Wavefronts, DFS Paths & Dijkstra** (`island-cluster-count`, `word-ladder-bfs`, Dijkstra, Topological Sort) | Graph vertices sit at force-directed (`Verlet`/`d3-force`) or grid coordinates; **BFS frontier = expanding pulse particles traveling along outgoing edges**. | Each relaxation/enqueue launches light carrier pulses along real directed/undirected edge trajectories; visited nodes settle from grey into locked teal while active shortest-path edges illuminate as steady particle streams. Backtracking (`DFS`) fires amber rewind sparks along parent pointers. |
| **6** | **Dynamic Programming Subproblem Dependency Lattice** (`house-robber`, `coin-change`, `edit-distance`, `unique-grid-paths`) | DP cells `dp[i]` / `dp[r][c]` render as lattice nodes ordered topologically along computation steps. | Computing state `dp[i]` pulls glowing **dependency filament particles** strictly from ancestor subproblems (`dp[i-1]`, `dp[i-2]`, or `dp[r-1][c]` / `dp[r][c-1]` / `dp[r-1][c-1]`). Optimal transitions solidify as thick cyan conduits; suboptimal choices fade out cleanly. |
| **7** | **Backtracking & State Search Exploration** (`subsets`, `combination-sum`, `n-queens`) | Active recursive search branches grow outward as luminous decision tree tendrils (`pick` vs `skip`); constraint conflicts (diagonal attack / target overshoot) emit instantaneous **red pruning shockwaves** that dissolve invalid sub-branches cleanly before rewinding. |

---

## 3. Deprecation of Decorative `InstancedSwarmStage`

- Current `InstancedSwarmStage.tsx` (Engine `08` GPU 3D Swarm) shall be replaced cleanly by a real **`WebGLSemanticFieldEngine`** (using `InstancedBufferGeometry` vertex attributes mapping `positionTarget`, `bucketColor`, `stateWeight`) driving actual array indices, heap buckets, and graph edges — OR cleanly unified as the 3D WebGL backend of `ParticleAlgoStage` cleanly bounded by `WebGLContextPool`. Zero hash-seeded filler octahedrons remain.
