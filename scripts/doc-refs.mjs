#!/usr/bin/env node
// Lists broken Markdown relative links and docs that a code change may have made stale.
// Usage, from a repository root: node scripts/doc-refs.mjs [--base <ref>] [--all] [--ignore-prefix <p1,p2>]
//   --base           compare against this ref (default: merge-base with origin default branch, else HEAD)
//   --all            also report heuristic bare-text path warnings (advisory; does not fail exit code)
//   --ignore-prefix  comma-separated path prefixes to ignore in heuristic scans
// Exit codes: 0 = no broken Markdown links and no deleted/renamed doc references; 1 = broken Markdown links or gone references.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import process from "node:process";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();

const root = git("rev-parse", "--show-toplevel");
process.chdir(root);
let base = option("--base");
if (!base) {
	let defaultRef = "";
	try { defaultRef = git("symbolic-ref", "--short", "refs/remotes/origin/HEAD"); } catch {}
	for (const candidate of [defaultRef, "origin/main", "origin/master"].filter(Boolean)) {
		try { base = git("merge-base", "HEAD", candidate); break; } catch {}
	}
	if (!base) base = "HEAD";
}

const ignorePrefixes = (option("--ignore-prefix") || "")
	.split(",")
	.map((s) => s.trim().replace(/^\/+|\/+$/g, ""))
	.filter(Boolean);

// Committed and uncommitted changes since base. Untracked files count as added.
const deleted = new Set(), renamed = new Map(), touched = new Set();
for (const line of git("-c", "core.quotepath=false", "diff", "--name-status", "-M", base).split("\n").filter(Boolean)) {
	const [status, a, b] = line.split("\t");
	if (status.startsWith("D")) deleted.add(a);
	else if (status.startsWith("R")) { renamed.set(a, b); touched.add(b); }
	else touched.add(a);
}
for (const f of git("-c", "core.quotepath=false", "ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)) touched.add(f);

const files = git("-c", "core.quotepath=false", "ls-files", "--cached", "--others", "--exclude-standard").split("\n").filter((f) => f && existsSync(f));
const known = new Set(files);
const SKIP_DOC_DIRS = /(?:^|\/)(?:node_modules|vendor|testdata|fixtures?|\.git)\//;
const docs = files.filter((f) => f.endsWith(".md") && !SKIP_DOC_DIRS.test(f) && !f.startsWith(".") && existsSync(f));

const dirNames = new Set();
for (const f of files) {
	const parts = f.split("/");
	for (let i = 1; i < parts.length; i++) {
		known.add(parts.slice(0, i).join("/"));
		dirNames.add(parts[i - 1]);
	}
}
const byTail = new Map();
for (const p of known) {
	const tail = p.split("/").at(-1);
	(byTail.get(tail) ?? byTail.set(tail, []).get(tail)).push(p);
}
const endsWith = (p, ref) => p === ref || p.endsWith("/" + ref);
const matchIn = (paths, ref) => [...paths].find((p) => endsWith(p, ref));
const exists = (ref) => (byTail.get(ref.split("/").at(-1)) ?? []).some((p) => endsWith(p, ref));
const isIgnored = (ref) => ignorePrefixes.some((p) => ref === p || ref.startsWith(p + "/"));

// Common standard-library / non-repo slash tokens that should not trigger heuristic warnings under --all.
const NON_FILE_SLASH = /^(?:go\/(?:ast|parser|token|types|build|doc)|net\/http|io\/fs|node:[a-z]+|text\/plain|application\/json|utf-8|read\/write)/i;
const pathLike = (ref) => !isIgnored(ref) && !NON_FILE_SLASH.test(ref) && (dirNames.has(ref.split("/")[0]) || /\.[a-z0-9]{1,5}$/i.test(ref));
const PATH = /(?<![:\w/.-])((?:\.{1,2}\/)?[\w@.-]+(?:\/[\w@.\[\]-]+)+\/?)/g;
const MD_LINK = /!?\[[^\]]*\]\(([^)#\s]+)(?:#[^)\s]*)?\)/g;
const clean = (s) => s.replace(/[.,;:)\]]+$/, "").replace(/\.[A-Z]\w*$/, "").replace(/:\d+(?::\d+)?$/, "").replace(/#.*$/, "");

function stripCode(line) {
	return line.replace(/``[^`]*(?:`[^`]*)*``/g, "").replace(/`[^`]+`/g, "");
}

const findings = { brokenLinks: [], gone: [], missing: [], mentions: [] };
for (const doc of docs) {
	const text = readFileSync(doc, "utf8");
	let inFence = false;
	const seen = new Set();
	text.split("\n").forEach((rawLine, i) => {
		if (/^\s*(?:```|~~~)/.test(rawLine)) {
			inFence = !inFence;
			return;
		}
		if (inFence) return;
		const at = `${doc}:${i + 1}`;
		const line = stripCode(rawLine);

		// 1. Deterministic Markdown relative link check (blocking; site-root /... routes belong to doc-site build)
		for (const m of line.matchAll(MD_LINK)) {
			const rawHref = m[1].trim();
			if (!rawHref || rawHref.startsWith("/") || /^(?:https?:|mailto:|tel:|data:|#|<)/.test(rawHref) || rawHref.includes("<")) continue;
			let decoded = rawHref;
			try { decoded = decodeURIComponent(rawHref); } catch {}
			const targetAbs = resolve(root, dirname(doc), decoded);
			const insideRepo = targetAbs === root || targetAbs.startsWith(root + sep);
			if (!insideRepo || !existsSync(targetAbs)) {
				findings.brokenLinks.push(`${at}  ${rawHref}`);
			}
		}

		// 2. Changed/deleted path references & optional heuristic path check
		for (const m of line.matchAll(PATH)) {
			const ref = clean(m[1]);
			if (seen.has(ref + i) || /[<>*{}$]/.test(ref)) continue;
			seen.add(ref + i);
			const fromDoc = relative(root, resolve(dirname(doc), ref)).replace(/\/$/, "");
			const key = /^\.\.?\//.test(ref) ? fromDoc : ref.replace(/\/$/, "");
			const gone = matchIn(deleted, key) ?? matchIn(renamed.keys(), key);
			if (gone && !exists(key)) { findings.gone.push(`${at}  ${ref}  ${deleted.has(gone) ? "deleted" : "renamed to " + renamed.get(gone)}`); continue; }
			if (!pathLike(key)) continue;
			if (!exists(key)) { if (flag("--all")) findings.missing.push(`${at}  ${ref}`); continue; }
			const t = matchIn(touched, key);
			if (t && doc !== t) findings.mentions.push(`${at}  ${t}`);
		}
	});
}

const section = (title, list) => list.length && console.log(`${title} (${list.length})\n${list.map((l) => "  " + l).join("\n")}\n`);
console.log(`base ${base.slice(0, 12)}, ${docs.length} markdown files scanned\n`);
section("[BLOCK] Broken relative Markdown links", findings.brokenLinks);
section("[BLOCK] Points at a path this change deleted or renamed: update or delete the doc", findings.gone);
section("[WARN]  Heuristic text paths not found (--all; review manually)", findings.missing);
section("[INFO]  Mentions a file this change touched: check the doc still holds", findings.mentions);
if (!findings.brokenLinks.length && !findings.gone.length && !findings.missing.length && !findings.mentions.length) {
	console.log("No broken Markdown links or stale doc references found.");
}
process.exitCode = findings.brokenLinks.length || findings.gone.length ? 1 : 0;
