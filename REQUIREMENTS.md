# Requirements

> Status: **Approved baseline** (plan and stack approved by the owner 2026-12-02), amended by later
> owner decisions recorded inline · Last reconciled: 2026-12-13, after the Phase 0–6 audit (implementation status: ROADMAP.md)
> Name: **Gauruh**, by **Gaurab Subedi** (owner, 2026-12-28), in English letters in both languages. Older documents say `{{SITE_NAME}}` or "Untitled".

## 1. Product statement

An independent literary publishing platform where **the literature is the centre of the experience**. Only the administrator (the author) publishes original work. Anyone may read published work. Registered readers may comment and react.

It is **not** a portfolio, a conventional blog or a social network: there are no follower graphs, no reader-generated publications and no author-centric landing page.

## 2. Roles

| Role | Can do | Cannot do |
|---|---|---|
| **Visitor** (anonymous) | **No account needed to read public works.** Read published public works, see every published work in the catalogue (a protected work shows only its title, cover and description), browse collections/series, switch language/theme, view public comments | Comment, react, see drafts, read protected works |
| **Reader** (registered, email-verified) | Everything a visitor can, plus comment, react, edit own profile, edit and delete own comments, export and delete their own data, and read a protected work after entering its access key (FR-29) | Publish, see drafts, moderate |
| **Administrator** (single account, MFA required) | Create/edit/publish/unpublish/delete works, upload media, moderate comments, protect works and manage their keys and grants, view analytics | Bypass audit logging |

There is exactly one administrator in v1. The role is assigned by migration/manual SQL, never through the UI or signup.

## 3. Functional requirements

IDs are referenced by ROADMAP.md and TESTING.md.

### Content & reading
| ID | Requirement | Priority |
|---|---|---|
| FR-01 | Homepage shows **selected** (admin-curated, ordered) and **recent** publications; literature is visually dominant over author identity. | Must |
| FR-02 | **Poetry**: single poems and poetry collections; book-like reading layout; original line breaks, stanza breaks and indentation preserved exactly. | Must |
| FR-03 | **Stories**: short stories (single page) and multi-chapter stories with chapter navigation, previous/next and table of contents. | Must |
| FR-04 | **Personal writings**: essays and reflections in a clean editorial layout. | Must |
| FR-05 | **Manga & illustrated stories**: sequential image reading (vertical scroll and paged modes), keyboard/swipe navigation, preloading of the next pages, alt text per page. Extended by FR-24 to FR-27 and SR-14 (owner, 2026-12-03). | Must |
| FR-24 | **Manga formats** (owner, 2026-12-03): (a) traditional image-based manga (one image per page); (b) PDF-based manga (a PDF read page by page in the manga reader); (c) **interactive HTML manga**, such as the owner's existing comic *Dui Dhukur*, uploaded as the author's own HTML/CSS/JS/SVG package and shown sandboxed (SR-14). A work declares its format; all three share the reader chrome, navigation and chapters. | Must |
| FR-25 | **Illustration layers** (owner, 2026-12-03): SVG illustrations, speech bubbles and narrative captions. Bubble and caption text is stored as real text (selectable, searchable, readable by screen readers, carrying its own `lang`), positioned over the page artwork; the author's wording, line breaks and placement are kept exactly. | Must |
| FR-26 | **Manga structure and navigation** (owner, 2026-12-03): parts → chapters → pages; a cover image per work (and optionally per part or chapter); page navigation by buttons, **swipe gestures** and **keyboard** (arrows, Page Up/Down, Home/End, with a right-to-left option), page selection and URL hash; **fullscreen**, **zoom**, **remembered reading progress**, and **single-page, double-page and vertical-scroll** modes; light and dark themes; page order editable with keyboard-operable controls. | Must |
| FR-27 | **Original files preserved** (owner, 2026-12-03): every uploaded original (image, PDF, SVG, HTML package) is kept byte-for-byte in private storage, separate from the processed copies served to readers, and is included in backups and in the work's export. Processing never replaces or discards an original. | Must |
| FR-28 | **HTML manga import** (owner, 2026-12-03): the administrator uploads a self-contained HTML manga (like *Dui Dhukur*: inline SVG pages, embedded CSS and JS, bubbles, captions) from the dashboard, without converting pages to images. The import extracts the supported page content, sanitises SVG, HTML and CSS, and shows it in the site's own reader with its own trusted navigation, preserving the artistic layout, SVG artwork, bubble positions, captions, typography and look; the uploaded code itself is never run on the site (SR-14). The original HTML is kept byte-for-byte in private storage (FR-27). The importer is general (any artistic style, page size, colours and panel layout), shows clear warnings for anything unsupported or removed, and nothing is published until the author confirms the imported appearance. Bulk page upload, keyboard page reordering, visible storage use and file sizes, and enforced limits on upload size, SVG complexity, image dimensions and PDF pages. Plan: `docs/plans/phase-3-m5-media-and-manga.md` (approved 2026-12-03). | Must |
| FR-21 | Works are organised into **collections** (curated groups, e.g. a poetry book) and **series** (ordered, e.g. a multi-part saga); a work may belong to several collections and at most one series. | Must |
| FR-17 | **Reading time** estimated automatically on save, language-aware (Nepali and English rates differ); image works use a per-page estimate. | Must |
| FR-11 | **Integrated PDF viewer** for works or attachments published as PDF, with page navigation, zoom and a download control **configured individually for each publication** (`pdf_download_allowed`, default off). | Must |

### Administration
| ID | Requirement | Priority |
|---|---|---|
| FR-06 | Private administrator dashboard (works, collections, series, media, comments, analytics). | Must |
| FR-07 | Rich-text editor (TipTap) with literary blocks: verse/stanza, section break, epigraph, dedication, footnote, image with caption, pull quote. **Image with caption: reopened by the owner 2026-12-13 (audit A1), mandatory for V1; implemented (PR #13, migration 16) and verified automatically and on the dev project 2026-12-14 (`docs/status/2026-12-14-fr07-fr19-hosted-verification.md`); **accepted and closed by the owner 2026-12-14**. Plan `docs/plans/fr-07-image-with-caption.md`.** | Must |
| FR-08 | Private drafts with **automatic saving** (debounced, plus on blur/visibility change) and visible save state; recoverable revision history. | Must |
| FR-09 | Publish, edit (without affecting the live version until republished), unpublish, schedule (Should; **deferred to after V1**, owner 2026-12-03, confirmed 2026-12-12) and delete (Trash, then permanent deletion only by the administrator with explicit confirmation; nothing is purged automatically, owner M4 2026-12-03). | Must |
| FR-10 | Image and PDF uploads with validation, size limits, metadata stripping and responsive variants. | Must |

### Readers & community
| ID | Requirement | Priority |
|---|---|---|
| FR-12 | Reader registration (email + password, email verification), login, logout, password recovery. | Must |
| FR-13 | Reader profile: display name, optional avatar, preferred language/theme; account deletion (self-service). | Must |
| FR-14 | A fixed set of five reactions per work: **Love · Heartbroken · Thought-provoking · Beautiful · Touched** (names since 2026-12-27; the stored ids are unchanged). **One active reaction per reader and work** (owner, 2026-12-27; replaces "each kind once"): Like gives Love, another choice replaces it, the active one again removes it. Visitors see totals; signed-in readers with access can see who reacted (name, picture, reaction), never for reactions given before the notice (migrations 19 and 20, not applied). Provisional Nepali labels (owner, 2026-12-02): मन पर्‍यो · मन दुख्यो · सोच्न बाध्य बनायो · सुन्दर · भावुक बनायो. | Must |
| FR-29 | **Protected literary works** (owner, 2026-12-11; final decisions 2026-12-12, ADR-029): every published work stays discoverable in the public catalogue, which shows only its title, designated cover and owner-written description. A work is **public** (anyone, no account) or **protected** (an authenticated, email-verified reader holding an account-bound grant obtained with the work's own access key). Protected text, chapters, illustrations, PDFs, manga, comments and reactions need access; originals stay private; no public excerpt is generated from protected content; PDF download permission stays independent. Keys: at least 12 characters, at most 72 UTF-8 bytes, case-sensitive, bcrypt, no silent truncation, weak keys refused; no cross-work uniqueness check (administrator guidance only). Unlocking limited per account (5 a minute, 20 a day, successes counted) in the database; a deduplicated alert above 50 failures an hour from at least 3 accounts; an audited administrator pause; no automatic lockout. Key change or revocation ends grants; revoking one reader's grant does not stop a reader who still knows the key. Nothing already read, copied or downloaded can be recalled. Protected responses are private and not stored. Drafts stay admin-only; there is no unlisted or members-only level. | Must |
| FR-15 | Comments by email-verified readers (plain text). **Post-moderation** (owner, 2026-12-10, ADR-018 revised): a comment is public as soon as it passes the server-side validation and abuse checks (database-enforced). Readers can edit and delete their own public comments; an edit passes the same checks and shows a localised "Edited" mark. Readers can report comments. Anonymous visitors read public comments but cannot comment. Administrator: hide, remove, mark spam, restore, review reports; every moderation action audited. A reader can never make a hidden, spam or held comment public by editing it. Comments held under the earlier pre-moderation policy are never published automatically. Per-work comment toggle. | Must |

### Platform
| ID | Requirement | Priority |
|---|---|---|
| FR-16 | Privacy-conscious first-party visitor analytics and per-publication statistics (views, reads, reactions, comments). | Must |
| FR-18 | Dark and light modes, defaulting to the OS preference, persisted per device (and per account when signed in). | Must |
| FR-19 | Nepali (**default**) and English **interface** localisation; each work declares its own content language; works may be linked as translations of each other. **Translation links: reopened by the owner 2026-12-13 (audit A2), mandatory for V1; implemented (PR #13, migration 16) and verified automatically and on the dev project 2026-12-14 (`docs/status/2026-12-14-fr07-fr19-hosted-verification.md`); **accepted and closed by the owner 2026-12-14**. Plan `docs/plans/fr-19-translation-links.md`.** | Must |
| FR-20 | Responsive design for mobile, tablet and desktop. | Must |
| FR-22 | Search across published works (title, excerpt, body) in Nepali and English. **Basic literary search is in V1** (owner, 2026-12-12): title and catalogue metadata in Nepali and English; protected works found only through their public catalogue information. Body-text search is **deferred until after V1** (owner, 2026-12-13); the catalogue-field search is implemented (`docs/plans/fr-22-search.md`). | Should (V1: basic) |
| FR-23 | RSS/Atom feed of published works. **Deferred to after V1** (owner, 2026-12-12). | Could |

## 4. Non-functional requirements

| ID | Area | Requirement (measurable) |
|---|---|---|
| NFR-01 | Performance | LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 at p75 on a mid-range mobile on 4G (lab "Slow 4G" + real-user Web Vitals). LCP and CLS are measured in the lab today; **INP and real-user verification are assigned to Phase 8** (owner, 2026-12-13; criteria in ROADMAP Phase 8). |
| NFR-02 | Performance | Reading pages ship ≤ 120 KB compressed JS on first load; the editor and PDF viewer are lazy-loaded and excluded from reader bundles. **V1 application (owner, 2026-12-10/12):** enforced limits JS ≤ 160 KB and fonts ≤ 205 KB (230 KB on Nepali work pages); 120 KB JS stays the long-term objective, not yet met (ROADMAP OI-02, OI-41). |
| NFR-03 | Accessibility | WCAG 2.2 AA: zero serious/critical axe violations on all page templates; full keyboard operation; visible focus; contrast ≥ 4.5:1 for body text in both themes. |
| NFR-04 | Typography | Nepali text renders in Noto Serif Devanagari with correct conjuncts; no line-break or whitespace normalisation of verse. |
| NFR-05 | SEO | Server-rendered HTML, per-page metadata, canonical URLs, `hreflang` alternates, sitemap, robots, JSON-LD (`CreativeWork` subtypes). |
| NFR-06 | Reliability | Autosave never loses more than 5 s of typing under normal network conditions; failed saves are surfaced and retried. |
| NFR-07 | Maintainability | Strict TypeScript, no `any` in application code, generated DB types, modular feature folders, documented ADRs. |
| NFR-08 | Privacy | No third-party trackers or advertising cookies; no raw IP storage; GDPR-style data export/deletion for readers. |
| NFR-09 | Cost | Runs on free tiers (Vercel Hobby, Supabase Free) during development; no paid service is created without explicit approval. |
| NFR-10 | Browser support | Last 2 versions of evergreen browsers + Safari iOS 16+. |
| NFR-11 | Independence | Reading pages make no request to third-party services at runtime: fonts (including those of imported manga, e.g. Bangers and Patrick Hand) are self-hosted from an approved, licence-recorded list (owner, 2026-12-03). |

## 5. Security requirements

| ID | Requirement |
|---|---|
| SR-01 | All authentication and authorisation checks happen server-side; client checks are UX only. |
| SR-02 | Only the administrator can create, modify or publish works — enforced by **PostgreSQL RLS**, not only by the app. |
| SR-03 | Unpublished works, drafts and revisions are invisible to everyone except the admin at the database level. |
| SR-04 | All media lives in **private** storage (owner decision A1, M5, 2026-12-04). Readers receive only derived files of published, readable works through the publication-aware media route; originals and drafts are never served to readers. |
| SR-05 | Secure sessions: Supabase SSR cookie sessions, `Secure`, `SameSite=Lax`, short-lived access tokens, server-side verification. |
| SR-06 | All inputs validated with schemas at the server boundary; rich content validated against an allow-listed document schema; comments plain text only. |
| SR-07 | Upload validation: MIME sniffing by magic bytes, extension allow-list, size limits, image re-encoding (strips EXIF/GPS), PDF size/page limits. |
| SR-08 | Comment spam protection: rate limits enforced in the database (comments and edits), validation (length, links, duplicates), honeypot, CAPTCHA (free tier, e.g. Cloudflare Turnstile, approved in principle; **activation deferred to a pre-launch decision**, owner 2026-12-12, `docs/security/turnstile-review.md`), and post-moderation with reports (owner, 2026-12-10; replaces pre-moderation). |
| SR-09 | Secrets only in environment variables; `.env*` git-ignored; service-role key never shipped to the browser or used in reader-facing code paths. |
| SR-10 | Admin account requires MFA (TOTP); admin database writes require an `aal2` session. |
| SR-11 | Security headers: CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors 'none'`. |
| SR-12 | Versioned SQL migrations; documented backup and restore procedure tested at least once before launch. **Met 2026-12-13:** hosted restoration rehearsal (Option B) passed; repeat before launch if the backups change materially. |
| SR-13 | Audit log of admin actions (publish, unpublish, delete, moderation). |
| SR-14 | **Untrusted rich media** (owner, 2026-12-03): interactive HTML manga runs only in a sandboxed context that cannot reach the site's cookies, storage, session or APIs (separate origin or opaque-origin sandbox, its own restrictive CSP, no network access beyond its own files). SVG shown inline is sanitised to an allow-list (no scripts, event handlers, external references or `foreignObject`); otherwise SVG is shown only as an image. Unpublished media and previews are reachable only by the aal2 administrator (private bucket, short-lived signed URLs), never cached publicly or indexed. |

## 6. Content-integrity rules (non-negotiable)

1. Claude/automation never invents, edits or publishes literary content on the author's behalf. Seed and test data use clearly labelled placeholder text (e.g. "Lorem ipsum", "परीक्षण पाठ").
2. Nepali characters, punctuation (।, ॥, etc.), paragraphs and verse line breaks are stored and rendered byte-for-byte as authored (Unicode NFC normalisation only).
3. Deleting a work moves it to Trash (unpublished at once, restorable). Permanent deletion is a
   separate administrator action with the work's address typed again and a confirmation. Nothing
   is deleted automatically and there is no time limit (owner, M4, 2026-12-03; this replaces the
   original "soft delete for 30 days").

## 7. Out of scope (v1)

Multiple authors · paid subscriptions/paywalls · reader-submitted works · native mobile apps · newsletters · real-time chat · machine translation.

## 8. Open questions for the owner

1. Site name and domain: **undecided**. The UI uses a clearly marked placeholder name from `src/config/site.ts` until it is chosen.
2. ~~Default interface language~~: **Nepali** (decided 2026-12-02, ADR-017).
3. ~~Comment moderation~~: **post-moderation** (revised by the owner 2026-12-10, ADR-018; originally all comments held for approval, 2026-12-02).
4. ~~Reactions~~: Loved it, Heartbreaking, Thought-provoking, Beautiful, Emotional (decided 2026-12-02). Provisional Nepali labels set by the owner (FR-14).
5. ~~Commercial use~~: **non-commercial initially** (decided 2026-12-02), so Vercel Hobby is acceptable. Revisit before any monetisation.
6. Transactional email provider: **a pre-launch decision (Phase 8)**. Phase 5 uses the built-in
   Supabase email service on the development project (owner decision 1, 2026-12-10).
7. ~~PDF downloads~~: **configurable individually per publication** (decided 2026-12-02); the default for a new upload is off.
