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

## 9. Amendments implemented (checkpoint 2026-12-04)

Owner decisions (2026-12-04):
- A1 approved; `media-public` stays empty and unused in M5.
- Tier 1 approved in 10b.
- Tier 2 scheduled for M6 (tracked as **OI-33** in ROADMAP).
- AM1–AM9 approved for preparation and testing.
- Nullable `doc` approved for manga-only revisions.
- **10a/10b are still not applied to hosted Supabase.**

Both files were unapplied, so the amendments were written into 10b itself (10a is unchanged). Commits: 7324e50, 0ff6dc8, a783e95, 2dd43fe (migration and tests), 78948bd (generated types).

### 9.1 Amendments and affected functions (10b section numbers)

| ID | What 10b now does | Functions, triggers, policies, grants |
|---|---|---|
| AM1 | `media.public_path` dropped. Every file lives in `media-private`: `originals/<id>.<ext>` for originals, `derived/<id>.<ext>` for everything derived. A media row is servable only if it is **derived** (never an original) and something public uses it now. A stored object is readable by `anon`/`authenticated` only if it is under `derived/`, its row is servable, and its stored `mimetype` equals the row's `mime`. No API role can write to `media-public`. The `media.published`/`unpublished` events are gone | §1 `private.media_ext`, `media_private_path_shape`; §5 `private.is_media_public`, policy `media: servable files in use, or admin`; §11 `private.is_media_object_name`, `private.is_media_object_public`, policies `storage: servable media, admin media, own avatar` (select, replaces `storage: admin reads media`), insert/update policies restricted to `media-private` |
| AM2 | Confirmation columns `import_confirmed_by`, `import_confirmed_at` added. All confirmation columns are writable only by the helper, which records actor, time, version and SHA-256 and writes `manga.import_confirmed` (work id, version, sha256, warning count). The reset trigger also runs **on insert** | §3 `private.manga_draft_confirmation_reset` (BEFORE INSERT OR UPDATE); §5a draft column grants; §7 `private.confirm_manga_import_apply` (definer), `public.confirm_manga_import` (invoker wrapper) |
| AM3 | `published_manga_doc` is written only by the publish helper. A new published edition is audited as `section.republished` | §5a `work_sections` column grants; §7 `private.publish_manga_section`, `public.publish_section` (dispatches manga/illustrated); §12 `private.audit_work_sections` (recreated) |
| AM4 | The published edition is the confirmed draft minus `import`. Publishing also refuses originals and files without a stored object of the row's type (R3) | §7 `private.publish_manga_section` |
| AM5 | Media identity (`work_id, original_id, role, kind, private_path, sha256, mime, bytes`), `work_sections.work_id`, `work_parts.work_id`, `work_section_drafts.section_id` and the published edition have no update right for `authenticated`. Alt texts, file name, dimensions, pages and variants stay editable | §5a column grants; `work_parts` grants in §5 |
| AM6 | Revision page lists are reference-checked against the revision's work | §4 `private.check_manga_refs` (now also `work_revisions`), trigger `work_revisions_check_refs` |
| AM7 | `work_revisions.doc` nullable, with `work_revisions_content` (text or pages). Manga restore. A kind guard keeps text out of manga drafts and pages out of text drafts, which also makes the migration 9 text functions fail atomically on manga chapters | §3 `private.draft_kind_guard`; §7 `public.save_manga_draft` (pages-only revisions), `public.restore_section_revision` (recreated) |
| AM8 | Any change to the relative order of the pages that stay in a draft writes `manga.pages_reordered` (work id, new version), whatever made it. A single page move writes only its own `manga.page_moved` | §12 `private.audit_manga_page_order`; §8 `private.move_manga_page_audited` sets the transaction-local flag `literary.manga_page_move` |
| AM9 | The migration stops (`55000`) unless `media`, `manga_pages` and both media buckets are empty | §0 `private.assert_media_empty()` (media and storage) plus a one-time `DO` block for `manga_pages` |

Restore criteria (owner item 5), as implemented:
- it changes only the private draft;
- the published edition is untouched (tested);
- it is version-checked (a conflict writes nothing);
- the previous pages are kept as `before_restore` with `doc` null;
- the confirmation is withdrawn (reset trigger);
- references are re-checked (reference trigger);
- an invalid restore fails atomically (text revision into a manga chapter, or a pages-only revision into a text chapter: `22023`, version unchanged, no revision written).

### 9.2 Resolution of every finding

| ID | Status | Resolved by | Evidence (pgTAP 080 unless noted) |
|---|---|---|---|
| F1 | **Resolved** | AM3 | Direct insert and update of `published_manga_doc` refused (42501); republication audited (`section.republished` = 1) |
| F2 | **Resolved** | AM2 | Direct update and insert refused (42501); an owner-inserted draft still starts unconfirmed; actor, time, version, fingerprint and audit entry asserted |
| F3 | **Resolved** | AM5 | Updates of `work_id`, `role`, `private_path`, `sha256`/`mime`, `original_id` refused (42501); alt text still editable |
| F4 | **Resolved** | AM4 | Published edition = draft minus `import`; anon reads no `import` key |
| F5 | **Resolved by architecture change** | AM1 (A1) | No public copies. Storage readability follows publication on each request (before publish, after publish, draft replacement, republish, unpublish, Trash) |
| F6 | **Resolved** | AM7 | Text save into a manga chapter refused (22023, version unchanged); direct writes in both directions refused; manga restore tests |
| F7 | **Resolved** | AM6 | Revision listing another work's media refused (23514) |
| F8 | **Resolved** | AM5 | Moving a chapter, part or draft to another work/chapter refused (42501) |
| F9 | **Accepted limitation, tracked** | OI-33 (M6) | Direct `position` updates by the admin are still possible and not move-audited |
| F10 | **Resolved** | AM8 | A reordering save writes `manga.pages_reordered`; page moves, restores and additions do not double-count |
| F11 | **Resolved for serving; upload type remains a server duty** | AM1 + R3 | An object whose stored type is not the row's type is never readable, even when the row is servable (tested with HTML type under a derived name); publishing refuses such pages; nothing can be written to `media-public`; HTML/SVG names under `derived/` are refused |
| R1 | **Open: importer (M5, later checkpoint)** | Importer implementation | The database checks only the `media` list (ownership, existence). Required test: an integration test that the server builds `media` from the pages and ignores a client-supplied list |
| R2 | **Open: admin UI (M5, later checkpoint)** | Media route / admin viewer | HTML/SVG originals are never servable to readers (role rule, tested). Admin downloads must use `Content-Disposition: attachment` or the sandboxed viewer. Required tests in 9.5 |
| R3 | **Resolved in the database** | AM4 | Publishing refuses originals and files without a matching stored object (two tests). Re-import makes new rows (identity columns immutable, AM5) |
| R4 | **Open: verification before apply** | Pre-apply checklist 9.7 | Hosted API schemas and GraphQL not yet checked (read-only MCP cannot read API settings) |

### 9.3 Focused security re-review of the amended 10b

What was checked:
- every new or recreated function (definer/invoker, `search_path`, aal2 re-check, grants);
- the new storage policies against the originals (the admin and avatar clauses are copied exactly; for `anon` the avatar clause can never be true);
- every M4 write against the new column grants (all of them are still granted);
- the trigger order on `work_section_drafts` (alphabetical: refs, confirmation reset, kind guard);
- how failures roll back.

New observations:

| ID | Severity | Observation | Handling |
|---|---|---|---|
| N1 | Low | Direct Storage API downloads of servable files carry the object's own `Cache-Control`, which Supabase sets at upload (default one hour). A browser that fetched a file directly could reuse it for that long after unpublication | The upload code (M5 pipeline) must set `cacheControl` to `no-cache` (or `0`) for every media object. Integration test in 9.5. Whether Supabase's CDN caches authenticated object downloads on the free plan is **unverified**; to check when the route is built |
| N2 | Low | The database sees the type recorded at upload (from the client's `Content-Type`), not the bytes. A compromised aal2 session could upload HTML bytes labelled `image/webp` under a derived name and attach it to published pages | The server validates magic bytes before recording a row (design §7). The media route sets the type from the row and `X-Content-Type-Options: nosniff`; whether direct Storage downloads send `nosniff` is **unverified**. Same trust level as the admin session itself |
| N3 | Info | The `manga_pages` part of AM9 is a one-time `DO` block. It cannot be pgTAP-tested after the table is dropped, and the linter (plpgsql_check) rejects a function that names a dropped table | Reviewed by reading. Pre-apply check: a read-only count of `manga_pages` (0 at the last check) |
| N4 | Info | `media-public` is still a public bucket. It is empty and no API role can write to it, but anything the owner or `service_role` put there would be public by URL | No action in M5 (owner: keep it empty and unused). Making it private later needs a migration and a 050 change; proposed for M6 |
| N5 | Info | The storage select policy calls `private.is_media_object_public` for each candidate row. That is fine at this scale, but listing a large bucket as `anon` scans it | To measure when the media route is built (owner: evaluate performance during implementation) |
| N6 | Info (Tier 2) | The admin can still flip `work_sections.status` directly. That would re-expose the last published edition, which itself went through confirmation, R3 and audit, and the flip is audited as `section.status` | Not an M5 blocker (OI-33 analysis) |

No new Medium or High finding.

### 9.4 Browser, CDN and cache behaviour (owner item 1)

**Five-minute browser cache versus revalidation.** `Cache-Control: public, max-age=300`, as first proposed, would let shared caches (a CDN or proxy in front of the host) serve a file for up to five minutes after it was unpublished, without any publication check. That breaks the owner's rule. **Recommendation:**
- The `/media/<id>` route answers with `Cache-Control: private, no-cache` and a strong `ETag` (the file's SHA-256).
- `private` forbids shared caches from storing the response.
- `no-cache` makes the browser ask again before every reuse. The route re-checks publication through RLS, using the publishable key and the reader's session if there is one, and answers `304` when nothing changed. A revalidation is cheap: no body is sent.
- An unpublished file gets `404` on the next request.
- The route may keep bytes in a server-side cache **keyed by SHA-256 only, and only after the publication check has passed for this request**. No cached entry can then answer a request without the check.

What each situation means, stated honestly:

| Situation | Behaviour |
|---|---|
| Shared caches (CDN, proxies) | Must not store responses (`private`). Verify the chosen host's CDN honours `private` before deployment |
| Browser | Revalidates every reuse. A page that is already open keeps showing an image it has already decoded until it is reloaded; the back/forward cache may restore such a page |
| In-flight requests | A download that passed the check before unpublication finishes. Every later request, including each PDF `Range` request, is checked again and refused |
| Direct Storage API | The same RLS rule as the route. Cache headers come from the object (N1), so uploads must set `no-cache` |
| Copies already downloaded or saved | Cannot be recalled under any architecture |

**Bandwidth and performance.** Every byte flows through the host, plus Supabase egress. `Range` support keeps PDF reads partial. This is to be measured during implementation on the free plans (owner instruction); no paid service is introduced.

### 9.5 Required future integration tests (application code, not proven by SQL)

1. `/media/<id>` returns a published derived file with the row's `Content-Type`, `nosniff`, `Cache-Control: private, no-cache`, and an `ETag` equal to the SHA-256. A matching `If-None-Match` gets `304`.
2. The same request returns `404` for an original, a draft-only file, and a file of an unpublished, scheduled or trashed work or chapter. It also returns `404` right after unpublishing, including for a URL that was served a moment earlier.
3. `Range` requests on a published PDF return `206` with correct `Content-Range`; a malformed or out-of-range request returns `416`; every range request is re-checked.
4. The route uses only the publishable key: no service-role import, which a build-time check already enforces.
5. Upload sets `cacheControl: no-cache` and rejects bytes whose magic number does not match the declared type (N1, N2).
6. Importer: the `media` list is built on the server from the pages, and a client-supplied list is ignored (R1).
7. Admin viewing of HTML/SVG originals: downloads are `attachment`, or the sandboxed viewer is used; never inline from a signed URL (R2).
8. Direct Storage API requests with the publishable key, as `anon` and as a reader, against a test stack, matching the route's decisions (complements the pgTAP storage tests).

### 9.6 Application administrator versus recovery accounts

- **Application administrator:** the owner's account in an `aal2` session. To the database this is the role `authenticated` with `is_admin_aal2()`. RLS restricts it, and so do the column privileges above. It has **no direct API path** to the Tier 1 columns: the only way in is a controlled function, which re-checks aal2, versions and references, and audits the change.
- **Recovery accounts:** the database owner (`postgres`: SQL editor, migrations) and `service_role`. The application never uses `service_role`; a build guard forbids it in reader routes. These accounts keep full privileges for emergencies, and anything done through them is outside the application's guarantees. The owner uses them only deliberately, for example when applying migrations.

### 9.7 Before hosted application (not approved yet)

1. Confirm the hosted Data API exposes only `public` and `graphql_public` (R4). Confirm whether GraphQL is enabled and that it exposes nothing beyond the grants. The owner reads this in the dashboard; read-only MCP cannot.
2. Run the encrypted backup workflow manually right before applying, verify that it succeeded, and record the artifact name, size and SHA-256 checksum.
3. Run `supabase db push --dry-run` against the dev project and confirm that it lists exactly `20261204120000_media_enums` and `20261204120100_media_manga`.
4. Read-only pre-checks: `media`, `manga_pages` and the media buckets are empty (AM9 would refuse otherwise); the migration list ends at `20261203130000`.
5. Apply. On partial failure, follow section 7 above (10a in its own transaction, enum values harmless, fix 10b and re-run CI).
6. After applying, verify read-only: migrations, advisors, grants (`has_column_privilege` checks), policies, and that the empty-content state is unchanged.

**Option B** (full hosted restoration rehearsal) and **verification of restoring originals** stay mandatory before any valuable original is stored. The fabricated-data drill is not proof of hosted restoration.

### 9.8 Remaining limitations and decisions

**Limitations**
- F9 / OI-33: the Tier 2 direct writes remain until M6.
- N1, N2, N5: to be closed by the media route and upload pipeline (tests in 9.5).
- N4: decision on making `media-public` private, proposed for M6.
- The database proves who confirmed which exact pages; it cannot prove that the person looked at them.
- Copies a reader has already downloaded cannot be recalled.
- The database never inspects file bytes.

### 9.9 CI evidence for this checkpoint (head 78948bd)

| Workflow | Run | Result |
|---|---|---|
| Database | 47264653924 | Success: pgTAP 9 files, **547 assertions**, PASS; db lint clean; generated types match the committed file |
| Backup restore test | 47264286134 (2dd43fe, the last migration change; not triggered by the types-only commit) | Success |
| Admin auth | 47264653933 | Success: **63 passed** on the first attempt |
| CI | 47264653925 | Attempt 1: unit job success (**170 passed**). The E2E job was cancelled at its 45-minute timeout inside `playwright install` (browser download), before any test ran; GitHub API connections were failing at the same time. Attempt 2 (re-run of that job): **206 passed, 2 skipped** (the same 2 as before) |
| Repository guard | 47264653923 | Success |

Failures on the way, all fixed before 78948bd:
- **Database run 47263620017 (7324e50): 5 of 222 assertions in 080 failed.**
  - The guard read `manga_pages` after the table had been dropped.
  - `ILIKE '%manga_pages%'` matched `manga.pages_reordered`, because `_` is a wildcard.
  - Two bucket checks ran as `anon`, which cannot read `storage.buckets`.
  - Fixed in 0ff6dc8, with no assertion weakened.
- **Database runs 47263841910 and 47264050176: plpgsql_check rejected the guard's reference to the dropped table**, first a constant `EXECUTE`, then a constant `format()`. Fixed in 2dd43fe by moving the `manga_pages` check into a one-time `DO` block (N3).
- **Database run 47264286229: the types diff failed as expected** after `public_path` was dropped. Its artifact was committed unchanged in 78948bd.
- **Admin auth run 47263620076 (7324e50) was cancelled** by the workflow's concurrency rule when 0ff6dc8 was pushed.

Hosted Supabase was verified unchanged, read-only, after these runs:
- 9 migrations, the latest `20261203130000`;
- no `work_parts`, and `media.public_path` still present;
- 0 media rows, 0 `manga_pages` rows, 0 objects in the media buckets;
- the last audit entry is still 2026-12-04 01:32:42 UTC.

## 10. Owner decisions and pre-application readiness (2026-12-04)

### 10.1 Decisions (owner, 2026-12-04)

**Media caching: revalidation approved.**
- The `/media/<id>` endpoint sends `Cache-Control: private, no-cache` with a fingerprint-based `ETag`.
- Publication and access are re-checked before cached bytes are served, before any `304`, and for every PDF `Range` request.
- Shared caches and CDNs must not bypass the check.
- Admin-only original downloads and previews use `Cache-Control: private, no-store`.
- The limitations of 9.4 (downloaded files, open pages, in-flight requests) are to be documented with the route.
- Performance and bandwidth are to be measured during implementation.

**Uploads.** Every literary media object is uploaded with `cacheControl` `no-cache`. The actual Supabase Storage response headers must be verified in integration tests.

**`media-public`.** It becomes private in M6. It stays empty and unwritable throughout M5, and no literary content is ever stored there.

**Tracked until verified.** OI-33 (Tier 2, M6, before Phase 3 completion), N1, N2, N4, N5 and R1–R4 (ROADMAP open-items register).

### 10.2 AM9 `manga_pages` refusal: assessment of a regression test

The pgTAP suite runs after all migrations, so it cannot exercise the one-time `DO` block. **Recommended:** a separate job in `database.yml`, on the throwaway local stack only (no hosted data):
1. Apply migrations up to 9.
2. Insert fabricated non-empty data (in turn: a `manga_pages` row, a `media` row, a media-bucket object).
3. Run `supabase migration up`. Expect 10a recorded, 10b refused with `55000` and rolled back (`manga_pages`, `public_path` present, no `work_parts`).
4. Empty the tables and run `migration up` again. Expect success.

This also rehearses the partial-failure path (10a applied, 10b failed) from the runbook. Cost: about 3–4 extra minutes per Database run (runs only on `supabase/**` changes). **Not implemented yet; needs approval.** The migration file would not change.

### 10.3 Pre-application checks (all automated, read-only unless stated)

| Check | Result | Evidence |
|---|---|---|
| Hosted migration history | **Pass**: 9 migrations, last `20261203130000_publishing_workflow`; no 10a/10b objects (`media_role` absent, `media_kind` = image, pdf; no `work_parts`; `public_path` present) | Supabase MCP (read-only) |
| Exposed API schemas | **Pass**: only `public, graphql_public` (PostgREST `PGRST106` for `private`, `storage`, `auth`, `tests`, `extensions`); `rpc` calls into `private` refused | Plain requests with the publishable key |
| GraphQL | **Pass**: `pg_graphql` not enabled (`/graphql/v1`: "pg_graphql extension is not enabled"; extension absent) | Plain request; MCP |
| Emptiness (AM9) | **Pass**: `media` 0, `manga_pages` 0, `media-private` 0 objects, `media-public` 0 objects | MCP |
| Existing rows versus new constraints | **Pass**: no manga or illustrated works; 3 chapter drafts, all story; no work or collection references media; no revision without text; the policies 10b drops exist under the exact names | MCP (counts, kinds, policy names only; no text read) |
| Local files = CI-tested | **Pass**: no migration change since 2dd43fe (CI-tested: Database 47264286229 and 47264653924); working tree clean; HEAD = origin/develop; the SHA-256 of 10a and 10b equals the committed blobs (values in the runbook) | git |
| Project and database target | **Pass**: linked `literary-website-dev` (`neguwjvndpyeayuxvgtk`, ap-northeast-1), the only project visible to the CLI; `.env.local` URL has the same reference | CLI, git-ignored link file |
| Fresh encrypted backup | **Pass**: Backup run **47309320969** (manual dispatch, 2026-12-04 09:44 UTC), all steps succeeded, "No plaintext left behind"; originals step skipped (buckets empty). Taken after the last database change (last audit entry 01:32:42 UTC, unchanged) | GitHub Actions |
| Artifact and checksum | **Pass**: `db-backup-20261204T094430Z.tar.gz.age`, 126,501 bytes, SHA-256 `018e481a78001e823d12286c42a00ce00a13fc38f02a8d562814ed4aef24d968`, identical to the run log; file starts with the age header; kept until 2027-01-03. The local copy was deleted after hashing; never decrypted by Claude | `gh run download`, `sha256sum` |
| Backup log check | **Pass with observation B1**: no connection string, pooler host, password, key, e-mail or SQL. **B1:** the project reference appears 3 times, inside a Supabase CLI deprecation warning (`--db-url`); also in earlier runs 47198219835 and 47082795361 | Log scan |
| Dry run (pinned CLI 3.5.0) | **Pass**: target `literary-website-dev (neguwjvndpyeayuxvgtk)`; would push exactly `20261204120000_media_enums.sql`, `20261204120100_media_manga.sql`; no seeds, no roles. Run with stdin closed. The CLI's "Initialising login role" step set up its own temporary database login (as in your earlier dry runs); it does not touch your account, sessions or MFA. The output was masked and deleted | `npx supabase@3.5.0 db push --remote=… --dry-run` |

### 10.4 Observation B1 (Low, pre-existing)

The Supabase CLI's `--db-url` deprecation warning echoes the project reference into the public Actions log of every Backup run. The reference is an identifier, not a credential, and it is already public in the site's Supabase URL. The earlier log review said there was none. **Proposed fix (needs approval, small):** register the reference with `::add-mask::` in `check-db-url.sh`, or switch `dump-db.sh` to the non-deprecated flag; then re-check one run's log. Not a blocker for migration 10.

### 10.5 Manual actions for the owner

1. **Approve the hosted application** (separately).
2. Optional but recommended: section 5 B of the backup runbook on `db-backup-20261204T094430Z.tar.gz.age` (decrypt with your key on your PC). Claude cannot do this without your key, and must not.
3. Run the two commands in `docs/runbooks/apply-m5-migration-10.md` (dry run, then apply) yourself, then tell Claude.
4. If the database changes before you apply, run the Backup workflow again first.

### 10.6 Follow-up (owner approvals 2026-12-04): B1 fixed, AM9 regression job, reconfirmation

**B1 / OI-35 fixed** (commit c0f0def):
- `dump-db.sh` uses `--remote=<url>`, the CLI's documented replacement for the deprecated `--db-url`. The workflows' local dumps use it too.
- `check-db-url.sh` now also masks the project reference.
- `test-credential-hiding.sh` checks three things: the reference is masked; the new flag leaks no password on an authentication failure; it prints no deprecation warning.

Evidence:
- Backup restore test 47310603916: all 9 checks `ok`.
- Hosted Backup run **47310634239**: success, 4 storage policies saved, "No plaintext left behind".
- Hosted Backup restore drill 47310604016: success.
- In both hosted logs: no project reference, pooler host, connection string, password, key or SQL. The only remaining "deprecated" lines are GitHub runtime notices from `actions/upload-artifact`.

**AM9 regression job** (commit 2c44ab3, `database.yml` job "Migration 10 · empty-media guard", `scripts/db/test-migration-10-guard.sh`), Database run **47310603939**:
- It runs on a throwaway local stack at migration 9, with fabricated data, using the same `supabase db push` as the hosted application.
- Each of these was refused with 55000: a media row; an object in `media-private`; an object in `media-public`; a `manga_pages` row (FK dropped on the throwaway stack only, because in a real database the media check fires first).
- After every refusal: 10b rolled back completely, 10a stayed recorded, and the data was untouched.
- The recovery push then applied 10b.
- The existing pgTAP job was unchanged: 547 assertions, PASS.

**Reconfirmation before application:**

| Item | Result |
|---|---|
| Migration SQL unchanged | No change since 2dd43fe. SHA-256: 10a `9ac13486…b1ac`, 10b `bfeb879e…112b`, as in the runbook |
| Hosted database unchanged | 9 migrations, the last `20261203130000`. Media 0, `manga_pages` 0, media objects 0, no `work_parts`. Works 9, chapters 3, revisions 49, audit entries 60. Last audit entry 01:32:42 UTC |
| Backup current | Both backups were taken after the last change: 47309320969 (`db-backup-20261204T094430Z.tar.gz.age`, SHA-256 `018e481a…d968`, kept until 2027-01-03) and 47310634239 (`db-backup-20261204T095252Z.tar.gz.age`, 126,493 bytes, SHA-256 `a5a80ac9daa2af7f4d23e77efc327191e33aceb03593f58745031145394c2c14`, re-hashed after download and deleted) |

**Remains mandatory before valuable originals are stored:** option B and original-media restoration.

## 11. Applied (2026-12-04)

The owner applied 10a and 10b, and Claude verified the result read-only: `docs/runbooks/apply-m5-migration-10.md` section 5.

**Final finding status:**
- F1–F8, F10, F11 and R3 (database part): resolved and active on hosted.
- F9: OI-33 (M6).
- R4: re-verified after application.
- R1, R2, N1, N2, N4, N5: OI-34.
- B1: fixed (OI-35).

**Still mandatory before valuable originals are stored:** option B and original-media restoration verification.
