/*
 * Paste guard (OI-27). Pasting outside a Verse block lets the editor split the text into
 * paragraphs: line breaks become paragraph breaks, blank lines disappear and, when the
 * clipboard also carries formatted (HTML) text, spaces and tabs may be collapsed. This module
 * decides, from the clipboard's plain text BEFORE anything is transformed, whether that could
 * lose formatting the author meant. The editor then asks the author (keep as verse, paste as
 * prose, or cancel); ordinary prose pastes are never interrupted.
 */

export type PasteRisk = "blank-lines" | "indentation" | "tabs" | "spaces" | "line-end-spaces";

/** Line feeds only (what ProseMirror itself does when pasting into verse). */
export function normalizeLineEnds(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

/**
 * The kinds of whitespace in `text` that pasting as prose could lose. Empty when the paste is
 * ordinary: a single line, or paragraphs separated by single blank lines with no indentation,
 * tabs or runs of spaces (the usual shape of prose copied from a page).
 */
export function formattingAtRisk(text: string): PasteRisk[] {
  const lines = normalizeLineEnds(text).split("\n");
  if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop(); // one final line end
  if (lines.length < 2) return [];

  const risks = new Set<PasteRisk>();
  const blank = lines.map((line) => line.trim() === "");
  let adjacentText = false;
  let blankRun = 0;
  let longestBlankRun = 0;
  lines.forEach((line, i) => {
    if (blank[i]) {
      blankRun += 1;
      longestBlankRun = Math.max(longestBlankRun, blankRun);
      if (line.length > 0) risks.add("line-end-spaces"); // a "blank" line holding whitespace
      return;
    }
    blankRun = 0;
    if (i > 0 && !blank[i - 1]) adjacentText = true;
    if (/^[ \t]/.test(line)) risks.add("indentation");
    if (line.includes("\t")) risks.add("tabs");
    if (/\S {2,}\S/.test(line)) risks.add("spaces");
    if (/[ \t]$/.test(line)) risks.add("line-end-spaces");
  });
  // Blank lines between lines that also break singly (stanzas), or several blank lines in a
  // row, cannot be kept as prose paragraphs.
  if ((blank.some(Boolean) && adjacentText) || longestBlankRun >= 2) risks.add("blank-lines");
  return [...risks];
}

const describe: Record<PasteRisk, string> = {
  "blank-lines": "blank lines between lines",
  indentation: "indented lines",
  tabs: "tabs",
  spaces: "runs of several spaces",
  "line-end-spaces": "spaces at the ends of lines",
};

/** Plain-English list for the dialog, e.g. "blank lines between lines, indented lines and tabs". */
export function describeRisks(risks: PasteRisk[]): string {
  const parts = risks.map((risk) => describe[risk]);
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}
