#!/usr/bin/env bash
# The single local quality gate (PRD §14.4). CI runs exactly this.
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n\033[1;34m▶ %s\033[0m\n' "$1"; }

step "Formatting (prettier)";      npx prettier --check . --log-level warn
step "Lint (eslint, 0 warnings)";  npx eslint . --max-warnings 0
step "Typecheck";                  npm run typecheck --silent
step "Country indexes (generated)"; node scripts/gen-countries.mjs --check
step "Secret scan";                node scripts/check-secrets.mjs
step "i18n hard-coded strings";    node scripts/check-i18n.mjs
step "Backlog traceability";      node scripts/check-backlog.mjs
step "Dependency register";       node scripts/check-deps.mjs
step "Docs checks";               node scripts/check-docs.mjs
step "Web pages (web/)";          node scripts/check-web.mjs
step "Invite-link domain";         node scripts/link-domain.mjs
step "Cost invariant (no ads/LLM)"; node scripts/check-cost.mjs
step "Privacy schema";            node scripts/check-privacy.mjs
step "Check-script tests";        node --test --test-reporter=dot 'scripts/__tests__/*.test.mjs'
step "Unused exports (knip)";      npx knip --no-progress
step "Tests + coverage";           npm run test --silent

printf '\n\033[1;32m✔ verify passed\033[0m\n'
