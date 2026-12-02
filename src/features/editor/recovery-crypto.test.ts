import { describe, expect, it } from "vitest";
import { PLACEHOLDER_VERSE_NE } from "@/lib/content/doc/fixtures";
import { base64ToBytes, importRecoveryKey, openCopy, sealCopy } from "./recovery-crypto";

const owner = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const work = "11111111-1111-4111-8111-111111111111";
const randomKey = () => importRecoveryKey(crypto.getRandomValues(new Uint8Array(32)));

describe("local recovery encryption", () => {
  it("round-trips placeholder verse exactly", async () => {
    const key = await randomKey();
    const plaintext = JSON.stringify({ title: "नमुना", doc: PLACEHOLDER_VERSE_NE });
    const sealed = await sealCopy(key, owner, work, plaintext);
    expect(await openCopy(key, owner, work, sealed)).toBe(plaintext);
  });

  it("stores no readable text", async () => {
    const key = await randomKey();
    const sealed = await sealCopy(key, owner, work, "Placeholder secret line");
    const stored = new TextDecoder("latin1").decode(sealed.data);
    expect(stored).not.toContain("Placeholder");
    expect(sealed.iv.byteLength).toBe(12);
  });

  it("uses a fresh IV for every copy", async () => {
    const key = await randomKey();
    const a = await sealCopy(key, owner, work, "x");
    const b = await sealCopy(key, owner, work, "x");
    expect(a.iv).not.toEqual(b.iv);
  });

  it("refuses another account's key, another owner or work, and tampering", async () => {
    const key = await randomKey();
    const sealed = await sealCopy(key, owner, work, "Placeholder");
    expect(await openCopy(await randomKey(), owner, work, sealed)).toBeNull();
    expect(await openCopy(key, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", work, sealed)).toBeNull();
    expect(await openCopy(key, owner, "22222222-2222-4222-8222-222222222222", sealed)).toBeNull();
    const tampered = new Uint8Array(sealed.data.slice(0));
    tampered[0]! ^= 1;
    expect(await openCopy(key, owner, work, { iv: sealed.iv, data: tampered.buffer })).toBeNull();
  });

  it("accepts only 256-bit keys and decodes base64", async () => {
    expect(() => importRecoveryKey(new Uint8Array(16))).toThrow();
    expect(base64ToBytes(btoa("\x00\x01\xff"))).toEqual(new Uint8Array([0, 1, 255]));
  });
});
