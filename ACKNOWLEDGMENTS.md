# Acknowledgments & Open-Source Credits

> [!NOTE]
> **Redistribution & Attribution Scope**
> `pstack-keel` is an independent MIT-licensed project. It does **not** redistribute upstream `pstack` plugin packages or third-party skill files. Playbook extensions (`playbooks/review-gate.md`, `playbooks/discuss-first.md`) intentionally include short upstream step-title anchors solely so `pstack`'s extension mechanism can attach cleanly at the right step (`playbooks/craft-feature.md` is standalone).

We credit upstream ecosystems and community inspirations transparently and encourage users to explore and install the original projects directly.

---

## 1. Upstream Ecosystem Foundation (Recommended Base)

| Project | Maintainer | Relationship & Why We Recommend Installing It |
| --- | --- | --- |
| **[cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack)** | Lauren Tan (`poteto`) | Foundational inner-loop workflows (`poteto-mode`, `architect`, `tdd`, `arena`, `interrogate`, `correct`, `reflect`, `unslop`), inverted-pyramid guardrails, and composable Agent Skills model. |
| **[michael-denyer/pstack-claude](https://github.com/michael-denyer/pstack-claude)** | Michael Denyer | Community cross-harness port of `pstack` (`npx open-pstack`) supporting Claude Code, Codex, Antigravity, Pi, Copilot, OpenCode, and more, plus the `~/.agents/playbooks/` user playbook extension directory that `pstack-keel` hooks into. |

---

## 2. Recommended Optional Companion Skills (Install Separately)

Install these directly from their authors if you want the full stack; `pstack-keel` never bundles them and degrades cleanly when absent.

| Companion Skill | Upstream Repository | Complementary Role |
| --- | --- | --- |
| `ce-simplify-code` | [EveryInc/compound-engineering-plugin](https://github.com/EveryInc/compound-engineering-plugin) | Optional pre-review simplification pass alongside `review-gate`. |
| `impeccable` | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | Optional live browser UI/UX design critique complementing `pr-review` R7 and `folio`. |
| `codebase-design` & `domain-modeling` | [mattpocock/skills](https://github.com/mattpocock/skills) | Deep-module design vocabulary and glossary/ADR modeling paired with `principle-stratified-architecture`. |
| `module-boundaries` | [codybrom/clairvoyance](https://github.com/codybrom/clairvoyance) | Evaluating when tightly coupled modules should merge or split. |

---

## 3. Community Projects That Inspired Specific Mechanisms

We selectively drew design inspiration from ideas across the open-source AI engineering community and encourage readers to explore each original project:

| Project | Design Idea That Inspired Us | Where the Idea Appears in `pstack-keel` |
| --- | --- | --- |
| **[obra/superpowers](https://github.com/obra/superpowers)** | Anti-performative code review handling (`receiving-code-review`) & verifying reviewer YAGNI claims against live call sites | `playbooks/review-gate.md` (Step 3) |
| **[DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail)** | Explicit `shortcut:` ceiling annotations, trigger-decay checks, and exempting bounded shortcuts from premature abstraction | `skills/sonar`, `skills/pr-review` (R5), `playbooks/review-gate.md` |
| **[trailofbits/skills](https://github.com/trailofbits/skills)** | Seed-to-repo variant analysis, silent error swallowing audits, fail-open checks, and per-file falsification | `skills/pr-review` (R1 & R3), `skills/sonar` (L1) |
| **[garrytan/gstack](https://github.com/garrytan/gstack)** | Explicit scope-posture calibration before designing (trimming ceremony vs. holding bounds vs. expanding scope) | `skills/lighthouse`, `skills/spark` |
| **[juliusbrussee/caveman](https://github.com/juliusbrussee/caveman)** | Compact high-signal phrasing paired with automatic clarity expansion whenever safety, irreversibility, or teaching demands full prose | `skills/principle-decision-briefing` |
| **[blader/humanizer](https://github.com/blader/humanizer)** & **[jiji262/humanizer-chinese](https://github.com/jiji262/humanizer-chinese)** | CJK-safe anti-slop writing discipline (preserving full-width punctuation, cluster judgment, avoiding forced persona anecdotes) | `skills/folio` |
| **[emilkowalski/skills](https://github.com/emilkowalski/skills)** & **[Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill)** | Hostile UI stress-testing (long/dirty/empty data) and avoiding generic default card/gradient layouts | `skills/pr-review` (R7), `skills/folio` |
| **[EveryInc/compound-engineering-plugin](https://github.com/EveryInc/compound-engineering-plugin)** | Compounding review lessons into permanent guardrails and pre-review simplification | `skills/pr-review` (`L5 -> L1` promotion), `playbooks/review-gate.md` |

---

## 4. Published Standards & Reference Works

- **Software Architecture & Engineering:** John Ousterhout (*A Philosophy of Software Design*), Google Engineering Practices & Code Health, Martin Fowler (*Expand-and-Contract* / parallel change), ATAM (Architecture Tradeoff Analysis Method), and OWASP ASVS trust-boundary guidance.
- **Documentation, Accessibility & Visual Design:** Diátaxis documentation architecture, Edward Tufte, Distill.pub, Bret Victor, Bartosz Ciechanowski, Matthew Butterick (*Practical Typography*), Nielsen Norman Group readability research, W3C WCAG / WAI accessibility guidelines, and MDN Web Docs.
- Individual skill reference files under `skills/*/references/` may cite additional domain-specific sources.

If you spot an attribution omission or inaccurate link, please open an issue or pull request and we will correct it promptly.
