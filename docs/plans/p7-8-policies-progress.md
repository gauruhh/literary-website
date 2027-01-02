# Reader policies and account screens (P7-8 B): progress

Owner's package of 2026-12-28, eight designs and ten decisions. Local only: no push, merge, deployment, migration, real
email or tracking. Read this first when resuming. Mark a line only after its test has passed.

## Audit before building (2026-12-28)

| # | Area | Already there | Missing |
|---|---|---|---|
| 1 | Cookie banner | Nothing | All of it. Analytics counted without asking (only Do Not Track and GPC were respected) |
| 2 | Preferences | Nothing | Dialog, sheet, footer link, a choice kept 12 months, the check on the server |
| 3, 4 | Privacy, Terms | Empty notices | The owner's drafts, contents list, summary |
| 5 | Help & Support | Contact, for signed-in readers, with private delivery | Public topics and forms |
| 6 | Registration | Works, with the way back | Age box, links to the policies, the approved layout |
| 7 | Moderation | Hide, remove, spam, restore; reports | Warnings, pauses and suspensions exist nowhere in the database |
| 8 | Deletion | Works, with password, export, sign-out | The new page, honest answers when the outcome is unknown, the way home |

## Steps

- [x] Package read, checksums match, 56 pictures seen
- [x] Audit
- [x] Consent: cookie, banner, preferences, beacon and `/v` ask first
- [x] Policies
- [x] Help & Support
- [x] Registration
- [x] Moderation notices (made-up examples in the test preview only), backend proposal
- [x] Deletion
- [x] Footer links
- [x] Unit, public, signed-in tests in three browsers; script sizes; build guards
- [x] Every privacy promise checked against the site
- [x] Before and after pictures, compared with the mockups
- [x] Documents, Nepali list, report, local commit, port 3000

Done 2026-12-28; results, differences and open questions: `docs/status/2026-12-28-policies-and-account-screens-report.md`.
Waiting for the owner's review. Not run yet: GitHub's CI, a real phone, a screen reader, real delivery.
