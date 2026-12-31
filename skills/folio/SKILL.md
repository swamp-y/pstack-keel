---
name: folio
disable-model-invocation: true
description: "Manual ONLY (/folio). Turn a complex breakdown into one self-contained offline HTML visual explainer with editorial typography, inline SVG/interactive visuals, and verify.mjs static checks."
---

# Folio

Build one hand-authored, self-contained offline `.html` explainer with zero external dependencies, no fixed skin templates, and no generator pipeline.

1. **Fitness gate.** Before writing HTML, answer: (a) who is reading and what single question must screen 1 answer? (b) what visual structure (topology, comparison matrix, chart, or interactive rule) beats plain text? If short text answers cleanly and HTML was not explicitly requested, answer in text.
2. **Ground every fact.** Never invent modules, paths, counts, or benchmarks. Attach repo-relative `data-src="path:line"` (or `path:start-end`; never absolute home paths) so `verify.mjs --root` checks them. Apply evidence grades from [references/visual-grammar.md](references/visual-grammar.md): keep `verified` quiet; badge `inferred` and `unverified` inline. Copy measured numbers verbatim; state derivation next to computed values.
3. **Design argument spine and visuals.** Read [references/visual-grammar.md](references/visual-grammar.md) before drafting:
   - **Inverted-pyramid first screen:** Lead with the takeaway (`<= 2` sentences) plus one anchor strip or key visual before background.
   - **One job per page & figure-first spine:** Match visuals to cognitive jobs—hand-crafted inline `<svg>` for topologies/charts, scannable HTML matrices for comparisons, zero-latency inline explorables (slider/toggle/scrubber) for rules/thresholds. Every heading states a conclusion.
4. **Hand-author the single-file HTML.** Read [references/html-craft.md](references/html-craft.md) before writing CSS or SVG:
   - **Zero network:** Inline CSS, inline SVG, and minimal vanilla JS only where interaction teaches a rule. System font stacks only—no CDN links, web fonts, `@font-face`, or external assets.
   - **Editorial layout (Tufte + Distill):** Asymmetric desktop CSS Grid (`prose`, `outset`, `wide` tracks + right sidenotes) with single-column mobile reflow and `@media print`.
   - **Subject-derived palette, zero AI slop:** Concise `:root` tokens (`<= 5` neutrals + 1 domain accent + status tokens only if needed), matched light/dark (`prefers-color-scheme` and `[data-theme]`). Ban gradient hero banners, card soup, glassmorphism, decorative pills, and fake window chrome.
   - **Output location:** Save where asked; else outside the repo (or in scratch) as `YYYY-MM-DD-<topic>.html`. Do not commit unless asked.
5. **Verify and reply.** Run `node scripts/verify.mjs <page.html> [--root <repo-root>]` from this skill's directory (fix all errors until exit `0`). If the user asked to view it and your harness supports inline preview, render once to spot-check layout, SVG spacing, and dark contrast. Report concisely:
   - One-sentence answer to the reader's question and absolute path to the `.html` file.
   - `verify.mjs` summary (size, SVG count, `data-src` checks) and any open `inferred`/`unverified` items.

**Optional helpers** (use if installed; skip silently otherwise): `technical-writing`, `unslop`, `how`, `sonar`, `keel`, `impeccable`.
