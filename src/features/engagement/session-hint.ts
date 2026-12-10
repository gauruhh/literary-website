"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/**
 * Whether this browser holds a Supabase session cookie (readable by design in @supabase/ssr).
 * Only a hint for loading reader controls on demand: the server decides who is signed in for
 * every request and action. Always false while server rendering and hydrating.
 */
export function useSessionHint(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => /(?:^|;\s*)sb-[^=]*-auth-token/.test(document.cookie),
    () => false,
  );
}
