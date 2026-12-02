/**
 * Encryption of local recovery copies (ADR-026). AES-256-GCM with a fresh 96-bit IV per copy
 * and additional data binding each copy to its owner and work, so a copy can't be decrypted
 * with another account's key or moved to another work. The key comes from the server
 * (public.editor_recovery_keys, readable only by its own aal2 administrator) and is imported
 * as non-extractable: it is never written to browser storage.
 */

export type SealedCopy = { iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer };

export function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function importRecoveryKey(raw: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  if (raw.byteLength !== 32) throw new Error("Recovery key must be 256 bits");
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

const additionalData = (ownerId: string, workId: string) =>
  new TextEncoder().encode(`literary-recovery:v1:${ownerId}:${workId}`);

export async function sealCopy(
  key: CryptoKey,
  ownerId: string,
  workId: string,
  plaintext: string,
): Promise<SealedCopy> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: additionalData(ownerId, workId) },
    key,
    new TextEncoder().encode(plaintext),
  );
  return { iv, data };
}

/** Returns the plaintext, or null if the copy can't be authenticated with this key. */
export async function openCopy(
  key: CryptoKey,
  ownerId: string,
  workId: string,
  sealed: SealedCopy,
): Promise<string | null> {
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: sealed.iv, additionalData: additionalData(ownerId, workId) },
      key,
      sealed.data,
    );
    return new TextDecoder("utf-8", { fatal: true }).decode(plain);
  } catch {
    return null;
  }
}
