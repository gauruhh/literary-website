import "server-only";
import { headers } from "next/headers";
import { nextPathSchema, readingReturn, returnBeforeSwitch } from "./schema";

/**
 * Where the reader of a sign-in, registration or recovery page wants to go back to: the page's
 * own `next`, or, straight after the language switch (which drops it), the one the page in the
 * other language had (OI-S9). Both are checked by the same rules; without one, the account.
 */
export async function returnAddress(
  asked: string | string[] | undefined,
  locale: string,
  page: "sign-in" | "sign-up" | "forgot-password",
): Promise<string | undefined> {
  // Sign-in may also lead back to another account page; the others only to a reading page.
  const own = page === "sign-in" ? nextPathSchema.safeParse(asked).data : readingReturn(asked);
  if (own || asked !== undefined) return own;
  const request = await headers();
  return returnBeforeSwitch(
    request.get("referer"),
    request.get("host"),
    locale === "en" ? "en" : "ne",
    page,
  );
}
