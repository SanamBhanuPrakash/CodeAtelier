# 07 — Security (FAANG-grade for a public URL with one user)

## Threat model

- The app is public on the internet. Anyone can reach the login page.
- Assets at risk: your account, your learning data, the AI API key (money), the database, the deployment.
- User code runs in the browser only; there is **no server-side code execution** to attack.
- Attackers: opportunistic scanners, credential stuffers, people trying to use the AI endpoint for free, dependency supply chain.

## Controls

### Identity & sessions
- Passkeys (WebAuthn) as primary login; magic-link email as recovery; **email allowlist** (`ALLOWED_EMAILS`) enforced server-side on every sign-in.
- Sessions in httpOnly, Secure, SameSite=Lax cookies; rotate on login; 30-day idle expiry; "sign out everywhere".
- Login and magic-link endpoints rate-limited (Upstash): 5/min per IP, 20/day per email.

### Transport & headers (set in `next.config` headers + middleware)
- HSTS (2 years, includeSubDomains, preload).
- **CSP** with nonces: `default-src 'self'; script-src 'self' 'nonce-…' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' https://<neon> https://<upstash> https://api.anthropic.com; img-src 'self' blob: data: https://<blob>; style-src 'self' 'nonce-…'; font-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'`. (`wasm-unsafe-eval` is required by Pyodide.)
- COOP `same-origin` + COEP `require-corp` (Pyodide interrupts).
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` denying camera/mic/geolocation.

### Code execution sandbox
- Pyodide in a dedicated Worker; no DOM access; no network from Python (Pyodide's `fetch` bridge not exposed); 5 s timeout; memory watchdog (terminate on > 512 MB); step cap in tracer.
- Output rendered as text, never as HTML.

### API & data
- Every route handler: auth check → Zod-validated input → ownership check (`user_id = session.user.id`) → action.
- CSRF: SameSite cookies + origin check on mutating requests.
- Parameterized queries only (Drizzle). No raw SQL from user input.
- Least-privilege DB role for the app; separate role for migrations.
- Backups: Neon point-in-time restore enabled; weekly export of your data to Blob (encrypted).

### AI endpoint hardening
- Auth required; per-user and global rate limit; **daily token budget** enforced in Redis before each call; cost shown in UI.
- Prompt injection: user code and text are passed as data with explicit delimiters; system prompt says content inside is untrusted; AI output is Zod-validated and never executed or rendered as HTML.
- No secrets, emails, or other personal data in prompts beyond what the feature needs.

### Secrets & config
- All secrets in Vercel env (encrypted); never in the repo; `.env.example` with placeholders; pre-commit secret scan (gitleaks).
- Separate keys for preview and production; AI key scoped with a spend limit at the provider.

### Supply chain & CI
- `npm audit --audit-level=high` and Dependabot weekly; lockfile committed; `npm ci` only.
- CI gates: typecheck, lint (eslint + security plugin), unit + e2e tests, build, audit. No deploy on red.
- Pinned third-party versions; Pyodide self-hosted and checksummed.

### Observability
- Sentry with PII scrubbing; audit log table for logins, exports, deletions; alerts on auth failures spike and AI budget hits.

## Checklist before first public deploy

- [ ] Allowlist set; passkey registered; recovery email verified
- [ ] CSP passes with no `unsafe-inline`; headers verified with securityheaders.com
- [ ] Rate limits tested; budget cap tested
- [ ] `npm audit` clean at high/critical
- [ ] Backups verified by a restore drill
- [ ] Secrets scan clean; preview/production keys separated
- [ ] Playwright security smoke: unauthenticated access to every `(app)` route redirects
