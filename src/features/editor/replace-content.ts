import { EditorState } from "@tiptap/pm/state";

/**
 * OI-43: the editor's own text replacements (restoring a version from History, "Use the saved
 * version" after a conflict, restoring a local recovery copy) start a new editing session.
 *
 * TipTap's `setContent` records the replacement as an ordinary undoable step, so Undo could
 * step back across it and bring the replaced text back, and autosave would then store that
 * older text without any conflict or history entry. A fresh state keeps the plugins (and so
 * the schema, history and input handling) but starts with an empty undo history.
 */
export function freshEditorState(current: EditorState, json: unknown): EditorState {
  return EditorState.create({
    schema: current.schema,
    doc: current.schema.nodeFromJSON(json),
    plugins: current.plugins,
  });
}
