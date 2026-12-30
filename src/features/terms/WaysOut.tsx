"use client";

import { signOut } from "@/features/reader-auth/actions";

/** For whoever does not want to answer: signing out, a copy of the data, deleting the account. */
export function WaysOut({
  locale,
  words,
}: {
  locale: string;
  words: Record<"options" | "signOut" | "download" | "remove", string>;
}) {
  return (
    <section className="terms-options" aria-labelledby="terms-options">
      <h2 id="terms-options">{words.options}</h2>
      <form action={signOut}>
        <input type="hidden" name="locale" value={locale} />
        <button type="submit" className="scarlet-link">
          {words.signOut}
        </button>
      </form>
      <a href={`/${locale}/account/export`} download="gauruh-my-data.zip" className="scarlet-link">
        {words.download}
      </a>
      <a href={`/${locale}/account/delete`} className="scarlet-link">
        {words.remove}
      </a>
    </section>
  );
}
