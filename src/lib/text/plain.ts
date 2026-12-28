import { z } from "zod";

/** Control characters other than line breaks and tabs: nobody typed them, no page shows them. */
const UNSEEN = /[^\P{Cc}\n\t]/gu;

/**
 * Something a person wrote, as plain text: NFC (the database accepts nothing else), one kind of
 * line break, not empty, no longer than `max`. No word or mark is changed.
 */
export const plainText = (max: number) =>
  z
    .string()
    .transform((value) => value.replace(/\r\n?/g, "\n").replace(UNSEEN, "").normalize("NFC"))
    .pipe(
      z
        .string()
        .max(max)
        .refine((value) => value.trim() !== ""),
    );
