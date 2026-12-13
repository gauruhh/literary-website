# Security review: migration 16, figures (FR-07) and translation links (FR-19)

Date: 2026-12-13. Reviewer: Claude (self-review; the owner reviews before applying).
File: `supabase/migrations/20261213180000_figures_translations.sql`, SHA-256 `a7265eb6a0ece023a08159e6bfde1e30514efebec2658213bfa17c0b407dd23e`.
Plans: `docs/plans/fr-07-image-with-caption.md`, `docs/plans/fr-19-translation-links.md`,
`docs/plans/migration-16-scope.md`. Owner decisions: F1 to F4 and T1 to T4 (2026-12-13).

## 1. Summary

Migration 16 adds:
- two columns (`published_media_ids` on `works` and `work_sections`), with GIN indexes;
- five private functions:
  - `figure_media_ids`;
  - `work_figure_media`;
  - `link_translation_apply`;
  - `unlink_translation_apply`;
  - `clear_translation_links`;
- three invoker wrappers: `public.work_figure_media`, `public.link_translation` and
  `public.unlink_translation`;
- one trigger;
- replacements for three existing functions:
  - `publish_work_apply` and `publish_section_apply`: the same bodies, plus the figure check;
  - `is_media_public`: the migration 14 rules, plus two figure clauses.

It adds no table, no extension and no policy. It adds no grant on a table, and anon gains
execute on exactly one new function (`work_figure_media`, allow-listed in the schema guard).
Existing rows keep their content: the new columns default to empty arrays.

**Verdict:** suitable for the owner to apply, with the conditions in section 6 and no open
blocking finding.
- FR-07 and FR-19 can coexist in one migration (decision F4). The halves touch different
  functions; their only shared object is `works`, where each half adds or uses a different
  column. Each half has its own pgTAP file.
- Each half can be undone by a corrective migration without touching the other (section 7).

## 2. Decisions checked

| Decision | Where enforced | Evidence |
|---|---|---|
| F1 meaningful alt text, or decorative with empty alt | `figure_media_ids` at publication; the editor panel; the preview | pgTAP 140: missing alt, decorative with alt; E2E "decorative images…" |
| F2 optional caption, safe inline formatting | document model (zod), editor schema (equality test), renderer (`isSafeHref`) | unit tests: model, render |
| F3 +10 s per figure | `reading-time.ts` | unit test |
| F4 combined migration | this review; separate pgTAP files 140 and 150 | database.yml run 49104508910 |
| Secure media: originals never served | `is_media_public` keeps `role <> 'original'`; the renderer only uses copies | pgTAP 140 "never the original"; E2E original → 404 |
| Revocation | every serve re-checks `is_media_public` (unpublish, Trash, key change, revoked grant) | pgTAP 140; E2E unpublish → 404 |
| Protected works | figure copies need `can_read_work` (a current grant) | pgTAP 140: without a grant, with one, after a key change |
| T1 one original, manually linked | `link_translation_apply` | pgTAP 150 |
| T2 drafts linkable; links survive Trash; no new link to Trash | the same; the purge trigger | pgTAP 150; E2E |
| T3 visible links and JSON-LD; `hreflang` unchanged | `TranslationLinks`, `translationLd` | unit tests; E2E: no `hreflang` alternate points at the partner |
| T4 provisional wording | `messages/*.json`; `docs/i18n/ne-ui-review.md` regenerated | (owner's Nepali and artistic reviews) |
| No automatic translation | nothing calls any service; links are made only by hand | code review |

## 3. Every path to a figure's image

1. **Reading pages** (`/works/...`, `/account/read/...`): `work_figure_media` returns derived
   copies only where `is_media_public` allows it for the caller. Public pages use it cached as
   anon. Protected pages use it per request with the reader's session and never cache it.
2. **The media route** (`/media/<id>`): unchanged. Every request checks the media row under RLS
   (`is_media_public`) and then reads Storage with the same rights.
3. **Storage directly** (publishable key): the storage policy calls `is_media_public` too.
4. **Admin**: the editor, picker and preview load copies through the media route as the aal2
   administrator (RLS allows the administrator unpublished copies, as before). Originals are
   downloaded only by `/admin/media/<id>/original`, which is unchanged.
5. **Export**: originals go only to the aal2 administrator ("Export with media files"), each
   checked against its SHA-256 (unchanged mechanism; figure images now included).

A figure's image becomes servable only through `published_media_ids`, which only the two
publish functions write, after the figure check. A draft's figures are never servable to
visitors: pgTAP 140 checks this before publication and again after a draft-only change.

## 4. Findings

- **F1 (resolved by owner decision, 2026-12-14): image-only works.** A valid image alone is
  a complete work or chapter; neither a caption nor prose is required.
  - Both publish functions now check every figure first. An empty or invalid image reference
    is refused with its own message and never counts as content.
  - A document counts as blank, and is refused with "There is no text to publish", only when
    it has no text, no valid figure and (for a work) no chapter.
  - Everything else is unchanged: alt text for informative images, the media checks, the
    title, publication rights (aal2), protected-work access and revocation.
  - pgTAP 140 adds 12 tests for image-only works and chapters: valid, decorative, empty
    reference, invalid reference, another work's image, missing alt text, an empty document,
    an empty chapter, and the original never served.
- **F2 (accepted, documented): media deletion.** No foreign key ties a figure in a draft or
  revision to its image. That is deliberate: a revision must stay restorable even if a file
  is gone, and it then renders its caption only. These references can still not be removed
  unintentionally:
  - the application has no media-deletion action;
  - `media.work_id` cannot be changed through the API (no column privilege);
  - shared images are never deleted by a purge;
  - purging a work deletes its own media together with its revisions, after the typed
    confirmation.

  Residual case:
  - The aal2 administrator could still delete a media row deliberately through the Data API
    (a pre-existing policy).
  - An image of work B pasted into work A's draft disappears if B is purged; A's publication
    then refuses it anyway ("not an image of this work").
  - Recommendation after V1: a guard that refuses deleting an image still listed in another
    work's `published_media_ids`.
- **F3 (accepted): the new anon function.** `work_figure_media` reveals nothing new:
  - it returns ids of copies the caller may already load, and their original's id, which is
    already in the published text;
  - an unpublished, trashed or protected-without-grant work returns nothing;
  - asking for a chapter under the wrong work returns nothing (pgTAP 140).

  It is invoker, allow-listed in `010_schema_guards`, and tested.

  **Against OI-22 and SR-04 (owner question, 2026-12-14):**
  - OI-22 made `media.original_id`, `private_path`, `filename`, `sha256` and `work_id`
    unreadable through the Data API. This function does not widen that grant.
  - It returns an original's id only paired with copies the caller may already load. That
    original's id is already readable by visitors in the same work's `published_doc`, where it
    is the figure's `mediaId`. Covers and PDFs expose their original ids in the same way, in
    `cover_media_id` and `pdf_media_id` (pre-existing, migration 12).
  - It never returns a path, a file name, a checksum or an original row.
  - An original's id alone gives no access. The media route, the `media` policy and the storage
    policy all refuse `role = 'original'`, and the bucket is private.
  - The storage path `originals/<id>.<ext>` is predictable from the id. Protection never relied
    on keeping it secret: it relies on the private bucket and its policy.
  - Hosted evidence (dev project, before migration 16, plain visitor requests with the
    publishable key):
    - `media` rows with role original: none returned;
    - selecting `private_path`: refused (42501);
    - downloading an original, its public URL and a signed URL: HTTP 400 each;
    - listing `originals/`: empty.
  - The post-migration check repeats these after applying.
  - Verdict: compliant with SR-04, FR-27 and OI-22's intent. No original file, path, file name
    or checksum is exposed.
- **F4 (accepted): translation links reveal only listed metadata.**
  - Readers learn partners only from `catalogue_works()`, so they see titles and addresses of
    published, non-Trashed works, never text.
  - A protected partner's link leads to its landing page.
  - Audit entries hold ids only.
  - The error messages shown to the administrator are fixed strings (allow-listed in
    `src/features/translations/errors.ts`). No raw database message reaches the page.
- **F5 (accepted): concurrency.** `link_translation_apply` locks both rows in id order before
  checking. `unlink_translation_apply` re-reads under the lock and refuses with `PT409` if the
  link changed meanwhile.
- **F6 (accepted): the editor's figure view.**
  - Alt text is set as a DOM property and captions are ProseMirror text, so no HTML is ever
    injected.
  - A pasted figure can name any media id. It shows nothing unless that id is in the work's
    image list, and publication refuses anything but the work's own or shared images.
- **F7 (accepted): caching.**
  - Public figure copies and translation partners are cached under the work's tags. Publish,
    unpublish, Trash, linking and unlinking expire those tags.
  - Even a stale page cannot load a copy: the media route re-checks on every request.
  - OI-42 is unaffected: work pages stay `no-store`.
- **F8 (note): deployment order.** The migration must be applied **before** the application is
  merged:
  - The current application on `develop` works unchanged with migration 16 applied: documents
    without figures pass the new check, and it ignores the new columns.
  - The new application without the migration would save figures that publishing does not
    record: images would never show, and the translation box would fail.

## 5. Verification record

| Check | Result |
|---|---|
| pgTAP on CI's local stack | Database run 49104508910: 16 files, **926 tests, all pass** (including 140 figures, 150 translations and the updated 010 schema guards); db lint clean; generated types committed unchanged |
| Image-only change (2026-12-14) | The file changed after these runs: both publish functions check figures before the blank test. Re-verified on the final file: Database 49134852224 ✅ (938 pgTAP tests, lint, types); Admin auth Chromium and WebKit 168 passed, Firefox only finding 7 (details in the runbook) |
| Earlier suites unchanged | 000–130 pass in the same run |
| Unit tests | 49 files, 475 tests pass locally (model, renderer, export, reading time, catalogue, refusals, translation errors, JSON-LD) |
| E2E | `e2e-auth/figures-translations.spec.ts`, Admin auth 49108279702: Chromium + WebKit 168 passed, 0 failed (all seven FR-07/FR-19 journeys). The first run (49106569808) failed one FR-19 test because of a defect in the test itself: a browser-side closure used a Node variable. It was fixed by passing the value in; the application was not changed. Firefox: the known finding 7 only |
| Dev project, read-only (2026-12-13) | 16 migrations, last `20261213120000`; works 11, chapters 4, media 30; **0** works with a translation link; **0** published texts and **0** drafts containing a figure node (node types only were queried, never text); no column or function with the new names |

## 6. Conditions for applying

1. A pre-migration **Backup** (manual, with originals), then the application by the owner
   (`docs/runbooks/apply-migration-16.md`), then a post-migration Backup.
2. Merge the application only after the hosted verification.
3. Hosted figure checks (image upload and publication on the dev project) need the owner's
   separate approval (CLAUDE.md: hosted upload tests). Until then, figures are verified on
   CI's local stack only.

## 7. Rollback

In order of preference. Restoring the database is not the routine rollback.
1. **Application rollback:** revert the PR. Migration 16 stays, and the earlier application
   works with it (F8).
2. **Corrective migration 16a**, written, reviewed and tested like any migration:
   - restore the previous bodies of `publish_work_apply`, `publish_section_apply` (migration
     11) and `is_media_public` (migration 14);
   - drop the new functions and the trigger;
   - optionally clear `translation_group`, and drop `published_media_ids` (recomputable: it is
     derived from `published_doc`).

   Either half can be reverted alone.
3. **Restore the pre-migration Backup** only if data was damaged and a corrective migration
   cannot repair it (`docs/runbooks/backup-restore.md`).

## 8. For the owner

- The Nepali wording "{lang}मा पनि:" and "{lang}बाट अनुवाद:" is provisional (T4).
