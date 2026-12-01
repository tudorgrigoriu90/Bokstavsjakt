# Dependency register (NFR-MAINT-5)

Every **production** dependency of every workspace has one row here. `npm run verify` fails when
a workspace's `dependencies` contains a package that is not listed (`scripts/check-deps.mjs`).
Development-only tools are recorded in the commit body that adds them.

Rules: licence compatible with commercial use (MIT, Apache-2.0, BSD, ISC, OFL for fonts); actively
maintained; prefer Expo SDK modules and the standard library; note the size impact on the app.

| Package | Licence | Size impact | Reason |
| ------- | ------- | ----------- | ------ |
