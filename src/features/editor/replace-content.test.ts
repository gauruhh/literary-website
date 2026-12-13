import { getSchema } from "@tiptap/core";
import { history, redo, undo } from "@tiptap/pm/history";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { schemaExtensions } from "./extensions";
import { freshEditorState } from "./replace-content";

const schema = getSchema(schemaExtensions);

const paragraph = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

function typed(state: EditorState, text: string): EditorState {
  const end = TextSelection.atEnd(state.doc);
  return state.apply(state.tr.setSelection(end).insertText(text));
}

function canUndo(state: EditorState): boolean {
  return undo(state);
}

describe("freshEditorState (OI-43)", () => {
  const start = EditorState.create({
    schema,
    doc: schema.nodeFromJSON(paragraph("Placeholder base.")),
    plugins: [history()],
  });

  it("replaces the text and keeps the plugins", () => {
    const fresh = freshEditorState(start, paragraph("Placeholder restored."));
    expect(fresh.doc.textContent).toBe("Placeholder restored.");
    expect(fresh.plugins).toEqual(start.plugins);
  });

  it("leaves nothing to undo, so Undo cannot bring the replaced text back", () => {
    let state = typed(start, " Placeholder typed before.");
    expect(canUndo(state)).toBe(true);
    state = freshEditorState(state, paragraph("Placeholder restored."));
    expect(canUndo(state)).toBe(false);
    expect(redo(state)).toBe(false);
  });

  it("undoes typing after the replacement only as far as the replacement", () => {
    let state = freshEditorState(
      typed(start, " Placeholder typed before."),
      paragraph("Placeholder restored."),
    );
    state = typed(state, " Placeholder typed after.");
    let steps = 0;
    while (steps < 20) {
      let next: EditorState | null = null;
      if (!undo(state, (tr) => (next = state.apply(tr)))) break;
      state = next!;
      steps += 1;
    }
    expect(state.doc.textContent).toBe("Placeholder restored.");
  });

  it("shows the defect it prevents: an ordinary replacement step can be undone", () => {
    // What TipTap's setContent does: replace the whole document as an undoable step.
    let state = typed(start, " Placeholder typed before.");
    const replacement = schema.nodeFromJSON(paragraph("Placeholder restored."));
    state = state.apply(state.tr.replaceWith(0, state.doc.content.size, replacement.content));
    let next: EditorState | null = null;
    expect(undo(state, (tr) => (next = state.apply(tr)))).toBe(true);
    // The restored text is gone again: Undo brought back the replaced text.
    expect(next!.doc.textContent).not.toContain("Placeholder restored.");
    expect(next!.doc.textContent).toContain("Placeholder base.");
  });
});
