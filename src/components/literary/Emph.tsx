import { Fragment } from "react";

/**
 * Interface headings with one emphasised phrase, written *like this* in the message catalogue
 * (the approved specimens' italic word, e.g. "The author's *favourites*."). Emphasis is
 * typographic only; Nepali strings carry no markers (no synthesised italic in Devanagari).
 */
export function Emph({ text }: { text: string }) {
  return text
    .split("*")
    .map((part, index) =>
      index % 2 === 1 ? <em key={index}>{part}</em> : <Fragment key={index}>{part}</Fragment>,
    );
}

/** The same heading as plain text (for accessible names and metadata). */
export const plainText = (text: string) => text.replace(/\*/g, "");
