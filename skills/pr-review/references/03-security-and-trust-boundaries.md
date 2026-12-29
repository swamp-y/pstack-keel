# 03 — Security, Authz & Trust Boundaries (OWASP + T0 Red Lines)

**Scope owned:** Exploitable vulnerabilities, authentication/authorization/tenant isolation, boundary input parsing (`Parse, don't validate`), secret hygiene, and transaction-vs-external-I/O isolation.

---

## 1. High-Confidence Anti-Noise Filter (Read First)

**Never report pattern-matched false positives.** Before flagging any security issue, trace the data flow across the codebase to verify exploitability:

1. **Attacker-Controlled vs. Server-Controlled Input:**
   - *Attacker-controlled (investigate):* HTTP query/body/path/headers/cookies, uploaded filenames & file bytes, webhook payloads, LLM/model outputs, third-party API responses, cross-user DB content, WebSocket frames.
   - *Server-controlled (do NOT flag as injection/SSRF/path-traversal):* Hardcoded constants, startup config files, deployment environment variables (`os.Getenv` / `settings.API_URL`), signed internal claims. Example: `http.Get(cfg.InternalBaseURL + "/health")` is **not** SSRF; `http.Get(req.URL)` **is** SSRF.
2. **Framework Auto-Mitigations:**
   - Do not flag React `{value}`, Vue `{{ value }}`, or parameterized SQL (`$1` / `?` / ORM parameter binding) as XSS or SQLi.
   - **Flag explicit bypasses** reaching untrusted data: `v-html`, `dangerouslySetInnerHTML`, `innerHTML`, `mark_safe`, `fmt.Sprintf("SELECT ... %s", input)`, ORM `.Raw()`/`.Where()` with string concatenation.
3. **Confidence Calibration:** Block only on **High-Confidence** findings (confirmed untrusted source -> unmitigated sink, or broken T0 access/transaction rule). If input origin depends on an external system outside the repo, mark `Verify with author`.

---

## 2. Authentication, Authorization & Multi-Tenant Isolation (T0)

1. **Default-Deny Routing:** Every new HTTP/RPC/GraphQL/WebSocket route or admin action must sit behind canonical authentication and authorization middleware unless explicitly registered as public with justification.
2. **IDOR & Multi-Tenant Row Ownership:**
   - Verify every read, write, batch action, export, and **filter/search parameter** (`tenant_id`, `member_id`, `project_id`, `org_id`) is scoped to the authenticated principal's tenant and authorized data scope in the service/query layer—never trust client-supplied `X-Tenant-Id` headers or UI button hiding.
   - Check personal-workspace vs. enterprise-tenant boundary confusion.
3. **No Bespoke Authz SQL:** Flag raw SQL queries against `roles`, `permissions`, or `account_bindings` tables inside business modules that bypass the repository's canonical authorization engine/cache or ignore session-scoped role intersections.

---

## 3. Parse, Don't Validate & Boundary Discipline (LangSec)

1. **Eliminate Shotgun Parsing:** Flag input checks (`if str == ""`, ad-hoc regexes, range checks, string splitting) scattered deep inside service or repository methods. Parse raw untrusted inputs **once at the system boundary** into validated domain types/DTOs (`parseX(raw) -> (TypedX, error)`), not boolean `isValid(raw)` checks that leave raw strings/maps flowing inward.
2. **Core Vulnerability Classes at Untrusted Sinks:**
   - **Injection & Deserialization:** SQL/NoSQL/command/template injection; unsafe deserialization (`eval`, `exec`, `pickle`, `yaml.load` without safe loader, unvalidated `child_process`).
   - **SSRF (Including Two-Hop Redirects):** Fetching user/LLM-supplied URLs (image exports, document imports, webhooks) without scheme allowlists, DNS/private-IP/cloud-metadata (`169.254.169.254`) blocking, and **redirect-hop re-validation**.
   - **Uploads & Path Traversal:** Unsanitized `../` paths, zip-slip archives, missing file-size/MIME/extension enforcement, or serving user uploads inline from sensitive origins.
   - **Mass Assignment & API Abuse:** Binding raw request JSON directly onto persistence/ORM structs (allowing callers to overwrite `role`, `tenant_id`, `paid_amount`, `status`); missing rate/size bounds on expensive public or AI endpoints; state-changing endpoints exposed via CSRF-vulnerable cookies.
   - **Cryptography & Randomness:** Non-CSPRNG (`math/rand`, `Math.random()`) used for tokens/IDs/OTP; weak password/token hashing; non-constant-time secret comparison.
   - **Modern Threats:** Prototype pollution (`__proto__` / deep merge), **LLM Prompt Injection & Untrusted Tool-Call Execution** (treating LLM output as trusted SQL/shell/HTML/authz truth).
3. **Insecure-Default Hunter (Zero Fail-Open):** In auth, access-control, and security config wiring, ban **fail-open defaults** (missing env var falling back to a weak/empty secret, config lookup failure defaulting to permissive access/CORS, or feature flags leaving auth disabled by default). Run an explicit refutation check on each candidate file (confirming no upstream startup guard already aborts on empty config) before reporting.

---

## 4. Secrets, Redaction & Transaction I/O Isolation (T0)

1. **Zero Secret Exposure:** Flag hardcoded keys/tokens/passwords in source, tests, or Dockerfiles; flag secrets placed in client-bundled variables (`VITE_*`, `NEXT_PUBLIC_*`, `REACT_APP_*`); verify logs, panic handlers, and HTTP responses redact tokens, PII, and internal stack traces.
2. **Never Perform External I/O Inside a Database Transaction (T0 Red Line):**
   - Flag any HTTP/RPC call, AI model invocation, payment gateway request, email/SMS send, or object-storage call (`PutObject`/`DeleteObject`) executed while a DB transaction is open.
   - *Why:* Slow upstreams hold DB row locks and starve connection pools into cascading outages, and DB rollback cannot undo external side effects. Require transactional outbox or post-commit async compensation (unless an explicit ADR documents a locked serialization invariant).
