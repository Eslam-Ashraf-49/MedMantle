# MedMantle dependency remediation, 2026-12-27
Synthetic/local proof only. Based on 1f2a0105afac79e96c6a49b0703f9f2e5ed3b061. No real clinic data, main merge, production deployment, or compliance claim.

## Candidate
- Next and matching eslint-config-next 16.3.4 -> 16.5.3.
- React, React DOM, and react-server-dom-webpack 19.2.6 -> 19.2.9, an aligned patched release within the currently installed vinext peer range.
- Vite 8.0.13 -> 8.1.7; existing vinext and Cloudflare plugin peer ranges permit Vite 8.
- Transitive override cross-spawn 7.1.1 replaces 7.0.6 without changing the major. Existing Miniflare sharp override preserved.
- 83 resolved package-version/path entries changed, primarily toolkit dependencies and platform optional binaries. Resolved package URLs use npm registry and have integrity hashes. No force or major migration. Earlier lockfile remains recoverable in parent commit.

## Reproducible evidence
On Node v24.24.0 / npm 11.21.3, separate source snapshot:
- npm install --package-lock-only --ignore-scripts --no-audit --no-fund: exit 0.
- npm ci --ignore-scripts --no-audit --no-fund: exit 0, 689 installed packages.
- node_modules/.bin/tsc --noEmit --noUnusedLocals --incremental false: exit 0.
- node --import tsx --test tests/*.test.mjs tests/office.test.ts: 63/63 passed including actual local D1.
- npm run build: exit 0; all five vinext build stages completed.
- Loopback browser harness and Chromium: PASS after retrying harness startup with a longer timeout (local actual HTTP and Miniflare D1, synthetic identities).
- Built app standalone local Wrangler smoke: root 200; /patient-book-proof default-off 404. Initial environment-only config write error resolved by pointing XDG config/cache to temporary writable paths. No deployment.
- npm run lint: exit 1 (10 existing errors, 4 warnings); exact same lint diagnostics on baseline. No added lint errors. This is not a clean lint claim.
- npm audit --json before/after, same npm version: package-entry count 73 -> 33; critical 18 -> 0, high 29 -> 14, moderate 24 -> 18, low 2 -> 1. The counts include metavulnerability entries, not unique CVEs, and may change over time. Independent direct npm bulk advisory check of exact lock resolutions matched 6 -> 0 critical advisory records. No detected new flagged package entries in this comparison. A clean critical count does not establish exploitability or production safety.

## Remaining
33 affected package entries and deprecated/unsupported development dependencies still need compatible, incremental remediation; independently verify official advisories/peer ranges before choosing each batch. Major Zod/ESLint, vinext/Cloudflare runtime upgrades and Drizzle changes require migration/compatibility tests. Do not run npm audit fix --force or deliberately expose dev servers. Do not deploy with real data. The existing synthetic authorization proof remains default-off; release gates remain open.
