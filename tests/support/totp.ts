import { createHmac } from "node:crypto";

/**
 * RFC 6238 TOTP (SHA-1, 30 s steps), for E2E tests only: the CI test administrator enrols a
 * factor and answers challenges like an authenticator app would. Uses node:crypto, so no
 * dependency is needed.
 */

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index === -1) throw new Error("Invalid base32 secret");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function hotp(key: Buffer, counter: number, digits = 6): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", key).update(message).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 10 ** digits).padStart(digits, "0");
}

/** The code for a base32 secret at a given time (milliseconds). */
export function totp(secret: string, at = Date.now(), digits = 6): string {
  return hotp(base32Decode(secret), Math.floor(at / 30_000), digits);
}

/** Milliseconds until the next 30-second step begins. */
export function msUntilNextStep(at = Date.now()): number {
  return 30_000 - (at % 30_000);
}
