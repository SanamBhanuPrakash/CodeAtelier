# System Design & Protocol Curriculum & Simulator Spec

**Baseline Gap Closed:** **0 / 28 Core Concepts** and **0 / 10 Case Studies** exist today. Both `ProtocolNetworkStage` and `IsometricPipelineNetwork` render single-process Python variable stepping using network aesthetics—never real distributed architecture simulation.
**Visual Direction Locked (`concept_04_sysdesign_sim_v3`):** **Nocturnal Obsidian (`#090D16` / `#0F1623`)** merging **`designed-to-scale.vercel.app`** isometric architecture intuition + **`protocol-explorer-alpha.vercel.app`** live wires & telemetry table + **live parameterized discrete-event simulation + Python coding bridge**.

---

## 1. Interactive Discrete-Event Simulator Architecture

Instead of static read-only diagrams (ByteByteGo) or pre-baked sequential slides (Designed-to-Scale), every System Design module runs a deterministic **client-side Discrete-Event Simulator (`SysSimEngine`)**:

1. **Live Tunable Input Controls (Left Control Rail):** Sliders & toggles specific to the system under study (e.g., `Incoming QPS`, `Burst Spike Size`, `Bucket Capacity`, `Refill Rate`, `Cache Hit Ratio`, `TTL (ms)`, `DB Read Replicas`, `Replication Lag (ms)`, `Retry Multiplier + Jitter`, `Chaos Fault Injection` [drop AZ / partition / slow downstream]).
2. **Real-Time Telemetry Strip (Top HUD):** Tabular numeric indicators updated live from the discrete-event tick: `Success / Allowed (rps)`, `Throttled 429 / Rejected (rps)`, `P50 / P99 Tail Latency (ms)`, `Queue Depth / Saturation (%)`, `Estimated Monthly Cloud Cost ($)`.
3. **Synchronized Isometric Topology + `[Iso 3D | 2D Topo | Sequence]` View:**
   - Isometric architectural nodes (Clients -> Edge CDN / Load Balancer -> API Gateway / Rate Limiter Gate -> App Fleet -> Cache Cluster / Message Queue -> Primary + Replicas / Object Storage) show glowing directional flow lanes (`200` emerald packets, `429` coral drops, `retry` amber storms, `wal-sync` teal writes) scaled live by throughput & congestion.
4. **Incident Walkthrough + Exact Math Formula + Failure Log (Right & Bottom Rails):**
   - Guided `Step 1..K` walkthrough + **exact quantitative engineering math** (e.g. `tokens = min(cap, tokens + Δt × r)`, queuing Little's Law `L = λ × W`, thundering herd amplification `retries^depth`) + Wireshark-style **Failure & Latency Event Log** (`TIMESTAMP | NODE | STATUS | LATENCY | REASON`).
5. **Code-First Execution Bridge (`Implement <Primitive> in Python ->`):**
   - Nearly every distributed primitive collapses back into an algorithmic core! Every System Design lab ends with a direct workbench coding challenge wired straight back into `/solve/sys-<slug>` (e.g., implement *Token Bucket*, *Consistent Hashing Ring w/ Virtual Nodes*, *LRU Cache*, *Bloom Filter*, *Single-Leader Replication Log*, *Circuit Breaker State Machine* in Python with unit tests & live memory traces).
6. **Responsive Breakpoint & Collapsible Drawer Parity (`1280×720` Laptop & `390×844` Mobile):**
   - On `< 800px` laptop height (`1280×720`), Bottom **Failure & Latency Log** defaults collapsed to a `36px` summary bar (`expandable ^`), and Left Parameters / Right Narrative rails support crisp 1-click collapse toggles so the center `2:1` isometric topology never starves. On `390×844` mobile, switches cleanly to sticky bottom tabs `[Topology | Controls | Failure Log | Code Challenge ->]`.

---

## 2. Complete 28 Core System Design Concepts

| Tier | Concepts Included (`28 Total` — Built Under `content/system-design/concepts/`) | Key Interactive Parameterization & Code Bridge |
|---|---|---|
| **1. Networking & Protocols (`1–5`)** | 1. DNS Resolution & Hierarchy<br>2. TCP 3-Way Handshake & Congestion (`SYN`/`ACK`/Backpressure)<br>3. HTTP/1.1 -> HTTP/2 Multiplexing -> HTTP/3 QUIC<br>4. TLS 1.3 Handshake & Certificate Verification<br>5. WebSockets vs SSE vs Long Polling | Packet drops, RTT ms, HOL blocking toggle vs QUIC streams (`Protocol Explorer` Wireshark table + sequence toggle) |
| **2. Traffic Routing & Edge (`6–9`)** | 6. Load Balancers (`L4` vs `L7`, Least Conn, Health Checks)<br>7. Reverse Proxies & API Gateways<br>8. CDNs & Edge Caching (`Pull` vs `Push`, Origin Shield)<br>9. Rate Limiting (`Token Bucket`, `Leaky Bucket`, `Sliding Window Log/Counter`) | Live QPS bursts & refill rate sliders (`concept_04` validated spec!) -> **Code Bridge: Python `TokenBucket` & `SlidingWindow`**. |
| **3. Storage & Indexing (`10–15`)** | 10. SQL vs NoSQL Data Modeling & Access Patterns<br>11. Database Indexes: **B-Trees vs LSM-Trees** (Write vs Read Amp)<br>12. Caching Strategies (`Cache-Aside`, `Write-Through`, `Write-Behind`, Eviction `LRU`/`LFU`)<br>13. Bloom Filters & Probabilistic Structures (HyperLogLog, Count-Min Sketch)<br>14. Object Storage & Files/Media Pipeline (`Presigned URLs` vs DB BLOB choking)<br>15. Search Indexing & Inverted Indexes | B-Tree height vs LSM SSTable compaction visual + Hit/Miss simulator -> **Code Bridge: `LRUCache`, `BloomFilter`**. |
| **4. Scale, Partitioning & Consistency (`16–22`)** | 16. Database Replication (`Single-Leader`, `Multi-Leader`, `Leaderless/Dynamo`)<br>17. Database Sharding & Hot-Key Skew<br>18. **Consistent Hashing** (Hash Ring, Virtual Nodes, Rebalancing Blast Radius)<br>19. CAP & PACELC Theorem Trade-offs (`Partition Injection` Simulator)<br>20. Distributed Consensus (**Raft**: Leader Election, Split Brain, Log Replication)<br>21. Transactions, Isolation Levels & MVCC (`Read Committed` -> `Serializable`)<br>22. Distributed Unique ID Generation (`UUID v4/v7`, Snowflake 64-bit) | Kill node on hash ring & count % keys moved; inject network partition & watch AP vs CP divergence -> **Code Bridge: `ConsistentHashRing`, `SnowflakeId`**. |
| **5. Async, Resilience & Distributed Reliability (`23–28`)** | 23. Message Queues & Event Streaming (**Kafka** Partitions, Consumer Groups, Offsets, DLQ)<br>24. Backpressure, Load Shedding & Queuing Theory (Little's Law)<br>25. **Timeouts, Retries, Exponential Backoff + Jitter** (Defeating Retry Storms)<br>26. **Circuit Breakers & Bulkhead Isolation**<br>27. **Idempotency Keys & Exactly-Once Semantics**<br>28. Distributed Transactions (**2PC vs Saga Choreography/Orchestration** + Outbox Pattern) | Toggle retry without jitter -> watch service cascade collapse (`200/200 threads busy`), then enable Jitter + Circuit Breaker -> **Code Bridge: `CircuitBreaker`, `ExponentialBackoff`**. |

---

## 3. Complete 10 Interactive System Design Case Studies

Each case study spans **Back-of-the-Envelope Calculator** -> **Interactive Multi-Tier Simulator** -> **Bottleneck Fault Injection Drills** -> **Failure Trade-Off MCQs**:

1. **URL Shortener (`TinyURL`)** — Read-heavy (`100:1`), 62-base encoding vs KGS pre-allocation, Redis cache-aside, hot-key read replicas.
2. **Real-Time Chat & Presence (`Slack / WhatsApp`)** — Stateful WebSocket gateways, Redis Pub/Sub fan-out, offline push inbox, causal sequence IDs.
3. **Multi-Channel Notification System** — Priority queues, worker pools, vendor rate limiting, user preferences, idempotent deduplication, DLQ retries.
4. **Adaptive Video Streaming Platform (`YouTube / Netflix`)** — Chunked upload -> DAG transcoding workers -> HLS/DASH segments -> CDN Edge PoPs + Origin Shield.
5. **Distributed Web Crawler & Search Autocomplete** — URL frontier politeness queues, Bloom filter dedup, Trie + Top-K frequency caching, edge aggregation.
6. **Spatial Ride-Hailing Matcher (`Uber`)** — Geohash / S2 cell quadtree spatial indexing, frequent driver telemetry ingestion, surge pricing isolation, two-step dispatch lock.
7. **High-Concurrency E-Commerce & Flash Sale Inventory (`Ticketmaster / Amazon`)** — Inventory reservation leases, optimistic concurrency vs virtual waiting room queue, read/write CQRS separation.
8. **Ledger & Double-Entry Payment Processor (`Stripe`)** — Immutable ledger writes, idempotency keys, asynchronous webhook delivery with signed verification, outbox pattern.
9. **Social Timeline & Celebrity Fan-Out (`X / Instagram`)** — Hybrid `Fan-Out on Write` vs `Fan-Out on Read` toggle proving celebrity write amplification visually.
10. **Distributed Task Scheduler & Job Queue** — Delay queues (`min-heap` / Timing Wheels), worker heartbeat leases, zombie task reclamation, at-least-once idempotent runners.
