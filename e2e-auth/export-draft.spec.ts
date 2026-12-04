import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { quote, signInWithCode, sql } from "./support";

/**
 * The export keeps unpublished draft text out of `published/` (M4 live check step 6 follow-up).
 * A fabricated published work and a published chapter each get a later draft edit carrying a
 * unique marker; the real export route builds the ZIP, which is read with Python's zipfile.
 * The marker must be in `draft/` only, `published/` must equal the stored published snapshot
 * exactly, and exporting must change nothing in the database. All text is labelled placeholder
 * (rule 1); the data exists only in the CI database.
 */

const run = Date.now();
const MARKER = `PLACEHOLDER-UNPUBLISHED-MARKER-${run}`;
const CHAPTER_MARKER = `PLACEHOLDER-UNPUBLISHED-CHAPTER-MARKER-${run}`;
const slug = `e2e-export-draft-${run}`;
const chapterSlug = `e2e-export-draft-chapter-${run}`;

const verse = (text: string) =>
  JSON.stringify({ type: "doc", content: [{ type: "verse", content: [{ type: "text", text }] }] });
const paragraph = (text: string) =>
  JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });

// Published texts: Nepali placeholder verse with an indent, a tab and a blank line.
const PUBLISHED_VERSE =
  "नमुना पङ्क्ति १ (placeholder)\n    नमुना पङ्क्ति २\n\tनमुना पङ्क्ति ३ ॥\n\nplaceholder line four";
const DRAFT_VERSE = `${PUBLISHED_VERSE}\n${MARKER}`;
const PUBLISHED_CHAPTER = "placeholder published chapter line";
const DRAFT_CHAPTER = `${PUBLISHED_CHAPTER} ${CHAPTER_MARKER}`;

const work = { id: "", title: `Placeholder export draft ${run}` };
let chapterId = "";

/** Every source field the export reads, plus the timestamps that any write would move. */
const sourceState = () =>
  sql(
    `select concat_ws('|', w.status, w.published_version, w.published_at, w.updated_at,
              md5(w.published_doc::text), md5(d.doc::text), d.version, d.updated_at,
              md5(s.published_doc::text), md5(sd.doc::text), s.updated_at, sd.updated_at,
              (select count(*) from public.work_revisions where work_id = w.id),
              (select count(*) from public.audit_log where entity_id in (w.id, s.id)))
     from public.works w
     join public.work_drafts d on d.work_id = w.id
     join public.work_sections s on s.work_id = w.id
     join public.work_section_drafts sd on sd.section_id = s.id
     where w.id = ${quote(work.id)}`,
  );

/** Same JSON value as Postgres stores it (key order and spacing aside). */
const sameJson = (exported: unknown, column: string) =>
  sql(`select (${quote(JSON.stringify(exported))}::jsonb = (${column}))::text`);

test("the export keeps unpublished draft text out of published/ (work and chapter)", async ({
  page,
}) => {
  await signInWithCode(page);

  // A work published through the admin interface, then edited in its draft only.
  work.id = sql(
    `with w as (insert into public.works (kind, slug, lang) values ('poem', ${quote(slug)}, 'ne') returning id),
          d as (insert into public.work_drafts (work_id, title, doc) select id, ${quote(work.title)}, ${quote(verse(PUBLISHED_VERSE))}::jsonb from w)
     select id from w`,
  );
  // A published chapter whose draft differs from its published text.
  chapterId = sql(
    `with s as (insert into public.work_sections (work_id, position, slug, status, title, published_doc, published_at)
                values (${quote(work.id)}, 1, ${quote(chapterSlug)}, 'published', 'Placeholder export chapter',
                        ${quote(paragraph(PUBLISHED_CHAPTER))}::jsonb, now()) returning id),
          d as (insert into public.work_section_drafts (section_id, title, doc)
                select id, 'Placeholder export chapter', ${quote(paragraph(DRAFT_CHAPTER))}::jsonb from s)
     select id from s`,
  );
  await page.goto(`/admin/works/${work.id}/preview`);
  await page.getByRole("button", { name: "Publish this version" }).click();
  await expect(page).toHaveURL(/\?published=1$/);
  sql(
    `update public.work_drafts set doc = ${quote(verse(DRAFT_VERSE))}::jsonb, version = version + 1
     where work_id = ${quote(work.id)}`,
  );
  expect(sql(`select status from public.works where id = ${quote(work.id)}`)).toBe("published");
  expect(
    sql(
      `select (published_doc::text like ${quote(`%${MARKER}%`)})::text from public.works where id = ${quote(work.id)}`,
    ),
  ).toBe("false");

  const before = sourceState();

  // The real export route, with the admin session.
  const response = await page.request.get(`/admin/works/${work.id}/export`);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("application/zip");
  const path = `test-results/${slug}.zip`;
  writeFileSync(path, await response.body());
  const files = JSON.parse(
    execFileSync(
      "python3",
      [
        "-I",
        "-c",
        [
          "import sys, zipfile, json",
          "z = zipfile.ZipFile(sys.argv[1])",
          "assert z.testzip() is None",
          "print(json.dumps({n: z.read(n).decode('utf-8') for n in z.namelist()}))",
        ].join("\n"),
        path,
      ],
      { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
    ),
  ) as Record<string, string>;

  const folder = `chapters/001-${chapterSlug}`;
  const names = [
    "draft/work.json",
    "draft/work.txt",
    "published/work.json",
    "published/work.txt",
    `${folder}/draft.json`,
    `${folder}/draft.txt`,
    `${folder}/published.json`,
    `${folder}/published.txt`,
  ];
  expect(Object.keys(files)).toEqual(expect.arrayContaining(names));

  // The work: the marker is in the draft files only.
  expect(files["draft/work.json"]).toContain(MARKER);
  expect(files["draft/work.txt"]).toContain(MARKER);
  expect(files["published/work.json"]).not.toContain(MARKER);
  expect(files["published/work.txt"]).not.toContain(MARKER);
  // The chapter: the same.
  expect(files[`${folder}/draft.json`]).toContain(CHAPTER_MARKER);
  expect(files[`${folder}/draft.txt`]).toContain(CHAPTER_MARKER);
  expect(files[`${folder}/published.json`]).not.toContain(CHAPTER_MARKER);
  expect(files[`${folder}/published.txt`]).not.toContain(CHAPTER_MARKER);
  // No other file (README, manifest) carries either marker.
  for (const [name, text] of Object.entries(files)) {
    if (!name.includes("draft")) {
      expect(text, name).not.toContain(MARKER);
      expect(text, name).not.toContain(CHAPTER_MARKER);
    }
  }

  // published/ is the stored published snapshot exactly; draft/ is the stored draft exactly.
  const doc = (name: string) => (JSON.parse(files[name]!) as { doc: unknown }).doc;
  const workWhere = `from public.works where id = ${quote(work.id)}`;
  expect(sameJson(doc("published/work.json"), `select published_doc ${workWhere}`)).toBe("true");
  expect(
    sameJson(
      doc("draft/work.json"),
      `select doc from public.work_drafts where work_id = ${quote(work.id)}`,
    ),
  ).toBe("true");
  const sectionWhere = `from public.work_sections where id = ${quote(chapterId)}`;
  expect(sameJson(doc(`${folder}/published.json`), `select published_doc ${sectionWhere}`)).toBe(
    "true",
  );
  expect(
    sameJson(
      doc(`${folder}/draft.json`),
      `select doc from public.work_section_drafts where section_id = ${quote(chapterId)}`,
    ),
  ).toBe("true");
  // The readable copy keeps the published verse byte for byte (indent, tab, blank line).
  expect(files["published/work.txt"]).toContain(PUBLISHED_VERSE);
  expect(files[`${folder}/published.txt`]).toContain(PUBLISHED_CHAPTER);

  // The manifest reports the two versions separately.
  const manifest = JSON.parse(files["manifest.json"]!) as {
    work: { draftVersion: number; publishedVersion: number };
  };
  expect(manifest.work.draftVersion).toBeGreaterThan(manifest.work.publishedVersion);

  // Exporting wrote nothing.
  expect(sourceState()).toBe(before);
});
