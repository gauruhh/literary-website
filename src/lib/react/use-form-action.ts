"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState, type FormEvent } from "react";
import { useConnection } from "./use-connection";
import { useHydrated } from "./use-hydrated";

/**
 * A form that posts to a Server Action, with the feedback a reader needs when it cannot (P7-6 C).
 *
 * - Before hydration, and without JavaScript, the form posts to the Server Action itself.
 * - Once interactive: a second press while the first is being answered does nothing; offline,
 *   nothing is sent and `connection` says so beside the button, with the fields kept; a request
 *   that fails on the way answers `failed` in the form instead of replacing the whole page.
 *
 * Redirects and other Next.js signals pass through untouched.
 */
export function useFormAction<State extends object>(
  serverAction: (previous: State, formData: FormData) => Promise<State>,
  failed: State,
) {
  const none = {} as Awaited<State>;
  const [posted, post, posting] = useActionState<State, FormData>(serverAction, none);
  const [answered, send, sending] = useActionState<State | null, FormData>(
    async (previous, formData) => {
      try {
        return await serverAction(previous ?? none, formData);
      } catch (error) {
        unstable_rethrow(error);
        return failed;
      }
    },
    null,
  );
  const hydrated = useHydrated();
  const { connection, guard } = useConnection();
  const pending = posting || sending;
  return {
    state: answered ?? posted,
    pending,
    connection,
    hydrated,
    /** For a form that prepares its data itself: whether to go on (says so when offline). */
    online: guard,
    action: hydrated ? send : post,
    onSubmit(event: FormEvent<HTMLFormElement>) {
      if (pending || !guard()) event.preventDefault();
    },
  };
}
