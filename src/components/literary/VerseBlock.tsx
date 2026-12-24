import type { ContentLang } from "@/lib/content/types";

type VerseBlockProps = {
  /** Stanzas of lines, exactly as authored (leading spaces are meaningful indentation). */
  stanzas: readonly (readonly string[])[];
  lang: ContentLang;
  className?: string;
  testId?: string;
};

/**
 * Sets verse without altering it: no whitespace collapsing, no justification, no hyphenation.
 * Wrapped continuation lines hang so they read differently from authored breaks (DESIGN.md §3).
 */
export function VerseBlock({ stanzas, lang, className = "", testId }: VerseBlockProps) {
  return (
    <div lang={lang} className={`verse ${className}`} data-testid={testId}>
      {stanzas.map((lines, s) => (
        <p key={s} className="verse-stanza">
          {lines.map((line, l) => (
            <span key={l} className="verse-line">
              {line}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}
