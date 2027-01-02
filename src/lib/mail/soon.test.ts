import { afterEach, expect, it, vi } from "vitest";

const readContactEnv = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("./deliver", () => ({ deliverMail: vi.fn() }));
vi.mock("@/lib/env", () => ({ readContactEnv }));

import { emailNote } from "./soon";

afterEach(() => vi.clearAllMocks());

it("promises an email only where one can be sent", () => {
  readContactEnv.mockReturnValue({ apiUrl: "https://example.test" });
  expect(emailNote()).toBe("an email follows");
  readContactEnv.mockReturnValue(null);
  expect(emailNote()).toBe("no email goes out until email sending is set up");
});
