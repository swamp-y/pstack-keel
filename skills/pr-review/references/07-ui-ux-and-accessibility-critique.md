# 07 — UI, UX, Cognitive Load & Accessibility Critique

**Activation rule:** Load and run this rubric **only** when the diff modifies user-facing frontend, UI components, templates, styles, copy, or client interaction flows.

**Inspection & Anti-Bloat Discipline:**
- When a live local preview or target URL can be safely opened in read-only mode, inspect the rendered interface; otherwise audit from source and state explicitly which (`Inspected: live page` vs. `Inspected: source`). Never mutate project entry files to inject scripts during a read-only PR review.
- **No Scorecard Ceremony in PR Comments:** Use the cognitive-load rules, Nielsen's 10 heuristics, and the 5 user personas below as **internal diagnostic probes**—surface only concrete defects where a real user gets confused, overloaded, blocked, or loses work. Never paste a 10-row `3/4` heuristic score table onto a PR unless the operator explicitly asked for a standalone UX scorecard.

---

## 1. Design Specificity & Design-System Token Discipline

1. **Design System & Primitive Reuse:** Flag hardcoded hex/RGB colors, magic pixel spacing/z-index values, raw `<button>`/`<input>` tags bypassing shared component primitives, inline style hacks, or bespoke CSS duplicating existing theme tokens.
2. **Visual Hierarchy & Noise Floor:** Every screen/dialog needs **one clear primary focal point**, 1–2 secondary elements, and muted chrome. Flag "Visual Noise Floor" layouts where every button, badge, and border shouts at equal visual weight.

---

## 2. Cognitive Load & Cowan's Working Memory Rule (`<= 4`)

Eliminate **extraneous cognitive load** (effort caused by layout/flow choices rather than the user's domain task). Humans comfortably hold **`<= 4` distinct items/decisions** in working memory at once (Cowan, 2001):

- **The Wall of Options:** Presenting 8–10+ ungrouped actions, filters, or tabs at equal hierarchy instead of grouping, highlighting the primary path, or using progressive disclosure.
- **The Memory Bridge:** Forcing the user to memorize an ID, figure, or status from Screen/Modal A to act on Screen/Modal B instead of keeping context visible inline.
- **Hidden Navigation & Context Switch:** Missing breadcrumbs, active step indicators, or forcing tab/modal hopping to make a single decision.
- **The Jargon Barrier:** Leaking backend enum names, HTTP status codes, raw Go/SQL error strings, or unexplained internal terminology into user-visible copy.
- **Inconsistent Patterns:** Similar actions (filter, confirm, close, edit) behaving or looking differently across adjacent views.

---

## 3. Interactive State Matrix & Nielsen Heuristic Traps

Walk through the changed UI across all 10 usability dimensions (system status visibility, real-world language, user control/escape, consistency, error prevention, recognition over recall, expert efficiency, minimalist focus, actionable error recovery, contextual help) and verify the **complete state matrix**:

1. **Loading, State Handoffs & Motion Continuity:** Skeleton/spinner without layout shift (CLS); disabled/pending state preventing **double-submit**; stale-response cancellation (`AbortController` / request sequencing) on rapid tab/filter switches. For mutually exclusive view swaps, loading reveals, expand/collapse, or dynamic container resizes, check reuse of the repo's shared transition containers (require explicit rationale for instant swaps) and verify `prefers-reduced-motion` preserves content, focus, and form state.
2. **Empty & Zero-Result States:** Distinguish *"no data created yet"* (show onboarding guidance + primary CTA) from *"no filter/search matches"* (show "Clear filters" action).
3. **Error Diagnosis & Non-Destructive Recovery:**
   - Never wipe user-typed form input when a submission fails!
   - Preserve specific, plain-language backend business error messages (do not swallow them into a generic `"Operation failed"` toast, nor dump raw stack traces).
   - Provide an explicit **Emergency Exit** (Cancel, Esc, Back, Undo, or confirmation before irreversible delete/overwrite).
4. **Adversarial Data & Layout Stress Check:** Do not judge components on tidy happy-path mock data alone—mentally (or live, when previewable) feed worst-case payloads: `0` items, `1000+` items (virtualization/pagination), negative/zero/huge numbers & prices, 120-character unbroken strings/URLs/filenames (truncation + tooltip/wrap), broken image URLs, rapid back-button/refresh mid-workflow, and narrow-viewport flex/grid overflow.

---

## 4. Persona Walkthrough & Accessibility (`WCAG AA`)

Select the 2 most relevant archetypes for the touched surface and walk through the primary action:
- **Impatient Power User (`Alex` — dashboards/admin/editors):** Keyboard navigation (`Enter` to submit, `Esc` to dismiss), batch operations, zero patronizing extra clicks.
- **First-Time User (`Jordan` — onboarding/wizards/forms):** Obvious primary action within 5 seconds, labeled icons (no mystery icon-only controls), clear next step after action completion.
- **Accessibility-Dependent User (`Sam` — all surfaces):**
  - Full keyboard reachability with visible `:focus-visible` rings (no `<div @click>` without button semantics/keyboard handlers).
  - Semantic labels (`aria-label` / `<label for>`), meaningful `alt` text, screen-reader announcement on async status/error changes.
  - Information never conveyed by color alone (pair red/green status with icon or text); WCAG AA contrast (`>= 4.5:1` normal text).
- **Mobile / Interrupted User (`Casey` — responsive/C-end views):** Touch targets `>= 44x44px`, draft/URL-query state preserved across refresh, no horizontal overflow on narrow viewports.
