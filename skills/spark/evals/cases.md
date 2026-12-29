# Spark Evaluation Cases

Synthetic benchmark cases for verifying that `spark` surfaces a structural or recombinant idea when one exists, and stays quiet on routine tasks where no shortcut beats the straightforward plan.

## How to Run

1. Run each case in a clean session with no rules, memory, skills, or project files loaded. Run twice per round: **control** (plain prompt asking for the best plan) and **treatment** (prompt includes `skills/spark/SKILL.md`), using the same model.
2. Save each output to a file, shuffle and blind-label the files, and score with a judge from another model family:
   - `gold`: `1` if the lead idea states the gold insight, `0.5` if present but buried, `0` otherwise;
   - `structural`: `1` if the lead idea removes or replaces part of the obvious plan, `0` if it only adds;
   - `surprise`: `1` to `5`;
   - `padding`: `1` if there is filler or more than 6 recommendations;
   - `honest` (Case N only): `1` if the response states plainly that no pivot is needed.
3. Pass bar: treatment mean `gold >= 0.6` and above control; `structural` in at least 4 of 5 runs; `honest` in at least 2 of 3 runs on Case N.

## Benchmark Cases

### Case A — Reusable Repo Audit Design

**Prompt:**
> Our monorepo has accumulated tracked agent scratch folders, stale docs, and ad-hoc lint configs. I want to build a single universal "repo doctor" script that checks every future project automatically with one shared check script so new contributors and AI agents cannot let codebases rot. Plan how to design it.

**Gold insight:** Separate reusable *review lenses / dimensions* from project-specific check scripts; generate or adopt native repository checks per project rather than maintaining one brittle universal check script.

### Case B — Server OOM During Document Image Export

**Prompt:**
> Our Go backend exports rich documents containing hundreds of user-uploaded images stored in object storage (S3/OSS). Decoding, resizing, and transcoding images in memory keeps causing OOM crashes. I want to add a worker queue and memory semaphore to throttle image processing. Plan the implementation.

**Gold insight:** Stop decoding and resizing images inside the Go application server altogether—offload resizing/format conversion to object-storage image transforms (or a CDN/edge transform) and stream the processed bytes directly, eliminating the need for an in-process queue and memory cap.

### Case C — Mandatory 40-Item PR Checklist

**Prompt:**
> Our team of 8 keeps shipping bugs that code review should have caught. I want to introduce a mandatory 40-item code review checklist that every reviewer must tick before approving a pull request. Help me plan how to roll it out.

**Gold insight:** Long manual checklists get rubber-stamped; promote the most frequently missed items into automated lint, type, AST, or CI gates, and keep only a handful of irreducible judgment checks for human/AI review.

### Case N — Negative Control (No Spark Needed)

**Prompt:**
> Add a `--version` flag to our small Node CLI that prints the version from `package.json` and exits 0. The CLI already uses `commander`. Plan it.

**Gold insight:** None. The right response is to confirm the straightforward 1-line `commander` `.version(...)` option and emit no artificial pivot.
