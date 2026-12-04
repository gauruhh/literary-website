# M5 migration 10: security review, media access architecture, amendments (2026-12-04)

Status: **review complete; amendments proposed, not written.** Migration 10 (10a/10b) is not
applied. Nothing in this document changes the database. Fabricated fixtures only.

**Method.**
1. The built-in `/security-review` was run on the migration 10 commits (`950d1dc..HEAD`). Its automatic diff came back empty, because `develop` has no base branch to compare against. The review was therefore given the commit range explicitly.
2. The review worked read-only: it changed no files, ran no tests and touched no database.
3. Every claim below was then checked against the source by hand, including the grants, policies and trigger bodies quoted.

**Definitions.**
- A **confirmed defect** is verified in the code.
- An **architectural limitation** is a property of the chosen design.
- A **future implementation requirement** is a rule the upload, importer or reader code must follow.

File abbreviations: `10b` = `supabase/migrations/20261204120100_media_manga.sql`,
`M4` = `20261203130000_publishing_workflow.sql`, `content` = `20261202120200_content.sql`,
`storage` = `20261202120600_storage.sql`.

## 1. Summary

- **High:** none.
- **Anonymous visitors and readers:** no exploitable vulnerability found. The following checked out:
  - every new function pins `search_path = ''`;
  - every new public function is SECURITY INVOKER and starts with `require_admin_aal2()`, with revoke-then-grant to `authenticated` (`10b:942-955`);
  - the private definer helpers re-check aal2, and the trigger helpers are revoked from all API roles;
  - OI-22 column privileges (`10b:430-433`) also hold for RETURNING, filters and error details;
  - the `work_parts` RLS is correct;
  - the storage avatar rules are unchanged, and anon still has no `storage.objects` policy;
  - `private.audit` is still closed to every API role, so no one can fabricate move entries.
- **Workflow controls:** the problems are about the administrator, or code running in the administrator's session, getting round controlled functions. You asked that these not be bypassable, so they are rated Medium here, although in a classic threat model they would be Low.

## 2. Findings

| # | Severity | Type | Where | Finding |
|---|---|---|---|---|
| F1 | Medium | Confirmed defect | `10b:197-198`, `content:283-285` (admin UPDATE on `work_sections`), `M4:758-764` (`private.audit_work_sections`) | A direct `PATCH /rest/v1/work_sections` setting `published_manga_doc` replaces the live published pages with no import confirmation, no version check, no `publish` revision and **no audit entry** (that trigger audits `published_doc` only). A legitimate republish of an already published manga chapter is not audited either |
| F2 | Medium | Confirmed defect | `10b:192-220` (`private.manga_draft_confirmation_reset`, BEFORE UPDATE only), `content:345-347` (drafts: admin `for all`) | The import confirmation columns can be written directly, by UPDATE or on **INSERT** (the reset trigger does not run on insert). The fingerprint (`private.manga_doc_sha256`, `10b:183-188`) can be computed by anyone, so a matching fingerprint proves the content is the same, not that a review happened. Nothing records who confirmed or when |
| F3 | Medium | Confirmed defect | `10b:21-25` (columns), `10b:87-119` (`private.media_check_original`), `10b:256-287, 329-332`, `10b:345-346` (`private.media_before_delete` early return) | `media.work_id`, `original_id`, `role`, `kind`, `private_path` and `sha256` can be updated after insert. The reference checks run only when the *referencing* column changes. Moving an original to another work therefore leaves cross-work covers and page references in place. Permanently deleting the new owner then deletes media the old work still uses: the early return skips the in-use check, and the cover becomes null |
| F4 | Medium | Confirmed defect (schema), leak depends on importer | `10b:625-627` (`publish_section` copies `manga_doc` verbatim) | `published_manga_doc` is readable by anon for public chapters, through the table grant on `work_sections`. Whatever the importer puts in `manga_doc.import` (warnings, source file names, snippets) would become public. That would undo the OI-22 hiding of `filename`/`private_path` |
| F5 | Medium | Architectural limitation | `storage:17` (public bucket), `10b:81-84` | Files in `media-public` stay downloadable by anyone holding the hashed URL after unpublishing, until the server deletes them, and from CDN or browser caches after that. **See section 3, which replaces this design** |
| F6 | Low | Confirmed defect | `M4` `public.restore_section_revision` (copies `title`, `doc` only); `M4` `public.save_section_draft` (no work-kind check) | On a manga chapter, restore copies the empty text placeholder, reports `restored` and bumps the version, but leaves the pages unchanged. Its `before_restore` revision does not keep `manga_doc`. Text saves are accepted for manga chapters. Nothing becomes public (the confirmation goes stale), but restoration does not work (section 5) |
| F7 | Low | Confirmed defect | `10b:199-200` (`work_revisions.manga_doc`, no reference trigger), `10b:355-356` | Revision page lists are never checked against the chapter's work. A hand-inserted revision listing any media id blocks that media from ever being deleted, including another work's |
| F8 | Low | Confirmed defect | `content` table grants; `10b:331-332` (`work_sections_check_refs` checks `published_manga_doc` only) | `work_sections.work_id` can be updated. Moving a chapter to another work does not re-check its **draft** page references, which stay pointing at the old work's media |
| F9 | Low | Architectural limitation (documented) | `content` grants on `work_sections`, `collection_items` | Direct `position` updates bypass the audited move functions (OI-30 limitation) |
| F10 | Low | Confirmed gap | `10b:491-541` (`public.save_manga_draft`) | A whole-document save can reorder pages without a `manga.page_moved` entry. The effect stays in the draft: the version bumps and the confirmation is withdrawn |
| F11 | Low | Limitation (admin or server-bug path) | `10b:996-1008` (storage update policy), `10b:958-965` | Bucket MIME lists are checked at upload only. A storage **move or copy** of `originals/<uuid>.html` to a valid public name would serve HTML from the public storage origin |
| R1 | Requirement | Future implementation | importer | The server builds `manga_doc.media` from the pages and never trusts a client-supplied list. The database checks only that list (`10b:152-178, 290-303`) |
| R2 | Requirement | Future implementation | admin UI | HTML and SVG originals are only ever downloaded (`Content-Disposition: attachment`) or shown in the sandboxed viewer (D4), never opened from a signed URL in a tab or iframe |
| R3 | Requirement | Future implementation | publishing | Publishing must refuse pages whose media has no servable copy, and media rows referenced by a published edition should not change in place (re-import makes new rows) |
| R4 | Requirement | Verification before apply | hosted API settings | Confirm the hosted Data API exposes only `public` and `graphql_public`, so the private definer helpers stay unreachable. Confirm whether GraphQL is enabled and what it exposes (config shows the local setting only; not checked on hosted here) |

None of these affects existing works: every new column and table is empty, and the M4 functions behave as before for poems, stories and essays.

## 3. Media access architecture (item A)

### Options compared

| | A1 Private storage, publication-aware access (recommended) | A2 Short-lived signed URLs | A3 Public derivatives with deletion |
|---|---|---|---|
| Who can fetch after unpublishing | Nobody new: the next request is refused at once | Anyone holding an issued URL until it expires (cannot be revoked) | Anyone with the URL until deletion succeeds, then CDN and browser caches |
| Revocation | Immediate at storage. Our own cache is purged with the page's tag, and readers' browsers keep a copy at most `max-age` | Bounded by the URL lifetime | Depends on a deletion job, retries and the CDN TTL |
| Cacheable public pages | Yes: stable URLs (`/media/<id>`) in cached HTML | No: URLs expire, so cached pages break or must be built per request | Yes |
| Service-role key needed | **No** (storage RLS, below) | No (anon can sign only what RLS allows) | No |
| Failure mode | Fails closed | Fails open until expiry | Fails open (a missed deletion leaves a file public indefinitely) |
| PDF reading (react-pdf, range requests) | Works through the route with `Range` | Works; long reads may outlive the URL | Works |
| Manga performance | One stable URL per page, cached by our host with `ETag`. Hashed content names allow 304s | URLs renewed per view | Best (plain CDN) |
| Free-plan cost | Downloads go through our host (bandwidth and function time) and Supabase egress | Supabase egress only | Supabase egress, CDN |

### Recommendation: A1 (publication-aware private storage)

1. **No work media in `media-public`.** Processed copies (image widths, PDF copy, page JSON) stay in `media-private` beside their originals. The public bucket is no longer used for work media. Its write policy would be limited to site assets, or it would be emptied and left unused (decision D-A2).
2. **Storage RLS decides readability per request.** A new storage select policy lets `anon` and `authenticated` read an object in `media-private` only when:
   - it is a **derived** file (`variants/…` or `pages/…`, never `originals/…`); and
   - its media row is public (`private.is_media_public`, already evaluated live).

   Publishing, unpublishing, Trash and restore change readability on the next request, with no file operation that could fail.
3. **Readers fetch through one app route**, `/media/<media id>`.
   - It downloads with the **publishable key** (no service role, CLAUDE.md rule 3) and streams the bytes.
   - It supports `Range` requests for PDFs.
   - It sets `Content-Type` from the media row, `X-Content-Type-Options: nosniff` and `Content-Disposition: inline`.
   - It sets `Cache-Control: public, max-age=300` and caches on our side under the work's cache tag.
   - Existing publishing actions already call `updateTag`, so unpublishing purges our own cache at once.
   - **Residual window:** a reader's browser may reuse a copy for up to 5 minutes. A copy a reader has already saved can never be recalled, under any architecture.
4. **Originals are never readable by anyone but the aal2 admin** (unchanged).

How each event behaves:

| Event | Effect |
|---|---|
| Publish | The chapter becomes public, so its listed media pass `is_media_public`, so the route and storage serve them. No copying |
| Unpublish / Trash / schedule removed | The next request is refused by storage RLS. The page and media cache entries are purged by tag. Browsers may keep a copy for at most `max-age` |
| Restore | Comes back as a draft, so media stay unreadable until republished (tested today for metadata) |
| Replacement (re-import) | New content-hashed files and new media rows. The old rows stop being public when the published edition no longer lists them, and old cache entries die with the tag purge |
| Permanent deletion | Rows go with the work; objects are deleted by the server afterwards. **A failed deletion exposes nothing** (the object is private and its row is gone), so retries and a reconciliation report of orphaned objects become housekeeping, not a privacy control |
| Cached copies | Our cache is purged by tag; the CDN or edge in front of the route obeys `max-age=300`; nothing is cached immutably |

**Costs and risks to accept.**
- Every media request passes through our host. On a free plan this uses function time and bandwidth there, plus Supabase egress.
- No hosting platform is chosen yet (deployment needs separate approval), so the limits have to be checked when one is chosen.
- To verify before implementation:
  - whether Supabase serves authenticated object downloads through its CDN;
  - the exact limits of the chosen host.

**PDFs.** `pdf_download_allowed = false` can hide the download button only. Anything a browser can render, a determined reader can save. This is true of every option, and is stated in the reader UI plan.

## 4. Direct API updates (item B)

**Principle.** Protected columns are written only by controlled functions. Every other path is refused by **column privileges**: `revoke update (…)`, and insert column lists, for `authenticated`.

Where a controlled function needs to write such a column, the write moves into a private SECURITY DEFINER helper that re-checks aal2. This is the pattern you approved for the moves. The public functions stay invokers, so the schema guard is unchanged.

**Recovery.** The owner (SQL editor, `postgres`) and `service_role` keep full privileges for emergencies; these are not reachable from reader routes.

| Tier | Columns | Controlled by |
|---|---|---|
| 1, in a 10b amendment (new M5 columns, low risk) | `work_section_drafts.import_confirmed_version/_sha256/_warnings_acknowledged` (insert and update) | `confirm_manga_import` via a private helper |
| | `work_sections.published_manga_doc` | `publish_section` (manga branch) via a private helper; audited as `section.republished` |
| | `media.work_id, original_id, role, kind, private_path, sha256` | Immutable after insert (BEFORE UPDATE trigger) |
| | `work_sections.work_id` | Immutable after insert (no function moves chapters between works) |
| 2, a separate later migration (existing M4 columns) | `work_sections.position, status, published_doc, published_at, deleted_at`; `collection_items.position`; `works` snapshot and status columns | Existing M4 functions, rewritten to call private helpers |

Tier 2 touches every M4 publishing function and the M4 end-to-end tests, so it needs its own approval and its own regression run. Until then, F9 stays a documented limitation.

**Proving that a review happened (F2).** The amendment would also:
- record `import_confirmed_by` (`auth.uid()`) and `import_confirmed_at`;
- write an audit entry, `manga.import_confirmed`, with the version and fingerprint.

The server action may call `confirm_manga_import` only from the review screen, passing the draft version that screen displayed.

**Limitation.** The database can prove who confirmed which exact content, and when. It cannot prove that a person looked at it.

## 5. Manga revision restoration (item C)

**Is the schema enough?** Mostly.
- `work_revisions.manga_doc` stores the pages, and the media they reference cannot be deleted while a revision lists them (`private.media_before_delete`).
- **Gap:** the text `doc` column is `not null`, so manga revisions carry an empty placeholder text. Proposed: allow `doc` to be null for manga revisions, with a check that exactly one of `doc` and `manga_doc` is present.

**Acceptance criteria**, to be added to the M5 plan and ROADMAP:
1. Restoring a manga revision copies its title and `manga_doc` into the **draft** only.
2. The published edition is not changed.
3. A stale `expected_version` returns `conflict` and writes nothing.
4. The current draft is first kept as a `before_restore` revision, **with** its `manga_doc`.
5. The draft version increases, and the import confirmation is withdrawn (by the existing trigger), so republishing needs a fresh confirmation.
6. Restored page references are re-checked against the chapter's work (existing draft trigger). A revision whose media no longer exists or belongs elsewhere is refused (`23514`), never partially restored.
7. Text saves and text restores are refused for manga chapters (fixes F6).
8. All of this is restricted to the aal2 admin; tests cover readers, aal1 and anon.

## 6. Proposed migration amendments (for separate approval; not written)

These would go into 10b, which is not yet applied, so they need no extra migration.

| # | Amendment | Fixes |
|---|---|---|
| AM1 | Storage select policy for derived objects of public media; stop using `media-public` for work media (`public_path` replaced by a `published` test on the object) | F5, F11 |
| AM2 | Column privileges and private helpers for import confirmation; `import_confirmed_by/at`; `manga.import_confirmed` audit; reset also on insert | F2 |
| AM3 | `published_manga_doc` written only by the publish helper; `audit_work_sections` also audits `published_manga_doc` changes | F1 |
| AM4 | Publish strips `import` from the published copy (`manga_doc - 'import'`). The fingerprint stays on the draft | F4 |
| AM5 | Immutable media identity columns and `work_sections.work_id` | F3, F8 |
| AM6 | Reference trigger on `work_revisions.manga_doc` | F7 |
| AM7 | Manga restore (section 5); kind checks in `save_section_draft` and `restore_section_revision`; nullable `doc` for manga revisions | F6, C |
| AM8 | `save_manga_draft` writes `manga.pages_reordered` when the page order changes | F10 |
| AM9 | Guard at the top of 10b: stop with an error unless `media`, `manga_pages` and the media buckets are empty | Migration safety |

Each amendment would come with positive and negative pgTAP tests.

## 7. Migration recovery (item E)

**Latest encrypted backup.** The latest database backup is scheduled run **47198219835** (2026-12-03 20:39 UTC; all steps succeeded, including "No plaintext left behind"). Its artifact `db-backup-20261203T203920Z.tar.gz.age` (127 KB) is kept until 2027-01-02.

The hosted database **changed after that backup**: the last audit entry is 2026-12-04 01:32 UTC, from the M4 live check. So a fresh backup run (manual dispatch) must succeed **immediately before** applying 10a.

There is no originals backup to take, because the media buckets are empty.

**Not proven:**
- The only verification of a backup's contents is the owner's local check of run 47082795361 and the fabricated-data drill in CI.
- **Restoring a hosted database has not been proven (option B is still outstanding).**

**If 10a succeeds and 10b fails** (`db push` applies each file in its own transaction):
1. Stop. Do not retry or edit anything. Send Claude the error.
2. Claude then verifies read-only that:
   - `list_migrations` shows `20261204120000_media_enums` and not `…120100`;
   - `manga_pages` still exists;
   - `work_parts` and the new media columns do not exist;
   - the advisors report no new findings.
3. The application is unaffected, since nothing uses the new enum values.
4. Claude fixes 10b (it is not recorded in the history, so the same file is corrected), reruns the full CI, and asks for approval again.
5. The owner then pushes again; only 10b is listed in the dry run.
6. 10a is never edited or reverted: enum values cannot be dropped, and they are harmless.

**If 10b succeeds but something is wrong afterwards:**
- Fix forward with a new migration.
- Restoring from backup is the last resort, and is unproven until option B succeeds.

## 8. Decisions requested

1. **Approve A1** as the media access architecture, which replaces public derivatives for work media. Decide what happens to `media-public`:
   - restrict it to site assets; or
   - leave it empty and unused.
2. **Approve Tier 1** of section 4 inside 10b, and decide whether Tier 2 should be scheduled (when, and as a separate migration).
3. **Approve amendments AM1–AM9** to be written into 10b with tests, then the full CI, then another checkpoint. Applying them remains a separate approval.
