# Phase 5 security review (C6) — draft

Status: **final for the automated scope, 2026-12-12 (C6 close-out), with open items in section
3.** Scope: C1–C5 as built (reader accounts, profile and data rights, avatars, reactions,
post-moderated comments and moderation, abuse limits) and **C7, protected works** (design
`docs/plans/phase-5-c7-protected-works.md`, ADR-029; migration 14 review
`docs/security/phase-5-migration-14-review.md`, applied and hosted-verified 2026-12-12).
Nothing open here is marked passed: the Firefox finding (7) and the hosted acceptance checks
remain open and are release gates.

## 1. Controls and evidence

| Area | Control | Evidence |
|---|---|---|
| Reader and administrator separation | Readers stay aal1; administrators cannot use the reader sign-in (signed out at once) and readers cannot reach `/admin`; moderation is aal2 only (RLS and the page guard) | E2E `reader-account` ("administrators cannot use the reader sign-in"; "signed-in readers are not administrators"), `reader-moderation` ("readers cannot reach moderation"); pgTAP `040_community`, `110_reader_engagement` |
| Moderation cannot be bypassed (ST-05) | Readers insert only `approved` comments that pass the database checks; update only their own **public** comments, body only; status changes are administrator-only; hidden, spam and held rows are not updatable by readers, so an edit can never restore a moderated comment | pgTAP `040_community` (rewritten for post-moderation), `110_reader_engagement`; migration 13 review section 6 (direct API requests) |
| Stored XSS (ST-11) | Comments are plain text, rendered as text nodes (no HTML rendering anywhere); `lang` from the script | E2E C4: markup posted is shown as typed, no element created, no script run; moderation page renders text only |
| Spam and abuse limits (ST-13) | In the database (cannot be skipped through the API): comments 5/min and 50/day, edits 10/min and 100/day, reactions 30/min and 300/day; no repeat within a day; at most two links; email verification required; the limiter counts attempts in its own table (delete-and-repost does not reset it); honeypot on the forms | pgTAP `110_reader_engagement`; E2E C4 (link rule through the form) |
| Counters | `comments_count` and reaction totals follow every status change and deletion | pgTAP `040_community`, `110_reader_engagement` |
| No personal data in shared caches | Work pages stay cached and identical for everyone: comments and totals cached per work as `anon` (public rows only); per-reader state only in client islands loaded on demand; account pages `no-store` with a nonce CSP | E2E C3/C4: shared HTML has no `data-own`, no address; C1: account pages never cached or indexed |
| Cache expiry after changes | Every comment, reaction and moderation action expires the work's engagement tag. **Found during C4 verification and fixed:** account deletion did not, so a deleted reader's comments could stay on cached public pages for the cache lifetime; the deletion now expires the tags of every work the reader engaged with | E2E C2: a visitor sees the reader's comment before deletion and not after |
| No account enumeration | Sign-up, sign-in and reset give the same answer whether or not the address exists, rate limits included | E2E C1 |
| Genuine re-authentication before deletion | `delete_own_account()` requires a password `amr` entry under five minutes old; a refreshed token keeps the original time; the action signs in again with the password first | pgTAP `110_reader_engagement`; E2E C2 (refresh keeps the time; wrong password refused) |
| Account deletion removes everything | Auth user, sessions, profile, settings, comments, reactions, reports, limiter events and avatar files; the old refresh token stops working | E2E C2 ("nothing of the reader remains") |
| Avatars | Optional; at most 900 KB and 4096 px per side; the whole image is decoded and refused on any damage, type mismatch, animation or decompression bomb; the server stores only its own 256 px WebP without metadata, never the uploaded bytes; written with the reader's own session into their own folder (Storage policy) | Unit tests `makeAvatar`; E2E C2 (a non-image is refused; the stored object is WebP; the old file is removed) |
| Service-role key | Not used in any reader route; every reader action uses the publishable key and the reader's session | Code review: `src/features/{reader-auth,engagement,comments}` |
| Data API exposure | Only `public` and `graphql_public` are exposed; the limiter table is in `private` with no grants | Migration 13 hosted completion record |
| Protected works (C7) | Row-level rule `can_read_work` for a work's row, chapters, media, comments, reactions, totals and commenter profiles; allow-listed `catalogue_works()`; bcrypt keys in private tables; account-bound grants ended by key changes; per-account limits at the database boundary; alert and audited pause; no key in audit, logs, URLs or exports; protected reads per request, never in `"use cache"`; account pages and unreadable media `no-store` | Migration 14 review (F1–F8; F1, F2 fixed); pgTAP `120_protected_works`; E2E `protected-works.spec.ts` (journey and boundary tests); hosted read-only verification 2026-12-12 (`docs/runbooks/apply-migration-14.md` section 4) |
| Theme hand-off (FR-18) | A one-shot, non-sensitive cookie (`light`, `dark` or `system`) set at sign-in and deleted on first read | Unit test (script and cookie name agree); E2E C2 |

## 2. Findings during Phase 5 (all fixed unless noted)

1. **Ambiguous embed (PGRST201):** `comment_reports` also links comments to profiles, so the
   unnamed author embed failed on every work page. Fixed by naming the foreign key; error codes
   now reach the server log.
2. **Deletion left cached comments** (privacy): see section 1; fixed and tested.
3. **Column grants:** the account page selected `profiles.updated_at`, which readers may not
   read; the query failed and hid the profile sections. Fixed: only granted columns.
4. **Admin navigation overflowed on phones** after the sixth link; fixed (wraps), guarded by an
   E2E overflow check.
5. **OI-41 (decided 2026-12-12: 230 KB on Nepali work pages; subsetting in Phase 7):** Nepali work pages load the Latin subset of Noto Serif
   Devanagari (≈28 KB) whenever the text contains a zero-width joiner or ASCII punctuation;
   227 KB against the provisional 205 KB font limit.
6. **Home page overflow at 320 px (Firefox):** a featured title with a long unbroken word
   (the test placeholder's numeric slug) widened the grid column to 474 px. Fixed: the home grid
   columns may shrink (`min-w-0`) and card titles wrap at the edge (`overflow-wrap`; the text
   is unchanged and nothing is hyphenated). Reflow, not security; recorded because the
   cross-browser run found it.
7. **Firefox crash during an axe scan (open):** Playwright's Firefox build crashed its page
   twice (Admin auth 48571312421, 48645542766) when axe ran on a work page after the C4
   sequence (post, edit, reply, delete, report, all without reloading). The same scan of a
   work page passes in Firefox in C3, and in Chromium and WebKit after C4. The trace shows no
   failed request or page error. The scan now runs on a fresh load; whether the crash is the
   automation build or something a reader's Firefox would hit is to be checked by hand in
   Firefox (Phase 8 manual pass) before launch.
   **Update 2026-12-12:** with the scan on a fresh load, C4 passes in Firefox; the crash then
   came twice at the same step of C2 (Admin auth 48725820014, 48792309306): the preferences
   form switches the language and the server redirects from `/en/account` to `/ne/account`
   within the same layout. **Not memory:** 13.7 GB available, no swap used, no kernel
   out-of-memory kill. Chromium and WebKit pass the same steps. The next run records
   Firefox's own output (`DEBUG=pw:browser`) for the cause. No step is skipped: the C2 test
   stays failing in Firefox until this is explained or fixed (release gate, ROADMAP Phase 8).
   **Firefox's own output (Admin auth 48795534132):** just before the crash, Firefox logged
   `GraphicsCriticalError: RenderCompositorSWGL failed mapping default framebuffer` (its
   software compositor, used when headless) and then "Script terminated by timeout" in
   Next.js's one-line `pagehide` listener (`0-8wrlnoxdvi7.js:1:35740`, `()=>{v=!0}`), which
   cannot run long by itself: the page hung during the navigation and the script was stopped
   as a consequence. The other messages are automation-side (`NS_ERROR_INVALID_CONTENT_ENCODING`
   from Juggler's `getResponseBody` while recording the trace; `FrameTree.js` frame tracking).
   The evidence points to the headless compositor on the CI runner, not the application; it is
   not yet proven. Next check: the same journeys in headed Firefox under xvfb.
   **Headed Firefox (Admin auth 48799999167) hung at the same step**, so the compositor is
   ruled out and the graphics error is a consequence. Around the hang Firefox's password
   manager is active (`LoginRecipes` falling back to a synchronous message; `FormHandlerChild`
   used after its actor was destroyed); the account page has password fields. Next check: the
   same journeys with only the password manager off. Until the cause is shown, this stays a
   possible application-triggered Firefox hang, and a release gate.
   **Password manager off (Admin auth 48813116184): the same hang at the same step**, so it is
   ruled out; the default step crashed in C3's axe scan that time, so the points vary (work-
   page scans three times, the account language redirect four times). Next check: Playwright's
   tracing off (it records DOM snapshots and response bodies through Firefox's automation
   layer, whose errors appear around every crash; Playwright issue 11130 describes Firefox
   crashes caused by tracing).
   **Tracing off (Admin auth 48816216355): the same crash at the same step.**

   **Summary (2026-12-12), seven Firefox runs:**

   | Variable changed | Result |
   |---|---|
   | Memory (13.7 GB free, no swap, no out-of-memory kill) | ruled out |
   | Headless software compositor (headed under xvfb) | ruled out: same hang |
   | Firefox password manager off | ruled out: same hang |
   | Playwright tracing off | ruled out: same hang |

   - **Where:** the C2 preferences step that changes the language (English → Nepali) and the
     theme (dark → light), where the server action redirects from `/en/account` to
     `/ne/account?saved=1`: in six of seven runs. Work-page accessibility scans: three times,
     before the C4 scan moved to a fresh load.
   - **Not affected:** Chromium and WebKit pass every step; the sign-in redirect from a Nepali
     to the English account page passes in Firefox.
   - **What Firefox shows:** the page stops responding (the slow-script watchdog fires in a
     trivial Next.js `pagehide` listener), then the compositor error, then "Page crashed".
   - **Status:** not shown to be the automation or the environment, so it is treated as a
     possible application-triggered Firefox hang: **open, a release gate** (ROADMAP Phase 8).
     The C2 test stays failing in Firefox; nothing is skipped.
   - **To settle it:** (a) the owner repeats the step in a released Firefox (sign in as a
     fabricated reader, change the language and theme together in Preferences; a hang or a
     "page crashed" tab confirms a real-user defect); and/or (b) reproduction locally with
     Playwright's Firefox (a browser download, needs the owner's approval) to narrow the
     trigger. CI runs of the remaining variables cost about 13 minutes each.

   **Local reproduction (owner-approved option 2, 2026-12-12), bounded:** Playwright's Firefox
   159.0 (build v1572, matching Playwright 1.65.2) on the Windows laptop, against a production
   build (`next start`, placeholder Supabase environment, no database). A temporary diagnostic
   page under the same account root layout, not committed and since deleted, reproduced the
   transition's mechanics: a `useActionState` form whose server action redirects from `/en/...`
   to `/ne/...?saved=1` (a different root-layout `locale`, so a full document navigation; this
   is why the watchdog fired in a `pagehide` listener), the theme applied from the action state
   and after the redirect, the same nonce CSP, `ThemeHandoff` and header.

   | Scenario | Rounds | Result |
   |---|---|---|
   | The C2 sequence (theme saved in place, then language and theme together) | 3 dev + 5 + 12 | no hang, no crash |
   | Language only through the action redirect | 3 dev + 5 + 12 | no hang, no crash |
   | Root-layout change through a client link | 3 dev + 5 + 12 + 2 | no hang, no crash |
   | The same three after the test's axe scan on the first page | 17 + 17 | no hang, no crash |
   | Axe scan, then a reload (a plain unload) | 17 | no hang, no crash |

   CI meanwhile (Admin auth 48819167938, diagnostics removed): Chromium and WebKit 119 passed;
   Firefox 10 passed, C2 crashed at the same step (seven of eight runs at this step).

   113 rounds, the last 72 in one long-lived browser (testing an accumulating effect): none hung
   or crashed. **Not reproduced.** The navigation, the theme synchronisation, hydration of the
   forms, the `pagehide` listener and axe are not enough on their own to trigger it. What the
   local check could not include: the Linux runner; the real account page with a signed-in
   Supabase session (avatar, several forms, the signed-in header); and the long CI journey
   before C2 (C1, C3, C4 on work pages). Reproducing those needs a local database stack, which
   the owner has decided against.

   **Outcome (within the owner's bound):** no application defect identified, and the
   automation or the environment not proven either. The CI Firefox C2 test stays failing and
   visible; nothing is skipped. **The manual check in a released Firefox is a mandatory
   pre-launch gate** (ROADMAP Phase 8): sign in as a fabricated reader, change the language and
   the theme together in Preferences, and complete journeys 3 and 6; any hang or "page
   crashed" tab is an application defect to fix before launch. Playwright's Firefox stays
   installed on the laptop (about 300 MB) for any later check.

   **Later CI observation (2026-12-12, Admin auth 48877145636, C7 branch):** the same "Page
   crashed" appeared in C3 (reactions) instead of C2; Chromium and WebKit passed both. Recorded,
   not investigated further (owner's closure); the manual released-Firefox gate covers it.

   **Phase 7 P7-4 observation (2026-12-16/17, owner decision: option 1, provisional).**
   - **Where:** on the P7-4 branch, the crash moved from `reader-account.spec.ts:527` (C2, at
     P7-3) to the first test of the file, `:87`. It comes during the axe scan of the first
     account page, `/ne/account/sign-in`, in a fresh browser.
   - **Repeated:** three of three runs (Admin auth 49782134086 on cd78c99, 49790989837 on
     efa2008, 49797045582 on 234b5d0). A fourth attempt could not start its containers.
   - **Same markers as above:** the password manager active on a page with password fields
     (`FormHandlerChild`, `LoginRecipes`), "Script terminated by timeout", and the Juggler
     errors, which also appear in the P7-3 runs.
   - **Not new:** the same point was struck once before (2026-12-13, Admin auth 49072475304,
     section 3).
   - **Local check:** Firefox 1572 on the laptop ran axe three times on a content-free page
     with the same header, footer and stylesheet, and did not crash.
   - **Consequence:** the file runs in serial mode, so **its eight later Firefox tests did not
     run** in those runs (18 passed, 1 failed, 3 skipped, against 26 passed at P7-3). They pass
     in Chromium and WebKit.
   - **Fourth run, same code (Admin auth 49803586231 on 146ef9a, a documents-only commit on
     top of 234b5d0):** `:87` passed and the crash came back to C2 (`:527`), as at P7-3
     (26 passed, 1 failed, 3 skipped; the same compositor error). So P7-4 has not fixed the
     crash at the first account page: it moves between runs of the same code, as recorded
     above.
   - **Fifth run (Admin auth 49807741907 on 3dc40d4, with the Recently published page):** at
     `:87` again (18 passed, 1 failed, 3 skipped; the same markers). In all, four of five P7-4
     runs crashed at `:87` and one at C2.
   - **Sixth and seventh runs (Admin auth 49826840799 on 929747a, 49833575479 on 49a96db, with
     the editor fix):** both crashed at C2 (`:527`), 26 passed, 1 failed, 3 skipped. So far,
     four of seven P7-4 runs crashed at `:87` and three at C2.
   - **P7-5 Batch A (Admin auth 49885743461 on 9b30b95, 2026-12-17):** crashed at C2 again
     ("Page crashed" at `reader-account.spec.ts:582`, in the test at `:553`; the line numbers
     moved because the guest-prompt checks were added earlier in the file). 26 passed, 1 failed,
     3 skipped: the same totals as the P7-4 runs. The changed reaction and comment journeys,
     which now open the guest popover, passed in Firefox. Not passed, not skipped.
   - **New in the same push (CI 49885743603, unauthenticated E2E job):** Firefox "Page
     crashed" during the accessibility scan of the admin sign-in page
     (`e2e/admin.spec.ts:122`). The configured CI retry passed, so the job reports it as
     **flaky**. None of the previous 15 CI runs had a flaky Firefox test.
     - Batch A renders nothing on that page. It does load the shared stylesheet, which now
       includes the reading-page styles.
     - No trace was kept (the retry passed). Cause not established.
     - Tracked separately as **finding 11** (below), at the owner's request.
   - **Docs push 7127edd (same code as 9b30b95):** CI 49893761965 had no flaky test (341
     passed). Admin auth 49893762079: Chromium and WebKit 188 passed, 8 skipped; Firefox
     crashed at `reader-account.spec.ts:87` again (18 passed, 1 failed, 3 skipped, **8 did not
     run**), so the crash moved back from C2 to the first account page on unchanged code.
   - **Root cause: not established.** Why the first account page was struck three times in a
     row is not known.
     P7-4 changes nothing on the account pages except the shared stylesheet and the footer's
     Collections link.
   - **P7-5 F (Admin auth 51663941574 on 6151d71, 2026-12-25):** "Page crashed" in C3's
     accessibility scan (`reader-account.spec.ts:387`); C4 and C2 did not run after it. On
     `develop` (51629167783, 22a2a33) it crashed at C2. **New:** the crash can be reproduced on the
     owner's laptop, 12 of 12 on `develop` and 12 of 12 on this branch, with several page loads and
     accessibility scans in one tab; the steps are kept with the P7-5 F evidence for Phase 8.
   - **P7-5 F, second run (Admin auth 51682715439 on 1335c17, 2026-12-25):** C2 crashed at its usual
     step (language change). The new accessibility test crashed on a work page showing Continue
     reading, at both widths. On the laptop that scan crashes under Playwright's test runner in 8 of
     8 runs on 22a2a33 and 8 of 8 on P7-5 F; from a plain script it never did (48 of 48, no
     finding). A relationship is not established: tracked separately as **finding 12** (below), at
     the owner's request. Reproducer kept with the evidence.
   - **Reproduced on demand (2026-12-26, laptop, fabricated data):** an accessibility scan of the account
     page, then a language change without a reload, crashes 6 of 6; without the scan 0 of 6. With a fresh
     load before and after the scan 0 of 15 (a reload only after it is not enough: 10 of 21). The journeys
     use that as a **workaround, not a fix**, in Firefox only; the original steps stay as a failing test in
     `e2e-auth/firefox-diagnostics.spec.ts`. The cause inside Firefox is still not established.
   - **Next:** further investigation is deferred to Phase 8, with the released-Firefox manual
     check. Firefox CI stays enabled; its failures are reported as they are.

8. **Test coverage overstated in earlier reports (corrected 2026-12-12).** The authenticated
   suite ran only the reader journeys in WebKit and Firefox, so "Chromium and WebKit 121/121"
   meant Chromium 110 plus WebKit 11: **the C7 journeys had run in Chromium only.** The records
   are corrected, and the C6 close-out adds `protected-works.spec.ts` to the WebKit and Firefox
   projects (results in section 4).
9. **C7 description not editable (found 2026-12-12, fixed).** The catalogue and a protected
   work's public page show the owner-written description (`excerpt`), but no admin page could
   edit it (the E2E test wrote it with SQL). Fixed without a migration: a **Description** field
   on the work's admin page saves it to the draft (aal2 RLS, `is_clean_text`, 2,000 characters,
   NFC) and Publish copies it, like the title; the E2E journey now writes it through the form.
   Note: the description does not change the draft's version, so the preview-then-publish
   version check does not cover it (administrator-only metadata; accepted).
10. **Comments on a chapter (DATABASE.md L-6, open, low).** Comment visibility checks the work,
    not the chapter: a comment attached by a direct API request to an unpublished chapter of a
    readable work would be visible. The application never sets `section_id`; it needs the
    chapter's UUID and reveals no chapter content. Carried to the Phase 8 security review.
11. **Firefox crash in the admin sign-in accessibility scan (new 2026-12-17, open, pending
    diagnosis).** Separate from finding 7 (owner, 2026-12-17).
    - **Seen once:** CI 49885743603 on 9b30b95, unauthenticated E2E job, `e2e/admin.spec.ts:122`.
      The crash came in `frame.evaluate` (axe's analysis) after the sign-in form was ready:
      "Page crashed". The configured retry passed, so the job showed it as flaky.
    - **Not seen:** in the 15 CI runs before it, nor in CI 49893761965 on 7127edd (same code).
    - **Evidence:** the job log only; no trace was kept (the retry passed), no browser output.
    - **Status:** cause not established; it is not classed as resolved because a retry
      passed. The diagnosis is in the P7-5 Batch A correction report.

12. **Firefox crash in the scan of a work page showing Continue reading (new 2026-12-25, open,
    Phase 8).** Separate from finding 7 until a relationship is established (owner, 2026-12-25).
    - **Seen:** Admin auth 51682715439 on 1335c17, `e2e-auth/reading-navigation.spec.ts`, the "a
      returning reader" state at 1440 and 390 px: "Page crashed" during axe's analysis.
    - **Reproduced on the laptop** under Playwright's test runner: 8 of 8 on `develop` 22a2a33 and
      8 of 8 on P7-5 F, so P7-5 F did not cause it. From a plain script the same page never crashed
      (48 of 48, no accessibility finding).
    - **Consequence:** these two states have no Firefox accessibility result. They pass in Chromium
      and WebKit, and Continue reading itself works in Firefox.
    - **Status:** cause not established; never skipped or reported as passed. The reproducer is kept
      with the P7-5 F evidence (`firefox-finding-7-reproducer/`, named before this split).

13. **Firefox crash when a work is unlocked after an accessibility scan (new 2026-12-25, open).** Tracked
    separately from findings 7 and 12 until a relationship is established.
    - **Seen:** Admin auth 51775910304 on e060419, `e2e-auth/protected-works.spec.ts:98`: "Page crashed"
      when the correct key opens the work.
    - **Reproduced on the laptop:** after axe's full scan on the same page 59 of 59 on P7-6 B, 0 of 16 on
      the version before it. Without the scan, or with a reload after it, never (26 runs).
    - **Consequence:** the rest of that test (revoke, change the key, make public) did not run in Firefox.
      It passes in Chromium and WebKit; the P7-6 B journeys unlock works in Firefox.
    - **Workaround, not a fix (owner, 2026-12-26):** the same as for finding 7; the original steps stay as a
      failing test in `e2e-auth/firefox-diagnostics.spec.ts`. The two findings behave alike, but stay
      separate until their cause is shown.
    - **CI (51794729454, ff425df):** the journeys of findings 7 and 13 ran to the end with the workaround.
      The diagnostics stopped at sign-in through a fault in the test, so the original steps did not run
      there; corrected locally, not pushed (cover report, section 6).
    - **Status:** open. The exact cause is not established; never skipped or reported as passed. A manual
      check in a normal Firefox, with unlocking and accessibility interactions, is required before launch.
      Details: P7-6 B report, section 9; cover report of 2026-12-26, section 4.

**Evidence for findings 7, 11, 12 and 13 (2026-12-28, laptop, Playwright's Firefox).** The scan of the new public pages
(`e2e/branding.spec.ts`, About to Terms in both themes) crashed the page 17 of 17 times when the test ran without a trace,
and never (0 of 9) with `trace: "retain-on-failure"`, on the same build. A plain script without the test runner passed 12
of 12. So the crash depends on how the tool drives Firefox. The sign-in tests already record a trace, so this does not
explain their crashes, and no setting was changed. All four findings stay open.

**More evidence (2026-12-30, GitHub 52687656787 and 52687656820, and the laptop).** On the public pages the crash needs the scan
**and** the tool's simulated system theme. With the site's own theme button, one theme only, or a plain page that is not ours it
did not happen. It happens without our stylesheet, and when the scanner runs as ordinary code of the page. Of five rules tried alone only
`target-size` crashes. Findings 7 and 13 crash also without a simulated theme. The browser process ends with signal 11, a memory
fault inside this Firefox build; its exact place is not known. The
four findings and OI-S27 stay open. Details: `docs/status/2026-12-30-second-github-run-report.md`, section 4.

**An ordinary Firefox crashes too (2026-12-30, laptop).** Firefox 162.0.2 as Mozilla publishes it, driven by the same test tool,
without a window: the public pages, a scan in the light and one in the dark simulated theme after each new page. A
page process crashed in 2 of 5 and 2 of 6 tries, and Firefox itself wrote crash records. With both themes on one page before
the scan, 6 of 6 passed; with the site's own theme button, 2 of 2. **So it is a fault of Firefox itself, not of the test tool's own build.** Not known: its
exact place, whether a reader can ever meet it (no crash without the scanner so far, and few tries), and whether findings 7, 12 and 13
(signed-in pages) have the same cause. **Open, and a launch blocker** (owner, 2026-12-30). Next: the same check on GitHub with and
without the scanner, on the pages and journeys of each finding; it needs the owner's approval for a push.

**Cause established (2026-12-30, evening, laptop).** Mozilla bug 2090055, corrected in Firefox 163: Firefox writes through a null pointer in
`Element::GetAttrAssociatedElementsForBindings` when two separate worlds of scripts read `ariaLabelledByElements` (and the like) of the same
element. The scanner (axe 4.14) reads it, and so does Playwright's role finder since 1.65.0 (Playwright issue 43967).

- **Evidence:** ten crash records of the ordinary Firefox 162.0.2, from the journeys of findings 7, 12 and 13, a keyboard journey and a public page
  (OI-S27), all at the same instruction of that function. A tiny page without this site crashes the same way when both read it and never
  when one does. In the 163 beta: no crash in 20 journeys and in 16 trials of the public pages (162.0.2: 2 of 8).
- **Corrected:** the crash does **not** need the tool's simulated theme, as written above. It needs the scanner, or something else that reads the
  same value as the tool does.
- **Readers:** no script of this site reads these values (searched in the built files; the PDF library only sets one, in a part that is not
  used). Without the scanner no journey crashed.
- **Cure for the tests:** with Playwright 1.66.1 (tried outside the project) `firefox-diagnostics.spec.ts` and all of
  `reading-navigation.spec.ts` pass in Firefox, unchanged. The update waits for the owner.
- **Finding 11 reproduced (2026-12-31):** the author's sign-in, code and sign-out, by keyboard, in 162.0.2: a crash in both ways with the
  scanner, none in 8 attempts without it; none in 8 attempts in the 163 beta. The same cause.
- **Playwright 1.66.1** is in the project since 2026-12-31 (owner's approval of 2026-12-30). No test was changed for it.
- **On GitHub (2026-12-31, run 52765297985):** 162.0.2 without the scanner 0 crashes in 60 journeys, with it 50 in 60, the tiny page 5 in 5; 163.0b7 0 in 125.
  Admin auth 52765297522 passes in Firefox, the original steps of findings 7 and 13 and the scan of finding 12 included.
- **Still open:** for the public page the second reader was not found.
  All findings stay open and block the launch until the
  owner has seen that result.

## 3. Open items (not passed)

- **Firefox (finding 7):** **Owner 2026-12-13 (revised priority):** the known finding-7 failure no longer blocks functional remediation or Phase 7. Further investigation is deferred to Phase 8 unless there is meaningful new evidence or a cheap fix. Firefox stays an independent CI job and is never skipped, suppressed or reported as passed. Any *new* Firefox failure is a defect. If the site works in a released Firefox but the automated crash persists, it is presented to the owner as a documented testing limitation for acceptance. The CI C2 test stays failing; the manual check in a released Firefox
  is a pre-launch gate. Update 2026-12-13: the same "Page crashed" error also struck the first
  test of `reader-account.spec.ts` (account pages, during axe) in Admin auth 49072475304, on a
  commit whose PR run passed that test; the crash is intermittent and not tied to C2 alone.
- **Hosted acceptance with the owner** (`docs/runbooks/phase-5-owner-live-check.md`): C1
  registration and reset; the hosted C7 positive path (no work is protected on the hosted
  project yet); hosted media publication and revocation (OI-40).
- **Turnstile:** deferred to pre-launch by the owner (2026-12-12); an open release decision.
- **Key logging condition on production** (migration 14 review F3).

## 4. C6 verification record (2026-12-12)

Runs on `develop`:
- Admin auth 48989661181 (commit 800520e);
- CI 48987923127 (c4534cd);
- Database 48979910561 (34475e1; no database change since);
- restore test 48979910621.

| Phase 5 AC / C6 item | Result | Evidence |
|---|---|---|
| Journey 3 (account: sign up, confirm, react, comment, edit, report, export, delete) | **Chromium ✅ WebKit ✅ Firefox ❌ (finding 7 only)** | Chromium + WebKit 123/123. Firefox 12/13: everything except the C2 test (preferences save, export, deletion), which fails with the known page crash; it varies by run and is never reported as passed |
| Journey 6 (moderation: report, hide, restore, spam, remove; readers cannot reach moderation) | **✅ in all three browsers** | `reader-moderation.spec.ts`, both tests, all three browsers |
| C7 journeys (protect, unlock, revoke, change key, make public; limits at the database boundary) | **✅ in all three browsers** (first time in WebKit and Firefox) | `protected-works.spec.ts` 2/2 per browser; pgTAP `120_protected_works` |
| ST-05, ST-05b, ST-06, ST-13 | ✅ | pgTAP `040_community` (Database 48979910561: 13 files, 798 tests) |
| ST-11 (markup in comments inert) | ✅ | `reader-account.spec.ts` C4: markup and an `onerror` image shown as typed, never run (all three browsers) |
| axe on every new page | ✅ | Account, sign-in, sign-up, reset, preferences, comments, reactions, moderation, key and landing pages: both languages, no violations, in every passing test |
| Work pages with signed-in readers (cache headers) | **✅ for Phase 5; new finding OI-42** | A reader's session changes nothing: identical headers to an anonymous visitor, no cookie set, no personal data in the HTML. But the headers are `private, no-cache, no-store` for **everyone**: work pages have rendered per request since Phase 3 M4, with only the data cached. Recorded as OI-42 for Phase 8 |
| Performance limits unchanged on reading pages | ✅ | Lab, Slow 4G: LCP 0.80–0.86 s, CLS ≤ 0.003, JS 155–157 KB (limit 160), fonts 199 KB (limit 205) and 227 KB on Nepali work pages (limit 230, OI-41). Long-term targets (JS 120, fonts 160) not met (OI-02) |
| Unit, build, public E2E | ✅ | CI: 358 unit tests; Chromium/Firefox/WebKit public E2E 256 passed, 24 skipped by design |
| Description field (finding 9) | ✅ | The C7 journey writes the description through the new form and finds it on the protected landing page, in all three browsers |

**Verdict:** the automated Phase 5 scope is verified, with two exceptions that stay open and are
not passed:
- Firefox journey 3 (finding 7; manual released-Firefox check before launch);
- the hosted acceptance checks (section 3).

Release gates for launch are unchanged (ROADMAP Phase 8).
