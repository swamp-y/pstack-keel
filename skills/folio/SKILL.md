---
name: folio
description: "Turn a complex answer into one self-contained, offline HTML explainer with clear argument hierarchy, editorial typography, and purposeful inline visuals or lightweight interactive explorables. Use when the user asks for an HTML page, visual explainer, architecture map, report page, interactive breakdown, 做成一页 HTML, 可视化页面, or when plain text would flatten structure, trade-offs, or mechanics the reader needs to see. Skip when a few lines of prose answer cleanly."
---

# Folio

HTML is not decoration for text. It is a medium for exposing argument structure, spatial relationships, quantitative evidence, and live intuition that linear prose flattens. Folio produces one hand-authored, self-contained offline `.html` file with zero external dependencies, no fixed skin templates, and no custom generator pipeline.

## 0. Fitness gate

Before writing HTML, answer two lines in your head (or in the plan):

1. **Reader & question:** Who is reading, and what single question must the first screen answer?
2. **Why HTML beats text:** What visual structure (topology, comparison matrix, quantitative chart, or interactive rule) makes this genuinely clearer than Markdown?

If plain text answers cleanly in a short reply, stop and answer in text. When the user explicitly asks for an HTML page, build the page anyway.

## 1. Ground every fact

Never invent modules, paths, counts, or benchmarks. Every box, arrow, metric, and claim maps to an observable artifact from this session:

- Attach `data-src="relative/path:line"` (or `relative/path:start-end`) on elements citing a repository so `verify.mjs --root` checks them. Never embed machine-specific absolute home paths in `data-src`.
- Apply evidence grades per [references/visual-grammar.md](references/visual-grammar.md): keep `verified` claims quiet; badge `inferred` and `unverified` right beside the claim.
- Copy measured numbers verbatim. If a value is computed or illustrative, say how it was derived right next to it.

## 2. Design the argument spine and visuals

Read [references/visual-grammar.md](references/visual-grammar.md) before drafting markup.

1. **Inverted-pyramid first screen:** Screen 1 opens with the takeaway (at most 2 sentences) plus one anchor strip or key visual before any background.
2. **One job per page:** Choose one primary cognitive job (system walkthrough, trade-off comparison, quantitative report, mechanism explainer, or change review). Do not mash unrelated audiences into one page.
3. **Figure-first spine:** Match each visual to its cognitive job—hand-crafted inline `<svg>` for topologies and flows, clean SVG charts for numbers, scannable HTML matrices for multi-axis comparisons, and tiny zero-latency inline explorables (slider, toggle, or step scrubber) when manipulating a parameter builds intuition faster than prose.
4. **Takeaway headings and plain prose:** Every heading states the conclusion ("The worker writes the job before enqueueing", not "Enqueue flow"). Prose connects cause and effect; lists hold independent items.

## 3. Hand-author the single-file HTML

Read [references/html-craft.md](references/html-craft.md) before writing CSS or SVG.

- **Single file, zero network:** Inline CSS, inline SVG, and minimal vanilla JS only where interaction teaches a rule. System font stacks only—no CDN links, no web fonts, no `@font-face`, no external scripts or images.
- **Editorial layout (Tufte + Distill):** Asymmetric CSS Grid on desktop with a comfortable reading measure, right-margin sidenotes for context and evidence, and three width tracks (`prose`, `outset`, `wide`) that collapse cleanly on narrow screens with zero horizontal page scroll.
- **Subject-derived palette, zero AI slop:** Define a restrained token set in `:root` (at most 5 core neutrals + 1 subject-derived accent, plus status tokens only when reporting status) with matched light mode, dark mode (`prefers-color-scheme` and `[data-theme]`), and print styles. Ban default LLM layout clichés—no purple-blue gradient hero banners, no uniform 3-card grids, no decorative pill badges, no frosted glassmorphism, and no fake window chrome. For CJK prose, preserve native full-width/curly quotes rather than ASCII straight-quote rules, and cut grandiose openings or corporate buzzword clusters without inventing fake conversational anecdotes.
- **Output location:** Save where the user asked; otherwise save outside the repository (or in a scratch directory) as `YYYY-MM-DD-<topic>.html`. Do not commit unless asked.

## 4. Verify and inspect

Run the zero-dependency static verifier from this skill's directory:

```sh
node <this skill's directory>/scripts/verify.mjs <page.html> [--root <repo root>]
```

Fix every reported failure and rerun until exit code `0`. If your current harness offers an inline HTML preview or local browser viewer and the user asked to see the visual, render or open it once to spot-check layout, SVG label spacing, and dark-mode contrast, then make a single polish pass.

## 5. Reply

Report concisely:

1. The one-sentence answer to the reader's question.
2. The absolute path to the generated `.html` file.
3. The `verify.mjs` result (file size, SVG count, `data-src` checks passed).
4. Any `inferred` or `unverified` items that remain open.

## Optional helpers

Use these if installed in the current environment; skip silently and apply the built-in rules directly otherwise.

- `technical-writing`: tighten structure, voice, and sentence clarity for long explanations.
- `unslop`: final pass to strip generated-sounding phrasing from headings, captions, and findings.
- `how` / `sonar` / `keel`: gather verified codebase mechanics, impact maps, or governance findings before drawing.
- `impeccable`: audit visual hierarchy and polish when the page is intended for an external presentation.
