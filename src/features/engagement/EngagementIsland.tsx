"use client";

import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import type { ReaderEngagement as Reader } from "./ReaderEngagement";
import { useSessionHint } from "./session-hint";

/**
 * The reader controls are loaded only for browsers with a session: visitors download none of them.
 * Until they are there, the visitors' version stays exactly as it is, so comments a reader has
 * opened in the meantime are not closed again.
 */
export function EngagementIsland({
  children,
  ...props
}: { children: ReactNode } & ComponentProps<typeof Reader>) {
  const session = useSessionHint();
  const [Loaded, setLoaded] = useState<typeof Reader | null>(null);
  useEffect(() => {
    if (session) import("./ReaderEngagement").then((it) => setLoaded(() => it.ReaderEngagement));
  }, [session]);
  return session && Loaded ? <Loaded {...props} /> : children;
}
