import "server-only";
import { headers } from "next/headers";
import type { ContactState } from "./schema";

/**
 * The answer to a form sent without JavaScript. The page is then drawn again in the very request
 * that carried the message, but on pages drawn per request Next.js does not give the form its
 * answer back (OI-S8), and a long message would be gone. So the answer waits beside this request's
 * own headers: no other request can find it, and it disappears with them. Nothing is stored.
 */
const answers = new WeakMap<object, ContactState>();

export async function keepAnswer(state: ContactState): Promise<ContactState> {
  answers.set(await headers(), state);
  return state;
}
export const keptAnswer = async () => answers.get(await headers());
