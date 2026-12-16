import { LANGS, THEMES, VIEWS } from "./_specimen/content";

/** Index of every specimen page (P7-1). */
export default function SpecimenIndex() {
  return (
    <main className="sp-root sp-index-page" data-theme="light">
      <h1>Phase 7 design specimens (P7-1)</h1>
      <p>
        Development only, fabricated content. The direction follows the owner&apos;s references in
        docs/design (2026-12-14). Every page exists in both interface languages and both themes;
        resize the window for mobile, tablet and desktop.
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">Page</th>
            {LANGS.flatMap((l) =>
              THEMES.map((t) => <th key={`${l}${t}`} scope="col">{`${l} · ${t}`}</th>),
            )}
          </tr>
        </thead>
        <tbody>
          {VIEWS.map((v) => (
            <tr key={v}>
              <th scope="row">{v}</th>
              {LANGS.flatMap((l) =>
                THEMES.map((t) => (
                  <td key={`${l}${t}`}>
                    <a href={`/specimen/${l}/${t}/${v}`}>open</a>
                  </td>
                )),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
