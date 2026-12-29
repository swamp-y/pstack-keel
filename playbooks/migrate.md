---
extends:
when: The operator asks to migrate to pstack, to move a machine or a repository off another agent workflow, or to check what in the environment conflicts with pstack.
---

# Migrate

Installing pstack does not remove what another workflow left behind. Rules, prompts, skills, hooks and memory from the old workflow keep loading into every new session, and some of them say the opposite of pstack. This playbook finds what loads, shows each conflict to the operator, and acts only on the operator's decisions.

The goal is that every new session carries nothing from the dropped workflow. Sessions that are already open are out of scope: they loaded the old text when they started.

Work in two layers and keep them apart.

- **Machine layer.** What the operator's agent tools load on this machine: global rule files and their imports, extra system prompt files a tool appends, rules folders, settings hooks and the selected output style, enabled plugins, skill folders for each tool, and memory indexes with the files they point to. Personal settings files inside a repository that git ignores, such as a local settings file, belong here too. This layer is personal and may follow pstack.
- **Project layer.** What the repository loads: its rule files, nested rule files, its agent settings folder, docs and tool folders. Colleagues may not have pstack, so the repository must never come to depend on it. Inside the repository the team's rule wins.

Each step runs on its own. Skip any step with `skip: <reason>`. Copy the steps into the todo list.

Nothing changes in any step until the operator approves that exact item: each rule edit, each deletion, each keel fix. A file git ignores or does not track cannot be restored from history, so list those deletions on their own and say so.

## Steps

1. **Inventory what loads.** For each agent tool the operator uses, list every entry a new session loads, in both layers: the entry path, the file it resolves to after symlinks and imports, and when it loads, always or only for some tasks. Several tools may load one shared file through symlinks; list it once per tool. Skip files that never load, such as output styles that are not selected, and skip `.claude/worktrees/` and other worktree copies, which repeat the repository. Each tool may carry its own pstack copy at a different version: record the version each tool loads.
2. **Pick what to drop.** Show the operator the old workflows the inventory points to, such as skills, plugins, folders and conventions, with one recommendation each. The operator picks what to drop. Turn the picks into a list of leftover terms: names of dropped skills, plugins, folders and file patterns.
3. **Scan for conflicts.** Read the principle index in the `poteto-mode` skill of the pstack copy each tool loads, and the names of its skills and playbooks, at run time. Quote from the copy the conflicting tool loads. Never work from a remembered or copied list. Read a principle's full skill file only for a rule that may match it. Look for four kinds:

   | Kind | Means | Machine layer | Project layer |
   | --- | --- | --- | --- |
   | Contradiction | The rule says the opposite of a pstack principle, skill or playbook | Ask | Ask |
   | Duplicate | The rule says what pstack already says | Propose to drop | Not a conflict |
   | Same name | A skill or playbook shadows a pstack one | Ask | Ask |
   | Override | A hook, output style or setting changes what pstack does | Ask | Ask |

   A pointer to a file that no longer exists is not a pstack conflict. Leave it to step 5.

   Show each conflict with the rule text, its file and line, its layer, the pstack text quoted from the file you read, one sentence on why they conflict, your recommendation, and the options keep, drop or rewrite with the proposed wording. A rewrite in the project layer must read correctly without pstack: no pointer to a pstack principle and no mention of pstack. Apply exactly what the operator decided.
4. **Handle the old workflow's open work.** List each folder of artifacts the old workflow left in the repository in one table: folder, tracked or ignored, last commit date, last recorded status, recommendation. Work still in progress becomes a plan in the folder the project's rules name for plans. Everything else is deleted, and git history keeps it. Do not create an archive folder. In the same change, remove the rule and doc lines that still point at the old folders.
5. **Audit repository hygiene, living docs, and guardrail health (`D5-SEC`, `D6-OPS`, `D4-GUARD`).** Run `repo-hygiene`, `doc-maintain` (sweep mode), and `keel` read-only across those three dimensions, showing proposed fixes for approval before applying any change: the repository holds only what contributors need (`D5-SEC`), the docs guide and never mislead (`D6-OPS`), and rule files state each rule once without contradiction (`D4-GUARD`). Keep the existing doc layout and do not redesign where docs live.
6. **Write the ledger.** Record every decision in a local user-level `migrate-decisions.md` ledger inside your agent config directory, outside every repository: the item, the decision, the date and the pstack version. Record a kept contradiction as an accepted divergence. The ledger only stops the playbook from asking again: a later run skips a decided item unless its file changed or a tool's pstack version did. It never replaces the scan. When a global rule is dropped, also give the operator its full text for their own notes, so it can be restored on a machine without pstack.
7. **Check that a new session is clean.** Every run: resolve the load set from step 1 again from its entries, since a setting change can bring an old file back, and confirm that no leftover term from step 2 appears in it. The terms only point at candidates; read each hit. After the first migration on a machine, ask the operator to open a fresh session in a tool that lists what it loaded item by item, such as Claude Code's `/context`, and compare it with the scan. A tool that only shows a context total cannot serve as this check; rely on the scan there. Do not ask a headless session to report what it loaded: that is a self-report and proves nothing.

**Reply:** the inventory by layer, the conflicts with the operator's decision on each, the artifacts handled, the keel results, the ledger entries written, and the clean-check result with any leftover term still found.
