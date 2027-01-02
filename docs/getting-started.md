# Getting Started & Installation Guide

> [!TIP]
> **Recommended Stack:** Install [`michael-denyer/pstack-claude`](https://github.com/michael-denyer/pstack-claude) first for inner-loop workflows (`poteto-mode`, `architect`, `tdd`, `correct`), then install `pstack-keel`. Core skills also work standalone without `pstack`.

**Requirements:**
- **Node.js 20+** (zero third-party npm packages required for the installer or helper scripts).
- **Optional environment tools depending on which skill you invoke:** `git` (for `sonar`, `scripts/doc-refs.mjs`, `airlock --diff-base`, `ship`, `keel`), `gh` or `glab` (for remote PR/MR operations in `ship`/`pr-review`), opt-in network access (for `teardown/scripts/stack.mjs --online`), and Go/`golangci-lint` (for `bases/go/`).

---

## Step 1: Install the `pstack` Base Layer (Recommended)

[`michael-denyer/pstack-claude`](https://github.com/michael-denyer/pstack-claude) is a community-maintained cross-harness port of Lauren Tan's [pstack](https://github.com/cursor/plugins/tree/main/pstack).

### Option A: Universal Interactive Installer

```bash
npx open-pstack
```

`open-pstack` detects harnesses installed on your machine (Claude Code, Codex, Antigravity, Pi, Copilot, OpenCode, etc.) and lets you pick targets interactively (pass `--list` to inspect detected harnesses).

### Option B: Install per Harness

<details>
<summary><strong>Claude Code (2.1.292+)</strong></summary>

```text
/plugin marketplace add michael-denyer/pstack-claude
/plugin install pstack@pstack-claude
```

Or from your shell: `npx open-pstack --only claude`.

</details>

<details>
<summary><strong>Codex</strong></summary>

```bash
codex plugin marketplace add michael-denyer/pstack-claude
codex plugin add pstack@pstack-claude
```

Or: `npx open-pstack --only codex`.

</details>

<details>
<summary><strong>Pi / GitHub Copilot / Antigravity / Other Harnesses</strong></summary>

- **Pi:** `pi install git:github.com/michael-denyer/pstack-claude`
- **GitHub Copilot:** `copilot plugin marketplace add michael-denyer/pstack-claude && copilot plugin install pstack@pstack-claude`
- **Antigravity / other harnesses:** run `npx open-pstack` and select your harness from the picker.

</details>

---

## Step 2: Install `pstack-keel`

### Option A: Try a Single Skill Without Cloning (`npx skills`)

Want to test `sonar` or `lighthouse` before installing the full pack? Install any individual skill globally via the Skills CLI (skills only; does not install `~/.agents/playbooks/`; set `DISABLE_TELEMETRY=1` if desired):

```bash
npx skills add -g swamp-y/pstack-keel --skill sonar
npx skills add -g swamp-y/pstack-keel --skill lighthouse
```

### Option B: Install the Full Pack (All 21 Skills + 3 Playbooks + `doc-refs.mjs`)

```bash
git clone https://github.com/swamp-y/pstack-keel.git
cd pstack-keel

# 1. Preview exact links and detect any name conflicts before touching disk
node scripts/install.mjs --target all --dry-run

# 2. Install all 21 skills, 3 playbooks & scripts/doc-refs.mjs
node scripts/install.mjs --target all
```

### What `--target all` Links

| Destination | Installed Content | Used By |
| --- | --- | --- |
| `~/.agents/skills/<skill>` | All 21 skills | Codex (natively), OpenCode, OMP, shared Agent Skills tools, and relative links in `craft-feature.md` |
| `~/.claude/skills/<skill>` | All 21 skills (when `~/.claude` exists) | Claude Code |
| `~/.gemini/config/skills/<skill>` | All 21 skills (when `~/.gemini/config` exists) | Antigravity |
| `~/.agents/playbooks/*.md` | All 3 playbooks (`craft-feature`, `discuss-first`, `review-gate`) | Discovered by `pstack`'s `poteto-mode` across harnesses |
| `~/.agents/scripts/doc-refs.mjs` | Broken-link & stale-doc scanner | Used by `curate`, `keel`, and standalone CLI runs |

> [!NOTE]
> **Playbook relative links & Codex duplicate loading:** `craft-feature.md` sits in `~/.agents/playbooks/` and references sibling `../skills/*` under `~/.agents/skills/`, so `--target all` (or `--target agents`) keeps those links resolved. Codex natively reads `~/.agents/skills/`, so `--target all` intentionally skips `~/.codex/skills/` to avoid loading each skill twice; pass `--target codex` explicitly only if you want to install **only** into `~/.codex/skills/`. When upgrading from older `pstack-keel` releases, `install.mjs` automatically prunes retired `pstack-keel`-owned symlinks or unmodified copies (`engineering.md`, `feature-guidance.md`) without touching unmanaged local files.

### Conflict Safety & Installer Flags

`install.mjs` tracks ownership strictly so it never silently overwrites or deletes unrelated skills:
- **Symlink mode (default):** checks the resolved target of any existing symlink; foreign symlinks and real directories are reported as `[conflict]` and skipped unless `--force` is passed.
- **Copy mode (`--copy`):** records per-file SHA-256 hashes in `.pstack-keel-manifest.json`; both upgrades and `--uninstall` refuse to overwrite or delete unmanaged paths or locally modified copies unless `--force` is passed.

| Flag | Behavior |
| --- | --- |
| `--target <agents\|claude\|codex\|antigravity\|all>` | Choose destination harness(es); default is `agents` |
| `--copy` | Copy files with SHA-256 ownership tracking instead of symlinking |
| `--force` | Explicitly overwrite or remove conflicting or locally modified entries |
| `--dry-run` | Run the exact conflict/install planner without touching disk |
| `--uninstall` | Remove only entries verified to belong to `pstack-keel` |

---

## Step 3: Optional Companion Skills (Install Separately)

`pstack-keel` never bundles third-party skills—install any of these directly from their authors at user-global scope (`-g`), or omit `-g` inside a specific target project (not inside the `pstack-keel` checkout!). Every reference in `pstack-keel` degrades cleanly when absent.

> [!NOTE]
> Third-party installers such as `npx skills` have their own CLI prompts and privacy settings (`npx skills` documents anonymous telemetry controllable via `DISABLE_TELEMETRY=1`).

| Companion Skill | Complementary Role | Source & Global Install Command |
| --- | --- | --- |
| **`ce-simplify-code`** | Optional pre-review code simplification pass alongside `review-gate` | [EveryInc/compound-engineering-plugin](https://github.com/EveryInc/compound-engineering-plugin) · `npx skills add -g EveryInc/compound-engineering-plugin --skill ce-simplify-code` |
| **`impeccable`** | Live browser UI/UX critique alongside `pr-review` R7 & `folio` | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) · `npx skills add -g pbakaus/impeccable` |
| **`codebase-design` & `domain-modeling`** | Deep-module vocabulary & ADR/glossary helpers | [mattpocock/skills](https://github.com/mattpocock/skills) · `npx skills add -g mattpocock/skills --skill codebase-design --skill domain-modeling` |
| **`module-boundaries`** | Evaluating merge-vs-split module boundaries | [codybrom/clairvoyance](https://github.com/codybrom/clairvoyance) · `npx skills add -g codybrom/clairvoyance --skill module-boundaries` |

---

## Step 4: Verify, Update & Uninstall

1. **Run the repository test suite:**
   ```bash
   node scripts/verify.mjs
   ```
2. **If using `pstack-claude`, verify playbook anchors after upstream upgrades:**
   ```bash
   node <path-to-pstack>/skills/poteto-mode/scripts/check-playbooks.mjs
   ```
3. **Confirm discovery in a fresh session:** Open any repository and invoke `/sonar` on a core file or `/keel` to run a read-only architecture diagnosis.
4. **Update (symlink installs):** Run `git pull` inside your `pstack-keel` clone (re-run `node scripts/install.mjs --target all` if new skills were added). For `--copy` installs, re-run `node scripts/install.mjs --target all --copy`.
5. **Uninstall cleanly:**
   ```bash
   node scripts/install.mjs --target all --uninstall
   ```

---

**Next:** [Skills & Playbooks Handbook ->](./skills-guide.md) · [Use Cases ->](./use-cases.md)
