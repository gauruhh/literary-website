"use client";

import { useEffect } from "react";
import { claimRecoveryStore } from "@/features/editor/recovery-store";

/**
 * On every signed-in admin page: if this browser's local recovery copies belong to another
 * account, delete them (ADR-026). Renders nothing.
 */
export function RecoveryOwnerGuard({ userId }: { userId: string }) {
  useEffect(() => {
    claimRecoveryStore(userId).catch(() => {
      // IndexedDB unavailable (private mode, disabled storage): nothing stored, nothing to do.
    });
  }, [userId]);
  return null;
}
