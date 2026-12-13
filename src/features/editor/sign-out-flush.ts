/**
 * Before signing out (OI-43 R3): every open editor saves its unsaved text, or writes its
 * encrypted local copy, before sign-out counts and clears the copies. Without this, text typed
 * within the autosave delay was neither saved nor counted, and its copy could be written
 * after sign-out had deleted the key. Nothing here stores text: each editor does its own work.
 */
type Flush = () => Promise<void>;

const flushes = new Set<Flush>();

export function registerSignOutFlush(flush: Flush): () => void {
  flushes.add(flush);
  return () => {
    flushes.delete(flush);
  };
}

/** Runs every registered flush, waiting at most `timeoutMs` (sign-out must never hang). */
export async function flushBeforeSignOut(timeoutMs = 5_000): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs);
  });
  await Promise.race([Promise.allSettled([...flushes].map((flush) => flush())), timeout]);
  clearTimeout(timer);
}
