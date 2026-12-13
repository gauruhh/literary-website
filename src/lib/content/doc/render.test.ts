import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PLACEHOLDER_DOC, PLACEHOLDER_VERSE_NE } from "./fixtures";
import { parseLiteraryDoc, type LiteraryDoc } from "./model";
import { LiteraryText } from "./render";

const labels = {
  notes: "Notes",
  backToText: (n: string) => `Back to note ${n} in the text`,
  noteReference: (n: string) => `Note ${n}`,
};

function render(doc: unknown, lang = "ne"): string {
  const parsed = parseLiteraryDoc(doc);
  if (!parsed.ok) throw new Error(`fixture invalid: ${parsed.issues.join(", ")}`);
  return renderToStaticMarkup(createElement(LiteraryText, { doc: parsed.doc, lang, labels }));
}

/** What React's text escaping produces for a string (to find exact text in the markup). */
const escaped = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");

describe("LiteraryText (allow-listed renderer)", () => {
  it("renders every node of the model with its own element", () => {
    const html = render(PLACEHOLDER_DOC);
    expect(html).toContain('<div lang="ne" class="literary-text"');
    expect(html).toContain('<blockquote class="doc-epigraph">');
    expect(html).toContain('<div class="doc-dedication">');
    expect(html).toContain("<h2>");
    expect(html).toContain("<h3>");
    expect(html).toContain('<div class="verse doc-verse">');
    expect(html).toContain('<hr class="doc-section-break"/>');
    expect(html).toContain("<strong>dolor</strong>");
    expect(html).toContain("<em>Placeholder </em>");
    expect(html).toContain("<br/>");
    expect(html).toContain('<blockquote class="doc-pull-quote">');
    expect(html).toContain('<p class="doc-blank" aria-hidden="true"></p>');
  });

  it("keeps verse byte for byte: indentation, tabs, blank-line stanzas, trailing spaces, ZWJ/ZWNJ", () => {
    const html = render({
      type: "doc",
      content: [{ type: "verse", content: [{ type: "text", text: PLACEHOLDER_VERSE_NE }] }],
    });
    expect(html).toContain(escaped(PLACEHOLDER_VERSE_NE));
    // Nothing is collapsed or substituted.
    expect(html).not.toContain("&nbsp;");
    expect(html).not.toContain("&#160;");
  });

  it("escapes text: markup typed by the author is shown, never interpreted", () => {
    const html = render({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: '<img src=x onerror="alert(1)">' }] },
      ],
    });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });

  it("re-checks links when rendering and never renders an unsafe one as a link", () => {
    const unsafe = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "placeholder",
              marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
            },
          ],
        },
      ],
    } as unknown as LiteraryDoc; // bypasses validation on purpose
    const html = renderToStaticMarkup(
      createElement(LiteraryText, { doc: unsafe, lang: "en", labels }),
    );
    expect(html).not.toContain("<a");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("placeholder");
  });

  it("marks external links noopener noreferrer and leaves site links plain", () => {
    const html = render(
      {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "a",
                marks: [{ type: "link", attrs: { href: "https://example.org/" } }],
              },
              { type: "text", text: "b", marks: [{ type: "link", attrs: { href: "/ne/poetry" } }] },
            ],
          },
        ],
      },
      "en",
    );
    expect(html).toContain('<a href="https://example.org/" rel="noopener noreferrer">a</a>');
    expect(html).toContain('<a href="/ne/poetry">b</a>');
  });

  it("numbers notes in the work's digits, with links both ways", () => {
    const html = render(PLACEHOLDER_DOC, "ne");
    expect(html).toContain('<a id="fnref-1" href="#fn-1" aria-label="Note १">१</a>');
    expect(html).toContain('<li id="fn-1"><span class="doc-note-number">१.</span>');
    expect(html).toContain(escaped("नमुना टिप्पणी — placeholder note."));
    expect(html).toContain('href="#fnref-1" aria-label="Back to note १ in the text"');
    const english = render(PLACEHOLDER_DOC, "en");
    expect(english).toContain(">1</a>");
  });

  it("prefixes note anchors so two documents can share a page", () => {
    const parsed = parseLiteraryDoc(PLACEHOLDER_DOC);
    if (!parsed.ok) throw new Error("fixture invalid");
    const html = renderToStaticMarkup(
      createElement(LiteraryText, { doc: parsed.doc, lang: "ne", labels, idPrefix: "ch2-" }),
    );
    expect(html).toContain('id="ch2-fnref-1"');
    expect(html).toContain('id="ch2-fn-1"');
  });

  it("renders an empty document as an empty container without notes", () => {
    const html = render({ type: "doc", content: [] }, "en");
    expect(html).toBe('<div lang="en" class="literary-text" data-testid="literary-text"></div>');
  });
});

describe("essay side-notes (Phase 4 R3)", () => {
  const doc = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Placeholder sentence" },
          { type: "footnote", attrs: { note: "Placeholder note <b>one</b>" } },
        ],
      },
    ],
  };
  const parsed = parseLiteraryDoc(doc);
  if (!parsed.ok) throw new Error("fixture invalid");
  const html = (sidenotes: boolean) =>
    renderToStaticMarkup(
      createElement(LiteraryText, { doc: parsed.doc, lang: "en", labels, sidenotes }),
    );

  it("are off by default: the markup is unchanged", () => {
    expect(html(false)).not.toContain("doc-sidenote");
  });

  it("repeat each note beside its reference, escaped and hidden from assistive technology", () => {
    const markup = html(true);
    expect(markup).toContain(
      '<span class="doc-sidenote" aria-hidden="true"><span class="doc-note-number">1.</span> Placeholder note &lt;b&gt;one&lt;/b&gt;</span>',
    );
    // The accessible notes list and the link to it are still there, once.
    expect(markup.match(/id="fn-1"/g)).toHaveLength(1);
    expect(markup).toContain('href="#fn-1"');
  });
});

describe("LiteraryText figures (FR-07)", () => {
  const id = "0f000000-0000-4000-8000-000000000001";
  const doc = (decorative: boolean, alt: string) => ({
    type: "doc",
    content: [
      {
        type: "figure",
        attrs: { mediaId: id, alt, decorative },
        content: [{ type: "text", text: "Placeholder <caption>" }],
      },
    ],
  });
  const figures = {
    [id]: [
      { id: "0f000000-0000-4000-8000-0000000000a1", width: 480, height: 320 },
      { id: "0f000000-0000-4000-8000-0000000000a2", width: 960, height: 640 },
    ],
  };
  const renderWith = (input: unknown, withFigures: boolean) => {
    const parsed = parseLiteraryDoc(input);
    if (!parsed.ok) throw new Error("fixture invalid");
    return renderToStaticMarkup(
      createElement(LiteraryText, {
        doc: parsed.doc,
        lang: "en",
        labels,
        figures: withFigures ? figures : undefined,
      }),
    );
  };

  it("renders the served copies with alt text, sizes and an escaped caption", () => {
    const html = renderWith(doc(false, 'Placeholder "alt"'), true);
    expect(html).toContain('<figure class="doc-figure">');
    expect(html).toContain('src="/media/0f000000-0000-4000-8000-0000000000a2"');
    expect(html).toContain("/media/0f000000-0000-4000-8000-0000000000a1 480w");
    expect(html).toContain('width="960" height="640"');
    expect(html).toContain('alt="Placeholder &quot;alt&quot;"');
    expect(html).toContain("<figcaption><span>Placeholder &lt;caption&gt;</span></figcaption>");
    expect(html).not.toContain(id); // the original is never referenced
  });

  it("gives a decorative image empty alt text", () => {
    expect(renderWith(doc(true, ""), true)).toContain('alt=""');
  });

  it("renders only the caption when no copy may be served", () => {
    const html = renderWith(doc(false, "Placeholder"), false);
    expect(html).not.toContain("<img");
    expect(html).toContain("<figcaption>");
  });
});
