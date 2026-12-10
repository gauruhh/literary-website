"use client";

import { lazy, Suspense, type ComponentProps, type ReactNode } from "react";
import { useSessionHint } from "@/features/engagement/session-hint";
import type { CommentThread as Thread } from "./CommentThread";

// Loaded only for browsers with a session: visitors download none of the comment controls.
const CommentThread = lazy(() =>
  import("./CommentThread").then((module) => ({ default: module.CommentThread })),
);

export function CommentsIsland({
  children,
  ...props
}: { children: ReactNode } & ComponentProps<typeof Thread>) {
  const session = useSessionHint();
  if (!session) return children;
  return (
    <Suspense fallback={children}>
      <CommentThread {...props} />
    </Suspense>
  );
}
