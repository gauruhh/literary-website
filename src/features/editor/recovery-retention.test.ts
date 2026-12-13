import { describe, expect, it } from "vitest";
import {
  isRecoveryExpired,
  isRecoveryExpiring,
  RECOVERY_RETENTION_DAYS,
  recoveryExpiresAt,
} from "./recovery-retention";

const DAY = 24 * 60 * 60 * 1000;
const written = Date.UTC(2026, 11, 1);

describe("local recovery retention (OI-43 R2)", () => {
  it("keeps a copy for 30 days after it was last written", () => {
    expect(RECOVERY_RETENTION_DAYS).toBe(30);
    expect(recoveryExpiresAt(written)).toBe(written + 30 * DAY);
    expect(isRecoveryExpired(written, written + 30 * DAY - 1)).toBe(false);
    expect(isRecoveryExpired(written, written + 30 * DAY)).toBe(true);
  });

  it("warns during the last 7 days only", () => {
    expect(isRecoveryExpiring(written, written + 22 * DAY)).toBe(false);
    expect(isRecoveryExpiring(written, written + 23 * DAY)).toBe(true);
    expect(isRecoveryExpiring(written, written + 29 * DAY)).toBe(true);
    expect(isRecoveryExpiring(written, written + 30 * DAY)).toBe(false); // deleted, not warned
  });
});
