/**
 * The private place for the copies of deletions as the signed-in tests use it: a stand-in on this
 * computer (recovery-place-server.mjs), with keys that are made up here. Nothing leaves the computer.
 */
export const PLACE_PORT = Number(process.env.E2E_PLACE_PORT ?? 55997);
export const placeEnv = {
  RECOVERY_COPY_URL: `http://127.0.0.1:${PLACE_PORT}`,
  RECOVERY_COPY_BUCKET: "4a48fe8875c6214145260818",
  RECOVERY_COPY_TOKEN_ID: "0030000000000000000000001",
  RECOVERY_COPY_TOKEN: "K003placeholder-write-only-key",
  RECOVERY_COPY_KEY: "ab".repeat(32),
};
const say = async (word: string) =>
  (await fetch(`http://127.0.0.1:${PLACE_PORT + 1}/${word}`)).json() as Promise<{
    notes: number;
    lists: number;
  }>;

export const place = {
  /** From now on it answers nothing useful, until up() is called. */
  down: () => say("down"),
  up: () => say("up"),
  notes: async () => (await say("notes")).notes,
  lists: async () => (await say("notes")).lists,
};
