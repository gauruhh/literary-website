import "server-only";
import { headers } from "next/headers";

/**
 * The answer to a form sent without JavaScript. The page is then drawn again in the very request
 * that carried the message, but on pages drawn per request Next.js does not give the form its
 * answer back (OI-S8), and a long message would be gone. So the answer waits beside this request's
 * own headers: no other request can find it, and it disappears with them. Nothing is stored.
 */
const answers = new WeakMap<object, object>();

export async function keepAnswer<State extends object>(state: State): Promise<State> {
  answers.set(await headers(), state);
  return state;
}
/** The page says which form it shows: a page has one form of this kind only. */
export const keptAnswer = async <State extends object>() =>
  answers.get(await headers()) as State | undefined;
