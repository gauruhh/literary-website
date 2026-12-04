# Skills and CI caching evaluation (2026-12-04)

Read-only evaluation before M5. Nothing was installed, enabled or run. Sources were read through
the GitHub API as untrusted data. Frontend Design is deferred to Phase 4 and the custom literary
design skill to Phase 7 (owner, 2026-12-04).

## 1. Code Review

| Item | Finding |
|---|---|
| Source and publisher | `anthropics/claude-plugins-official`, `plugins/code-review` (Anthropic). The same command also exists in `anthropics/claude-code` |
| Licence | Apache-2.0 (plugin LICENSE file) |
| Maintenance | Active: version 1.0.1, last changed 2026-10-26 (brought in line with the `claude-code` copy) |
| What it is | One slash command (`commands/code-review.md`) reviewing a **GitHub pull request**: it launches several sub-agents (Haiku, Sonnet, Opus) to check CLAUDE.md compliance and look for bugs, validates each finding with further agents, and prints the result |
| Installation | `/plugin install` from the official marketplace; no files in this repository |
| Permissions and scripts | No scripts. Allowed tools: `gh pr view/diff/list/comment`, `gh issue view/list`, `gh search` and an inline-comment tool. Posts to GitHub **only** with `--comment` |
| Network | GitHub through `gh`; model calls for the sub-agents |
| Security | Low: no code runs; it reads the PR and CLAUDE.md. With `--comment` it posts on a public repository under the owner's account. Sub-agents read the diff, which in this project never contains real literature |
| Relevance to M5 | Useful for reviewing M5 changes (security-heavy). But this project works on `develop` with direct pushes, not pull requests, so the command would need PRs to be useful |
| Duplicates | **Yes.** This Claude Code session already has a built-in `/code-review` skill (reviews the current diff or a PR, at an effort level, optional `--comment`/`--fix`) and `/security-review`. Both work without PRs |

**Recommendation: do not install.** Use the built-in `/code-review` and `/security-review` at
M5 checkpoints instead (owner-triggered; they cost model usage, no installation).

## 2. UI UX Pro Max

| Item | Finding |
|---|---|
| Source and publisher | `nextlevelbuilder/ui-ux-pro-max-skill` (organisation "NextLevelBuilder", not Anthropic). Many forks and copies exist; only this repository is the original |
| Licence | MIT |
| Maintenance | Very active (pushed 2026-12-03; release v2.15.0, 2026-08-13); 91 open issues |
| What it is | A skill with a large local database (80 UI styles, 194 palettes, 74 font pairings, UX guidelines, chart types across 23 stacks) searched by Python scripts, plus six further bundled skills (banner, brand, design-system, design, slides, ui-styling) |
| Installation | `npx ui-ux-pro-max-cli init --ai claude` (an npm CLI: `chalk`, `commander`, `ora`, `prompts`), or as a Claude Code plugin from its own marketplace. Either writes skill files into `.claude/skills/` |
| Permissions and scripts | The skill tells the agent to run its Python scripts (`search.py`, `core.py`, `design_system.py`, `preview.py`, …, about 230 KB). These would run on the laptop with the user's permissions |
| Network | The installer downloads from npm. A GitHub code search found no network calls in the scripts, but that search is not proof; a line-by-line review of all scripts would be needed before any run |
| Security | Medium: third-party code that runs locally, a supply chain through npm, and an installer writing into the repository's `.claude/` folder (which the repository guard and public repo would then carry) |
| Relevance to M5 | Low. M5 is schema, storage, importer, sandbox and reader mechanics; the plan forbids artistic redesign before core features (owner, 2026-12-02), and DESIGN.md already fixes tokens, typography and accessibility rules. Generic style and palette suggestions could conflict with DESIGN.md |
| Duplicates | Partly: DESIGN.md (tokens, reading modes, a11y), axe checks in E2E, and the deferred Frontend Design and custom literary design skills |

**Recommendation: do not install for M5.** Reconsider in Phase 4 or 7 together with Frontend
Design and the custom skill, after a full review of its scripts.

## 3. Playwright browser caching in CI

What happened on 2026-12-04: the slow part was `playwright install --with-deps`, specifically
**apt downloading system libraries** from the Ubuntu mirror (about 2 minutes for a 5 MB package),
not the browser download.

| Option | Saves | Cost and risk |
|---|---|---|
| Cache `~/.cache/ms-playwright` with `actions/cache`, keyed on the exact Playwright version from `package-lock.json` | Browser downloads (~1 minute) | **Does not avoid apt**, so it would not have prevented 2026-12-04. Cache invalidation is automatic through the key. Caches are scoped per branch and cannot be written by fork PRs; poisoning would need write access to this repository. Uses GitHub cache space (10 GB limit, evicts old entries) |
| Run the E2E jobs in Microsoft's Playwright container (`mcr.microsoft.com/playwright:v<exact version>-noble`, pinned by digest) | Both browsers and apt (everything pre-installed) | Image pull ~1–2 minutes from Microsoft's registry; must be updated with every Playwright upgrade (the version must match `@playwright/test`); no Docker needed on the laptop |
| Keep as is with the 45-minute limit (done) | Nothing | Mirror slowness only costs time |

**Recommendation:** keep the 45-minute limit for now and watch. If timeouts recur, propose the
pinned Playwright container for the E2E jobs (separate approval). Browser-only caching is not
worth adding, because it does not address the failure seen.
