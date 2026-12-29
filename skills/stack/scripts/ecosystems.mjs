// What the stack inventory knows per package ecosystem: the manifest files that mark it, its test files, and its
// system name at deps.dev and OSV. Data only. To add an ecosystem, add an entry here and teach stack.mjs to read
// its manifest.

// Dependency names that mean the code renders a user interface (the "ui-framework" domain in domains.mjs).
export const UI_FRAMEWORKS = ['vue', 'react', 'react-dom', 'svelte', '@sveltejs/kit', '@angular/core', 'solid-js', 'preact', 'lit', 'next', 'nuxt', 'astro', '@builder.io/qwik'];
// Package names as one regex alternation.
export const nameAlternation = (names) => names.map((s) => s.replace(/[.*+?^$()|[\]\\{}/]/g, '\\$&')).join('|');

export const ECOSYSTEMS = {
  js: { markers: /(?:^|\/)package\.json$/, test: /\.(?:test|spec)\.[cm]?[jt]sx?$|(?:^|\/)__tests__\//, registry: { depsDev: 'NPM', osv: 'npm' } },
  go: { markers: /(?:^|\/)go\.mod$/, test: /_test\.go$/, registry: { depsDev: 'GO', osv: 'Go' } },
  python: { markers: /(?:^|\/)(?:pyproject\.toml|setup\.py|setup\.cfg|requirements[\w.-]*\.txt|Pipfile)$/, test: /(?:^|\/)test_[^/]*\.py$|_test\.py$|(?:^|\/)conftest\.py$/, registry: { depsDev: 'PYPI', osv: 'PyPI' } },
  rust: { markers: /(?:^|\/)Cargo\.toml$/, test: /(?:^|\/)tests\/[^/]+\.rs$|(?:^|\/)benches\//, registry: { depsDev: 'CARGO', osv: 'crates.io' } },
  jvm: { markers: /(?:^|\/)(?:pom\.xml|build\.gradle(?:\.kts)?|settings\.gradle(?:\.kts)?)$/, test: /(?:^|\/)src\/test\/|Tests?\.(?:java|kt)$/, registry: { depsDev: 'MAVEN', osv: 'Maven' } },
};

const TEST_FILE = new RegExp([...Object.values(ECOSYSTEMS).map((e) => e.test.source), '(?:^|/)(?:__mocks__|test|tests|e2e|fixtures?|testdata)/'].join('|'));
export const isTest = (f) => TEST_FILE.test(f);
