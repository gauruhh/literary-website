# Dependabot pull requests #3, #6 and #7: assessment (nothing merged)

Prepared 2026-12-12 for the owner's decision. **None is merged without your approval.**

**Baseline:**
- `npm audit`: 0 vulnerabilities;
- Next 16.4.6, React 19.3.0, ESLint 9.39.5.

**CI note:** every Admin auth run on `develop` currently fails because of the known Firefox
crash (finding 7). For each PR, the table says whether that is the only failure.

## #3: react and react-dom 19.3.0 → 19.3.1 (runtime dependency)

| | |
|---|---|
| Change | One RSC item: "Improve transport protocol" (react #37845), released 2026-10-14 |
| Security | Released with **GHSA-xqc2-xf4c-x3h3** (critical, RCE in RSC). That advisory lists only `react-server-dom-webpack/-turbopack/-parcel`, none of which is installed at top level. Next.js runs its own copy, patched through Next's advisories GHSA-673q-mjm6-r5xr (fixed in 16.4.1) and the 2026-11-03 group (fixed in 16.4.5); we run 16.4.6. **The project is not exposed through #3's packages**; the update keeps the client copy in step |
| Breaking changes | None (patch release) |
| Compatibility | Next 16.4.6 accepts React 19.3.x |
| CI evidence | Old (2026-12-04): Typecheck/unit ✅, Build · E2E ✅, Admin auth ❌ (failures then were unrelated, since fixed). **Needs a rebase and a fresh run** |
| Recommendation | **Approve after a rebase and green CI** (Admin auth failing only on finding 7) |

## #6: eslint 9.39.5 → 10.14.0 (development only)

| | |
|---|---|
| Change | Major version. ESLint 9 is deprecated (npm warns on every install, OI-10) |
| Security | None known; never shipped to visitors |
| Breaking changes | Flat config only (we use `eslint.config.mjs`); removed legacy APIs, which some plugins still use |
| Compatibility | **Partial.** `eslint-config-next` 16.4.6 (≥ 9), `typescript-eslint` 8.74 and `react-hooks` 7.1 accept 10. **`eslint-plugin-react` 7.37.5, `jsx-a11y` 6.10.2 and `import` 2.32.0 declare support only up to ESLint 9**: they may work, but unsupported, and the accessibility lint rules are part of our a11y checks |
| CI evidence | Old (2026-12-04): lint passed then. Needs a rebase and a fresh run |
| Recommendation | **Hold** until `eslint-config-next`'s plugins declare ESLint 10 support, or a rebased run shows every rule still loads and reports (a deliberately failing sample per plugin). Low urgency |

## #7: GitHub Actions checkout 5→7, setup-node 6→7, upload-artifact 4→7 (CI only)

| | |
|---|---|
| Change | All three run on Node 24 and are now ES modules. Upload-artifact v4 and later share one artifact format, so existing backups stay downloadable |
| Security | Keeps CI actions supported (GitHub is retiring Node 20 runners). No advisory against our current versions |
| Breaking changes | Runner ≥ 2.327.1 (GitHub-hosted runners qualify). No input we use has changed |
| Compatibility | Touches all seven workflows, including **backup.yml and the restore tests** |
| CI evidence | Rebased by Dependabot 2026-12-12: CI ✅, Database ✅, Migration 10 guard ✅, Repository guard ✅, Admin auth: Chromium and WebKit 121/121 ✅; Firefox only finding 7. Since then, `develop` changed `admin-auth.yml`, so the PR **needs another rebase** |
| Recommendation | **Approve after the rebase**, then dispatch one manual **Backup** and the **restore test** at once. Both have to pass before the next scheduled backup, because the backup path has no other test on a pull request |

**Next step for you:** say which to approve. I will ask Dependabot to rebase (`@dependabot rebase`
as a PR comment, which is a GitHub action on your repository), watch the runs and report. I will
merge only after your explicit approval of each.
