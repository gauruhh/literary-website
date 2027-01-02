"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState, useCallback, useRef } from "react";

type StudioState = { error?: string; done?: string };

export const NOT_REACHED =
  "The server could not be reached, so this may not have been saved. What you entered is still here: check the connection and try again.";

/**
 * A Studio form's Server Action: like React's `useActionState`, with two promises to the author.
 *
 * - A request that fails on the way answers in the form. Without this the error page would
 *   replace the whole page, an open editor included.
 * - What was typed stays when the answer is an error. React empties a form after every action,
 *   refused ones too; `ref={keep}` on the form stops that until an action succeeds.
 *
 * Redirects and other Next.js signals pass through untouched.
 */
export function useStudioAction<State extends StudioState>(
  action: (state: State, formData: FormData) => Promise<State>,
) {
  const refused = useRef(false);
  const [state, formAction, pending] = useActionState<State, FormData>(
    async (previous, formData) => {
      let answer: State;
      try {
        answer = await action(previous, formData);
      } catch (error) {
        unstable_rethrow(error);
        answer = { error: NOT_REACHED } as State;
      }
      refused.current = Boolean(answer.error);
      return answer;
    },
    {} as Awaited<State>,
  );
  // The browser's own event: React does not report a reset it makes itself.
  const keep = useCallback((form: HTMLFormElement | null) => {
    if (!form) return;
    const onReset = (event: Event) => {
      if (refused.current) event.preventDefault();
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);
  return [state, formAction, pending, keep] as const;
}
