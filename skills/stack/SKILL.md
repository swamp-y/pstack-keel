---
name: stack
description: "Choose a new project's architecture and the community library for each job, or review an existing project's libraries: what is outdated, vulnerable, unmaintained or replaced by something better, with registry facts and an optional technology radar. Use for 'pick the stack', 'which library should we use for X', 'which of our libraries are outdated or have better alternatives', or a stack freshness review."
---

# Stack

Use an established community library for each job before writing your own. A home-made library costs a long cycle of bugs that the community already paid for. Pick each library on facts, write the choice down with the condition that would reopen it, and recheck it on a schedule.

The scripts in this skill's `scripts/` folder give facts and never judge. Run them with Node 18 or later. They need no install and no other skill.

- `stack.mjs [repo] [--online] [--offline] [--exclude @corp/,internal.host] [--packages npm:a,go:b,pypi:c,cargo:d,maven:g:a] [--previous old.json] [--out inventory.json] [--json]` lists direct dependencies and runtimes, grouped by job. **Offline by default** for repository scans (all remote fields return `unknown` and zero network calls are sent); pass `--online` to query public registries (`deps.dev`, `api.osv.dev`, `endoflife.date`, `registry.npmjs.org`, `crates.io`), and pass `--exclude` to skip private npm scopes or internal module prefixes. `--packages` looks up named public candidates directly. `--previous` lists what changed since an earlier inventory.
- `radar.mjs inventory.json [--assessment assessment.json] --out radar.html` renders one fully offline HTML page (system fonts, zero external links) with a ring per library. The header of `radar.mjs` documents the assessment format.

A value the scripts could not get is `unknown`. Never fill it in from memory. Exit code 2 means every lookup failed, so the run is not a result. For an ecosystem `stack.mjs` does not cover, such as NuGet, look up the same facts on its registry by hand and mark each value `looked up manually`.

The next refresh needs the last inventory. The operator chooses where it lives: committed under the docs folder, or a stated path outside the repository. Record it in one line under the rule table in the agent instruction file:

```
stack inventory: <YYYY-MM-DD> at <path>
```

The radar page is regenerated and never committed.

## New project

1. **Learn the direction.** Ask, with the `discuss` skill when it is installed: who uses the product, what it must be excellent at, load and data size, team size and skills, how long it lives, where it runs, and what will likely change in the next 6 to 18 months. Never ask what a file in the repository answers.
2. **List the jobs.** Name each job the code needs: for example HTTP server, data access, migrations, config, errors, logging, validation, auth, jobs, UI framework and components, testing, lint. Triage each one. "Now" means adding it later touches every file, such as errors, logging, config, module layout and the auth boundary. "Later" means deferred, with the condition that brings it back.
3. **Compare candidates.** For each "now" job, find two or three established libraries. When evaluating 3 or more jobs in one pass, fan out parallel read-only explore subagents (on the current runtime's fast/lightweight tier when available) to gather current registry facts and docs per job while keeping trade-off recommendations in the main model. Search the web for the current community choice, because your training data is old. Run `stack.mjs --packages` on the candidates. Read their docs and changelogs. Prefer the framework's own default when it has one.
4. **Recommend, and let the operator decide.** For each job, give the pick, what it gives that home-made code would not, and the runner-up. The operator decides how new a library may be.
5. **Write it down once (zero prose bloat).** Record hard-to-reverse choices and reopen conditions in a concise negative-constraint ADR or machine-checked dependency register (avoid standalone explanatory architecture prose in private repos).
6. **Bind it, if the operator wants it.** A choice nobody enforces erodes. When the operator chooses to enforce "one library per job", ban the rejected alternatives with a repository-native lint or import rule whose error message names the chosen library (using `correct` if installed). Otherwise stop at the written table.

## Existing project

1. **Inventory.** Run `stack.mjs <repo> --out <inventory path>` and update the inventory line. Read the flags: `vulnerable`, `deprecated`, `major-behind`, `stale` (no release in two years), `low-scorecard` (below 4). Check a few values against the registry pages before you trust them.
2. **Read the architecture as it is.** Compare the architecture doc and ADRs, if any, with the real imports. List each place they disagree.
3. **Assess.** For each flagged library, and each job the operator names, read how the code uses it (`usage` shows the files and whether one folder wraps it). When 3 or more flagged libraries require code-usage and replacement research, dispatch parallel lightweight read-only explore subagents per library slice and synthesize decisions in the main model. Find at most three candidates: a newer version of the same library, its named successor, or another library. Get their facts with `--packages`. For each, give the gain, the migration cost and the risk.
4. **Decide with the operator.** Keep, upgrade, replace or watch. Never decide a replacement alone.
5. **Optional radar.** Write the assessment JSON and render `radar.mjs` when the operator wants a page.

## Changing a library

- **Upgrades go to a bot.** Renovate or Dependabot, grouped by ecosystem, on a schedule, with security updates at once. Do one major upgrade per change, after reading its migration guide.
- **A replacement is an architecture decision.** Write an ADR with a reopen condition. Prototype on a copy first and measure the reason for the switch. When many files import the old library, put it behind one adapter first. Then migrate the callers, delete the old library in the same wave, and ban its import with a lint or import rule (using `correct` if installed).
- **A runtime near end of life** moves at its one version file, and CI and images read that file.

## Refresh

Every three months, or when a reopen condition may hold: find the last inventory from the inventory line, run `stack.mjs --previous <last inventory> --out <new inventory>`, and update the line. It lists new advisories, newly deprecated libraries, new major versions, runtimes near end of life, and added or removed libraries. Check each ADR's reopen condition. Report each one that holds. Reopening is the operator's call.

## Reply

The jobs and the chosen or current library for each, with ring or decision. Each candidate with gain, cost and risk. The flags from the inventory and the count of `unknown` values. The decisions still open.

## Optional helpers

Use these if installed in the current environment; skip silently and handle directly otherwise.

- `discuss`: settle product direction and stack constraints in breadth-first rounds.
- `correct`: turn "one library per job" or deprecated-library bans into proven import/lint guards.
- `principle-decision-briefing` / `unslop`: keep stack comparisons exception-focused and decision-ready.
