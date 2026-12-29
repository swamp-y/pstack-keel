# Visual Grammar and Content Logic

A polished page built around weak logic is worse than plain text because styling disguises missing reasoning. Structure the argument first, pick visuals by cognitive job, and keep prose lean.

## 1. Content logic and narrative spine

### Inverted-pyramid first screen

The first viewport must answer the question without scrolling (Pyramid Principle + Google Developer Style):

- **Title:** Clear subject and angle.
- **Verdict / Lead (1-2 sentences):** The direct answer or recommendation.
- **Anchor band (optional):** 2-4 headline numbers, a status strip, or the core mental-model figure.

Background, methodology, and raw inventories go below the answer—never above it.

### Figure-first spine

Treat prose and visuals as partners with distinct jobs (`visual-explainer` figure-first principle):

| Element | Job | Avoid |
| --- | --- | --- |
| **Prose** | Cause-and-effect chains, trade-off reasoning, constraints, next actions | Listing 8 components in a paragraph or narrating coordinates |
| **Figure (`<svg>`)** | Topology, lifecycle, data flow, quantitative shape, spatial layout | Decorative boxes that repeat one sentence |
| **Table** | Multi-axis comparison or audit (4+ rows or 3+ columns) | One-column bullet lists disguised as tables |
| **Sidenote (`<aside>`)** | Definitions, evidence citations, edge-case caveats | Footnotes buried at the bottom of the page |
| **Interactive explorable** | Parameter sensitivity, thresholds, step-by-step state transitions | Tabs hiding core answers, autoplay animations, novelty toggles |

### Takeaway headings

Every `<h2>` and `<h3>` states the claim the section proves:

- Good: `The worker writes the job row before enqueueing`
- Weak: `Enqueue flow`

### Evidence grades

| Grade | Meaning | Display rule |
| --- | --- | --- |
| `verified` | Read in source, executed, or measured in this session | Quiet by default; cite `data-src="path:line"` or command |
| `inferred` | Derived logically from verified facts | Badge inline (`Inferred`) + state what would confirm it |
| `unverified` | Taken from memory, stale doc, or unchecked claim | Badge inline (`Unverified`) + state why it is shown |

If most claims are `inferred` or `unverified`, gather more evidence first instead of wrapping guesses in HTML.

## 2. Visual selection matrix

Pick the visual form from the reader's cognitive question, never for variety:

### A. System topology, call chains, and lifecycles -> Inline `<svg>`

- Show **what happens**, not an inventory of folders: who calls whom, where state is written, and which boundary crosses processes or formats.
- Label boxes with real names from the code or domain (plus a short role subtitle).
- Label every arrow with a concrete verb (`writes`, `enqueues`, `exports`, `invalidates`).
- Keep a single diagram under ~12 nodes; split dense systems into an overview map + zoomed sub-figures or a click-to-highlight detail inspector.
- Wrap every SVG in `<figure>` with a `<figcaption>` stating the single point the figure argues.

### B. Quantitative data -> Inline SVG chart (FT Visual Vocabulary + Few + Datawrapper)

First check whether a chart is even needed: 1-4 headline metrics read better as clean typographic KPIs with context than as a chart.

| Relationship | Preferred form | Rules |
| --- | --- | --- |
| Ranking / category comparison | Sorted horizontal bar chart | Zero baseline; sort descending; direct value labels at bar ends |
| Change over time | Line chart (or small multiples) | Direct end-of-line labels; avoid cluttered legends |
| Part of a whole (<= 5 parts) | Single labeled stacked bar | Label segments in place; no pie or donut charts |
| Value vs ceiling / quota | Bullet bar or filled track | Show target/limit marker explicitly |
| Exact lookup | HTML table | Right-align numbers with `tabular-nums` |

Chart color rule (Stephen Few): render background context and baselines in muted neutral grey; reserve the single accent color for the focal series the text discusses. Status colors mean status only and always pair with a text label. Never use pies, donuts, 3D effects, or dual y-axes.

### C. Rules, thresholds, formulas, and state machines -> Inline Explorable

Inspired by Bret Victor (*Explorable Explanations*) and Bartosz Ciechanowski:

- Place a compact control (`<input type="range">`, preset buttons, or step scrubber) directly beside the paragraph that introduces the rule.
- Wire zero-latency vanilla JS so dragging a control immediately updates the adjacent SVG, threshold line, or computed output.
- Always render a meaningful default state in static HTML so the page stays fully intelligible without interaction and in print.

### D. Comparisons, diffs, and audits -> Scannable HTML matrix

- Use a sticky `<thead>`, clear row grouping, and `font-variant-numeric: tabular-nums`.
- Highlight the recommended choice or failing rows subtly (left accent border or soft tint), never rainbow rows.
- Put the decision criteria in columns and options in rows (or vice versa so the wider axis scrolls cleanly inside its wrapper).

## 3. Prose hygiene

- **Assume a smart reader with zero chat context:** Define domain terms once in plain words on first use. Never use ad-hoc labels coined during the chat.
- **Short, direct sentences:** One idea per sentence (about 25 words max in English; for Chinese pages, about 40 characters max, result before cause, keeping code identifiers in monospace).
- **Cut filler and AI tells:** Remove meta-openers ("Let's dive in", "In this section"), summary loops that repeat the paragraph above, empty intensifiers ("crucial", "robust", "seamless", "powerful", "comprehensive"), forced triplets, and any sentence that could appear unchanged in another project's explainer.
- **Close with action:** End with the concrete next step, open decisions, or verification command the reader needs.

## Primary sources

- Barbara Minto, *The Pyramid Principle*; Google Developer Documentation Style Guide (`developers.google.com/style`).
- Edward Tufte, *The Visual Display of Quantitative Information* (data-ink ratio, direct integration of words and graphics).
- Financial Times, *Visual Vocabulary* (`github.com/Financial-Times/chart-doctor`); Stephen Few, *Practical Rules for Using Color in Charts*; Datawrapper, *Text in Data Visualizations*.
- Bret Victor, *Explorable Explanations* (`worrydream.com/ExplorableExplanations/`); Bartosz Ciechanowski (`ciechanow.ski`).
- Nico Bailon, `visual-explainer` skill (`github.com/nicobailon/visual-explainer`, figure-first spine & anti-slop rules).
