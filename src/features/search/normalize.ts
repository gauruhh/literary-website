/*
 * FR-22 search: the one normalisation applied to both the query and the searchable fields,
 * for matching only. What is displayed is never changed (hard rule 2).
 *
 * 1. Invisible characters removed: zero-width joiner and non-joiner (U+200D, U+200C), zero-width
 *    space, word joiner, byte-order mark and soft hyphen, so "क्‍ष" typed with or without a
 *    joiner matches.
 * 2. Unicode NFC (as stored).
 * 3. Lower case (`toLowerCase()` is locale-independent; it changes Latin and other cased scripts,
 *    never Devanagari).
 * 4. Devanagari digits ०–९ read as 0–9.
 * 5. Punctuation and symbols (। and ॥ included) and every kind of white space become one space.
 */

const INVISIBLE = /[­​-‍⁠﻿]/g;
const DEVANAGARI_DIGIT = /[०-९]/g;
const SEPARATORS = /[\s\p{P}\p{S}]+/gu;

export function normalizeForSearch(text: string): string {
  return text
    .replace(INVISIBLE, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(DEVANAGARI_DIGIT, (digit) => String(digit.charCodeAt(0) - 0x0966))
    .replace(SEPARATORS, " ")
    .trim();
}
