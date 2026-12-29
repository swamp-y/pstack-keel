# HTML Craft, Typography, and Layout

A folio page has four environments you must satisfy in one self-contained file: desktop light, desktop dark, narrow mobile viewport, and print/PDF. Design from tokens outward, let whitespace do the grouping, and keep non-data ink near zero.

## 1. Asymmetric reading grid (Tufte + Distill)

Use one semantic `<article class="folio">` CSS Grid container rather than deeply nested wrapper divs:

- **Prose track (`.track-prose`, default):** Narrow, comfortable reading measure—`max-width: 65ch` for Latin text or `38em` for CJK text (Butterick; WCAG 1.4.8).
- **Margin track (`.sidenote`):** A `~240px` right column on wide screens (`>= 1040px`) holding contextual definitions, caveats, and `data-src` pointers aligned beside the paragraph that references them.
- **Outset track (`.track-outset`):** Expands across prose + margin (`~960px`) for tables, code blocks, charts, and standard SVGs.
- **Wide track (`.track-wide`):** Expands further (`~1180px`) only for dense architecture maps or side-by-side comparisons.

### Responsive reflow (WCAG 1.4.10)

- Below `960px`, collapse cleanly to a single column with at least `16px` horizontal padding.
- Turn `.sidenote` into a compact muted inline note with a subtle left rule instead of hiding it.
- Wrap every wide `<table>`, `<pre>`, and wide `<svg>` inside an `.overflow-x` container (`overflow-x: auto; max-width: 100%;`) and set `min-width: 0` on grid/flex children so the document body never scrolls sideways at `390px`.

## 2. System typography

System font stacks load instantaneously offline and keep the file tiny (`verify.mjs` rejects web fonts and `@font-face`):

```css
--font-sans: system-ui, -apple-system, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
--font-serif: Georgia, "Iowan Old Style", "Songti SC", "Noto Serif CJK SC", serif;
--font-mono: ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;
```

- Pick `--font-sans` for technical architecture, audits, and dashboards; optionally pair `--font-serif` body with `--font-sans` headings and captions for long-form essays.
- Body size `15px-17px`, line-height `1.6-1.75` (WCAG 1.4.8 >= 1.5).
- Headings: sentence case (for English), tight line-height `1.2-1.3`, `text-wrap: balance`.
- Tabular figures (`font-variant-numeric: tabular-nums`) on tables, timelines, and aligned KPI columns.

## 3. Subject-derived color system and dual theme

Do not reach for a fixed template skin. Before writing CSS, pick **one accent** inspired by the topic's own domain (for example: slate-cobalt for backend infrastructure, warm ochre/terracotta for editorial or document tooling, forest-teal for financial/ops telemetry) and keep the rest neutral.

Open `<style>` with a concise `:root` token block (at most 5 neutral/structural tokens + 1 accent + optional status tokens):

```css
:root {
  color-scheme: light;
  --bg: #fafaf9;
  --surface: #f2f1ee;
  --ink: #18181b;
  --ink-muted: #57534e;
  --border: #e4e2dd;
  --accent: #0f62fe;
  /* Include status tokens only when reporting status: */
  --ok: #15803d;
  --warn: #b45309;
  --danger: #b91c1c;
}
```

### Three required theme states

Handle OS dark preference AND an explicit user toggle cleanly:

1. `:root` defines light values (`color-scheme: light`).
2. `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { color-scheme: dark; /* dark tokens */ } }`
3. `:root[data-theme="dark"] { color-scheme: dark; /* identical dark tokens */ }`

Rules:
- Paint `body { background: var(--bg); color: var(--ink); }`.
- Never hardcode hex colors inside component CSS or SVG strokes—read CSS custom properties or `currentColor` so light and dark modes stay coherent automatically.
- Hand-tune dark-mode accent and status colors against `--bg` rather than mechanically inverting lightness. Hold WCAG 1.4.3 (`>= 4.5:1` body text, `>= 3:1` large text) and WCAG 1.4.11 (`>= 3:1` strokes, axes, and focus rings) in both modes.

## 4. Anti-slop visual guardrails

Maximize Tufte's data-ink ratio: every border, fill, or badge must carry meaning.

- **No card soup:** Do not wrap every section or paragraph in bordered rounded cards with drop shadows. Separate sections with vertical rhythm (`margin-top`), subtle hairlines (`1px solid var(--border)`), and clear typographic scale. Reserve surfaces (`var(--surface)`) for genuinely distinct objects: callouts, code blocks, KPI strips, and interactive controls.
- **Explicitly banned clichés:**
  - Unmotivated violet/indigo/neon hero gradient banners.
  - Frosted glassmorphism (`backdrop-filter: blur`) over decorative color blobs.
  - Fake macOS traffic-light dots around code blocks or diagrams.
  - Decorative stock illustrations or abstract blobs unrelated to the facts.
  - Autoplaying entrance animations, pulsing dots, or animated counting numbers.
  - Numbered section badges (`01`, `02`, `03`) when the sections are not a strict sequence.

## 5. Inline SVG, interaction, and print

### Inline SVG craftsmanship

- Always set `viewBox`, `role="img"`, and a concise `aria-label` (or `aria-hidden="true"` if strictly redundant with adjacent text).
- Keep SVG text legible (`>= 12px` at intended display width), give labels generous padding inside nodes so text never clips or collides with strokes, and keep arrow routing clean and orthogonal or gently curved.
- Reference `var(--ink)`, `var(--ink-muted)`, `var(--surface)`, `var(--border)`, and `var(--accent)` directly inside SVG styles so dark mode works with zero JS.

### Respectful interaction

- Use native controls (`<button>`, `<input type="range">`, `<details>`) with visible `:focus-visible` outlines.
- **Never hijack the plain mouse wheel:** Scrolling the page must always scroll the page. Only zoom a figure on `Ctrl`/`Cmd` + wheel or explicit `+`/`-` buttons.
- Honour `@media (prefers-reduced-motion: reduce)` by disabling transitions.
- Any content revealed by clicking a node or tab must still exist readably in the document or expand cleanly in print.

### Print stylesheet

Always include a compact `@media print` block:

- Force light theme tokens and white background.
- Hide theme toggles and purely interactive controls (`.no-print`).
- Avoid awkward splits with `break-inside: avoid` on `<figure>`, `<table>`, and callout boxes.
- Keep `a[href]` readable without cluttering internal anchors.

## Primary sources

- Edward Tufte CSS (`edwardtufte.github.io/tufte-css/`) & Distill.pub layout guidelines (`distill.pub`).
- W3C WCAG 2.2: `1.4.3` Contrast, `1.4.8` Visual Presentation, `1.4.10` Reflow, `1.4.11` Non-text Contrast; WAI Complex Images Tutorial.
- Matthew Butterick, *Practical Typography* (line length, hierarchy, tabular numerals).
- MDN Web Docs: `prefers-color-scheme`, `color-scheme`, `prefers-reduced-motion`, CSS Grid Layout.
