---
name: principle-stratified-architecture
description: "Apply when designing or refactoring modules, layers, shared runtime/wiring, or core abstractions in any codebase. Keep directory layers aligned with conceptual layers, prevent anemic domain models and god service scripts, keep shared mechanism layers free of business policy, preserve one level of abstraction per layer, and reject Goodhart workarounds around architecture checks."
user-invocable: false
---

# Stratified Architecture & Conceptual Integrity

Make layer boundaries reflect real conceptual separation rather than folder rituals or import-test workarounds.

- **Directory layers are not conceptual layers (lightweight rich domain, no heavy DDD ceremony):** Keep pure business rules, invariants, value objects, and state transitions inside zero-I/O domain types or pure functions—do not leave `domain/` empty while piling procedural branching into `service/` (anemic domain model). Equally, avoid overcorrecting into heavy Tactical DDD boilerplate (aggregate-root base classes, generic repositories, or redundant PO/Entity/DTO layers): apply lightweight rich domain only where real invariants exist, and let simple CRUD modules stay as thin service + store.
- **Separate mechanism from policy:** Shared kernels, runtime wiring, and infrastructure packages own business-agnostic mechanisms (boot, transport, scheduling, auth plumbing, telemetry). They must never hardcode concrete business module names, switch on service keys, or import business protocols—expose declarative capability interfaces or hooks and let owning modules register themselves.
- **One level of abstraction per layer (no leaky wrappers):** Every layer speaks in its own domain primitives and hides lower-level transport or storage mechanics behind an explicit translation boundary. Never bypass a ban on importing a low-level library (such as `net/http` or a DB driver) by re-declaring pseudo-protocol structs (`HTTPStatus`, `RawBody`, raw SQL clauses) inside a business orchestration layer.
- **Reject Goodhart workarounds on architecture checks:** Static import and layer tests are proxies for conceptual integrity, not games to beat. When an architecture check pushes you toward an awkward wrapper, a copy-pasted DTO, or a sprawling glue package placed outside the checker's scope, stop and fix the seam or design instead of smuggling complexity past the lint.
- **Lock the type skeleton before writing bodies:** For any new module, cross-layer feature, or shared boundary, sketch the domain types, state transitions, and small consumer-side interfaces (1–3 methods) first and verify abstraction depth before writing implementation bodies.
- **Optional helpers:** If `architect`, `codebase-design`, `domain-modeling`, or `module-boundaries` are installed in the current environment, pair them with this principle before writing code on non-trivial boundaries.
