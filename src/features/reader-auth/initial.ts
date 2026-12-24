/** The first user-perceived character (a whole Devanagari cluster), upper-cased if Latin. */
export function initialOf(name: string | null | undefined): string | null {
  const text = name?.normalize("NFC").trim();
  if (!text) return null;
  const first = new Intl.Segmenter(undefined, { granularity: "grapheme" })
    .segment(text)
    [Symbol.iterator]()
    .next().value?.segment;
  return first ? first.toLocaleUpperCase("en") : null;
}
