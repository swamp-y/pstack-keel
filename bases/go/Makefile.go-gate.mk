# Drop-in Makefile gate targets for Go repositories (D4-GUARD).
# - Greenfield / pre-launch repos: run `make gate` (full zero-ratchet lint + arch + unit tests) identically locally and in PR CI.
# - Live legacy repos adopting new linters incrementally: wire `make lint-new LINT_BASE_REV=origin/main` while burning down legacy hits.

LINT_BASE_REV ?= origin/main
GOLANGCI_LINT_CACHE ?= $(CURDIR)/.cache/golangci-lint

.PHONY: lint lint-new test-arch gate

lint lint-new: export GOLANGCI_LINT_CACHE := $(GOLANGCI_LINT_CACHE)

lint: ## Run full zero-ratchet golangci-lint (must match PR CI command)
	golangci-lint run ./...

lint-new: ## Run incremental golangci-lint against LINT_BASE_REV for legacy ratchet transitions
	golangci-lint run --new-from-rev=$(LINT_BASE_REV) ./...

test-arch: ## Run L2 stdlib AST architecture fitness functions (with planted-violation proof)
	go test -count=1 ./internal/archtest/...

gate: lint test-arch ## Local & CI pre-merge gate
	go test -race -count=1 ./...
