"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  claimRecoveryStore,
  deleteExpiredRecoveryCopies,
  listRecoveryCopies,
  type RecoveryCopyInfo,
} from "@/features/editor/recovery-store";
import {
  isRecoveryExpiring,
  RECOVERY_RETENTION_DAYS,
  recoveryExpiresAt,
} from "@/features/editor/recovery-retention";

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });

/**
 * On every signed-in admin page:
 * - if this browser's local recovery copies belong to another account, delete them (ADR-026);
 * - delete copies older than 30 days and say so (OI-43 R2, owner 2026-12-13);
 * - list copies in their last 7 days, each with a link to its editor and its deletion date, so
 *   unsaved writing is never removed without warning.
 * Shows nothing when there is nothing to say. Reads metadata only: nothing is decrypted.
 */
export function RecoveryOwnerGuard({ userId }: { userId: string }) {
  const [expired, setExpired] = useState(0);
  const [expiring, setExpiring] = useState<RecoveryCopyInfo[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await claimRecoveryStore(userId);
      const now = Date.now();
      const deleted = await deleteExpiredRecoveryCopies(now);
      const copies = await listRecoveryCopies();
      if (cancelled) return;
      setExpired(deleted);
      setExpiring(copies.filter((copy) => isRecoveryExpiring(copy.writtenAt, now)));
    })().catch(() => {
      // IndexedDB unavailable (private mode, disabled storage): nothing stored, nothing to do.
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (expired === 0 && expiring.length === 0) return null;
  return (
    <div
      role="status"
      data-testid="recovery-retention"
      className="order-last basis-full space-y-2 rounded border-2 border-sepia-text p-3 text-sm"
    >
      {expired > 0 ? (
        <p>
          Unsaved writing from {expired === 1 ? "1 work" : `${expired} works`} had been kept on this
          device for more than {RECOVERY_RETENTION_DAYS} days without being saved, and has been
          deleted. Saved drafts and their history are not affected.
        </p>
      ) : null}
      {expiring.length > 0 ? (
        <>
          <p>
            Unsaved writing kept only on this device will be deleted soon. Open each work to restore
            and save it, or discard it:
          </p>
          <ul className="list-disc pl-5">
            {expiring.map((copy) => {
              const date = dateFormat.format(new Date(recoveryExpiresAt(copy.writtenAt)));
              return (
                <li key={copy.docId}>
                  {copy.href ? (
                    <Link href={copy.href} className="underline underline-offset-4">
                      Unsaved writing from {dateFormat.format(new Date(copy.writtenAt))}
                    </Link>
                  ) : (
                    `Unsaved writing from ${dateFormat.format(new Date(copy.writtenAt))}`
                  )}
                  , deleted on {date}
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </div>
  );
}
