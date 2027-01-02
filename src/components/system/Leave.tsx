import { redirect } from "next/navigation";
import { Suspense } from "react";

/**
 * What an account page returns instead of itself when the reader belongs elsewhere (signed out,
 * already signed in, no access). A page must not call `redirect()` itself: the account layout has
 * no Suspense boundary, so that its pages arrive whole (OI-S8), and a redirect thrown outside any
 * boundary empties the document, which leaves a reader without JavaScript on a blank page. Inside
 * this boundary the document is complete and carries the way on for every browser.
 */
export function Leave({ to }: { to: string }) {
  return (
    <Suspense>
      <Now to={to} />
    </Suspense>
  );
}

async function Now({ to }: { to: string }): Promise<null> {
  redirect(to);
}
