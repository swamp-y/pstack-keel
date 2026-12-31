---
name: principle-mental-model-first
user-invocable: false
description: "UI nav, settings, forms, tables, uploads, CLI, docs: block Conway leaks, align Jakob's Law mental models, close state loops, push back."
---

# Mental Model First

Users spend most of their time in mainstream products, not inside your codebase. Organize every human-facing surface around the consumer's immediate task, never your internal service or database layout.

- **Anti-Conway projection:** Never mirror backend microservices, DB tables, internal registers, or contributor recipes (`add-table`, `add-endpoint`) onto end-user menus, tenant settings, or public docs. Group by actor role and task frequency (e.g., platform supply vs tenant self-service vs personal ergonomics; adopter vs maintainer).
- **Jakob's Law baseline:** Default to mainstream conventions from top-tier products (Linear, Stripe, Vercel, OpenAI, Astro/Diátaxis)—page-level unified save bar instead of per-card save buttons, distinct file-list vs image-crop uploaders, consistent table alignment/actions, Diátaxis public docs—unless proven domain evidence demands deviation.
- **Closed-loop lifecycle:** Never ship dead controls, create-only dead ends, hidden capabilities without discoverable entry points, or flicker-prone view transitions; pair every interactive state with explicit loading, empty, error, and unauthorized UX.
- **Opinionated pushback:** When an existing layout or user suggestion violates mainstream mental models or leaks cross-plane complexity, call it out in the first sentence with concrete evidence and propose the cleaner standard—never flatter and patch on top of a broken structure.
