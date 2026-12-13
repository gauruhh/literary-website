/**
 * Local recovery copies of unsaved writing (Phase 3 M3, ADR-026), in IndexedDB.
 *
 * - Only ciphertext is stored (recovery-crypto.ts); the key is never stored in the browser.
 * - Copies belong to one administrator. When a different account opens the admin area in this
 *   browser, every copy is deleted (claimRecoveryStore). Signing out deletes them too, after
 *   warning if any unsaved writing would be lost.
 * - A copy is deleted once the server has confirmed saving the same text.
 * - A copy is kept at most 30 days after it was last written (OI-43 R2): the admin area warns
 *   during the last 7 days and reports deletions (RecoveryOwnerGuard).
 */
import { openCopy, sealCopy } from "./recovery-crypto";
import { isRecoveryExpired } from "./recovery-retention";

const DB_NAME = "literary-editor-recovery";
const DB_VERSION = 1;
const COPIES = "copies";
const META = "meta";

export type RecoveryPayload = { title: string; doc: unknown };

export type RecoveryCopy = RecoveryPayload & {
  /** The draft version the text was based on (used for the conflict check when saved). */
  baseVersion: number;
  /** When the copy was written (ms since epoch). */
  writtenAt: number;
};

type StoredCopy = {
  workId: string;
  ownerId: string;
  baseVersion: number;
  writtenAt: number;
  /** The editor page the copy belongs to (a same-site path, no text), for the expiry notice. */
  href?: string;
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
};

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(COPIES))
        db.createObjectStore(COPIES, { keyPath: "workId" });
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: "name" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("Recovery storage is blocked by another tab"));
  });
}

async function withStore<T>(
  stores: string[],
  mode: IDBTransactionMode,
  action: (tx: IDBTransaction) => Promise<T>,
): Promise<T> {
  const db = await openDb();
  try {
    const tx = db.transaction(stores, mode);
    const result = await action(tx);
    await done(tx);
    return result;
  } finally {
    db.close();
  }
}

export function recoveryAvailable(): boolean {
  return typeof indexedDB !== "undefined" && typeof crypto?.subtle !== "undefined";
}

/**
 * Makes `userId` the owner of this browser's recovery copies. If another account owned them,
 * they are deleted first (they could not be decrypted with this account's key anyway).
 */
export async function claimRecoveryStore(userId: string): Promise<void> {
  if (!recoveryAvailable()) return;
  await withStore([COPIES, META], "readwrite", async (tx) => {
    const meta = tx.objectStore(META);
    const owner = (await request(meta.get("owner"))) as
      { name: string; userId: string } | undefined;
    if (owner?.userId === userId) return;
    await request(tx.objectStore(COPIES).clear());
    await request(meta.put({ name: "owner", userId }));
  });
}

export async function writeRecoveryCopy(
  key: CryptoKey,
  ownerId: string,
  workId: string,
  payload: RecoveryPayload,
  baseVersion: number,
  href?: string,
): Promise<void> {
  const sealed = await sealCopy(key, ownerId, workId, JSON.stringify(payload));
  const record: StoredCopy = {
    workId,
    ownerId,
    baseVersion,
    writtenAt: Date.now(),
    href,
    iv: sealed.iv,
    data: sealed.data,
  };
  await withStore([COPIES], "readwrite", async (tx) => {
    await request(tx.objectStore(COPIES).put(record));
  });
}

/**
 * The copy for this work, "unreadable" if it exists but can't be decrypted with this key
 * (it is then deleted: no one can ever read it), or null.
 */
export async function readRecoveryCopy(
  key: CryptoKey,
  ownerId: string,
  workId: string,
): Promise<RecoveryCopy | "unreadable" | null> {
  const record = await withStore([COPIES], "readonly", (tx) =>
    request(tx.objectStore(COPIES).get(workId) as IDBRequest<StoredCopy | undefined>),
  );
  if (!record) return null;
  const plaintext =
    record.ownerId === ownerId
      ? await openCopy(key, ownerId, workId, { iv: record.iv, data: record.data })
      : null;
  if (plaintext === null) {
    await deleteRecoveryCopy(workId);
    return "unreadable";
  }
  try {
    const payload = JSON.parse(plaintext) as RecoveryPayload;
    return { ...payload, baseVersion: record.baseVersion, writtenAt: record.writtenAt };
  } catch {
    await deleteRecoveryCopy(workId);
    return "unreadable";
  }
}

export async function deleteRecoveryCopy(workId: string): Promise<void> {
  if (!recoveryAvailable()) return;
  await withStore([COPIES], "readwrite", async (tx) => {
    await request(tx.objectStore(COPIES).delete(workId));
  });
}

/** How many works have unsaved writing kept on this device. */
export async function countRecoveryCopies(): Promise<number> {
  if (!recoveryAvailable()) return 0;
  return withStore([COPIES], "readonly", (tx) => request(tx.objectStore(COPIES).count()));
}

/** What the admin area may show about the copies kept here: no text, nothing decrypted. */
export type RecoveryCopyInfo = { docId: string; writtenAt: number; href: string | null };

/** The copies kept on this device (metadata only), oldest first. */
export async function listRecoveryCopies(): Promise<RecoveryCopyInfo[]> {
  if (!recoveryAvailable()) return [];
  const records = await withStore([COPIES], "readonly", (tx) =>
    request(tx.objectStore(COPIES).getAll() as IDBRequest<StoredCopy[]>),
  );
  return records
    .map((record) => ({
      docId: record.workId,
      writtenAt: record.writtenAt,
      href:
        typeof record.href === "string" && record.href.startsWith("/admin/") ? record.href : null,
    }))
    .sort((a, b) => a.writtenAt - b.writtenAt);
}

/** Deletes copies past the retention period (OI-43 R2). Returns how many were deleted. */
export async function deleteExpiredRecoveryCopies(now = Date.now()): Promise<number> {
  if (!recoveryAvailable()) return 0;
  return withStore([COPIES], "readwrite", async (tx) => {
    const store = tx.objectStore(COPIES);
    const records = (await request(store.getAll())) as StoredCopy[];
    const expired = records.filter((record) => isRecoveryExpired(record.writtenAt, now));
    for (const record of expired) await request(store.delete(record.workId));
    return expired.length;
  });
}

/** Deletes every copy and the owner record (sign-out). */
export async function clearRecoveryStore(): Promise<void> {
  if (!recoveryAvailable()) return;
  await withStore([COPIES, META], "readwrite", async (tx) => {
    await request(tx.objectStore(COPIES).clear());
    await request(tx.objectStore(META).clear());
  });
}

/** The account that owns this browser's recovery copies, if any. */
export async function recoveryOwner(): Promise<string | null> {
  if (!recoveryAvailable()) return null;
  const owner = await withStore([META], "readonly", (tx) =>
    request(tx.objectStore(META).get("owner") as IDBRequest<{ userId: string } | undefined>),
  );
  return owner?.userId ?? null;
}
