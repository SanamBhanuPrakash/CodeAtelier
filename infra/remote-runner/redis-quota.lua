-- =============================================================================
-- CodeAtelier Tier-2 Remote Compiler — Atomic Redis Quota & Admission Script
-- =============================================================================
-- Enforces across horizontally scaled API nodes in a single atomic round-trip:
--   1. Global queue / in-flight backpressure (default max 50 -> HTTP 503 Retry-After: 5)
--   2. Per-identity active execution cap     (default max 2  -> HTTP 429 Retry-After: 2)
--   3. Sliding-window rate limit             (default 20/60s -> HTTP 429 Retry-After: 1..60)
--   4. Optional compile-cache key existence check (zero extra RTT)
--
-- KEYS:
--   KEYS[1] = per-user active concurrency counter, e.g. codeatelier:exec:active:{userId}
--   KEYS[2] = global queued/active counter,        e.g. codeatelier:exec:global_queue
--   KEYS[3] = per-user sliding-window ZSET,        e.g. codeatelier:exec:rl:{userId}
--   KEYS[4] = (optional) compile cache metadata,   e.g. codeatelier:compile:v1:<sha256>
--             (Pass "" if skipping cache probe.)
--
-- ARGV:
--   ARGV[1] = now_ms                (integer, epoch milliseconds)
--   ARGV[2] = request_id            (string, unique member for ZSET, e.g. UUID)
--   ARGV[3] = max_active_per_user   (integer, spec default: 2)
--   ARGV[4] = max_global_queue      (integer, spec default: 50)
--   ARGV[5] = window_ms             (integer, spec default: 60000)
--   ARGV[6] = max_requests_window   (integer, spec default: 20)
--   ARGV[7] = lease_ttl_sec         (integer, spec default: 30 — prevents leaked slots on crash)
--
-- Return array:
--   Admitted: { 1, "ALLOWED", 0, cache_hit (0|1), active_user_after, active_global_after }
--   Rejected: { 0, error_code, retry_after_sec, cache_hit (0|1), active_user, active_global }
--
-- Note: For Redis Cluster, KEYS[1] and KEYS[3] share the `{userId}` hash tag.
-- Place the global queue counter KEYS[2] on a dedicated coordinator instance or
-- run global admission as a separate atomic script if multi-slot sharding is enabled.
--
-- Companion RELEASE script (run in `finally` when worker completes or cancels):
--   local u = redis.call("DECR", KEYS[1])
--   if u <= 0 then redis.call("DEL", KEYS[1]) end
--   local g = redis.call("DECR", KEYS[2])
--   if g <= 0 then redis.call("DEL", KEYS[2]) end
--   return { math.max(0, u), math.max(0, g) }
--
-- Compile cache key format:
--   Key:   codeatelier:compile:v1:<64-hex sha256(language + \0 + toolchainVersion + \0 + compileArgv + \0 + normalizedCode)>
--   Value: immutable object-store pointer / metadata JSON (TTL: 24h)
--
-- Example CLI check:
--   redis-cli --eval redis-quota.lua \
--     "codeatelier:exec:active:{u1}" "codeatelier:exec:global_queue" \
--     "codeatelier:exec:rl:{u1}" "codeatelier:compile:v1:abc..." , \
--     1734582955000 "req-uuid-1" 2 50 60000 20 30
--
-- Fail-Closed Policy:
--   If Redis is unreachable or returns an error, the API gateway MUST reject
--   remote compile submissions with HTTP 503 (QUEUE_OVERLOADED) rather than
--   failing open to unbounded container spawning.
-- =============================================================================

local active_user_key   = KEYS[1]
local global_queue_key  = KEYS[2]
local rate_zset_key     = KEYS[3]
local compile_cache_key = KEYS[4]

local now_ms            = tonumber(ARGV[1])
local request_id        = tostring(ARGV[2])
local max_active_user   = tonumber(ARGV[3]) or 2
local max_global_queue  = tonumber(ARGV[4]) or 50
local window_ms         = tonumber(ARGV[5]) or 60000
local max_per_window    = tonumber(ARGV[6]) or 20
local lease_ttl_sec     = tonumber(ARGV[7]) or 30

-- Always probe compile cache first (read-only, O(1)) so callers can log hit rates.
local cache_hit = 0
if compile_cache_key and compile_cache_key ~= "" then
  if redis.call("EXISTS", compile_cache_key) == 1 then
    cache_hit = 1
  end
end

-- Clean expired entries from the per-user sliding window before checking capacity.
local cutoff_ms = now_ms - window_ms
redis.call("ZREMRANGEBYSCORE", rate_zset_key, "-inf", cutoff_ms)

local active_global = tonumber(redis.call("GET", global_queue_key)) or 0
local active_user   = tonumber(redis.call("GET", active_user_key)) or 0

-- 1. Global queue backpressure -> HTTP 503 Retry-After: 5
if active_global >= max_global_queue then
  return { 0, "QUEUE_OVERLOADED", 5, cache_hit, active_user, active_global }
end

-- 2. Per-identity concurrency limit -> HTTP 429 Retry-After: 2
if active_user >= max_active_user then
  return { 0, "CONCURRENCY_LIMIT_EXCEEDED", 2, cache_hit, active_user, active_global }
end

-- 3. Sliding-window rate limit -> HTTP 429 Retry-After: computed seconds
local used_in_window = redis.call("ZCARD", rate_zset_key)
if used_in_window >= max_per_window then
  local oldest_pair = redis.call("ZRANGE", rate_zset_key, 0, 0, "WITHSCORES")
  local oldest_ms = now_ms
  if oldest_pair and oldest_pair[2] then
    oldest_ms = tonumber(oldest_pair[2]) or now_ms
  end
  local remaining_ms = (oldest_ms + window_ms) - now_ms
  local retry_after_sec = math.max(1, math.ceil(remaining_ms / 1000))
  return { 0, "RATE_LIMIT_EXCEEDED", retry_after_sec, cache_hit, active_user, active_global }
end

-- 4. Admit atomically (only consume a rate-window slot once admitted).
local new_user   = redis.call("INCR", active_user_key)
local new_global = redis.call("INCR", global_queue_key)

-- Safety lease TTLs ensure crashed workers cannot permanently starve counters.
redis.call("EXPIRE", active_user_key, lease_ttl_sec)
redis.call("EXPIRE", global_queue_key, lease_ttl_sec)

redis.call("ZADD", rate_zset_key, now_ms, request_id)
redis.call("PEXPIRE", rate_zset_key, window_ms + 5000)

return { 1, "ALLOWED", 0, cache_hit, new_user, new_global }
