# Security & Data Handling Policy

## Data Handling Boundaries

We separate four distinct categories of network and data activity so you know exactly what leaves your machine:

1. **Zero project telemetry, no author servers:** `pstack-keel` itself collects no usage analytics, sends no telemetry, and contacts no author-controlled backend.
2. **Configured LLM provider traffic:** Any source code, diffs, logs, or docs that a skill instructs your agent to read are sent to your configured LLM provider according to your agent harness settings.
3. **Opt-in public registry lookups (`teardown` skill):**
   - `skills/teardown/scripts/stack.mjs` runs **offline by default** for repository scans (making zero network requests).
   - Passing `--online` (or `--packages` for named public candidates) queries public endpoints (`api.deps.dev`, `api.osv.dev`, `endoflife.date`, `registry.npmjs.org`, `crates.io`) with package names and versions only.
   - Internal Go module hostnames (e.g. `.internal`, `.local`, `.corp`, RFC1918 IPs) are skipped automatically; use `--exclude <prefix1,prefix2>` (e.g. `--exclude @mycorp/`) to guarantee private npm scopes or internal package names are never sent to public endpoints.
   - `skills/teardown/scripts/radar.mjs` generates fully offline HTML using system fonts with zero external stylesheet or CDN links.
4. **Third-party CLI tools & local credentials:**
   - Delivery and review helpers (`ship`, `airlock`, `pr-review`) use your local `git`, `gh`, or `glab` authentication and require explicit human approval before irreversible operations (`git push`, merges, destructive deletions, or production releases).
   - Optional third-party installers mentioned in docs (such as Vercel's `npx skills`) have their own privacy policies; for example, `skills` CLI documents anonymous telemetry that can be disabled via `DISABLE_TELEMETRY=1`.

## Reporting a Vulnerability

Please do not open a public issue for security vulnerabilities. Report them privately via GitHub Security Advisories on this repository with reproduction steps and affected file paths.
