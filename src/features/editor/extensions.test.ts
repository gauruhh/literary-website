import { getSchema } from "@tiptap/core";
import { Node as PMNode } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";
import { PLACEHOLDER_DOC, PLACEHOLDER_VERSE_NE } from "@/lib/content/doc/fixtures";
import { MARK_TYPES, NODE_TYPES, parseLiteraryDoc } from "@/lib/content/doc/model";
import { schemaExtensions } from "./extensions";

const schema = getSchema(schemaExtensions);

describe("editor schema", () => {
  it("has exactly the node and mark types the validator allows", () => {
    expect(Object.keys(schema.nodes).sort()).toEqual([...NODE_TYPES].sort());
    expect(Object.keys(schema.marks).sort()).toEqual([...MARK_TYPES].sort());
  });

  it("round-trips the placeholder document through ProseMirror unchanged", () => {
    const node = PMNode.fromJSON(schema, PLACEHOLDER_DOC);
    node.check(); // content expressions and marks are valid for this schema
    const json = node.toJSON();
    expect(json).toEqual(PLACEHOLDER_DOC);
    expect(parseLiteraryDoc(json)).toMatchObject({ ok: true });
  });

  it("keeps verse whitespace exactly inside ProseMirror", () => {
    const node = PMNode.fromJSON(schema, {
      type: "doc",
      content: [{ type: "verse", content: [{ type: "text", text: PLACEHOLDER_VERSE_NE }] }],
    });
    expect(node.firstChild!.textContent).toBe(PLACEHOLDER_VERSE_NE);
    expect(node.firstChild!.type.spec.whitespace).toBe("pre");
    expect(node.firstChild!.type.spec.code).toBe(true);
  });

  it("refuses marks outside their allowed places", () => {
    const linked = {
      type: "doc",
      content: [
        {
          type: "verse",
          content: [
            { type: "text", text: "x", marks: [{ type: "link", attrs: { href: "https://a.b" } }] },
          ],
        },
      ],
    };
    expect(() => PMNode.fromJSON(schema, linked).check()).toThrow();
  });
});
