# FR-07: image-with-caption block (technical plan for review)

Status: **approved in principle by the owner 2026-12-13 (F1 to F4); implemented for review**
on branch `fr-07-fr-19` (draft PR #13), with migration 16 not yet applied to any hosted project.

**Owner decisions (2026-12-13), as implemented:**
- **F1:** an informative image needs meaningful alt text. An explicit **decorative** choice
  (document attribute `decorative: true`) requires empty alt text. Enforced by the editor panel,
  the preview and, authoritatively, the database at publication.
- **F2:** optional caption with the existing safe inline formatting (bold, italic, validated
  links, line breaks; no notes).
- **F3:** +10 s of reading time per figure.
- **Image-only works (owner, 2026-12-14):** a valid image alone is a complete work or
  chapter; no caption or prose is required. An empty or invalid image reference is never
  content. Migration 16 changed accordingly; new checksum in the runbook.
- **F4:** one combined migration 16, after independent database tests (pgTAP 140 and 150) and the
  security review (`docs/security/migration-16-review.md`).

Where this plan's text below differs (for example the alternative "decorative option added
later"), the decisions above apply. Draft and revision media references: the application has
no media-deletion action and an image cannot be moved to another work; see review finding F2.

## Background

FR-07 is a mandatory V1 requirement, confirmed by the owner on 2026-12-13 after the Phase 0–6
audit (finding A1):
- it was in Phase 3's scope as "figure";
- M2 recorded it as "M5, with media";
- M5 built media for manga and PDF works only.

Poems, stories, essays and personal writings cannot contain an image today. Phase 3's acceptance
criterion is reopened until this is implemented and verified.

**A migration is required: migration 16** (section 6). It can be combined with FR-19's, so that
there is one review, Backup, apply and verification cycle.

## 1. What the author gets

**Inserting an image:**
- The editor's toolbar gets an **Image** button, available in poems, stories, essays and
  chapters, and in personal writings, which are essays.
- It opens a picker of the work's media library: images already uploaded, with thumbnails, size
  and alt text. Uploading a new image uses the existing pipeline: signed upload, byte sniffing,
  sharp re-encoding, metadata stripping, 480/960/1600 px WebP variants and the original kept
  byte for byte.
- No URL field: **an image can only come from the site's own private media library**. No
  external image service, no hotlinking.

**The block:**
- The block is an image with **alternative text** and an optional **caption**.
- The caption is written in the block, as text with bold, italic and links, like a paragraph.
- A figure is a block of its own between other blocks. It is never placed inside verse, so the
  verse rules (whitespace, line breaks, hanging indent) are untouched.

**Alternative text:**
- **Required before publishing** (DESIGN.md section 7).
- It is prefilled from the media item's alt text in the work's language, and the author can
  change it for this use.
- It is stored in the document, so it is versioned with the text.

**Replace and remove:**
- A selected figure offers **Replace image** (the same picker; the caption and alt text stay)
  and **Remove image**.
- Removing deletes the block, never the media item. Media is never deleted automatically: it
  stays in the library, the backups and the export.
- Everything is keyboard-operable, with native buttons and 24 px targets.

**Paste:** pasted HTML images are still dropped, as now. Images enter only through the picker.

## 2. Document model (ADR-025 extended)

A new block `figure` in the allow-list (`src/lib/content/doc/model.ts`), shared by the editor and
every Server Action:

```
{ type: "figure",
  attrs: { mediaId: <uuid of an image ORIGINAL>, alt: <text, 1–1000 chars, clean> },
  content: <inline: text, hardBreak, bold/italic/link> (optional caption) }
```

- **`mediaId` names the original.** The reader is served its derived variants; the original is
  never served (SR-04).
- **Validation:**
  - strict object;
  - `mediaId` a UUID;
  - `alt` NFC, clean text, required, but may be empty in a draft (the author may not have
    written it yet);
  - the caption follows paragraph rules;
  - figures are allowed only at the top level.
- **Drafts and revisions:** the figure is part of the document, so autosave, version checks,
  revisions, restore, conflict handling and local recovery all apply unchanged.
- **Editor:** a TipTap node in `extensions.ts`, kept identical to the validator by the existing
  schema-equality test. No new package: TipTap's own node API only.

## 3. Publishing and access (database, migration 16)

The publish functions (`publish_work`, `publish_section`) do three things.

**1. Refuse to publish** when a figure is invalid:
- its `mediaId` is not an image original in the library;
- its alt text is empty;
- the message names the figure's position, never its text.

**2. Record the published figures** in a new column per snapshot:
- `works.published_media_ids uuid[]` and `work_sections.published_media_ids uuid[]`;
- each holds the originals referenced by the published document;
- GIN-indexed;
- not writable through the API, like every publishing column since migration 11.

**3. Make figures servable.** `private.is_media_public(id)` gains:
- a derived file whose original is in a **readable** work's published figures
  (`private.can_read_work(work)`);
- or in a **public chapter's** published figures (`private.is_section_public(section)`).

**Consequences**, the same as for covers, PDFs and manga pages today:

| Case | Behaviour |
|---|---|
| Public work, published | Variants served to everyone through `/media/<id>` (`private, no-cache` plus ETag, rechecked on every request) |
| **Protected work** | Variants served only to a reader with a current grant, and to the administrator. The catalogue never shows figures (its `opening_doc` is null for protected works), and the landing page shows none |
| Draft only, or edited but not republished | Not servable to readers (drafts are admin-only); the aal2 administrator sees them in the editor and the preview through the existing admin path |
| Unpublished, Trashed, key changed, grant revoked | No longer servable on the next request: the check runs per request, never from a cache |
| Original file | Never served (AM1) |

**Audit:** publication is already audited. Figures add no new audit action.

## 4. Reading pages

The renderer (`src/lib/content/doc/render.tsx`) gets a `figure` case. It produces server HTML
only, with **no client JavaScript**: work pages are at 159 of 160 KB, and this adds 0 KB.

```
<figure>
  <img src="/media/<960 variant>" srcset="…480w, …960w, …1600w"
       sizes="(min-width: 48rem) 48rem, 100vw" width=… height=…
       alt="…" loading="lazy" decoding="async">
  <figcaption lang="<work lang>">…</figcaption>
</figure>
```

- **Layout and performance:**
  - `width` and `height` come from the media row, so there is no layout shift (CLS budget);
  - figures sit inside the existing `layout-reading` column;
  - the first figure is not lazy when it is the first block, so the LCP image starts early.
- **Visual styling** (frame, caption typography, wide figures) is Phase 7 artistic work: V1 uses
  plain tokens only.
- **Lists and search:**
  - excerpts on listing cards skip figures (text only);
  - search, which covers catalogue fields only, is unaffected;
  - `search_tsv` includes caption text, like other text.
- **Reading time and word count:**
  - caption words count as text;
  - reading time adds **10 seconds per figure** (decision F3).
- **Accessibility:** the image's `alt`, a `figcaption` associated by `<figure>`, and no
  information carried only by the image.

## 5. Export, backups and restoration

- **Export ZIP:**
  - the document JSON already contains figures;
  - **Export with media files** (the existing option) adds each referenced original, byte for
    byte, under `media/`, as it does for manga and PDF works;
  - the plain export names each figure's media id in `manifest.json` and says the files are in
    the media export;
  - the `.txt` copy shows `[Image: <alt>] <caption>`.
- **Backups:**
  - media rows and Storage objects (originals and variants) are already in the encrypted
    Backups, and documents are in the database dump;
  - the new column is plain data;
  - the restore test and drill apply migration 16 from scratch and compare fingerprints;
  - `drill-fingerprint.sql` gains the new column.
- **Option B:** not invalidated. The backup format is unchanged; only a new column and function
  bodies change. Repeating the hosted rehearsal before launch stays as already decided: if the
  backups change materially.

## 6. Migration 16 (FR-07 part)

**Changes:**
- `works.published_media_ids uuid[] not null default '{}'` and the same column on
  `work_sections`, each with a GIN index;
- `publish_work` and `publish_section`, replaced: same signatures, plus figure validation and
  recording;
- `unpublish` keeps the column, which is harmless because servability checks readability;
- `private.is_media_public`, replaced;
- no new table and no new grant.

**Security review:**
- every function stays invoker over a definer, with `search_path = ''`;
- no new grant to `anon`;
- `010_schema_guards` stays green;
- pgTAP 140 tests:
  - anonymous and reader access to a figure's variants of a public work, a protected work (with
    and without a grant, after revocation and key change), a draft, an unpublished work and a
    Trashed work;
  - the original is never served;
  - publishing is refused for a missing or non-image `mediaId` and for empty alt text;
  - the column cannot be written through the API.

## 7. Tests and acceptance criteria

| Criterion | Evidence |
|---|---|
| Insert, caption, alt text, replace and remove, by keyboard; the figure survives autosave, revision restore and conflict choices | `e2e-auth/figures.spec.ts`, unit tests for the model |
| Publishing refused without alt text; refused for a foreign or non-image id (also by a direct RPC) | E2E and pgTAP |
| Public page shows the image with `alt`, `figcaption` and `srcset`; no CLS; no added JavaScript; JS and font limits unchanged (measured) | E2E, performance harness |
| Protected work: images only with a grant; gone after revoke or key change; never on the landing page or catalogue | E2E (3 browsers, with C7) and pgTAP |
| Unpublish and Trash: images refused on the next request | E2E |
| Export contains the originals byte for byte and a text copy with `[Image: alt]` | E2E (`unzip -t`, hashes) |
| Backup restore test and drill pass with figures in fixtures | CI |
| axe clean, 320 px reflow, both themes and both languages | E2E |
| Verse golden tests unchanged | Unit |

## 8. Effort, order and risks

- **Effort:** about 3–4 days including tests and review, done together with FR-19.
- **Order:**
  1. this plan approved;
  2. migration 16 written with pgTAP, then reviewed;
  3. owner: Backup, apply, Backup;
  4. read-only verification;
  5. application and tests;
  6. CI;
  7. the repeated Phase 3 acceptance check.
- **Risks:**
  - a large first image becoming the LCP element (mitigated by `srcset` and `sizes`, and
    measured);
  - the export growing with images (originals are already exported for manga).

## 9. Decisions for the owner

**F1. Is alternative text required before publishing?**
- **Recommended: required, for every figure.**
  - Matches DESIGN.md section 7 and WCAG 1.1.1.
  - Publishing is refused, naming the figure's position, until each figure has alt text.
  - A purely decorative image cannot be published until a "decorative" option is added later.
- **Alternative: an explicit "decorative image" checkbox, stored as empty alt (`alt=""`).**
  - More flexible for ornaments and dividers.
  - Adds one attribute and one validation rule now.
  - There is a risk of the box being ticked to skip writing alt text.
- **Alternative: optional alt text.** Not recommended: it breaks the accessibility requirement
  (NFR-03), and axe would flag the missing text.

**F2. What may a caption contain?**
- **Recommended: the same inline content as a paragraph** (text, line breaks, bold, italic,
  links; links are checked as now).
  - Captions can credit a source or name a translator with a link.
  - No new validation code, because it reuses the paragraph rules.
- **Alternative: plain text only.**
  - Simpler to render.
  - Removes the possibility of emphasis or a source link.
  - Changing it later is a model change, kept backward-compatible.

**F3. How do figures count towards reading time?**
- **Recommended: +10 seconds per figure.**
  - Reading time changes only on works with figures.
  - Recomputed when a work is (re)published, like the word count.
- **Alternative: not counted.** Simplest, but slightly underestimates illustrated works.
- **Alternative: +12 s for the first figure, decreasing for later ones** (a common
  convention). More precise, but harder to explain. Not recommended for V1.
- Captions count as words in every option.

**F4. One combined migration 16 for FR-07 and FR-19?**
- **Recommended: yes**, with one review, one pre-migration Backup, one application and one
  verification. Both features change `works`-related functions and pgTAP, so reviewing them
  together catches interactions.
- **Alternative: two migrations, 16 and 17.**
  - Each is smaller and can be applied separately.
  - The cost is two Backup, apply and verify cycles for the owner.
  - It allows shipping one feature first if the other's review raises questions.

Scope, risks and rollback of the combined migration: `docs/plans/migration-16-scope.md`.
