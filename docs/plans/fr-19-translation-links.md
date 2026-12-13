# FR-19: translation links between works (technical plan for review)

Status: **approved in principle by the owner 2026-12-13 (T1 to T4); implemented for review**
on branch `fr-07-fr-19` (draft PR #13), with migration 16 not yet applied to any hosted project.

**Owner decisions (2026-12-13), as implemented:**
- **T1:** one original with manually linked translations.
- **T2:** drafts may be linked. A link survives when a work enters Trash, but **no new link can
  be made to a work in Trash** until it is restored (the database refuses it).
- **T3:** visible links and schema.org `workTranslation` / `translationOfWork`. The conservative
  `hreflang` policy stays: `hreflang` describes the interface languages of the **same** page
  (`/ne` and `/en`). A translation is a different work with its own text, often published at a
  different time and possibly protected. Marking it as an `hreflang` alternate would tell search
  engines the two pages are the same content, which they are not, and could point at a page whose
  text a visitor cannot read.
- **T4:** wording accepted provisionally, subject to the Nepali wording and artistic reviews.
- No automatic translation, external translation services or AI APIs.

Where this plan's text below differs, the decisions above apply.

## Background

FR-19 ("works may be linked as translations of each other") is a mandatory V1 requirement,
confirmed by the owner on 2026-12-13 after the Phase 0–6 audit (finding A2). Phase 4's acceptance
criterion is reopened until it is implemented and verified.

Today:
- `works.translation_group` exists (migration 3, indexed) and is returned by
  `catalogue_works()`;
- **nothing writes it**: no function sets it, and since migration 11 the administrator has no
  direct write to `works` columns;
- nothing reads it;
- 0 works have one.

No automatic or machine translation, and no external service. The author writes every
translation and decides every link.

**A migration is required: migration 16** (combined with FR-07's if the owner agrees).

## 1. Model

**One original and its translations:**
- The original is the work whose `translation_group` equals its own id. Each translation has
  `translation_group` = the original's id.
- This uses the existing column, so **no new column**, and `catalogue_works()` and its return
  type stay unchanged.
- This records which work is the original, which the reading pages can say ("Translated from
  the Nepali").

**Rules, enforced in the database:**
- a work cannot be its own translation;
- one level only: a translation cannot have translations, and an original cannot be a
  translation of another work;
- each language at most once in a group (`ne`, `en`; a `mixed` work may be linked, but only once
  per group);
- both works must exist and not be purged.

**What a link never changes:**
- **Drafts may be linked** (the author prepares a translation before publishing it); a work in
  Trash keeps its link but cannot gain a new one (T2). A link never publishes, unpublishes or
  exposes anything.
- **Access levels stay independent:** a public original may have a protected translation, and the
  reverse.

## 2. Administrator interface

On the work's admin page, the new **Translations** box shows:
- the current relationship: this work is an original with translations, a translation of
  another work, or not linked;
- **Link a translation** (on an original or an unlinked work): choose another work from a list
  filtered to unlinked works in another language, showing title, language, status and access
  level;
- **Mark as a translation of…** (on an unlinked work): choose the original;
- **Remove link** for each linked work;
- **Change original**: remove the link, then link again. It is explicit, not a silent move.

The box is English-only, like the rest of the admin. It uses native forms that work without
JavaScript, version-independent Server Actions with zod validation, and typed errors.

## 3. Database (migration 16, FR-19 part)

**New functions:**
- `public.link_translation(p_original uuid, p_translation uuid)`;
- `public.unlink_translation(p_work uuid)`.

Both are invoker wrappers over `private` definer functions, `search_path = ''`, executable by
`authenticated` only.

**Each function:**
- calls `private.require_admin_aal2()` first;
- checks the rules above under a row lock on both works (no race between two windows);
- sets or clears `translation_group`;
- when unlinking leaves an original with no translations, clears the original's group too;
- writes the audit entries `work.translation_linked` and `work.translation_unlinked`, holding
  the two work ids only, no titles or text;
- (in the application, not the database) the Server Action then expires the public cache tags
  of every work in the group and the catalogue.

**When a work is purged:** a trigger clears the group of every member, or of the purged
translation alone. The other works are never deleted or changed in any other way.

**Security review:**
- **No new grant to `anon`.**
- The catalogue already exposes `translation_group` for listed works only. A group id is a work
  id: it reveals that two **listed** works are related, which the public links show anyway.
  Unlisted, draft and Trashed works never appear in the catalogue, so nothing about them leaks.
- pgTAP 150 covers:
  - reader and aal1 refused;
  - every rule;
  - the audit content;
  - purge;
  - the catalogue not showing an unpublished partner.

## 4. Reading pages

**The links:**
- On a work page, a line near the title lists the work's **listed** partners from
  `catalogue_works()` (same `translation_group`, other id):
  - "Also in English: *Title*" / "अङ्ग्रेजीमा पनि: *शीर्षक*";
  - for a translation, "Translated from the Nepali: *Title*".
- Each link goes to the partner's normal address, so a **protected** partner leads to its
  public landing page: title, cover and description only, never its text. The catalogue
  returns no text for protected works, so nothing can leak.
- **Draft, unpublished and Trashed partners are never shown:** the catalogue lists only
  published, non-Trashed works.
- **Republishing** or **withdrawing** a partner updates both pages on the next request, through
  the existing cache tags.

**Rendering and languages:**
- The links are server-rendered HTML, with **no client JavaScript and no new font**. Each title
  carries its own `lang`.
- The interface language (`/ne` or `/en`) only changes the label; the link goes to the partner
  in the same interface language.
- The wording is new Nepali UI text, added to `messages/ne.json` and to the Nepali wording
  review (`docs/i18n/ne-ui-review.md`, OI-08).

**Placement:**
- On the work page and on the protected landing page: catalogue data only.
- **Not** in listings or search results in V1. Each translation is a separate entry there, as
  now.

**SEO:**
- `hreflang` is used today for the interface languages of the same page. Linking translations
  with `hreflang` would mix two meanings, so V1 adds visible links only (decision T3).
- JSON-LD gets `workTranslation` / `translationOfWork` (schema.org) between listed works.

## 5. Revisions, export, analytics and backups

| Area | Treatment |
|---|---|
| **Revisions** | A link is work metadata, like collection membership, not document text. It is not versioned with drafts. It is recorded in the audit log |
| **Export ZIP** | `manifest.json` gains `translations` (the partner works' ids, slugs, languages and roles). Export of one work never includes the other work's text |
| **Analytics** | Each work keeps its own figures; the per-work dashboard page links to the partners' pages (Phase 6 plan section 4: "shown side by side, not merged") |
| **Backups** | Already covered: the column is in the dump; the drill fingerprints already include `works`. No format change |

## 6. Tests and acceptance criteria

| Criterion | Evidence |
|---|---|
| Link, unlink and change by keyboard; every rule refused with a clear message; the aal2 administrator only | `e2e-auth/translations.spec.ts`, pgTAP 150 |
| Reciprocal links on both published pages, in `/ne` and `/en`, with correct `lang` and labels | E2E |
| A draft, unpublished or Trashed partner is never shown; it appears after publishing; it disappears on the next request after withdrawal | E2E with warmed caches (as `public-cache.spec.ts`) |
| Protected partner: link to its landing page only; no protected text in the page or React payload | E2E (3 browsers, with C7) |
| Audit entries hold ids only; purge leaves the partner intact and unlinked | pgTAP, E2E |
| Export manifest lists the relationship | E2E |
| axe clean, 320 px reflow, JS and font limits unchanged | E2E, performance harness |

## 7. Effort and order

About 2 days including tests, done together with FR-07. Order:
1. plans approved;
2. one migration 16 with pgTAP, then review;
3. owner: Backup, apply, Backup;
4. read-only verification;
5. application and tests;
6. CI;
7. the repeated Phase 4 acceptance check.

## 8. Decisions for the owner

**T1. What shape does a translation relationship take?**
- **Recommended: one original with its translations.**
  - The direction is recorded, so pages can say "Translated from the Nepali".
  - It needs the one-level rule in the database, and changing which work is the original
    means unlinking and linking again.
- **Alternative: an undirected group of equals.**
  - Simpler rules: any two works may be grouped.
  - Pages can only say "Also in English", and the original is never identified.
  - Switching to directed links later needs a data change.
- **Alternative: a separate link table** (pairs, with a role).
  - The most flexible: several originals, chains of translations.
  - It needs a new table with RLS and pgTAP, and leaves `translation_group` unused. More than
    V1 needs.

**T2. May drafts and Trashed works be linked?**
- **Recommended: yes.**
  - The author can prepare the link before publishing a translation.
  - The public page shows a partner only while it is published and not Trashed.
  - The admin box marks unpublished partners.
- **Alternative: published works only.**
  - Simpler to explain.
  - The author must remember to link after publishing, and unpublishing or Trashing a work
    would have to delete its link, which is a surprising side effect.

**T3. How are translations linked for search engines?**
- **Recommended: visible links only in V1,** plus schema.org `workTranslation` and
  `translationOfWork` in JSON-LD.
  - `hreflang` stays reserved for the interface language of the same page, its current
    meaning.
  - The cost is that search engines don't treat the two works as language alternates.
- **Alternative: also `hreflang` between the works.**
  - It may help search engines show the right language.
  - It mixes two meanings: the `/ne` and `/en` interface versions of each work already use
    `hreflang`. It also needs care with protected partners (landing page only). Revisit in
    Phase 8 SEO review if wanted.

**T4. What wording do the reading pages use?** (provisional until the Nepali wording review)
- **Recommended:**
  - "Also in English: *Title*" / "अङ्ग्रेजीमा पनि: *शीर्षक*";
  - "Also in Nepali" / "नेपालीमा पनि";
  - "Translated from the Nepali: *Title*" / "नेपालीबाट अनुवादित: *शीर्षक*".
- **Alternative: a neutral "Read in English" / "अङ्ग्रेजीमा पढ्नुहोस्".** Shorter, but it doesn't
  say which work is the original.
- **Either way:** the strings are added to `messages/{en,ne}.json` and to the review sheet
  (OI-08), and the owner can change them without code.

Scope, risks and rollback of the combined migration: `docs/plans/migration-16-scope.md`.
