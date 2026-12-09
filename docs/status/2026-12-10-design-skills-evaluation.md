# Design skills evaluation: UI UX Pro Max and Frontend Design (2026-12-10)

Requested by the owner before R3 to R6. Nothing was installed. Sources were read on GitHub
only; no repository code was run.

| | **UI UX Pro Max** | **Frontend Design** |
|---|---|---|
| Provenance | Third party: `nextlevelbuilder/ui-ux-pro-max-skill`, v2.15.0. Very popular (about 161k stars, 17k forks) | Anthropic: `anthropics/skills`, `skills/frontend-design` |
| Licence | MIT | Anthropic skill licence (LICENSE.txt) |
| Maintenance | Very active: pushed 2026-12-09, frequent releases, 90 open issues | Maintained with Anthropic's skills repository |
| What it is | A SKILL.md (about 19 KB) plus Python search scripts over CSV data: 80 styles, 194 palettes, 74 font pairings, 141 UX guidelines. Installed with `npx ui-ux-pro-max-cli init` | One prompt file (about 9 KB), with no scripts or dependencies |
| Dependencies and runtime | Python at run time; an npm CLI to install; about 9 MB of repository content written into the project | None |
| Security | Executes third-party scripts locally. A fast-moving upstream means each update needs re-review (supply-chain surface). The install CLI writes files into the repository | Text only; no execution |
| Token overhead | About 5k tokens when loaded, plus script output per query | About 2.5k tokens when loaded |
| Focus | Choosing styles, palettes and font pairings (aesthetics), with generic UX rules | Aesthetic direction: distinctive palette, type and layout, avoiding "templated" looks; general a11y floor |

## Relevance to R3 to R6

R3 to R6 need:
- reading usability (measure, verse fidelity, chapter navigation, resume);
- accessibility (WCAG 2.2 AA, keyboard, screen readers);
- responsive behaviour;
- manga and PDF reader mechanics;
- performance budgets.

These are already specified and guarded by tests:
- DESIGN.md, including the new "Page widths" section;
- axe on every template, in both themes and locales;
- the 360 to 3440 px width tests;
- the verse-fidelity golden tests;
- the Lighthouse budgets in the Phase 4 AC.

- **Frontend Design** is about visual identity. It explicitly treats our current look as a
  generated-design "tell": cream ground, serif display, hairline rules, middle-dot meta, small
  caps labels. Using it now would push towards a redesign, which conflicts with "preserve the
  existing visual identity; artistic refinement in Phase 7". It adds nothing for accessibility
  or reading mechanics beyond what we already enforce.
- **UI UX Pro Max** is mainly a style and palette catalogue, which is also Phase 7 territory.
  Its UX and accessibility rules are generic and overlap with our tests and DESIGN.md. It
  brings a Python runtime and third-party code execution into the repository for little gain
  in this phase.

## Recommendation

Install **neither** for Phase 4.

For Phase 7, Frontend Design is the better candidate, as input to the custom Literary Design
skill: it comes from Anthropic, is text-only and has no dependencies. Even then, the owner's
brief must win wherever the skill's anti-default rules conflict with the chosen identity.

UI UX Pro Max is not recommended. Its benefit doesn't justify executing a fast-moving
third-party Python toolchain inside the repository.
