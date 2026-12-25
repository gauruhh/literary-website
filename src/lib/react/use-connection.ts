"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Feedback for an action that needs the network (P7-6 C). `guard()` is asked just before acting:
 * offline, it answers false and `connection` becomes "offline"; once the browser is connected
 * again it becomes "back", until the next attempt. Nothing is retried by itself, and nothing the
 * reader typed is touched. Only a hint: a request can still fail while the browser says "online".
 */
export function useConnection() {
  const [connection, setConnection] = useState<"offline" | "back" | null>(null);
  useEffect(() => {
    if (connection !== "offline") return;
    const back = () => setConnection("back");
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [connection]);
  const guard = useCallback(() => {
    const online = navigator.onLine;
    setConnection(online ? null : "offline");
    return online;
  }, []);
  return { connection, guard };
}

/** What `connection` says, in the page's language (messages, namespace "Connection"). */
export type ConnectionLabels = { offline: string; back: string };
