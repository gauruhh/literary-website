"use client";

import { useSyncExternalStore } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { OWN_AVATAR } from "./avatar-address";

/*
 * The reader's own picture always has the same address, and a browser does not ask again for an
 * address whose picture is already in the page (also in a page the router keeps hidden). So each
 * change made here counts up, and every copy of the picture on the account's pages follows it.
 */
let version = 0;
const watchers = new Set<() => void>();

export function pictureChanged() {
  version += 1;
  for (const tell of watchers) tell();
}

const subscribe = (tell: () => void) => {
  watchers.add(tell);
  return () => watchers.delete(tell);
};

export function OwnAvatar({
  has,
  ...avatar
}: {
  /** Whether the reader has a picture; without one the letter shows. */
  has: boolean;
  initial: string | null;
  size: "small" | "medium" | "large";
}) {
  const now = useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );
  return <Avatar {...avatar} src={has ? (now ? `${OWN_AVATAR}?v=${now}` : OWN_AVATAR) : null} />;
}
